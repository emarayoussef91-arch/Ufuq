-- ============================================================
--  أفق · Ufuq — Supabase / PostgreSQL Schema (MVP)
--  شغّل الملف كله مرة واحدة من: Supabase Dashboard > SQL Editor
-- ============================================================

-- ------------------------------------------------------------
-- 0) Extensions
-- ------------------------------------------------------------
create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- 1) Enum types
-- ------------------------------------------------------------
create type public.user_role as enum ('student', 'teacher', 'admin');
create type public.course_status as enum ('draft', 'pending_review', 'published', 'rejected', 'archived');
create type public.lesson_type as enum ('video', 'pdf', 'text');
create type public.order_status as enum ('pending', 'paid', 'rejected', 'refunded');
create type public.payment_method as enum ('vodafone_cash', 'instapay', 'bank_transfer', 'paymob', 'manual');
create type public.payout_status as enum ('pending', 'paid');

-- ------------------------------------------------------------
-- 2) Shared helper: auto update updated_at
-- ------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ------------------------------------------------------------
-- 3) profiles  (1-1 with auth.users)
-- ------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null,
  email       text,
  phone       text,
  role        public.user_role not null default 'student',
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 4) teacher_profiles  (extra data for teachers)
--    commission_rate = نسبة المنصة من كل عملية بيع (٪)
-- ------------------------------------------------------------
create table public.teacher_profiles (
  id               uuid primary key references public.profiles(id) on delete cascade,
  bio              text,
  subject          text,
  experience_years int check (experience_years >= 0),
  commission_rate  numeric(5,2) not null default 20.00
                   check (commission_rate between 0 and 100),
  payout_method    text,
  payout_details   text,
  is_approved      boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create trigger teacher_profiles_set_updated_at
  before update on public.teacher_profiles
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 5) categories
-- ------------------------------------------------------------
create table public.categories (
  id          bigint generated always as identity primary key,
  name        text not null unique,
  slug        text not null unique,
  icon        text,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 6) courses
-- ------------------------------------------------------------
create table public.courses (
  id               uuid primary key default gen_random_uuid(),
  teacher_id       uuid not null references public.profiles(id) on delete cascade,
  category_id      bigint references public.categories(id) on delete set null,
  title            text not null,
  slug             text not null unique,
  description      text,
  thumbnail_url    text,
  price            numeric(10,2) not null default 0 check (price >= 0),
  status           public.course_status not null default 'draft',
  rejection_reason text,
  commission_rate  numeric(5,2),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  published_at     timestamptz
);

create index courses_teacher_idx on public.courses(teacher_id);
create index courses_category_idx on public.courses(category_id);
create index courses_status_idx on public.courses(status);

create trigger courses_set_updated_at
  before update on public.courses
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 7) sections
-- ------------------------------------------------------------
create table public.sections (
  id          uuid primary key default gen_random_uuid(),
  course_id   uuid not null references public.courses(id) on delete cascade,
  title       text not null,
  position    int not null default 0,
  created_at  timestamptz not null default now(),
  unique (id, course_id)          -- needed for the composite FK in lessons
);

create index sections_course_idx on public.sections(course_id);

-- ------------------------------------------------------------
-- 8) lessons
--    video_url / content_url / text_content must stay hidden until
--    the student is enrolled (or lesson is a free preview).
-- ------------------------------------------------------------
create table public.lessons (
  id                uuid primary key default gen_random_uuid(),
  section_id        uuid not null,
  course_id         uuid not null,
  title             text not null,
  type              public.lesson_type not null default 'video',
  video_url         text,
  content_url       text,
  text_content      text,
  duration_seconds  int check (duration_seconds >= 0),
  is_free_preview   boolean not null default false,
  position          int not null default 0,
  created_at        timestamptz not null default now(),
  foreign key (section_id, course_id)
    references public.sections(id, course_id) on delete cascade
);

create index lessons_course_idx on public.lessons(course_id);
create index lessons_section_idx on public.lessons(section_id);

-- ------------------------------------------------------------
-- 9) coupons
-- ------------------------------------------------------------
create table public.coupons (
  id                bigint generated always as identity primary key,
  code              text not null unique check (code = upper(code)),
  course_id         uuid references public.courses(id) on delete cascade, -- null = all courses
  discount_percent  numeric(5,2) not null check (discount_percent between 0 and 100),
  max_uses          int check (max_uses is null or max_uses > 0),
  used_count        int not null default 0,
  expires_at        timestamptz,
  is_active         boolean not null default true,
  created_by        uuid references public.profiles(id) on delete set null,
  created_at        timestamptz not null default now()
);

