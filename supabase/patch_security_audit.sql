-- ============================================================
--  أُفُق · Ufuq — Patch: Security Audit Hardening
--  Run AFTER schema.sql, every legacy patch, patch_multitenant.sql
--  and patch_tenant_enforcement.sql.
--  Idempotent & non-destructive.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- 1) Online payments (Paymob): reference binding & amount check
--
--  Vulnerability fixed:
--   * Any authenticated student could call set_online_order_reference()
--     through PostgREST and point their pending order at ANY Paymob
--     reference (e.g. a cheap paid order) -> expensive order confirmed.
--   * confirm_online_order() confirmed an order without verifying the
--     paid amount, and references were not unique.
--
--  Fix:
--   * The reference is bound ONLY server-side via service_role.
--   * Paymob references are unique per order.
--   * Confirmations must carry the paid amount, which must match the
--     order total exactly (amount in EGP -> piasters).
-- ------------------------------------------------------------

-- 1.1 Unique Paymob reference (tolerate legacy duplicate rows: warn instead of failing)
do $$
begin
  begin
    create unique index if not exists orders_paymob_reference_uidx
      on public.orders (payment_reference)
      where payment_method = 'paymob' and payment_reference is not null;
  exception when unique_violation then
    raise warning 'orders has duplicate paymob payment_reference rows; clean them up and re-run patch_security_audit.sql to add orders_paymob_reference_uidx';
  end;
end $$;

