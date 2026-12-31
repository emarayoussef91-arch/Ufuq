-- ============================================================
--  أُفُق · Ufuq — Multi-Tenant Migration (Shared Database + tenant_id)
--  Non-destructive, backward-compatible & idempotent.
--  All existing rows are migrated to the default Ufuq tenant without deletion.
-- ============================================================

-- 1) Tenants table
create table if not exists public.tenants (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique,
  name       text not null,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.tenants (id, slug, name)
values ('00000000-0000-0000-0000-000000000001', 'ufuq-default', 'أُفُق')
on conflict (id) do nothing;

-- 2) Add tenant_id to all tenant-scoped tables (non-destructive backfill)
alter table public.profiles
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);

alter table public.teacher_profiles
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);

alter table public.categories
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);

alter table public.courses
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);

alter table public.sections
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);

alter table public.lessons
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);

alter table public.coupons
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);

alter table public.orders
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);

alter table public.enrollments
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);

alter table public.payouts
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);

-- Backfill safety (in case columns existed as nullable before)
update public.profiles set tenant_id = '00000000-0000-0000-0000-000000000001' where tenant_id is null;
update public.teacher_profiles set tenant_id = p.tenant_id from public.profiles p where teacher_profiles.id = p.id and teacher_profiles.tenant_id is null;
update public.courses c set tenant_id = p.tenant_id from public.profiles p where c.teacher_id = p.id and c.tenant_id = '00000000-0000-0000-0000-000000000001';

-- 3) Performance indexes for tenant-scoped queries (100+ concurrent users)
create index if not exists profiles_tenant_idx on public.profiles(tenant_id);
create index if not exists teacher_profiles_tenant_idx on public.teacher_profiles(tenant_id);
create index if not exists categories_tenant_idx on public.categories(tenant_id);
create index if not exists courses_tenant_status_idx on public.courses(tenant_id, status);
create index if not exists sections_tenant_course_idx on public.sections(tenant_id, course_id);
create index if not exists lessons_tenant_course_idx on public.lessons(tenant_id, course_id);
create index if not exists coupons_tenant_idx on public.coupons(tenant_id);
create index if not exists orders_tenant_student_idx on public.orders(tenant_id, student_id);
create index if not exists enrollments_tenant_student_idx on public.enrollments(tenant_id, student_id);
create index if not exists payouts_tenant_teacher_idx on public.payouts(tenant_id, teacher_id);

-- 4) Helper: always derive tenant_id from authenticated session profile (NEVER client input)
create or replace function public.current_tenant_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select p.tenant_id from public.profiles p where p.id = auth.uid()),
    '00000000-0000-0000-0000-000000000001'::uuid
  );
$$;

grant execute on function public.current_tenant_id() to anon, authenticated;

-- 5) Guard trigger: prevent changing tenant_id from client sessions
create or replace function public.protect_tenant_id()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.tenant_id := public.current_tenant_id();
    elsif tg_op = 'UPDATE' and new.tenant_id is distinct from old.tenant_id then
      raise exception 'Cross-tenant move is forbidden';
    end if;
  end if;
  return new;
end;
$$;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'profiles',
    'teacher_profiles',
    'categories',
    'courses',
    'sections',
    'lessons',
    'coupons',
    'orders',
    'enrollments',
    'payouts'
  ] loop
    execute format('drop trigger if exists %I_protect_tenant_trg on public.%I', tbl, tbl);
    execute format(
      'create trigger %I_protect_tenant_trg before insert or update on public.%I for each row execute function public.protect_tenant_id()',
      tbl,
      tbl
    );
  end loop;
end $$;

-- 6) Ensure new users inherit tenant_id safely (defaults to Ufuq tenant)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_tenant_id uuid := '00000000-0000-0000-0000-000000000001'::uuid;
begin
  if (new.raw_user_meta_data ->> 'role') = 'teacher' then
    v_role := 'teacher';
  else
    v_role := 'student';
  end if;

  insert into public.profiles (id, full_name, email, phone, role, tenant_id)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    new.email,
    new.raw_user_meta_data ->> 'phone',
    v_role,
    v_tenant_id
  );

  if v_role = 'teacher' then
    insert into public.teacher_profiles (id, tenant_id) values (new.id, v_tenant_id);
  end if;

  return new;
end;
$$;

-- 7) RESTRICTIVE RLS policies enforcing hard tenant isolation across all operations
--    (read / insert / update / delete) layered on top of existing role policies.
alter table public.tenants enable row level security;

drop policy if exists "tenants_select_own" on public.tenants;
create policy "tenants_select_own"
  on public.tenants for select to anon, authenticated
  using (id = public.current_tenant_id());

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'profiles',
    'teacher_profiles',
    'categories',
    'courses',
    'sections',
    'lessons',
    'coupons',
    'orders',
    'enrollments',
    'payouts'
  ] loop
    execute format('drop policy if exists %I_tenant_isolation on public.%I', tbl, tbl);
    execute format(
      'create policy %I_tenant_isolation on public.%I as restrictive for all to authenticated using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id())',
      tbl,
      tbl
    );
  end loop;
