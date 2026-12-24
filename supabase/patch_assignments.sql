-- ============================================================
--  أُفُق — Patch: تعديل الكورس بعد النشر + نظام الواجبات (التاسكات)
--
--  شغّل الملف كله مرة واحدة من: Supabase Dashboard > SQL Editor
--  آمن لو شغلته أكتر من مرة — لازم schema.sql متشغّل قبله.
--
--  اللي بيعمله:
--   1) يسمح للمدرس يعدّل كورسه (بياناته/أقسامه/دروسه) حتى بعد النشر،
--      من غير ما يقدر يغيّر حالة النشر/الرفض/الأرشفة بنفسه.
--   2) جدول assignments: الواجبات اللي المدرس بيضيفها للكورس.
--   3) جدول assignment_submissions: تسليم الطالب (نص و/أو ملف) + تصحيح المدرس (درجة + تقييم).
--   4) RPC submit_assignment: تسليم/تعديل التسليم قبل تصحيح المدرس.
--   5) Storage bucket خاص assignment-files لتسليمات الطلبة (PDF / صور).
-- ============================================================

-- ------------------------------------------------------------
-- 1) السماح بتعديل الكورس بعد النشر (مع الحفاظ على حماية حالة النشر)
-- ------------------------------------------------------------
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
      -- تعديل بيانات/محتوى الكورس المنشور مسموح طالما الحالة مش بتتغير.
      -- تغيير الحالة نفسه مسموح بس بين المسودة/المرفوض والمراجعة.
      if new.status is distinct from old.status then
        if not (
          old.status in ('draft', 'rejected')
          and new.status in ('draft', 'pending_review')
        ) then
          raise exception 'Only admins can publish, reject or archive a course';
        end if;
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- ------------------------------------------------------------
-- 2) جدول الواجبات (التاسكات)
-- ------------------------------------------------------------
create table if not exists public.assignments (
  id             uuid primary key default gen_random_uuid(),
  course_id      uuid not null references public.courses(id) on delete cascade,
  title          text not null check (char_length(title) between 1 and 200),
  description    text,
  attachment_url text,
  due_at         timestamptz,
  max_grade      numeric(6,2) not null default 100 check (max_grade > 0 and max_grade <= 1000),
  is_published   boolean not null default true,
  position       int not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists assignments_course_idx
  on public.assignments(course_id, position, created_at);

drop trigger if exists assignments_set_updated_at on public.assignments;
create trigger assignments_set_updated_at
  before update on public.assignments
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 3) جدول تسليمات الطلبة + تصحيح المدرس
-- ------------------------------------------------------------
create table if not exists public.assignment_submissions (
  id            uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id    uuid not null references public.profiles(id) on delete cascade,
  answer_text   text check (answer_text is null or char_length(answer_text) <= 5000),
  file_url      text,
  submitted_at  timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  grade         numeric(6,2) check (grade is null or grade >= 0),
  feedback      text check (feedback is null or char_length(feedback) <= 2000),
  reviewed_at   timestamptz,
  reviewed_by   uuid references public.profiles(id) on delete set null,
  unique (assignment_id, student_id)
);

create index if not exists assignment_submissions_assignment_idx
  on public.assignment_submissions(assignment_id);
create index if not exists assignment_submissions_student_idx
  on public.assignment_submissions(student_id);

drop trigger if exists assignment_submissions_set_updated_at on public.assignment_submissions;
create trigger assignment_submissions_set_updated_at
  before update on public.assignment_submissions
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 4) دالة مساعدة: هل المستخدم الحالي صاحب كورس الواجب؟
-- ------------------------------------------------------------
create or replace function public.owns_assignment(p_assignment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.assignments a
    where a.id = p_assignment_id
      and public.owns_course(a.course_id)
  );
$$;

revoke all on function public.owns_assignment(uuid) from public;
grant execute on function public.owns_assignment(uuid) to authenticated;

-- ------------------------------------------------------------
-- 5) RLS + صلاحيات: assignments
-- ------------------------------------------------------------
alter table public.assignments enable row level security;

drop policy if exists "assignments_select_allowed" on public.assignments;
create policy "assignments_select_allowed"
  on public.assignments for select to authenticated
  using (
    public.is_admin()
    or public.owns_course(course_id)
    or (is_published and public.is_enrolled(course_id))
  );

drop policy if exists "assignments_admin_all" on public.assignments;
create policy "assignments_admin_all"
  on public.assignments for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "assignments_owner_insert" on public.assignments;
create policy "assignments_owner_insert"
  on public.assignments for insert to authenticated
  with check (public.owns_course(course_id));

drop policy if exists "assignments_owner_update" on public.assignments;
create policy "assignments_owner_update"
  on public.assignments for update to authenticated
  using (public.owns_course(course_id))
  with check (public.owns_course(course_id));

drop policy if exists "assignments_owner_delete" on public.assignments;
create policy "assignments_owner_delete"
  on public.assignments for delete to authenticated
  using (public.owns_course(course_id));

revoke all on public.assignments from anon;
grant select, insert, update, delete on public.assignments to authenticated;
grant select on public.assignments to service_role;