create index coupons_course_idx on public.coupons(course_id);

-- ------------------------------------------------------------
-- 10) orders
--     amount          = المبلغ النهائي اللي الطالب بيدفعه
--     commission_rate = نسبة المنصة وقت الشراء (snapshot)
--     platform_fee    = حصة المنصة
--     teacher_share   = نصيب المدرس
-- ------------------------------------------------------------
create table public.orders (
  id                uuid primary key default gen_random_uuid(),
  student_id        uuid not null references public.profiles(id) on delete restrict,
  course_id         uuid not null references public.courses(id) on delete restrict,
  coupon_code       text references public.coupons(code) on delete set null,
  amount            numeric(10,2) not null default 0 check (amount >= 0),
  commission_rate   numeric(5,2) not null default 20.00,
  platform_fee      numeric(10,2) not null default 0,
  teacher_share     numeric(10,2) not null default 0,
  status            public.order_status not null default 'pending',
  payment_method    public.payment_method not null default 'vodafone_cash',
  payment_reference text,          -- رقم محفظة / رقم عملية إنستاباي ...
  receipt_url       text,          -- صورة الإيصال في Storage
  notes             text,
  rejection_reason  text,
  reviewed_by       uuid references public.profiles(id) on delete set null,
  reviewed_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index orders_student_idx on public.orders(student_id);
create index orders_course_idx on public.orders(course_id);
create index orders_status_idx on public.orders(status);

-- only one active (pending/paid) order per student per course
create unique index orders_one_active_per_course
  on public.orders(student_id, course_id)
  where status in ('pending', 'paid');

create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 11) enrollments  (student owns the course after order is paid)
-- ------------------------------------------------------------
create table public.enrollments (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles(id) on delete cascade,
  course_id   uuid not null references public.courses(id) on delete cascade,
  order_id    uuid references public.orders(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (student_id, course_id)
);

create index enrollments_course_idx on public.enrollments(course_id);

-- ------------------------------------------------------------
-- 12) payouts  (what the admin transfers to each teacher)
-- ------------------------------------------------------------
create table public.payouts (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.profiles(id) on delete restrict,
  amount      numeric(10,2) not null check (amount > 0),
  method      text,
  reference   text,
  note        text,
  status      public.payout_status not null default 'paid',
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  paid_at     timestamptz default now()
);

create index payouts_teacher_idx on public.payouts(teacher_id);

-- ------------------------------------------------------------
-- 13) Auth trigger: create profile on signup
--     role comes from raw_user_meta_data: only 'teacher' or 'student'
--     (admin can only be set manually from SQL editor)
-- ------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
begin
  if (new.raw_user_meta_data ->> 'role') = 'teacher' then
    v_role := 'teacher';
  else
    v_role := 'student';
  end if;

  insert into public.profiles (id, full_name, email, phone, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    new.email,
    new.raw_user_meta_data ->> 'phone',
    v_role
  );

  if v_role = 'teacher' then
    insert into public.teacher_profiles (id) values (new.id);
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------
-- 14) Business triggers
-- ------------------------------------------------------------

-- 14.1 Snapshot commission + compute amount/fees when an order is created
create or replace function public.orders_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_price    numeric(10,2);
  v_rate     numeric(5,2);
  v_coupon   public.coupons%rowtype;
  v_discount numeric(5,2) := 0;
begin
  select c.price, tp.commission_rate
    into v_price, v_rate
  from public.courses c
  join public.teacher_profiles tp on tp.id = c.teacher_id
  where c.id = new.course_id;

  if not found then
    raise exception 'Course not found';
  end if;

  if new.coupon_code is not null then
    select * into v_coupon
    from public.coupons
    where code = upper(new.coupon_code) and is_active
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

create trigger orders_before_insert_trg
  before insert on public.orders
  for each row execute function public.orders_before_insert();

-- 14.2 When admin confirms payment -> enroll the student automatically
create or replace function public.orders_after_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'paid' and old.status <> 'paid' then
    insert into public.enrollments (student_id, course_id, order_id)
    values (new.student_id, new.course_id, new.id)
    on conflict (student_id, course_id) do nothing;
  end if;
  return new;
