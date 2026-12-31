-- ============================================================
--  أُفُق · Ufuq — Patch: Audit Fixes (Empty Paid Courses & Eligibility)
--  Backward-compatible & idempotent — safe to run multiple times in
--  Supabase Dashboard > SQL Editor.
-- ============================================================

-- ------------------------------------------------------------
-- 1) Fix public.lesson_outline view!
--    Previously defined WITH (security_invoker = true), which caused
--    Postgres to enforce the strict `lessons` RLS policy for anon and
--    non-enrolled students, hiding ALL non-preview lessons and causing
--    paid courses to display "0 lessons" and empty sections.
--
--    Recreating it with default security definer semantics (invoker=false)
--    exposes ONLY safe public metadata (no video_url, content_url, or
--    text_content) for published courses, while keeping protected lesson
--    content strictly locked down by `lessons` RLS policies.
-- ------------------------------------------------------------
drop view if exists public.lesson_outline;

create view public.lesson_outline as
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

-- ------------------------------------------------------------
-- 2) Optional rejection_reason column on orders (backward-compatible)
-- ------------------------------------------------------------
alter table public.orders
  add column if not exists rejection_reason text;

-- ------------------------------------------------------------
-- 3) Guard public.create_order: prevent purchasing empty courses
--    while keeping existing valid enrollments/orders completely intact.
-- ------------------------------------------------------------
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
  v_uid          uuid := auth.uid();
  v_course       public.courses%rowtype;
  v_order        public.orders%rowtype;
  v_lesson_count int := 0;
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

  select count(*) into v_lesson_count
  from public.lessons
  where course_id = p_course_id;

  if v_lesson_count <= 0 then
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

-- ------------------------------------------------------------
-- 4) Guard public.submit_course_for_review: prevent submitting
--    empty courses (0 lessons) for publication review.
-- ------------------------------------------------------------
create or replace function public.submit_course_for_review(p_course_id uuid)
returns public.courses
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course       public.courses%rowtype;
  v_lesson_count int := 0;
begin
  if not public.owns_course(p_course_id) then
    raise exception 'You do not own this course';
  end if;

  select count(*) into v_lesson_count
  from public.lessons
  where course_id = p_course_id;

  if v_lesson_count <= 0 then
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
-- 5) Extend admin_review_order to optionally persist rejection_reason
--    (backward-compatible: p_reason defaults to null)
-- ------------------------------------------------------------
drop function if exists public.admin_review_order(uuid, public.order_status);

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
