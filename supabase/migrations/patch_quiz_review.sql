-- ============================================================
--  أُفُق — Patch: محاولة واحدة للامتحان + إخفاء النتيجة لحد ما
--  المدرس يراجعها + الأسئلة المقالية (إجابة مكتوبة أو ملف PDF/صورة)
--
--  شغّل الملف كله مرة واحدة من: Supabase Dashboard > SQL Editor
--  آمن لو شغلته أكتر من مرة — لازم يكون patch_exams_payments.sql متشغّل قبله.
-- ============================================================

-- ------------------------------------------------------------
-- 1) أعمدة جديدة
-- ------------------------------------------------------------
alter table public.quiz_questions
  add column if not exists question_type text not null default 'mcq';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'quiz_questions_question_type_check'
  ) then
    alter table public.quiz_questions
      add constraint quiz_questions_question_type_check
      check (question_type in ('mcq', 'essay'));
  end if;
end $$;

alter table public.quiz_attempts
  add column if not exists results_released boolean not null default false,
  add column if not exists released_at     timestamptz,
  add column if not exists essay_scores    jsonb not null default '{}'::jsonb,
  add column if not exists answer_files    jsonb not null default '{}'::jsonb;

-- محاولة واحدة بس لكل طالب في كل امتحان:
-- نحذف أي محاولات مكررة قديمة (نحتفظ بالأقدم) وبعدين نعمل فهرس فريد
delete from public.quiz_attempts a
using public.quiz_attempts b
where a.quiz_id = b.quiz_id
  and a.student_id = b.student_id
  and (
    a.created_at > b.created_at
    or (a.created_at = b.created_at and a.id > b.id)
  );

create unique index if not exists quiz_attempts_one_per_student
  on public.quiz_attempts(quiz_id, student_id);

-- ------------------------------------------------------------
-- 2) RLS + صلاحيات
--    الطالب: يشوف محاولته بس بعد ما المدرس يظهر النتيجة
--    المدرس صاحب الكورس والأدمن: يشوفوا ويعدّلوا (المراجعة وإظهار النتيجة)
-- ------------------------------------------------------------
drop policy if exists "quiz_attempts_select_allowed" on public.quiz_attempts;
create policy "quiz_attempts_select_allowed"
  on public.quiz_attempts for select to authenticated
  using (
    (student_id = auth.uid() and results_released)
    or public.is_admin()
    or exists (
      select 1 from public.quizzes q
      where q.id = quiz_attempts.quiz_id and public.owns_course(q.course_id)
    )
  );

drop policy if exists "quiz_attempts_teacher_update" on public.quiz_attempts;
create policy "quiz_attempts_teacher_update"
  on public.quiz_attempts for update to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.quizzes q
      where q.id = quiz_attempts.quiz_id and public.owns_course(q.course_id)
    )
  )
  with check (
    public.is_admin()
    or exists (
      select 1 from public.quizzes q
      where q.id = quiz_attempts.quiz_id and public.owns_course(q.course_id)
    )
  );

grant select on public.quiz_attempts to authenticated;
grant update on public.quiz_attempts to authenticated;

-- ------------------------------------------------------------
-- 3) RPC: أسئلة الامتحان للطالب (بقت ترجّع نوع السؤال كمان)
-- ------------------------------------------------------------
create or replace function public.get_quiz_for_student(p_quiz_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_quiz public.quizzes%rowtype;
  v_questions jsonb;
begin
  select * into v_quiz from public.quizzes where id = p_quiz_id;
  if not found then
    raise exception 'Quiz not found';
  end if;

  if not (
    public.owns_course(v_quiz.course_id)
    or public.is_admin()
    or (v_quiz.is_published and public.is_enrolled(v_quiz.course_id))
  ) then
    raise exception 'Not allowed';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', q.id,
        'question_text', q.question_text,
        'question_type', q.question_type,
        'options', q.options,
        'points', q.points,
        'position', q.position
      ) order by q.position, q.created_at
    ),
    '[]'::jsonb
  )
  into v_questions
  from public.quiz_questions q
  where q.quiz_id = p_quiz_id;

  return jsonb_build_object(
    'id', v_quiz.id,
    'course_id', v_quiz.course_id,
    'title', v_quiz.title,
    'description', v_quiz.description,
    'pass_percent', v_quiz.pass_percent,
    'time_limit_minutes', v_quiz.time_limit_minutes,
    'questions', v_questions
  );
end;
$$;

revoke all on function public.get_quiz_for_student(uuid) from public;
grant execute on function public.get_quiz_for_student(uuid) to authenticated;

-- ------------------------------------------------------------
-- 4) RPC: تسليم الامتحان (مرة واحدة بس — وبيرجّع "مستني المراجعة"
--    من غير أي درجة أو إجابات صحيحة)
-- ------------------------------------------------------------
drop function if exists public.submit_quiz_attempt(uuid, jsonb);