end;
$$;

create trigger orders_after_update_trg
  after update on public.orders
  for each row execute function public.orders_after_update();

-- 14.3 Protect sensitive columns from non-admins
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role <> old.role and auth.uid() is not null and not public.is_admin() then
    raise exception 'Only admins can change roles';
  end if;
  return new;
end;
$$;

create trigger profiles_protect_role
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

create or replace function public.protect_teacher_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.is_approved <> old.is_approved then
      raise exception 'Only admins can approve teachers';
    end if;
    if new.commission_rate <> old.commission_rate then
      raise exception 'Only admins can change the commission rate';
    end if;
  end if;
  return new;
end;
$$;

create trigger teacher_profiles_protect_fields
  before update on public.teacher_profiles
  for each row execute function public.protect_teacher_fields();

create or replace function public.guard_course_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.status := 'draft';
      new.rejection_reason := null;
      new.published_at := null;
    elsif tg_op = 'UPDATE' then
      if new.status not in ('draft', 'pending_review') then
        raise exception 'Only admins can publish, reject or archive a course';
      end if;
    end if;
  end if;
  return new;
end;
$$;

create trigger courses_guard_status
  before insert or update on public.courses
  for each row execute function public.guard_course_status();

-- ------------------------------------------------------------
-- 15) RLS helper functions  (security definer -> no RLS recursion)
-- ------------------------------------------------------------
create or replace function public.current_role_name()
returns public.user_role
language sql stable security definer set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_enrolled(p_course uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.enrollments
    where course_id = p_course and student_id = auth.uid()
  );
$$;

create or replace function public.owns_course(p_course uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.courses
    where id = p_course and teacher_id = auth.uid()
  );
$$;

-- ------------------------------------------------------------
-- 16) RPCs used by the app
-- ------------------------------------------------------------

-- 16.1 Student creates an order (price & fees computed on the server)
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
  v_course public.courses%rowtype;
  v_order  public.orders%rowtype;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;
  if public.current_role_name() is distinct from 'student' then
    raise exception 'Only students can buy courses';
  end if;

  select * into v_course from public.courses where id = p_course_id;
  if not found or v_course.status <> 'published' then
    raise exception 'Course is not available';
  end if;

  if not exists (select 1 from public.lessons where course_id = p_course_id) then
    raise exception 'Course has no lessons yet';
  end if;

  if exists (select 1 from public.enrollments where student_id = v_uid and course_id = p_course_id) then
    raise exception 'You already own this course';
  end if;

  if exists (
    select 1 from public.orders
    where student_id = v_uid and course_id = p_course_id and status in ('pending', 'paid')
  ) then
    raise exception 'You already have an order for this course';
  end if;

  insert into public.orders (student_id, course_id, payment_method, payment_reference, receipt_url, coupon_code)
  values (
    v_uid,
    p_course_id,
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

-- 16.2 Admin confirms or rejects a pending order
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
   where id = p_order_id and status = 'pending'
  returning * into v_order;

  if not found then
    raise exception 'Order not found or not pending';
  end if;
  return v_order;
end;
$$;

revoke all on function public.admin_review_order(uuid, public.order_status, text) from public;
grant execute on function public.admin_review_order(uuid, public.order_status, text) to authenticated;

-- 16.3 Teacher submits a course for review
create or replace function public.submit_course_for_review(p_course_id uuid)
returns public.courses
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course public.courses%rowtype;
begin
  if not public.owns_course(p_course_id) then
    raise exception 'You do not own this course';
  end if;

  if not exists (select 1 from public.lessons where course_id = p_course_id) then
    raise exception 'Course must have at least one lesson before submission';
  end if;

  update public.courses
     set status = 'pending_review', rejection_reason = null
   where id = p_course_id and status in ('draft', 'rejected')
  returning * into v_course;

  if not found then
    raise exception 'Course cannot be submitted from its current status';
  end if;
  return v_course;
end;
$$;

revoke all on function public.submit_course_for_review(uuid) from public;
grant execute on function public.submit_course_for_review(uuid) to authenticated;

-- ------------------------------------------------------------
-- 17) Views
-- ------------------------------------------------------------

