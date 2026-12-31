-- ============================================================
--  Ufuq — Patch: Paymob refund/void order flagging
--  Run AFTER patch_security_audit.sql (and all earlier patches).
--  Idempotent & non-destructive.
--
--  Changes:
--   1) confirm_online_order never confirms an order flagged 'refunded'.
--   2) mark_online_order_refunded flags a paid (or still-pending) order as
--      'refunded' after a HMAC-verified Paymob refund/void callback.
--      Idempotent, locks the order row, and does NOT delete enrollments.
--      Executable by service_role only.
-- ============================================================

begin;

-- 1) Keep the hardened confirmation RPC and add an explicit refunded guard.
--    Signature stays (text, text, integer) so the web code is unchanged.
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

  -- Refunded/voided transactions must NEVER be confirmed again.
  if v_order.status = 'refunded' then
    raise exception 'Order was refunded or voided';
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

-- 2) Flag an order as refunded/voided. Used ONLY by the trusted server after
--    HMAC verification of a Paymob refund/void callback.
--    - Idempotent: replayed callbacks return the already-flagged order.
--    - Locks the order row FOR UPDATE so it serializes with confirm_online_order.
--    - Accepts paid orders (normal refund/void) and pending orders (quarantine
--      them so a late/racing success callback can never confirm them).
--    - Leaves public.enrollments untouched; revoking course access is a
--      separate business decision.
create or replace function public.mark_online_order_refunded(
  p_paymob_order_id text,
  p_transaction_id text default null,
  p_kind text default 'refund'
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_ref text := 'paymob:' || trim(coalesce(p_paymob_order_id, ''));
  v_kind text := lower(trim(coalesce(p_kind, 'refund')));
  v_tx text := nullif(trim(coalesce(p_transaction_id, '')), '');
  v_note text;
begin
  if p_paymob_order_id is null or trim(p_paymob_order_id) = '' then
    raise exception 'Missing paymob order id';
  end if;
  if v_kind not in ('refund', 'void') then
    raise exception 'Invalid refund kind';
  end if;

  select * into v_order
  from public.orders
  where payment_method = 'paymob' and payment_reference = v_ref
  order by created_at desc
  limit 1
  for update;

  if not found then
    raise exception 'Order not found';
  end if;

  -- Idempotent replay.
  if v_order.status = 'refunded' then
    return v_order;
  end if;

  if v_order.status not in ('paid', 'pending') then
    raise exception 'Order is not refundable';
  end if;

  v_note := case
    when v_kind = 'void' then 'تم إلغاء المعاملة (Void) عبر Paymob'
    else 'تم استرداد المبلغ (Refund) عبر Paymob'
  end;
  if v_tx is not null then
    v_note := v_note || ' — معاملة Paymob: ' || left(v_tx, 64);
  end if;

  update public.orders
     set status = 'refunded',
         notes = case
           when nullif(trim(coalesce(notes, '')), '') is null then v_note
           else notes || E'\n' || v_note
         end
   where id = v_order.id
     and tenant_id = v_order.tenant_id
     and status in ('paid', 'pending')
  returning * into v_order;

  if not found then
    raise exception 'Order could not be flagged as refunded';
  end if;
  return v_order;
end;
$$;

revoke all on function public.mark_online_order_refunded(text, text, text) from public, anon, authenticated;
grant execute on function public.mark_online_order_refunded(text, text, text) to service_role;

commit;