create or replace function public.submit_quiz_attempt(
  p_quiz_id uuid,
  p_answers jsonb default '{}'::jsonb,
  p_answer_files jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_quiz public.quizzes%rowtype;
  v_q record;
  v_sel_text text;
  v_selected int;
  v_essay_text text;
  v_file text;
  v_score numeric(8,2) := 0;
  v_max numeric(8,2) := 0;
  v_percent numeric(5,2) := 0;
  v_passed boolean := false;
  v_clean jsonb := '{}'::jsonb;
  v_files jsonb := '{}'::jsonb;
  v_attempt_id uuid;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_quiz from public.quizzes where id = p_quiz_id;
  if not found then
    raise exception 'Quiz not found';
  end if;
  if not v_quiz.is_published then
    raise exception 'Quiz is not published';
  end if;
  if not public.is_enrolled(v_quiz.course_id) then
    raise exception 'Not enrolled';
  end if;

  -- محاولة واحدة فقط لكل طالب
  if exists (
    select 1 from public.quiz_attempts
    where quiz_id = p_quiz_id and student_id = v_uid
  ) then
    raise exception 'Already attempted';
  end if;

  for v_q in
    select id, options, correct_option, points, question_type
    from public.quiz_questions
    where quiz_id = p_quiz_id
    order by position, created_at
  loop
    v_max := v_max + v_q.points;

    if v_q.question_type = 'essay' then
      -- سؤال مقالي: نخزن الإجابة المكتوبة و/أو مسار الملف، والتصحيح يدوي عند المدرس
      v_essay_text := btrim(coalesce(p_answers ->> (v_q.id::text), ''));
      if v_essay_text <> '' then
        v_clean := jsonb_set(v_clean, array[v_q.id::text], to_jsonb(left(v_essay_text, 5000)));
      end if;
      v_file := btrim(coalesce(p_answer_files ->> (v_q.id::text), ''));
      if v_file <> '' then
        v_files := jsonb_set(v_files, array[v_q.id::text], to_jsonb(v_file));
      end if;
    else
      v_sel_text := p_answers ->> (v_q.id::text);
      if v_sel_text ~ '^[0-9]+$' then
        v_selected := v_sel_text::int;
      else
        v_selected := null;
      end if;
      if v_selected is not null and v_selected >= jsonb_array_length(v_q.options) then
        v_selected := null;
      end if;

      if v_selected is not null then
        v_clean := jsonb_set(v_clean, array[v_q.id::text], to_jsonb(v_selected));
      end if;

      if v_selected is not null and v_selected = v_q.correct_option then
        v_score := v_score + v_q.points;
      end if;
    end if;
  end loop;

  if v_max = 0 then
    raise exception 'Quiz has no questions';
  end if;

  v_percent := round((v_score / v_max) * 100.0, 2);
  v_passed := v_percent >= v_quiz.pass_percent;

  insert into public.quiz_attempts
    (quiz_id, student_id, answers, answer_files, score, max_score, percent, passed)
  values
    (p_quiz_id, v_uid, v_clean, v_files, v_score, v_max, v_percent, v_passed)
  returning id into v_attempt_id;

  -- مهم: مفيش أي نتيجة هنا — بتتفتح للطالب لما المدرس يراجعها ويعتمدها
  return jsonb_build_object(
    'attempt_id', v_attempt_id,
    'quiz_id', p_quiz_id,
    'pending_review', true
  );
exception
  when unique_violation then
    raise exception 'Already attempted';
end;
$$;

revoke all on function public.submit_quiz_attempt(uuid, jsonb, jsonb) from public;
grant execute on function public.submit_quiz_attempt(uuid, jsonb, jsonb) to authenticated;

-- ------------------------------------------------------------
-- 5) RPC: حالة محاولة الطالب في امتحان معيّن
--    - مفيش محاولة: null
--    - لسه المدرس مراجعهاش: { status: 'pending', ... }
--    - المدرس أظهر النتيجة: { status: 'released', result: {...} }
-- ------------------------------------------------------------
create or replace function public.get_my_quiz_attempt(p_quiz_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.quiz_attempts%rowtype;
  v_review jsonb := '[]'::jsonb;
  v_q record;
  v_sel_text text;
  v_selected int;
  v_earned numeric(8,2);
  v_correct int := 0;
  v_total int := 0;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_attempt
  from public.quiz_attempts
  where quiz_id = p_quiz_id and student_id = v_uid;

  if not found then
    return null;
  end if;

  if not v_attempt.results_released then
    return jsonb_build_object(
      'status', 'pending',
      'attempt_id', v_attempt.id,
      'submitted_at', v_attempt.created_at
    );
  end if;

  for v_q in
    select id, question_type, options, correct_option, points
    from public.quiz_questions
    where quiz_id = p_quiz_id
    order by position, created_at
  loop
    v_total := v_total + 1;

    if v_q.question_type = 'essay' then
      v_earned := coalesce((v_attempt.essay_scores ->> (v_q.id::text))::numeric, 0);
      v_review := v_review || jsonb_build_array(
        jsonb_build_object(
          'question_id', v_q.id,
          'question_type', 'essay',
          'selected_option', null,
          'correct_option', null,
          'is_correct', v_earned >= v_q.points,
          'earned_points', v_earned,
          'points', v_q.points,
          'text_answer', v_attempt.answers ->> (v_q.id::text),
          'file_path', v_attempt.answer_files ->> (v_q.id::text)
        )
      );
    else
      v_sel_text := v_attempt.answers ->> (v_q.id::text);
      if v_sel_text ~ '^[0-9]+$' then
        v_selected := v_sel_text::int;
      else
        v_selected := null;
      end if;

      if v_selected is not null and v_selected = v_q.correct_option then
        v_earned := v_q.points;
        v_correct := v_correct + 1;
      else
        v_earned := 0;
      end if;

      v_review := v_review || jsonb_build_array(
        jsonb_build_object(
          'question_id', v_q.id,
          'question_type', 'mcq',
          'selected_option', v_selected,
          'correct_option', v_q.correct_option,
          'is_correct', coalesce(v_selected = v_q.correct_option, false),
          'earned_points', v_earned,
          'points', v_q.points,
          'text_answer', null,
          'file_path', null
        )
      );
    end if;
  end loop;

  return jsonb_build_object(
    'status', 'released',
    'attempt_id', v_attempt.id,
    'submitted_at', v_attempt.created_at,
    'released_at', v_attempt.released_at,
    'result', jsonb_build_object(
      'attempt_id', v_attempt.id,
      'quiz_id', p_quiz_id,
      'score', v_attempt.score,
      'max_score', v_attempt.max_score,
      'percent', v_attempt.percent,
      'passed', v_attempt.passed,
      'correct_count', v_correct,
      'total_questions', v_total,
      'review', v_review
    )
  );
end;
$$;

revoke all on function public.get_my_quiz_attempt(uuid) from public;
grant execute on function public.get_my_quiz_attempt(uuid) to authenticated;

-- ------------------------------------------------------------
-- 6) RPC: قائمة الكويزات للطالب — النتيجة مخفية لحد ما تتعتمد
-- ------------------------------------------------------------
create or replace function public.get_course_quizzes_for_student(p_course_id uuid)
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
    jsonb_agg(row_data order by coalesce((row_data ->> 'position')::int, 0), row_data ->> 'created_at'),
    '[]'::jsonb
  )
  into v_result
  from (
    select jsonb_build_object(
      'id', q.id,
      'title', q.title,
      'description', q.description,
      'pass_percent', q.pass_percent,
      'time_limit_minutes', q.time_limit_minutes,
      'questions_count', (select count(*) from public.quiz_questions qq where qq.quiz_id = q.id),
      'attempts_count', (select count(*) from public.quiz_attempts a where a.quiz_id = q.id and a.student_id = v_uid),
      'pending_review', exists (
        select 1 from public.quiz_attempts a
        where a.quiz_id = q.id and a.student_id = v_uid and not a.results_released
      ),
      'best_percent', (
        select max(a.percent) from public.quiz_attempts a
        where a.quiz_id = q.id and a.student_id = v_uid and a.results_released
      ),
      'passed', exists (
        select 1 from public.quiz_attempts a
        where a.quiz_id = q.id and a.student_id = v_uid and a.results_released and a.passed
      ),
      'position', q.position,
      'created_at', q.created_at
    ) as row_data
    from public.quizzes q
    where q.course_id = p_course_id and q.is_published
  ) t;

  return v_result;
