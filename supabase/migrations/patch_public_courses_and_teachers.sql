-- ============================================================
--  أُفُق · Ufuq — Patch: Public Courses, Teachers Directory & Teacher Photo
--  Idempotent, non-destructive. Run in Supabase Dashboard > SQL Editor.
-- ============================================================

begin;

-- 1) Add teacher_avatar_url column to courses (teacher photo attached per course)
alter table public.courses
  add column if not exists teacher_avatar_url text;

-- 2) Only APPROVED teachers can create a course (as draft).
--    Unapproved or suspended teachers (is_approved = false) are blocked at RLS level.
--    guard_course_status() trigger still guarantees:
--      - INSERT forces status = 'draft', rejection_reason = null, published_at = null
--      - UPDATE allows teachers only draft/rejected -> pending_review
--      - Only admins can publish, reject, or archive courses.
drop policy if exists "courses_insert_teacher" on public.courses;
create policy "courses_insert_teacher"
  on public.courses for insert to authenticated
  with check (
    teacher_id = auth.uid()
    and public.current_role_name() = 'teacher'
    and exists (
      select 1 from public.teacher_profiles tp
      where tp.id = auth.uid()
        and tp.is_approved = true
        and tp.tenant_id = public.current_tenant_id()
    )
  );

-- 3) Safe public teachers directory RPC (exposes ONLY non-sensitive public fields:
--    id, full_name, avatar_url, subject, bio, experience_years, is_approved).
--    Only APPROVED teachers (is_approved = true) are returned.
--    NEVER exposes email, phone, or guardian_phone to anon/visitors.
--    Scoped to the caller's tenant via public.current_tenant_id().
create or replace function public.get_public_teachers_directory()
returns table (
  id uuid,
  full_name text,
  avatar_url text,
  subject text,
  bio text,
  experience_years int,
  is_approved boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.full_name,
    p.avatar_url,
    tp.subject,
    tp.bio,
    tp.experience_years,
    tp.is_approved
  from public.profiles p
  inner join public.teacher_profiles tp
    on tp.id = p.id
   and tp.tenant_id = p.tenant_id
  where p.role = 'teacher'
    and tp.is_approved = true
    and p.tenant_id = public.current_tenant_id()
  order by p.created_at asc;
$$;

revoke all on function public.get_public_teachers_directory() from public;
grant execute on function public.get_public_teachers_directory() to anon, authenticated;

commit;