-- 17.1 Lesson outline: safe metadata only (NO video/pdf URLs) for visitors
-- Uses default security definer semantics (NOT security_invoker) so visitors
-- can see safe lesson titles/durations on published courses while protected
-- content stays locked down by lessons RLS policies.
create or replace view public.lesson_outline as
select
  l.id,
  l.course_id,
  l.section_id,
  l.title,
  l.type,
  l.duration_seconds,
  l.is_free_preview,
  l.position
from public.lessons l
join public.courses c on c.id = l.course_id
where c.status = 'published'
   or public.owns_course(l.course_id)
   or public.is_admin();

grant select on public.lesson_outline to anon, authenticated;

-- 17.2 Teacher earnings & balance
create or replace view public.teacher_earnings
with (security_invoker = true) as
select
  tp.id as teacher_id,
  coalesce(sum(o.teacher_share) filter (where o.status = 'paid'), 0)::numeric(12,2) as total_earned,
  count(o.id) filter (where o.status = 'paid') as paid_orders,
  coalesce((
    select sum(p.amount) from public.payouts p
    where p.teacher_id = tp.id and p.status = 'paid'
  ), 0)::numeric(12,2) as total_paid_out,
  (
    coalesce(sum(o.teacher_share) filter (where o.status = 'paid'), 0)
    - coalesce((
        select sum(p.amount) from public.payouts p
        where p.teacher_id = tp.id and p.status = 'paid'
      ), 0)
  )::numeric(12,2) as balance
from public.teacher_profiles tp
left join public.courses c on c.teacher_id = tp.id
left join public.orders o on o.course_id = c.id
group by tp.id;

grant select on public.teacher_earnings to authenticated;

-- ------------------------------------------------------------
-- 18) Row Level Security
-- ------------------------------------------------------------
alter table public.profiles         enable row level security;
alter table public.teacher_profiles enable row level security;
alter table public.categories       enable row level security;
alter table public.courses          enable row level security;
alter table public.sections         enable row level security;
alter table public.lessons          enable row level security;
alter table public.coupons          enable row level security;
alter table public.orders           enable row level security;
alter table public.enrollments      enable row level security;
alter table public.payouts          enable row level security;

-- ---------- profiles ----------
create policy "profiles_select_own_or_admin"
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());

-- visitors can see the teacher's name/avatar on published course pages
create policy "profiles_select_published_teachers"
  on public.profiles for select to anon, authenticated
  using (exists (
    select 1 from public.courses c
    where c.teacher_id = profiles.id and c.status = 'published'
  ));

-- a teacher can see students enrolled in their courses
create policy "profiles_select_students_of_my_courses"
  on public.profiles for select to authenticated
  using (exists (
    select 1 from public.enrollments e
    join public.courses c on c.id = e.course_id
    where e.student_id = profiles.id and c.teacher_id = auth.uid()
  ));

create policy "profiles_update_own"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "profiles_update_admin"
  on public.profiles for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- teacher_profiles ----------
create policy "teacher_profiles_select_all"
  on public.teacher_profiles for select to anon, authenticated
  using (true);

create policy "teacher_profiles_insert_own"
  on public.teacher_profiles for insert to authenticated
  with check (id = auth.uid() and public.current_role_name() = 'teacher');

create policy "teacher_profiles_update_own"
  on public.teacher_profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "teacher_profiles_admin_all"
  on public.teacher_profiles for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- categories ----------
create policy "categories_select_all"
  on public.categories for select to anon, authenticated
  using (true);

create policy "categories_admin_all"
  on public.categories for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- courses ----------
create policy "courses_select_published"
  on public.courses for select to anon, authenticated
  using (status = 'published');

create policy "courses_select_own_teacher"
  on public.courses for select to authenticated
  using (teacher_id = auth.uid());

create policy "courses_insert_teacher"
  on public.courses for insert to authenticated
  with check (
    teacher_id = auth.uid()
    and exists (
      select 1 from public.teacher_profiles tp
      where tp.id = auth.uid() and tp.is_approved
    )
  );

create policy "courses_update_own_teacher"
  on public.courses for update to authenticated
  using (teacher_id = auth.uid())
  with check (teacher_id = auth.uid());

create policy "courses_delete_own_teacher"
  on public.courses for delete to authenticated
  using (teacher_id = auth.uid() and status in ('draft', 'rejected'));

create policy "courses_admin_all"
  on public.courses for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- sections ----------