end;
$$;

revoke all on function public.get_course_quizzes_for_student(uuid) from public;
grant execute on function public.get_course_quizzes_for_student(uuid) to authenticated;

-- ------------------------------------------------------------
-- 7) Storage: bucket خاص لإجابات الامتحانات المقالية (PDF / صور)
--    المسار: <quiz_id>/<student_id>/<question_id>-<timestamp>.<ext>
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('quiz-answers', 'quiz-answers', false)
on conflict (id) do nothing;

drop policy if exists "quiz_answers_insert_student" on storage.objects;
create policy "quiz_answers_insert_student"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'quiz-answers'
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1 from public.quizzes q
      where q.id::text = (storage.foldername(name))[1]
        and q.is_published
        and (
          public.is_enrolled(q.course_id)
          or public.owns_course(q.course_id)
          or public.is_admin()
        )
    )
  );

drop policy if exists "quiz_answers_select" on storage.objects;
create policy "quiz_answers_select"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'quiz-answers'
    and (
      (storage.foldername(name))[2] = auth.uid()::text
      or public.is_admin()
      or exists (
        select 1 from public.quizzes q
        where q.id::text = (storage.foldername(name))[1]
          and public.owns_course(q.course_id)
      )
    )
  );

drop policy if exists "quiz_answers_delete_admin" on storage.objects;
create policy "quiz_answers_delete_admin"
  on storage.objects for delete to authenticated
  using (bucket_id = 'quiz-answers' and public.is_admin());