-- ------------------------------------------------------------
-- 6) RLS + صلاحيات: assignment_submissions
--    الطالب: يشوف تسليمه هو بس (التسليم بيتم عن طريق RPC submit_assignment)
--    المدرس صاحب الكورس/الأدمن: يشوف كل التسليمات ويصححها
-- ------------------------------------------------------------
alter table public.assignment_submissions enable row level security;

drop policy if exists "assignment_submissions_select_allowed" on public.assignment_submissions;
create policy "assignment_submissions_select_allowed"
  on public.assignment_submissions for select to authenticated
  using (
    student_id = auth.uid()
    or public.is_admin()
    or public.owns_assignment(assignment_id)
  );

drop policy if exists "assignment_submissions_grade_owner" on public.assignment_submissions;
create policy "assignment_submissions_grade_owner"
  on public.assignment_submissions for update to authenticated
  using (public.is_admin() or public.owns_assignment(assignment_id))
  with check (public.is_admin() or public.owns_assignment(assignment_id));

drop policy if exists "assignment_submissions_delete_allowed" on public.assignment_submissions;
create policy "assignment_submissions_delete_allowed"
  on public.assignment_submissions for delete to authenticated
  using (public.is_admin() or public.owns_assignment(assignment_id));

revoke all on public.assignment_submissions from anon;
grant select, update, delete on public.assignment_submissions to authenticated;
grant select on public.assignment_submissions to service_role;

-- ------------------------------------------------------------
-- 7) RPC: submit_assignment — تسليم الواجب (نص و/أو ملف)
--    - الطالب لازم يكون مشترك في الكورس والواجب منشور.
--    - أول تسليم بيعمل صف جديد، والتسليم التاني بيعدّل عليه
--      بشرط إن المدرس لسه مصححش (reviewed_at is null).
--    - بيرجع jsonb: { ok: true, submission_id }
-- ------------------------------------------------------------
create or replace function public.submit_assignment(
  p_assignment_id uuid,
  p_answer_text text default null,
  p_file_url text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid      uuid := auth.uid();
  v_a        public.assignments%rowtype;
  v_existing public.assignment_submissions%rowtype;
  v_text     text := nullif(btrim(coalesce(p_answer_text, '')), '');
  v_file     text := nullif(btrim(coalesce(p_file_url, '')), '');
  v_id       uuid;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_a from public.assignments where id = p_assignment_id;
  if not found then
    raise exception 'Assignment not found';
  end if;
  if not v_a.is_published then
    raise exception 'Assignment not published';
  end if;
  if not public.is_enrolled(v_a.course_id) then
    raise exception 'Not enrolled';
  end if;

  if v_text is not null and char_length(v_text) > 5000 then
    raise exception 'Answer too long';
  end if;

  select * into v_existing
  from public.assignment_submissions
  where assignment_id = p_assignment_id and student_id = v_uid
  for update;

  if found then
    if v_existing.reviewed_at is not null then
      raise exception 'Already reviewed';
    end if;

    v_text := coalesce(v_text, v_existing.answer_text);
    v_file := coalesce(v_file, v_existing.file_url);
    if v_text is null and v_file is null then
      raise exception 'Empty submission';
    end if;

    update public.assignment_submissions
       set answer_text = v_text,
           file_url    = v_file,
           submitted_at = now(),
           updated_at   = now()
     where id = v_existing.id
    returning id into v_id;
  else
    if v_text is null and v_file is null then
      raise exception 'Empty submission';
    end if;

    insert into public.assignment_submissions (assignment_id, student_id, answer_text, file_url)
    values (p_assignment_id, v_uid, v_text, v_file)
    returning id into v_id;
  end if;

  return jsonb_build_object('ok', true, 'submission_id', v_id);
exception
  when unique_violation then
    raise exception 'Already submitted';
end;
$$;

revoke all on function public.submit_assignment(uuid, text, text) from public, anon;
grant execute on function public.submit_assignment(uuid, text, text) to authenticated;

-- ------------------------------------------------------------
-- 8) Storage: bucket خاص لتسليمات الواجبات (PDF / صور)
--    المسار: <assignment_id>/<student_id>/<timestamp>.<ext>
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('assignment-files', 'assignment-files', false)
on conflict (id) do nothing;

drop policy if exists "assignment_files_insert_student" on storage.objects;
create policy "assignment_files_insert_student"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'assignment-files'
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1 from public.assignments a
      where a.id::text = (storage.foldername(name))[1]
        and a.is_published
        and (
          public.is_enrolled(a.course_id)
          or public.owns_course(a.course_id)
          or public.is_admin()
        )
    )
  );

drop policy if exists "assignment_files_select" on storage.objects;
create policy "assignment_files_select"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'assignment-files'
    and (
      (storage.foldername(name))[2] = auth.uid()::text
      or public.is_admin()
      or exists (
        select 1 from public.assignments a
        where a.id::text = (storage.foldername(name))[1]
          and public.owns_course(a.course_id)
      )
    )
  );

drop policy if exists "assignment_files_delete_admin" on storage.objects;
create policy "assignment_files_delete_admin"
  on storage.objects for delete to authenticated
  using (bucket_id = 'assignment-files' and public.is_admin());