create policy "sections_select_visible"
  on public.sections for select to anon, authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.courses c
      where c.id = sections.course_id
        and (c.status = 'published' or c.teacher_id = auth.uid())
    )
  );

create policy "sections_manage_teacher_admin"
  on public.sections for all to authenticated
  using (public.is_admin() or public.owns_course(course_id))
  with check (public.is_admin() or public.owns_course(course_id));

-- ---------- lessons ----------
create policy "lessons_select_allowed"
  on public.lessons for select to anon, authenticated
  using (
    public.is_admin()
    or public.owns_course(course_id)
    or (
      public.is_enrolled(course_id)
      and exists (select 1 from public.courses c where c.id = lessons.course_id and c.status = 'published')
    )
    or (
      is_free_preview
      and exists (select 1 from public.courses c where c.id = lessons.course_id and c.status = 'published')
    )
  );

create policy "lessons_manage_teacher_admin"
  on public.lessons for all to authenticated
  using (public.is_admin() or public.owns_course(course_id))
  with check (public.is_admin() or public.owns_course(course_id));

-- ---------- coupons ----------
create policy "coupons_admin_all"
  on public.coupons for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- orders ----------
create policy "orders_select_student"
  on public.orders for select to authenticated
  using (student_id = auth.uid());

create policy "orders_select_teacher"
  on public.orders for select to authenticated
  using (exists (
    select 1 from public.courses c
    where c.id = orders.course_id and c.teacher_id = auth.uid()
  ));

create policy "orders_admin_all"
  on public.orders for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- enrollments ----------
create policy "enrollments_select_student"
  on public.enrollments for select to authenticated
  using (student_id = auth.uid());

create policy "enrollments_select_teacher"
  on public.enrollments for select to authenticated
  using (exists (
    select 1 from public.courses c
    where c.id = enrollments.course_id and c.teacher_id = auth.uid()
  ));

create policy "enrollments_admin_all"
  on public.enrollments for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- payouts ----------
create policy "payouts_select_teacher"
  on public.payouts for select to authenticated
  using (teacher_id = auth.uid());

create policy "payouts_admin_all"
  on public.payouts for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ------------------------------------------------------------
-- 19) Seed data: categories
-- ------------------------------------------------------------
insert into public.categories (name, slug, icon, sort_order) values
  ('رياضيات',        'math',        'calculator', 1),
  ('فيزياء',         'physics',     'atom',       2),
  ('كيمياء',         'chemistry',   'flask',      3),
  ('أحياء',          'biology',     'dna',        4),
  ('العلوم',         'science',     'microscope', 5),
  ('لغة عربية',      'arabic',      'book',       6),
  ('لغة إنجليزية',   'english',     'language',   7),
  ('لغة فرنسية',     'french',      'language',   8),
  ('تاريخ',          'history',     'landmark',   9),
  ('جغرافيا',        'geography',   'globe',      10),
  ('فلسفة ومنطق',    'philosophy',  'brain',      11),
  ('برمجة',          'programming', 'code',       12)
on conflict (slug) do nothing;

-- ------------------------------------------------------------
-- 18.5) Grants for anon / authenticated
--       (RLS controls the rows; these make the tables reachable)
-- ------------------------------------------------------------
grant usage on schema public to anon, authenticated;

grant select on
  public.categories,
  public.courses,
  public.sections,
  public.lessons,
  public.teacher_profiles,
  public.profiles
to anon;

grant select, insert, update, delete on
  public.profiles,
  public.teacher_profiles,
  public.categories,
  public.courses,
  public.sections,
  public.lessons,
  public.coupons,
  public.orders,
  public.enrollments,
  public.payouts
to authenticated;

grant usage, select on all sequences in schema public to authenticated;

grant execute on function public.current_role_name() to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_enrolled(uuid) to anon, authenticated;
grant execute on function public.owns_course(uuid) to anon, authenticated;

-- ============================================================
--  ملاحظات مهمة
--  - بعد ما تسجّل حسابك من الموقع، خليه Admin من الـ SQL Editor:
--      update public.profiles set role = 'admin' where email = 'you@example.com';
--  - إنشاء Storage buckets (receipts, thumbnails, course-files) من
--    Dashboard > Storage، وسياساتها في docs/DATABASE_SCHEMA.md
-- ============================================================
