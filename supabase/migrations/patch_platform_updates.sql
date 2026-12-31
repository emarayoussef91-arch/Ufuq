-- ============================================================
--  أُفُق — Patch: تتبع تقدم الطالب + رقم ولي الأمر + أكواد تفعيل واتساب
--
--  شغّل الملف كله مرة واحدة من: Supabase Dashboard > SQL Editor
--  آمن لو شغلته أكتر من مرة — لازم يكون schema.sql و patch_quiz_review.sql متشغّلين قبله.
-- ============================================================

-- ------------------------------------------------------------
-- 1) رقم ولي الأمر في البروفايل + تحديث دالة إنشاء البروفايل عند التسجيل
-- ------------------------------------------------------------
alter table public.profiles add column if not exists guardian_phone text;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_email text;
  v_phone text;
begin
  if (new.raw_user_meta_data ->> 'role') = 'teacher' then
    v_role := 'teacher';
  else
    v_role := 'student';
  end if;

  -- الإيميل الظاهر في البروفايل: من الميتاداتا، أو إيميل Supabase لو مش إيميل داخلي للتليفون
  v_email := nullif(new.raw_user_meta_data ->> 'contact_email', '');
  if v_email is null and new.email is not null and new.email not like '%@phone.ufuq.app' then
    v_email := new.email;
  end if;

  v_phone := coalesce(nullif(new.raw_user_meta_data ->> 'phone', ''), new.phone);

  insert into public.profiles (id, full_name, email, phone, guardian_phone, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(coalesce(v_email, v_phone, 'مستخدم'), '@', 1)),
    v_email,
    v_phone,
    nullif(new.raw_user_meta_data ->> 'guardian_phone', ''),
    v_role
  );

  if v_role = 'teacher' then
    insert into public.teacher_profiles (id) values (new.id) on conflict (id) do nothing;
  end if;

  return new;
end;
$$;

-- ------------------------------------------------------------
-- 2) تتبع تقدم الطالب في الدروس (أي درس فتحه / خلصه)
-- ------------------------------------------------------------
create table if not exists public.lesson_progress (
  id             uuid primary key default gen_random_uuid(),
  student_id     uuid not null references public.profiles(id) on delete cascade,
  course_id      uuid not null references public.courses(id) on delete cascade,
  lesson_id      uuid not null references public.lessons(id) on delete cascade,
  last_viewed_at timestamptz not null default now(),
  completed_at   timestamptz,
  created_at     timestamptz not null default now(),
  unique (student_id, lesson_id)
);

create index if not exists lesson_progress_course_idx on public.lesson_progress(course_id);
create index if not exists lesson_progress_student_idx on public.lesson_progress(student_id);

alter table public.lesson_progress enable row level security;

drop policy if exists "lesson_progress_select" on public.lesson_progress;
create policy "lesson_progress_select"
  on public.lesson_progress for select to authenticated
  using (
    student_id = auth.uid()
    or public.is_admin()
    or public.owns_course(course_id)
  );

drop policy if exists "lesson_progress_insert_student" on public.lesson_progress;
create policy "lesson_progress_insert_student"
  on public.lesson_progress for insert to authenticated
  with check (
    student_id = auth.uid()
    and public.is_enrolled(course_id)
  );

drop policy if exists "lesson_progress_update_student" on public.lesson_progress;
create policy "lesson_progress_update_student"
  on public.lesson_progress for update to authenticated
  using (student_id = auth.uid())
  with check (
    student_id = auth.uid()
    and public.is_enrolled(course_id)
  );

drop policy if exists "lesson_progress_admin_all" on public.lesson_progress;
create policy "lesson_progress_admin_all"
  on public.lesson_progress for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select, insert, update, delete on public.lesson_progress to authenticated;
grant select on public.lesson_progress to service_role;

-- ------------------------------------------------------------
-- 3) RPC: نتائج الطالب في امتحانات كورس معيّن (للطالب نفسه فقط)
--    - not_attempted: لسه محلوش
--    - pending_review: سلّم ومستني مراجعة المدرس (الدرجة مخفية)
--    - released: المدرس اعتمد النتيجة (الدرجة ظاهرة)
-- ------------------------------------------------------------
create or replace function public.get_my_course_results(p_course_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  if not (public.is_enrolled(p_course_id) or public.owns_course(p_course_id) or public.is_admin()) then
    raise exception 'Not allowed';
  end if;

  select coalesce(
    jsonb_agg(row_data order by position, created_at),
    '[]'::jsonb
  )
  into v_result
  from (
    select
      jsonb_build_object(
        'quiz_id', q.id,
        'title', q.title,
        'pass_percent', q.pass_percent,
        'questions_count', (select count(*) from public.quiz_questions qq where qq.quiz_id = q.id),
        'status', case
          when a.id is null then 'not_attempted'
          when not a.results_released then 'pending_review'
          else 'released'
        end,
        'score', case when a.results_released then a.score else null end,
        'max_score', case when a.results_released then a.max_score else null end,
        'percent', case when a.results_released then a.percent else null end,
        'passed', case when a.results_released then a.passed else null end,
        'submitted_at', a.created_at,
        'released_at', case when a.results_released then a.released_at else null end
      ) as row_data,
      q.position as position,
      q.created_at as created_at
    from public.quizzes q
    left join public.quiz_attempts a
      on a.quiz_id = q.id and a.student_id = v_uid
    where q.course_id = p_course_id and q.is_published = true
  ) t;

  return v_result;
end;
$$;

revoke all on function public.get_my_course_results(uuid) from public;
grant execute on function public.get_my_course_results(uuid) to authenticated;

-- ------------------------------------------------------------
-- 4) أكواد التفعيل المخصصة (للتسجيل بالتليفون أو إرسال الكود على واتساب)
--    الجدول ده خاص بالسيرفر فقط (service_role) — مفيش وصول مباشر من المتصفح
-- ------------------------------------------------------------
create table if not exists public.verification_codes (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  target      text not null,              -- الإيميل أو رقم الموبايل المحلي (01xxxxxxxxx)
  channel     text not null default 'whatsapp' check (channel in ('email', 'whatsapp')),
  login_email text not null,              -- الإيميل الداخلي اللي بيستخدمه Supabase للدخول/الجلسة
  phone_e164  text,                       -- رقم واتساب بصيغة دولية (+2010...)
  code        text not null,
  attempts    int not null default 0,
  expires_at  timestamptz not null default now() + interval '15 minutes',
  consumed_at timestamptz,
  created_at  timestamptz not null default now()
);

create index if not exists verification_codes_target_idx
  on public.verification_codes(target, created_at desc);
create index if not exists verification_codes_user_idx
  on public.verification_codes(user_id);

alter table public.verification_codes enable row level security;

revoke all on table public.verification_codes from public, anon, authenticated;
grant select, insert, update, delete on table public.verification_codes to service_role;
