-- ============================================================
--  أُفُق — Patch: الامتحانات والكويزات + تأكيد الدفع الإلكتروني
--  شغّل الملف كله مرة واحدة من: Supabase Dashboard > SQL Editor
--  آمن لو شغلته أكتر من مرة.
-- ============================================================

-- ------------------------------------------------------------
-- 1) جداول الامتحانات / الكويزات
-- ------------------------------------------------------------
create table if not exists public.quizzes (
  id                  uuid primary key default gen_random_uuid(),
  course_id           uuid not null references public.courses(id) on delete cascade,
  lesson_id           uuid references public.lessons(id) on delete set null,
  title               text not null,
  description         text,
  pass_percent        int not null default 60 check (pass_percent between 0 and 100),
  time_limit_minutes  int check (time_limit_minutes is null or time_limit_minutes > 0),
  is_published        boolean not null default false,
  position            int not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists quizzes_course_idx on public.quizzes(course_id);

drop trigger if exists quizzes_set_updated_at on public.quizzes;
create trigger quizzes_set_updated_at
  before update on public.quizzes
  for each row execute function public.set_updated_at();

create table if not exists public.quiz_questions (
  id              uuid primary key default gen_random_uuid(),
  quiz_id         uuid not null references public.quizzes(id) on delete cascade,
  question_text   text not null,
  options         jsonb not null,
  correct_option  int not null check (correct_option >= 0),
  points          numeric(5,2) not null default 1 check (points > 0),
  position        int not null default 0,
  created_at      timestamptz not null default now()
);

create index if not exists quiz_questions_quiz_idx on public.quiz_questions(quiz_id);

create table if not exists public.quiz_attempts (
  id          uuid primary key default gen_random_uuid(),
  quiz_id     uuid not null references public.quizzes(id) on delete cascade,
  student_id  uuid not null references public.profiles(id) on delete cascade,
  answers     jsonb not null default '{}'::jsonb,
  score       numeric(8,2) not null default 0,
  max_score   numeric(8,2) not null default 0,
  percent     numeric(5,2) not null default 0,
  passed      boolean not null default false,
  created_at  timestamptz not null default now()
);

create index if not exists quiz_attempts_quiz_idx on public.quiz_attempts(quiz_id);
create index if not exists quiz_attempts_student_idx on public.quiz_attempts(student_id);

-- ------------------------------------------------------------
-- 2) RLS
-- ------------------------------------------------------------
alter table public.quizzes        enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts  enable row level security;

drop policy if exists "quizzes_select_allowed" on public.quizzes;
create policy "quizzes_select_allowed"
  on public.quizzes for select to authenticated
  using (
    public.is_admin()
    or public.owns_course(course_id)
    or (is_published and public.is_enrolled(course_id))
  );

drop policy if exists "quizzes_manage_teacher_admin" on public.quizzes;
create policy "quizzes_manage_teacher_admin"
  on public.quizzes for all to authenticated
  using (public.is_admin() or public.owns_course(course_id))
  with check (public.is_admin() or public.owns_course(course_id));

drop policy if exists "quiz_questions_manage_teacher_admin" on public.quiz_questions;
create policy "quiz_questions_manage_teacher_admin"
  on public.quiz_questions for all to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.quizzes q
      where q.id = quiz_questions.quiz_id and public.owns_course(q.course_id)
    )
  )
  with check (
    public.is_admin()
    or exists (
      select 1 from public.quizzes q
      where q.id = quiz_questions.quiz_id and public.owns_course(q.course_id)
    )
  );

drop policy if exists "quiz_attempts_select_allowed" on public.quiz_attempts;
create policy "quiz_attempts_select_allowed"
  on public.quiz_attempts for select to authenticated
  using (
    student_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.quizzes q
      where q.id = quiz_attempts.quiz_id and public.owns_course(q.course_id)
    )
  );