end $$;

-- 8) Prevent cross-tenant ordering in create_order RPC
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
    nullif(trim(p_payment_reference), ''),
    nullif(trim(p_receipt_url), ''),
    nullif(upper(trim(p_coupon_code)), '')
  )
  returning * into v_order;

  return v_order;
end;
$$;

revoke all on function public.create_order(uuid, public.payment_method, text, text, text) from public;
grant execute on function public.create_order(uuid, public.payment_method, text, text, text) to authenticated;
grant select on public.tenants to anon, authenticated;

-- 9) Enforce tenant_id in SECURITY DEFINER helpers and RPCs
create or replace function public.is_enrolled(p_course uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.enrollments
    where course_id = p_course
      and student_id = auth.uid()
      and tenant_id = public.current_tenant_id()
  );
$$;

create or replace function public.owns_course(p_course uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.courses
    where id = p_course
      and teacher_id = auth.uid()
      and tenant_id = public.current_tenant_id()
  );
$$;

create or replace function public.admin_review_order(
  p_order_id uuid,
  p_decision public.order_status,
  p_reason   text default null
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Admins only';
  end if;
  if p_decision not in ('paid', 'rejected') then
    raise exception 'Decision must be paid or rejected';
  end if;

  update public.orders
     set status = p_decision,
         rejection_reason = case when p_decision = 'rejected' then nullif(trim(p_reason), '') else null end,
         reviewed_by = auth.uid(),
         reviewed_at = now()
   where id = p_order_id
     and status = 'pending'
     and tenant_id = public.current_tenant_id()
  returning * into v_order;

  if not found then
    raise exception 'Order not found or not pending';
  end if;
  return v_order;
end;
$$;

revoke all on function public.admin_review_order(uuid, public.order_status, text) from public;
grant execute on function public.admin_review_order(uuid, public.order_status, text) to authenticated;

create or replace function public.submit_course_for_review(p_course_id uuid)
returns public.courses
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course public.courses%rowtype;
  v_tenant uuid := public.current_tenant_id();
begin
  if not public.owns_course(p_course_id) then
    raise exception 'You do not own this course';
  end if;

  if not exists (
    select 1 from public.lessons
    where course_id = p_course_id and tenant_id = v_tenant
  ) then
    raise exception 'Course must have at least one lesson before submission';
  end if;

  update public.courses
     set status = 'pending_review', rejection_reason = null
   where id = p_course_id
     and tenant_id = v_tenant
     and status in ('draft', 'rejected')
  returning * into v_course;

  if not found then
    raise exception 'Course cannot be submitted from its current status';
  end if;
  return v_course;
end;
$$;

revoke all on function public.submit_course_for_review(uuid) from public;
grant execute on function public.submit_course_for_review(uuid) to authenticated;

create or replace function public.orders_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_price    numeric(10,2);
  v_rate     numeric(5,2);
  v_c_tenant uuid;
  v_coupon   public.coupons%rowtype;
  v_discount numeric(5,2) := 0;
begin
  select c.price, tp.commission_rate, c.tenant_id
    into v_price, v_rate, v_c_tenant
  from public.courses c
  join public.teacher_profiles tp on tp.id = c.teacher_id
  where c.id = new.course_id;

  if not found then
    raise exception 'Course not found';
  end if;

  if new.tenant_id is distinct from v_c_tenant then
    raise exception 'Cross-tenant order is forbidden';
  end if;

  if new.coupon_code is not null then
    select * into v_coupon
    from public.coupons
    where code = upper(new.coupon_code)
      and tenant_id = new.tenant_id
      and is_active
    for update;

    if not found then
      raise exception 'Invalid coupon code';
    end if;
    if v_coupon.course_id is not null and v_coupon.course_id <> new.course_id then
      raise exception 'Coupon is not valid for this course';
    end if;
    if v_coupon.expires_at is not null and v_coupon.expires_at < now() then
      raise exception 'Coupon has expired';
    end if;
    if v_coupon.max_uses is not null and v_coupon.used_count >= v_coupon.max_uses then
      raise exception 'Coupon usage limit reached';
    end if;

    v_discount := v_coupon.discount_percent;
    update public.coupons
       set used_count = used_count + 1
     where id = v_coupon.id;
    new.coupon_code := v_coupon.code;
  end if;

  new.amount          := round(v_price * (1 - v_discount / 100.0), 2);
  new.commission_rate := v_rate;
  new.platform_fee    := round(new.amount * v_rate / 100.0, 2);
  new.teacher_share   := new.amount - new.platform_fee;
  new.status          := 'pending';
  new.reviewed_by     := null;
  new.reviewed_at     := null;
  return new;
end;
$$;