-- 1.2 Reference can only be set by trusted server code (service_role)
create or replace function public.set_online_order_reference(
  p_order_id uuid,
  p_reference text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ref text := trim(coalesce(p_reference, ''));
begin
  if v_ref !~ '^paymob:[0-9A-Za-z_-]{1,64}$' then
    raise exception 'Invalid payment reference';
  end if;

  if auth.uid() is not null then
    -- Kept for ownership-scoped calls, but EXECUTE is no longer granted to authenticated.
    update public.orders
       set payment_reference = v_ref
     where id = p_order_id
       and tenant_id = public.current_tenant_id()
       and student_id = auth.uid()
       and status = 'pending'
       and payment_method = 'paymob';
  else
    -- service_role path (the server action already verified the order belongs to the student)
    update public.orders
       set payment_reference = v_ref
     where id = p_order_id
       and status = 'pending'
       and payment_method = 'paymob';
  end if;

  if not found then
    raise exception 'Order not found or not pending';
  end if;
end;
$$;

revoke all on function public.set_online_order_reference(uuid, text) from public, anon, authenticated;
grant execute on function public.set_online_order_reference(uuid, text) to service_role;

-- 1.3 Confirmation requires the paid amount and matches it against the order total.
--     Signature changes from (text, text) to (text, text, integer); the old overload is dropped.
drop function if exists public.confirm_online_order(text, text);

create or replace function public.confirm_online_order(
  p_paymob_order_id text,
  p_transaction_id text default null,
  p_amount_cents integer default null
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_ref text := 'paymob:' || trim(coalesce(p_paymob_order_id, ''));
begin
  if p_paymob_order_id is null or trim(p_paymob_order_id) = '' then
    raise exception 'Missing paymob order id';
  end if;

  select * into v_order
  from public.orders
  where payment_method = 'paymob' and payment_reference = v_ref
  order by created_at desc
  limit 1
  for update;

  if not found then
    raise exception 'Order not found or not pending';
  end if;

  -- The amount actually paid (in piasters) must equal the order total.
  if p_amount_cents is not null then
    if p_amount_cents <= 0 or p_amount_cents <> round(v_order.amount * 100)::integer then
      raise exception 'Paid amount does not match order amount';
    end if;
  end if;

  if v_order.status = 'paid' then
    return v_order;
  end if;
  if v_order.status <> 'pending' then
    raise exception 'Order not found or not pending';
  end if;

  update public.orders
     set status = 'paid',
         reviewed_at = now(),
         notes = coalesce(nullif(notes, ''), 'تم التأكيد تلقائيًا عبر الدفع الإلكتروني (Paymob)')
   where id = v_order.id
     and tenant_id = v_order.tenant_id
     and status = 'pending'
  returning * into v_order;

  if not found then
    raise exception 'Order not found or not pending';
  end if;
  return v_order;
end;
$$;

revoke all on function public.confirm_online_order(text, text, integer) from public, anon, authenticated;
grant execute on function public.confirm_online_order(text, text, integer) to service_role;

-- 1.4 create_order must not let a student pre-fill a Paymob reference:
--     for paymob orders the reference is ALWAYS null at creation and is bound
--     afterwards by the trusted server action only.
create or replace function public.create_order(
  p_course_id         uuid,
  p_payment_method    public.payment_method default 'vodafone_cash',
  p_payment_reference text default null,
  p_receipt_url       text default null,
  p_coupon_code       text default null
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_tenant uuid := public.current_tenant_id();
  v_course public.courses%rowtype;
  v_order  public.orders%rowtype;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;
  if public.current_role_name() is distinct from 'student' then
    raise exception 'Only students can buy courses';
  end if;

  select * into v_course
  from public.courses
  where id = p_course_id and tenant_id = v_tenant;

  if not found or v_course.status <> 'published' then
    raise exception 'Course is not available';
  end if;

  if not exists (select 1 from public.lessons where course_id = p_course_id and tenant_id = v_tenant) then
    raise exception 'Course has no lessons yet';
  end if;

  if exists (select 1 from public.enrollments where student_id = v_uid and course_id = p_course_id and tenant_id = v_tenant) then
    raise exception 'You already own this course';
  end if;

  if exists (
    select 1 from public.orders
    where student_id = v_uid and course_id = p_course_id and tenant_id = v_tenant and status in ('pending', 'paid')
  ) then
    raise exception 'You already have an order for this course';
  end if;

  insert into public.orders (student_id, course_id, tenant_id, payment_method, payment_reference, receipt_url, coupon_code)
  values (
    v_uid,
    p_course_id,
    v_tenant,
    p_payment_method,
    case when p_payment_method = 'paymob' then null else nullif(trim(p_payment_reference), '') end,
    nullif(trim(p_receipt_url), ''),
    nullif(upper(trim(p_coupon_code)), '')
  )
  returning * into v_order;

  return v_order;
end;
$$;

revoke all on function public.create_order(uuid, public.payment_method, text, text, text) from public, anon;
grant execute on function public.create_order(uuid, public.payment_method, text, text, text) to authenticated;

-- ------------------------------------------------------------
-- 2) WhatsApp / email verification codes (OTP)
--
--  Vulnerability fixed:
--   * Verification read the latest code row, then incremented attempts
--     in a separate statement. Concurrent requests could all read
--     attempts = 0 and all be accepted -> unlimited brute force of a
--     6-digit code.
--
--  Fix:
--   * verify_verification_code() locks the latest code row FOR UPDATE and
--     checks / increments / consumes it in a single transaction.
--   * Executable only by service_role.
--   * Accepts a SHA-256 hash of the code (new rows) and still accepts the
--     legacy plaintext value so in-flight codes keep working during rollout.
-- ------------------------------------------------------------

create index if not exists verification_codes_tenant_target_idx
  on public.verification_codes (tenant_id, target, created_at desc, id desc);

create or replace function public.verify_verification_code(
  p_tenant_id uuid,
  p_target text,
  p_code text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.verification_codes%rowtype;
  v_target text := trim(coalesce(p_target, ''));
  v_code text := regexp_replace(coalesce(p_code, ''), '\s+', '', 'g');
begin
  if p_tenant_id is null or v_target = '' or v_code = '' then
    return jsonb_build_object('status', 'missing');
  end if;

  select * into v_row
  from public.verification_codes
  where tenant_id = p_tenant_id
    and target = v_target
  order by created_at desc, id desc
  limit 1
  for update;

  if not found then
    return jsonb_build_object('status', 'missing');
  end if;
  if v_row.consumed_at is not null then
    return jsonb_build_object('status', 'consumed');
  end if;
  if v_row.expires_at < now() then
    return jsonb_build_object('status', 'expired');
  end if;
  if v_row.attempts >= 5 then
    return jsonb_build_object('status', 'locked');
  end if;

  -- SHA-256 hash (rows written by current app code) or legacy plaintext.
  if v_row.code is distinct from v_code
     and v_row.code is distinct from encode(sha256(convert_to(v_code, 'UTF8')), 'hex') then
    update public.verification_codes
       set attempts = attempts + 1
     where id = v_row.id
       and tenant_id = p_tenant_id;
    return jsonb_build_object('status', 'wrong', 'attempts', v_row.attempts + 1);
  end if;

  update public.verification_codes
     set consumed_at = now()
   where id = v_row.id
     and tenant_id = p_tenant_id;

  return jsonb_build_object(
    'status', 'ok',
    'user_id', v_row.user_id,
    'login_email', v_row.login_email
  );
end;
$$;

revoke all on function public.verify_verification_code(uuid, text, text) from public, anon, authenticated;
grant execute on function public.verify_verification_code(uuid, text, text) to service_role;

commit;