-- ------------------------------------------------------------
-- 3) RPC: الطالب يجيب أسئلة الكويز (من غير الإجابة الصحيحة)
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
-- 4) RPC: الطالب يسلّم إجابات الكويز (التصحيح على السيرفر)
-- ------------------------------------------------------------
create or replace function public.submit_quiz_attempt(
  p_quiz_id uuid,
  p_answers jsonb default '{}'::jsonb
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
  v_score numeric(8,2) := 0;
  v_max numeric(8,2) := 0;
  v_correct_count int := 0;
  v_total int := 0;
  v_percent numeric(5,2) := 0;
  v_passed boolean := false;
  v_review jsonb := '[]'::jsonb;
  v_clean jsonb := '{}'::jsonb;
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

  for v_q in
    select id, options, correct_option, points
    from public.quiz_questions
    where quiz_id = p_quiz_id
    order by position, created_at
  loop
    v_total := v_total + 1;
    v_max := v_max + v_q.points;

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
      v_correct_count := v_correct_count + 1;
    end if;

    v_review := v_review || jsonb_build_array(
      jsonb_build_object(
        'question_id', v_q.id,
        'selected_option', v_selected,
        'correct_option', v_q.correct_option,
        'is_correct', coalesce(v_selected = v_q.correct_option, false),
        'points', v_q.points
      )
    );
  end loop;

  if v_total = 0 then
    raise exception 'Quiz has no questions';
  end if;

  v_percent := round((v_score / v_max) * 100.0, 2);
  v_passed := v_percent >= v_quiz.pass_percent;

  insert into public.quiz_attempts (quiz_id, student_id, answers, score, max_score, percent, passed)
  values (p_quiz_id, v_uid, v_clean, v_score, v_max, v_percent, v_passed)
  returning id into v_attempt_id;

  return jsonb_build_object(
    'attempt_id', v_attempt_id,
    'quiz_id', p_quiz_id,
    'score', v_score,
    'max_score', v_max,
    'percent', v_percent,
    'passed', v_passed,
    'correct_count', v_correct_count,
    'total_questions', v_total,
    'review', v_review
  );
end;
$$;

revoke all on function public.submit_quiz_attempt(uuid, jsonb) from public;
grant execute on function public.submit_quiz_attempt(uuid, jsonb) to authenticated;

-- ------------------------------------------------------------
-- 4.5) RPC: قائمة كويزات الكورس المنشورة للطالب (مع أفضل نتيجة)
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
      'best_percent', (select max(a.percent) from public.quiz_attempts a where a.quiz_id = q.id and a.student_id = v_uid),
      'passed', exists (
        select 1 from public.quiz_attempts a
        where a.quiz_id = q.id and a.student_id = v_uid and a.passed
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
-- 5) الدفع الإلكتروني (Paymob) — ربط الطلب بمعرّف Paymob
-- ------------------------------------------------------------
create or replace function public.set_online_order_reference(
  p_order_id uuid,
  p_reference text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'You must be logged in';
  end if;

  update public.orders
     set payment_reference = p_reference
   where id = p_order_id
     and student_id = auth.uid()
     and status = 'pending'
     and payment_method = 'paymob';

  if not found then
    raise exception 'Order not found or not pending';
  end if;
end;
$$;

revoke all on function public.set_online_order_reference(uuid, text) from public;
grant execute on function public.set_online_order_reference(uuid, text) to authenticated;

-- بتتنادى من السيرفر بس (service_role) بعد التحقق من توقيع Paymob
create or replace function public.confirm_online_order(
  p_paymob_order_id text,
  p_transaction_id text default null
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

  update public.orders
     set status = 'paid',
         reviewed_at = now(),
         notes = coalesce(nullif(notes, ''), 'تم التأكيد تلقائيًا عبر الدفع الإلكتروني (Paymob)')
   where payment_method = 'paymob'
     and status = 'pending'
     and payment_reference = v_ref
  returning * into v_order;

  if found then
    return v_order;
  end if;

  -- لو اتأكد قبل كده (تكرار نداء من Paymob) نرجّعه بدون خطأ
  select * into v_order
  from public.orders
  where payment_method = 'paymob' and payment_reference = v_ref
  order by created_at desc
  limit 1;

  if found and v_order.status = 'paid' then
    return v_order;
  end if;

  raise exception 'Order not found or not pending';
end;
$$;

revoke all on function public.confirm_online_order(text, text) from public, anon, authenticated;
grant execute on function public.confirm_online_order(text, text) to service_role;

-- ------------------------------------------------------------
-- 6) Grants
-- ------------------------------------------------------------
grant select, insert, update, delete on public.quizzes, public.quiz_questions to authenticated;
grant select on public.quiz_attempts to authenticated;
grant select on public.quiz_attempts to service_role;
grant select, update on public.orders to service_role;
grant select on public.courses, public.profiles, public.enrollments to service_role;
