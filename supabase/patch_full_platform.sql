-- ============================================================
--  أُفُق — Patch: المنصة الشاملة
--  (امتحانات متقدمة + شهادات + إشعارات + طلبات تحويل + حذف الكورس)
--
--  شغّل الملف كله مرة واحدة من: Supabase Dashboard > SQL Editor
--  آمن لو شغلته أكتر من مرة (idempotent).
--
--  المتطلب (لازم يكونوا متشغّلين قبله بالترتيب):
--    schema.sql → patch_exams_payments.sql → patch_quiz_review.sql
--    → patch_platform_updates.sql → patch_settings.sql → patch_assignments.sql
--    (وأي patches تانية زي patch_live_sessions.sql / patch_audit_fixes.sql)
--
--  ⚠️ مهم: خد Backup / PITR قبل التشغيل على Production.
--  الملف ده مش بيمسح أي بيانات موجودة، وبيحدّث صفوف المحاولات القديمة فقط
--  مرة واحدة وقت إضافة عمود submitted_at لأول مرة.
-- ============================================================

begin;

-- ============================================================
-- 1) حذف الكورس مع الطلبات المرتبطة (للأدمن أو المدرس صاحب الكورس)
--    - متاح لكل حالات الكورس (draft / pending_review / published / rejected / archived)
--    - بيمسح طلبات الكورس الأول (orders.course_id عليه on delete restrict)
--    - الكورس نفسه cascade على sections/lessons/quizzes/assignments/enrollments/coupons/certificates
--    - payouts القديمة بتفضل زي ما هي (مش مربوطة بكورس)
--    - تنظيف أفضل جهد لملفات التخزين المرتبطة بالكورس (لو جدول Storage متاح)
-- ============================================================
create or replace function public.delete_course(p_course_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_course  public.courses%rowtype;
  v_orders  int := 0;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_course from public.courses where id = p_course_id for update;
  if not found then
    raise exception 'Course not found';
  end if;

  if not (public.is_admin() or v_course.teacher_id = v_uid) then
    raise exception 'Not allowed';
  end if;

  select count(*) into v_orders from public.orders where course_id = p_course_id;

  -- تنظيف ملفات التخزين المرتبطة (best effort — أي خطأ هنا مش هيمنع الحذف)
  begin
    if to_regclass('storage.objects') is not null then
      delete from storage.objects o
       where (o.bucket_id = 'course-files' and (o.name like p_course_id::text || '/%'))
          or (o.bucket_id = 'receipts' and exists (
                select 1 from public.orders ord
                where ord.course_id = p_course_id and ord.receipt_url = o.name
              ))
          or (o.bucket_id = 'assignment-files' and exists (
                select 1
                from public.assignment_submissions s
                join public.assignments a on a.id = s.assignment_id
                where a.course_id = p_course_id and s.file_url = o.name
              ))
          or (o.bucket_id = 'quiz-answers' and exists (
                select 1 from public.quizzes q
                where q.course_id = p_course_id
                  and o.name like q.id::text || '/%'
              ));
    end if;
  exception
    when others then
      null;
  end;

  -- الطلبات لازم تتمسح الأول لأن orders.course_id عليه on delete restrict.
  delete from public.orders where course_id = p_course_id;
  delete from public.courses where id = p_course_id;

  return jsonb_build_object(
    'ok', true,
    'deleted_orders', v_orders,
    'course_title', v_course.title
  );
end;
$$;

revoke all on function public.delete_course(uuid) from public, anon;
grant execute on function public.delete_course(uuid) to authenticated;

-- ============================================================
-- 2) ترقية نظام الامتحانات
-- ============================================================

-- 2.1 إعدادات جديدة للامتحان
alter table public.quizzes
  add column if not exists max_attempts int not null default 1,
  add column if not exists show_answers boolean not null default false;

update public.quizzes set max_attempts = 1 where max_attempts is null or max_attempts < 1;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'quizzes_max_attempts_check') then
    alter table public.quizzes
      add constraint quizzes_max_attempts_check check (max_attempts between 1 and 20);
  end if;
end $$;

-- 2.2 نوع سؤال صح/خطأ
alter table public.quiz_questions
  drop constraint if exists quiz_questions_question_type_check;
alter table public.quiz_questions
  add constraint quiz_questions_question_type_check
  check (question_type in ('mcq', 'essay', 'true_false'));

-- 2.3 محاولات متعددة + مؤقّت من السيرفر + حفظ تلقائي
--     أول مرة يتضاف عمود submitted_at: كل المحاولات القديمة (نظام المحاولة الواحدة)
--     كانت بتتسلم فورًا، فبنعتبرها مسلّمة. لو الملف اتشغّل تاني مش بنلمس أي حاجة.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'quiz_attempts' and column_name = 'submitted_at'
  ) then
    alter table public.quiz_attempts
      add column started_at timestamptz,
      add column submitted_at timestamptz;

    update public.quiz_attempts
       set started_at = coalesce(created_at, now()),
           submitted_at = coalesce(created_at, now());
  end if;
end $$;

alter table public.quiz_attempts
  add column if not exists started_at timestamptz,
  add column if not exists expires_at timestamptz,
  add column if not exists attempt_number int not null default 1;

update public.quiz_attempts set started_at = coalesce(created_at, now()) where started_at is null;
update public.quiz_attempts set attempt_number = 1 where attempt_number is null or attempt_number < 1;

alter table public.quiz_attempts alter column started_at set default now();
alter table public.quiz_attempts alter column started_at set not null;

-- شيل قيد المحاولة الواحدة القديم
drop index if exists public.quiz_attempts_one_per_student;

create index if not exists quiz_attempts_quiz_student_idx
  on public.quiz_attempts(quiz_id, student_id, created_at desc);

create unique index if not exists quiz_attempts_quiz_student_number_idx
  on public.quiz_attempts(quiz_id, student_id, attempt_number);

-- محاولة جارية واحدة بس لكل طالب في الامتحان
create unique index if not exists quiz_attempts_one_active_idx
  on public.quiz_attempts(quiz_id, student_id)
  where submitted_at is null;

-- 2.4 جلب الامتحان للطالب (بدون الإجابات الصحيحة نهائيًا)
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
    'max_attempts', coalesce(v_quiz.max_attempts, 1),
    'show_answers', coalesce(v_quiz.show_answers, false),
    'questions', v_questions
  );
end;
$$;

revoke all on function public.get_quiz_for_student(uuid) from public;
grant execute on function public.get_quiz_for_student(uuid) to authenticated;

-- 2.5 دالة داخلية: احتساب درجة المحاولة على السيرفر (الاختيار + صح/خطأ)
--     المقالي بيفضل صفر لحد ما المدرس يصححه من لوحة المدرس.
create or replace function public.finalize_quiz_attempt(p_attempt_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_a        public.quiz_attempts%rowtype;
  v_q        record;
  v_sel_text text;
  v_selected int;
  v_score    numeric(8,2) := 0;
  v_max      numeric(8,2) := 0;
  v_percent  numeric(5,2) := 0;
  v_passed   boolean := false;
  v_quiz     public.quizzes%rowtype;
begin
  select * into v_a from public.quiz_attempts where id = p_attempt_id for update;
  if not found then
    return;
  end if;
  if v_a.submitted_at is not null then
    return;
  end if;

  select * into v_quiz from public.quizzes where id = v_a.quiz_id;

  for v_q in
    select id, question_type, options, correct_option, points
    from public.quiz_questions
    where quiz_id = v_a.quiz_id
    order by position, created_at
  loop
    v_max := v_max + v_q.points;
    if v_q.question_type = 'essay' then
      continue;
    end if;

    v_sel_text := v_a.answers ->> (v_q.id::text);
    if v_sel_text ~ '^[0-9]+$' then
      v_selected := v_sel_text::int;
    else
      v_selected := null;
    end if;

    if v_selected is not null
       and v_selected >= 0
       and v_selected < jsonb_array_length(v_q.options)
       and v_selected = v_q.correct_option then
      v_score := v_score + v_q.points;
    end if;
  end loop;

  if v_max > 0 then
    v_percent := round((v_score / v_max) * 100.0, 2);
  end if;
  v_passed := v_percent >= coalesce(v_quiz.pass_percent, 60);

  update public.quiz_attempts
     set score = round(v_score, 2),
         max_score = round(v_max, 2),
         percent = v_percent,
         passed = v_passed,
         submitted_at = now()
   where id = v_a.id;
end;
$$;

revoke all on function public.finalize_quiz_attempt(uuid) from public, anon, authenticated;

-- 2.6 RPC: بدء/استئناف محاولة (بيفرض عدد المحاولات والمؤقّت من السيرفر)
create or replace function public.start_quiz_attempt(p_quiz_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid       uuid := auth.uid();
  v_quiz      public.quizzes%rowtype;
  v_attempt   public.quiz_attempts%rowtype;
  v_submitted int := 0;
  v_next      int := 1;
  v_expires   timestamptz;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_quiz_id::text || ':' || v_uid::text, 0));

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
  if not exists (select 1 from public.quiz_questions where quiz_id = p_quiz_id) then
    raise exception 'Quiz has no questions';
  end if;

  -- استئناف محاولة جارية
  select * into v_attempt
  from public.quiz_attempts
  where quiz_id = p_quiz_id and student_id = v_uid and submitted_at is null
  order by created_at desc
  limit 1
  for update;

  if found then
    if v_attempt.expires_at is not null and now() >= v_attempt.expires_at then
      perform public.finalize_quiz_attempt(v_attempt.id);
      return jsonb_build_object('submitted_expired', true, 'attempt_id', v_attempt.id);
    end if;

    return jsonb_build_object(
      'attempt_id', v_attempt.id,
      'attempt_number', v_attempt.attempt_number,
      'max_attempts', v_quiz.max_attempts,
      'started_at', v_attempt.started_at,
      'expires_at', v_attempt.expires_at,
      'remaining_seconds', case
        when v_attempt.expires_at is null then null
        else greatest(0, floor(extract(epoch from (v_attempt.expires_at - now())))::int)
      end,
      'answers', coalesce(v_attempt.answers, '{}'::jsonb),
      'resumed', true
    );
  end if;

  select count(*), coalesce(max(attempt_number), 0) + 1
    into v_submitted, v_next
  from public.quiz_attempts
  where quiz_id = p_quiz_id and student_id = v_uid and submitted_at is not null;

  if v_submitted >= coalesce(v_quiz.max_attempts, 1) then
    raise exception 'Max attempts reached';
  end if;

  v_expires := case
    when v_quiz.time_limit_minutes is not null
      then now() + make_interval(mins => v_quiz.time_limit_minutes)
    else null
  end;

  insert into public.quiz_attempts
    (quiz_id, student_id, answers, answer_files, started_at, expires_at, attempt_number, created_at)
  values
    (p_quiz_id, v_uid, '{}'::jsonb, '{}'::jsonb, now(), v_expires, v_next, now())
  returning * into v_attempt;

  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'attempt_number', v_attempt.attempt_number,
    'max_attempts', v_quiz.max_attempts,
    'started_at', v_attempt.started_at,
    'expires_at', v_attempt.expires_at,
    'remaining_seconds', case
      when v_attempt.expires_at is null then null
      else greatest(0, floor(extract(epoch from (v_attempt.expires_at - now())))::int)
    end,
    'answers', '{}'::jsonb,
    'resumed', false
  );
end;
$$;

revoke all on function public.start_quiz_attempt(uuid) from public, anon;
grant execute on function public.start_quiz_attempt(uuid) to authenticated;

-- 2.7 RPC: حفظ تلقائي لمسودة الإجابات (قبل التسليم)
create or replace function public.save_quiz_progress(
  p_quiz_id      uuid,
  p_attempt_id   uuid,
  p_answers      jsonb default '{}'::jsonb,
  p_answer_files jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid      uuid := auth.uid();
  v_attempt  public.quiz_attempts%rowtype;
  v_q        record;
  v_key      text;
  v_val      jsonb;
  v_text     text;
  v_int      int;
  v_file     text;
  v_clean    jsonb := '{}'::jsonb;
  v_files    jsonb := '{}'::jsonb;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_attempt
  from public.quiz_attempts
  where id = p_attempt_id and quiz_id = p_quiz_id and student_id = v_uid
  for update;
  if not found then
    raise exception 'Attempt not found';
  end if;
  if v_attempt.submitted_at is not null then
    raise exception 'Already submitted';
  end if;
  if v_attempt.expires_at is not null and now() > v_attempt.expires_at + interval '15 seconds' then
    raise exception 'Time expired';
  end if;

  for v_q in
    select id, question_type, options from public.quiz_questions where quiz_id = p_quiz_id
  loop
    v_key := v_q.id::text;

    if p_answers ? v_key then
      if v_q.question_type = 'essay' then
        if jsonb_typeof(p_answers -> v_key) = 'string' then
          v_text := btrim(p_answers ->> v_key);
          if v_text <> '' then
            v_clean := jsonb_set(v_clean, array[v_key], to_jsonb(left(v_text, 5000)));
          end if;
        end if;
      else
        v_val := p_answers -> v_key;
        v_int := null;
        if jsonb_typeof(v_val) = 'number' then
          v_text := v_val::text;
          if v_text ~ '^[0-9]+$' then v_int := v_text::int; end if;
        elsif jsonb_typeof(v_val) = 'string' then
          v_text := v_val #>> '{}';
          if v_text ~ '^[0-9]+$' then v_int := v_text::int; end if;
        end if;
        if v_int is not null and v_int >= 0 and v_int < jsonb_array_length(v_q.options) then
          v_clean := jsonb_set(v_clean, array[v_key], to_jsonb(v_int));
        end if;
      end if;
    end if;

    if v_q.question_type = 'essay'
       and p_answer_files ? v_key
       and jsonb_typeof(p_answer_files -> v_key) = 'string' then
      v_file := btrim(p_answer_files ->> v_key);
      if length(v_file) <= 400
         and position('..' in v_file) = 0
         and v_file like (p_quiz_id::text || '/' || v_uid::text || '/%')
         and lower(v_file) ~ '\.(pdf|jpg|jpeg|png|webp)$' then
        v_files := jsonb_set(v_files, array[v_key], to_jsonb(v_file));
      end if;
    end if;
  end loop;

  update public.quiz_attempts
     set answers = v_clean,
         answer_files = case when p_answer_files = '{}'::jsonb then answer_files else v_files end
   where id = v_attempt.id;

  return jsonb_build_object('ok', true, 'saved_at', now());
end;
$$;

revoke all on function public.save_quiz_progress(uuid, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_quiz_progress(uuid, uuid, jsonb, jsonb) to authenticated;

-- 2.8 RPC: تسليم المحاولة (تصحيح تلقائي على السيرفر + فرض المؤقّت + منع التكرار)
drop function if exists public.submit_quiz_attempt(uuid, jsonb, jsonb);

create or replace function public.submit_quiz_attempt(
  p_quiz_id      uuid,
  p_answers      jsonb default '{}'::jsonb,
  p_answer_files jsonb default '{}'::jsonb,
  p_attempt_id   uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid       uuid := auth.uid();
  v_quiz      public.quizzes%rowtype;
  v_attempt   public.quiz_attempts%rowtype;
  v_submitted int := 0;
  v_next      int := 1;
  v_expired   boolean := false;
  v_q         record;
  v_key       text;
  v_val       jsonb;
  v_text      text;
  v_int       int;
  v_file      text;
  v_clean     jsonb := '{}'::jsonb;
  v_files     jsonb := '{}'::jsonb;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_quiz_id::text || ':' || v_uid::text, 0));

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

  if p_attempt_id is not null then
    select * into v_attempt
    from public.quiz_attempts
    where id = p_attempt_id and quiz_id = p_quiz_id and student_id = v_uid
    for update;
    if not found then
      raise exception 'Attempt not found';
    end if;
    if v_attempt.submitted_at is not null then
      raise exception 'Already submitted';
    end if;
  else
    select * into v_attempt
    from public.quiz_attempts
    where quiz_id = p_quiz_id and student_id = v_uid and submitted_at is null
    order by created_at desc
    limit 1
    for update;

    if not found then
      select count(*), coalesce(max(attempt_number), 0) + 1
        into v_submitted, v_next
      from public.quiz_attempts
      where quiz_id = p_quiz_id and student_id = v_uid and submitted_at is not null;

      if v_submitted >= coalesce(v_quiz.max_attempts, 1) then
        raise exception 'Max attempts reached';
      end if;

      insert into public.quiz_attempts
        (quiz_id, student_id, answers, answer_files, started_at, expires_at, attempt_number, created_at)
      values
        (
          p_quiz_id, v_uid, '{}'::jsonb, '{}'::jsonb, now(),
          case when v_quiz.time_limit_minutes is not null
            then now() + make_interval(mins => v_quiz.time_limit_minutes)
            else null
          end,
          v_next, now()
        )
      returning * into v_attempt;
    end if;
  end if;

  -- فرض الوقت من السيرفر: بعد انتهاء المؤقّت (مع مهلة شبكة 20 ثانية)
  -- بنتجاهل أي إجابات جديدة جاية من العميل ونصحح آخر حفظ تلقائي.
  v_expired := v_attempt.expires_at is not null and now() > v_attempt.expires_at + interval '20 seconds';

  if not v_expired then
    for v_q in
      select id, question_type, options from public.quiz_questions where quiz_id = p_quiz_id
    loop
      v_key := v_q.id::text;

      if p_answers ? v_key then
        if v_q.question_type = 'essay' then
          if jsonb_typeof(p_answers -> v_key) = 'string' then
            v_text := btrim(p_answers ->> v_key);
            if v_text <> '' then
              v_clean := jsonb_set(v_clean, array[v_key], to_jsonb(left(v_text, 5000)));
            end if;
          end if;
        else
          v_val := p_answers -> v_key;
          v_int := null;
          if jsonb_typeof(v_val) = 'number' then
            v_text := v_val::text;
            if v_text ~ '^[0-9]+$' then v_int := v_text::int; end if;
          elsif jsonb_typeof(v_val) = 'string' then
            v_text := v_val #>> '{}';
            if v_text ~ '^[0-9]+$' then v_int := v_text::int; end if;
          end if;
          if v_int is not null and v_int >= 0 and v_int < jsonb_array_length(v_q.options) then
            v_clean := jsonb_set(v_clean, array[v_key], to_jsonb(v_int));
          end if;
        end if;
      end if;

      if v_q.question_type = 'essay'
         and p_answer_files ? v_key
         and jsonb_typeof(p_answer_files -> v_key) = 'string' then
        v_file := btrim(p_answer_files ->> v_key);
        if length(v_file) <= 400
           and position('..' in v_file) = 0
           and v_file like (p_quiz_id::text || '/' || v_uid::text || '/%')
           and lower(v_file) ~ '\.(pdf|jpg|jpeg|png|webp)$' then
          v_files := jsonb_set(v_files, array[v_key], to_jsonb(v_file));
        end if;
      end if;
    end loop;

    update public.quiz_attempts
       set answers = v_clean, answer_files = v_files
     where id = v_attempt.id;
  end if;

  perform public.finalize_quiz_attempt(v_attempt.id);

  select * into v_attempt from public.quiz_attempts where id = v_attempt.id;

  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'quiz_id', p_quiz_id,
    'pending_review', true,
    'attempt_number', v_attempt.attempt_number,
    'timed_out' , v_expired
  );
end;
$$;

revoke all on function public.submit_quiz_attempt(uuid, jsonb, jsonb, uuid) from public, anon;
grant execute on function public.submit_quiz_attempt(uuid, jsonb, jsonb, uuid) to authenticated;

-- 2.9 RPC: أحدث نتيجة للطالب (مع احترام إعداد إظهار الإجابات)
create or replace function public.get_my_quiz_attempt(p_quiz_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid      uuid := auth.uid();
  v_attempt  public.quiz_attempts%rowtype;
  v_quiz     public.quizzes%rowtype;
  v_show     boolean := false;
  v_review   jsonb := '[]'::jsonb;
  v_q        record;
  v_sel_text text;
  v_selected int;
  v_earned   numeric(8,2);
  v_correct  int := 0;
  v_total    int := 0;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_quiz from public.quizzes where id = p_quiz_id;
  if not found then
    raise exception 'Quiz not found';
  end if;
  if not (public.is_enrolled(v_quiz.course_id) or public.owns_course(v_quiz.course_id) or public.is_admin()) then
    raise exception 'Not allowed';
  end if;
  v_show := coalesce(v_quiz.show_answers, false);

  select * into v_attempt
  from public.quiz_attempts
  where quiz_id = p_quiz_id and student_id = v_uid and submitted_at is not null
  order by submitted_at desc, attempt_number desc
  limit 1;

  if not found then
    return null;
  end if;

  if not v_attempt.results_released then
    return jsonb_build_object(
      'status', 'pending',
      'attempt_id', v_attempt.id,
      'attempt_number', v_attempt.attempt_number,
      'submitted_at', v_attempt.submitted_at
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
      if v_show then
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
      end if;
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

      if v_show then
        v_review := v_review || jsonb_build_array(
          jsonb_build_object(
            'question_id', v_q.id,
            'question_type', v_q.question_type,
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
    end if;
  end loop;

  return jsonb_build_object(
    'status', 'released',
    'attempt_id', v_attempt.id,
    'attempt_number', v_attempt.attempt_number,
    'submitted_at', v_attempt.submitted_at,
    'released_at', v_attempt.released_at,
    'show_answers', v_show,
    'result', jsonb_build_object(
      'attempt_id', v_attempt.id,
      'quiz_id', p_quiz_id,
      'attempt_number', v_attempt.attempt_number,
      'score', v_attempt.score,
      'max_score', v_attempt.max_score,
      'percent', v_attempt.percent,
      'passed', v_attempt.passed,
      'correct_count', v_correct,
      'total_questions', v_total,
      'show_answers', v_show,
      'review', v_review
    )
  );
end;
$$;

revoke all on function public.get_my_quiz_attempt(uuid) from public;
grant execute on function public.get_my_quiz_attempt(uuid) to authenticated;

-- 2.9.1 RPC: المحاولة الجارية للطالب (عشان الاستئناف بعد الريفريش — من غير كشف أي إجابات صحيحة)
create or replace function public.get_my_active_attempt(p_quiz_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_quiz    public.quizzes%rowtype;
  v_attempt public.quiz_attempts%rowtype;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_quiz from public.quizzes where id = p_quiz_id;
  if not found then
    raise exception 'Quiz not found';
  end if;
  if not (public.is_enrolled(v_quiz.course_id) or public.owns_course(v_quiz.course_id) or public.is_admin()) then
    raise exception 'Not allowed';
  end if;

  select * into v_attempt
  from public.quiz_attempts
  where quiz_id = p_quiz_id and student_id = v_uid and submitted_at is null
  order by created_at desc
  limit 1;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'attempt_number', v_attempt.attempt_number,
    'max_attempts', coalesce(v_quiz.max_attempts, 1),
    'started_at', v_attempt.started_at,
    'expires_at', v_attempt.expires_at,
    'remaining_seconds', case
      when v_attempt.expires_at is null then null
      else greatest(0, floor(extract(epoch from (v_attempt.expires_at - now())))::int)
    end,
    'answers', coalesce(v_attempt.answers, '{}'::jsonb),
    'answer_files', coalesce(v_attempt.answer_files, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.get_my_active_attempt(uuid) from public;
grant execute on function public.get_my_active_attempt(uuid) to authenticated;

-- 2.10 RPC: سجل المحاولات (النتيجة المخفية بتبان كـ غير معتمدة من غير الدرجة)
create or replace function public.get_my_quiz_history(p_quiz_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_quiz   public.quizzes%rowtype;
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_quiz from public.quizzes where id = p_quiz_id;
  if not found then
    raise exception 'Quiz not found';
  end if;
  if not (public.is_enrolled(v_quiz.course_id) or public.owns_course(v_quiz.course_id) or public.is_admin()) then
    raise exception 'Not allowed';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'attempt_id', a.id,
        'attempt_number', a.attempt_number,
        'submitted_at', a.submitted_at,
        'released', a.results_released,
        'score', case when a.results_released then a.score else null end,
        'max_score', case when a.results_released then a.max_score else null end,
        'percent', case when a.results_released then a.percent else null end,
        'passed', case when a.results_released then a.passed else null end
      ) order by a.attempt_number desc
    ),
    '[]'::jsonb
  )
  into v_result
  from public.quiz_attempts a
  where a.quiz_id = p_quiz_id and a.student_id = v_uid and a.submitted_at is not null;

  return v_result;
end;
$$;

revoke all on function public.get_my_quiz_history(uuid) from public, anon;
grant execute on function public.get_my_quiz_history(uuid) to authenticated;

-- 2.11 تحديث ملخص امتحانات الكورس للطالب
create or replace function public.get_course_quizzes_for_student(p_course_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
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
      'attempts_count', (
        select count(*) from public.quiz_attempts a
        where a.quiz_id = q.id and a.student_id = v_uid and a.submitted_at is not null
      ),
      'pending_review', exists (
        select 1 from public.quiz_attempts a
        where a.quiz_id = q.id and a.student_id = v_uid
          and a.results_released
      ) = false and exists (
        select 1 from public.quiz_attempts a
        where a.quiz_id = q.id and a.student_id = v_uid
          and a.submitted_at is not null and not a.results_released
      ),
      'in_progress', exists (
        select 1 from public.quiz_attempts a
        where a.quiz_id = q.id and a.student_id = v_uid and a.submitted_at is null
      ),
      'best_percent', (
        select max(a.percent) from public.quiz_attempts a
        where a.quiz_id = q.id and a.student_id = v_uid and a.submitted_at is not null and a.results_released
      ),
      'passed', exists (
        select 1 from public.quiz_attempts a
        where a.quiz_id = q.id and a.student_id = v_uid
          and a.submitted_at is not null and a.results_released and a.passed
      ),
      'max_attempts', coalesce(q.max_attempts, 1),
      'attempts_left', greatest(
        coalesce(q.max_attempts, 1) - (
          select count(*) from public.quiz_attempts a
          where a.quiz_id = q.id and a.student_id = v_uid and a.submitted_at is not null
        ),
        0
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

-- 2.12 تحديث نتائج الكورس (أحدث محاولة مسلّمة لكل امتحان)
create or replace function public.get_my_course_results(p_course_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  if not (public.is_enrolled(p_course_id) or public.owns_course(p_course_id) or public.is_admin()) then
    raise exception 'Not allowed';
  end if;

  select coalesce(jsonb_agg(row_data order by position, created_at), '[]'::jsonb)
  into v_result
  from (
    select
      jsonb_build_object(
        'quiz_id', q.id,
        'title', q.title,
        'pass_percent', q.pass_percent,
        'questions_count', (select count(*) from public.quiz_questions qq where qq.quiz_id = q.id),
        'max_attempts', coalesce(q.max_attempts, 1),
        'attempts_count', (
          select count(*) from public.quiz_attempts x
          where x.quiz_id = q.id and x.student_id = v_uid and x.submitted_at is not null
        ),
        'status', case
          when a.id is null then 'not_attempted'
          when not a.results_released then 'pending_review'
          else 'released'
        end,
        'score', case when a.results_released then a.score else null end,
        'max_score', case when a.results_released then a.max_score else null end,
        'percent', case when a.results_released then a.percent else null end,
        'passed', case when a.results_released then a.passed else null end,
        'submitted_at', a.submitted_at,
        'released_at', case when a.results_released then a.released_at else null end
      ) as row_data,
      q.position as position,
      q.created_at as created_at
    from public.quizzes q
    left join lateral (
      select * from public.quiz_attempts a
      where a.quiz_id = q.id and a.student_id = v_uid and a.submitted_at is not null
      order by a.submitted_at desc, a.attempt_number desc
      limit 1
    ) a on true
    where q.course_id = p_course_id and q.is_published = true
  ) t;

  return v_result;
end;
$$;

revoke all on function public.get_my_course_results(uuid) from public;
grant execute on function public.get_my_course_results(uuid) to authenticated;

-- ============================================================
-- 3) الشهادات
-- ============================================================

-- 3.1 إعدادات الشهادة لكل كورس (المدرس/الأدمن يقدروا يعدّلوها)
alter table public.courses
  add column if not exists certificate_enabled       boolean not null default true,
  add column if not exists certificate_min_progress  int not null default 100,
  add column if not exists certificate_require_exams boolean not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'courses_certificate_min_progress_check') then
    alter table public.courses
      add constraint courses_certificate_min_progress_check
      check (certificate_min_progress between 0 and 100);
  end if;
end $$;

-- 3.2 جدول الشهادات
create table if not exists public.certificates (
  id                 uuid primary key default gen_random_uuid(),
  certificate_number text not null unique,
  verification_code  text not null unique,
  student_id         uuid not null references public.profiles(id) on delete cascade,
  course_id          uuid not null references public.courses(id) on delete cascade,
  issued_at          timestamptz not null default now(),
  language           text not null default 'ar' check (language in ('ar', 'en')),
  revoked_at         timestamptz,
  revoked_by         uuid references public.profiles(id) on delete set null,
  revoke_reason      text,
  unique (student_id, course_id)
);

create index if not exists certificates_student_idx on public.certificates(student_id, issued_at desc);
create index if not exists certificates_course_idx on public.certificates(course_id);

alter table public.certificates enable row level security;

drop policy if exists "certificates_select_allowed" on public.certificates;
create policy "certificates_select_allowed"
  on public.certificates for select to authenticated
  using (
    student_id = auth.uid()
    or public.is_admin()
    or public.owns_course(course_id)
  );

drop policy if exists "certificates_admin_all" on public.certificates;
create policy "certificates_admin_all"
  on public.certificates for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on public.certificates from anon;
grant select on public.certificates to authenticated;
grant select on public.certificates to service_role;

-- 3.3 فحص الاستحقاق (دالة داخلية — مش متاحة للاستدعاء المباشر)
create or replace function public.certificate_eligibility(p_student_id uuid, p_course_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_course     public.courses%rowtype;
  v_total      int := 0;
  v_completed  int := 0;
  v_percent    numeric := 0;
  v_quizzes    int := 0;
  v_passed     int := 0;
  v_required   int := 0;
  v_eligible   boolean := true;
  v_reason     text := null;
begin
  select * into v_course from public.courses where id = p_course_id;
  if not found then
    return jsonb_build_object('eligible', false, 'reason', 'course_not_found');
  end if;

  if not coalesce(v_course.certificate_enabled, true) then
    return jsonb_build_object('eligible', false, 'reason', 'disabled');
  end if;

  if not exists (
    select 1 from public.enrollments where student_id = p_student_id and course_id = p_course_id
  ) then
    return jsonb_build_object('eligible', false, 'reason', 'not_enrolled');
  end if;

  select count(*) into v_total
  from public.lessons l
  where l.course_id = p_course_id;

  select count(*) into v_completed
  from public.lesson_progress lp
  join public.lessons l on l.id = lp.lesson_id
  where lp.student_id = p_student_id
    and lp.course_id = p_course_id
    and l.course_id = p_course_id
    and lp.completed_at is not null;

  if v_total > 0 then
    v_percent := round((v_completed::numeric / v_total::numeric) * 100, 2);
    v_required := ceil(v_total::numeric * coalesce(v_course.certificate_min_progress, 100) / 100.0);
  else
    v_required := 0;
    v_eligible := false;
    v_reason := 'no_lessons';
  end if;

  if v_eligible and v_completed < v_required then
    v_eligible := false;
    v_reason := 'progress_incomplete';
  end if;

  if coalesce(v_course.certificate_require_exams, false) then
    select count(*) into v_quizzes
    from public.quizzes q
    where q.course_id = p_course_id and q.is_published;

    select count(*) into v_passed
    from public.quizzes q
    where q.course_id = p_course_id
      and q.is_published
      and exists (
        select 1 from public.quiz_attempts a
        where a.quiz_id = q.id
          and a.student_id = p_student_id
          and a.submitted_at is not null
          and a.results_released
          and a.passed
      );

    if v_eligible and v_passed < v_quizzes then
      v_eligible := false;
      v_reason := 'exams_incomplete';
    end if;
  end if;

  return jsonb_build_object(
    'eligible', v_eligible,
    'reason', v_reason,
    'percent', v_percent,
    'completed_lessons', v_completed,
    'total_lessons', v_total,
    'required_lessons', v_required,
    'required_percent', coalesce(v_course.certificate_min_progress, 100),
    'exams_required', coalesce(v_course.certificate_require_exams, false),
    'passed_exams', v_passed,
    'published_exams', v_quizzes
  );
end;
$$;

revoke all on function public.certificate_eligibility(uuid, uuid) from public, anon, authenticated;

-- 3.4 إصدار شهادة (idempotent — مش هتتكرر)
create or replace function public.issue_certificate_if_eligible(p_student_id uuid, p_course_id uuid)
returns public.certificates
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.certificates%rowtype;
  v_cert     public.certificates%rowtype;
  v_elig     jsonb;
  v_num      text;
  v_code     text;
  v_try      int := 0;
begin
  select * into v_existing
  from public.certificates
  where student_id = p_student_id and course_id = p_course_id;
  if found then
    return v_existing;
  end if;

  v_elig := public.certificate_eligibility(p_student_id, p_course_id);
  if not coalesce((v_elig ->> 'eligible')::boolean, false) then
    return null;
  end if;

  loop
    v_try := v_try + 1;
    v_num := 'UFQ-' || to_char(now(), 'YYYY') || '-' ||
             upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
    v_code := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
    begin
      insert into public.certificates (certificate_number, verification_code, student_id, course_id)
      values (v_num, v_code, p_student_id, p_course_id)
      on conflict (student_id, course_id) do nothing
      returning * into v_cert;
      exit;
    exception
      when unique_violation then
        if v_try >= 5 then
          raise;
        end if;
    end;
  end loop;

  if v_cert.id is null then
    select * into v_cert
    from public.certificates
    where student_id = p_student_id and course_id = p_course_id;
  end if;

  return v_cert;
end;
$$;

revoke all on function public.issue_certificate_if_eligible(uuid, uuid) from public, anon, authenticated;

-- 3.5 RPC: طالب يستلم شهادته (السيرفر هو اللي بيتحقق من الاستحقاق)
create or replace function public.claim_certificate(p_course_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_elig jsonb;
  v_cert public.certificates%rowtype;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_cert
  from public.certificates
  where student_id = v_uid and course_id = p_course_id;
  if found then
    return jsonb_build_object(
      'ok', true,
      'already_issued', true,
      'certificate_id', v_cert.id,
      'certificate_number', v_cert.certificate_number
    );
  end if;

  v_elig := public.certificate_eligibility(v_uid, p_course_id);
  if not coalesce((v_elig ->> 'eligible')::boolean, false) then
    return jsonb_build_object('ok', false, 'reason', v_elig ->> 'reason', 'eligibility', v_elig);
  end if;

  v_cert := public.issue_certificate_if_eligible(v_uid, p_course_id);
  if v_cert.id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_eligible', 'eligibility', v_elig);
  end if;

  return jsonb_build_object(
    'ok', true,
    'already_issued', false,
    'certificate_id', v_cert.id,
    'certificate_number', v_cert.certificate_number,
    'eligibility', v_elig
  );
end;
$$;

revoke all on function public.claim_certificate(uuid) from public, anon;
grant execute on function public.claim_certificate(uuid) to authenticated;

-- 3.6 RPC: قائمة شهادات الطالب + استحقاق كل كورس مشترك فيه
create or replace function public.get_my_certificates()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  into v_result
  from (
    select
      e.created_at,
      jsonb_build_object(
        'course_id', e.course_id,
        'course_title', c.title,
        'course_slug', c.slug,
        'teacher_name', tp.full_name,
        'enrolled_at', e.created_at,
        'eligibility', public.certificate_eligibility(v_uid, e.course_id),
        'certificate', case when cert.id is null then null else jsonb_build_object(
          'id', cert.id,
          'certificate_number', cert.certificate_number,
          'verification_code', cert.verification_code,
          'issued_at', cert.issued_at,
          'language', cert.language,
          'revoked_at', cert.revoked_at,
          'revoke_reason', cert.revoke_reason
        ) end
      ) as row_data
    from public.enrollments e
    join public.courses c on c.id = e.course_id
    left join public.profiles tp on tp.id = c.teacher_id
    left join public.certificates cert on cert.student_id = e.student_id and cert.course_id = e.course_id
    where e.student_id = v_uid
  ) t;

  return v_result;
end;
$$;

revoke all on function public.get_my_certificates() from public, anon;
grant execute on function public.get_my_certificates() to authenticated;

-- 3.7 RPC: تفاصيل شهادة (للطالب صاحبها أو مدرس الكورس أو الأدمن)
create or replace function public.get_certificate_detail(p_certificate_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_cert public.certificates%rowtype;
  v_row  record;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_cert from public.certificates where id = p_certificate_id;
  if not found then
    return null;
  end if;

  if not (v_cert.student_id = v_uid or public.is_admin() or public.owns_course(v_cert.course_id)) then
    raise exception 'Not allowed';
  end if;

  select
    c.title as course_title,
    c.slug as course_slug,
    tp.full_name as teacher_name,
    sp.full_name as student_name,
    sp.email as student_email
  into v_row
  from public.courses c
  left join public.profiles tp on tp.id = c.teacher_id
  left join public.profiles sp on sp.id = v_cert.student_id
  where c.id = v_cert.course_id;

  return jsonb_build_object(
    'id', v_cert.id,
    'certificate_number', v_cert.certificate_number,
    'verification_code', v_cert.verification_code,
    'issued_at', v_cert.issued_at,
    'language', v_cert.language,
    'revoked_at', v_cert.revoked_at,
    'revoke_reason', v_cert.revoke_reason,
    'student_name', coalesce(v_row.student_name, 'طالب'),
    'course_title', coalesce(v_row.course_title, 'كورس'),
    'course_slug', v_row.course_slug,
    'teacher_name', coalesce(v_row.teacher_name, 'مدرس معتمد')
  );
end;
$$;

revoke all on function public.get_certificate_detail(uuid) from public, anon;
grant execute on function public.get_certificate_detail(uuid) to authenticated;

-- 3.8 RPC: تحقق عام من الشهادة (بيانات محدودة بدون أي بيانات خاصة)
create or replace function public.verify_certificate(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if p_code is null or length(trim(p_code)) < 8 then
    return jsonb_build_object('found', false);
  end if;

  select jsonb_build_object(
    'found', true,
    'valid', c.revoked_at is null,
    'certificate_number', c.certificate_number,
    'student_name', p.full_name,
    'course_title', co.title,
    'teacher_name', tp.full_name,
    'issued_at', c.issued_at,
    'revoked_at', c.revoked_at,
    'status', case when c.revoked_at is null then 'valid' else 'revoked' end
  )
  into v_result
  from public.certificates c
  join public.profiles p on p.id = c.student_id
  join public.courses co on co.id = c.course_id
  left join public.profiles tp on tp.id = co.teacher_id
  where c.verification_code = trim(p_code);

  return coalesce(v_result, jsonb_build_object('found', false));
end;
$$;

revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;

-- 3.9 RPC: إلغاء شهادة (أدمن أو مدرس الكورس)
create or replace function public.revoke_certificate(p_certificate_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_cert public.certificates%rowtype;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_cert from public.certificates where id = p_certificate_id for update;
  if not found then
    raise exception 'Certificate not found';
  end if;

  if not (public.is_admin() or public.owns_course(v_cert.course_id)) then
    raise exception 'Not allowed';
  end if;

  update public.certificates
     set revoked_at = coalesce(revoked_at, now()),
         revoked_by = coalesce(revoked_by, v_uid),
         revoke_reason = nullif(btrim(coalesce(p_reason, '')), '')
   where id = p_certificate_id;

  return jsonb_build_object('ok', true, 'certificate_number', v_cert.certificate_number);
end;
$$;

revoke all on function public.revoke_certificate(uuid, text) from public, anon;
grant execute on function public.revoke_certificate(uuid, text) to authenticated;

-- ============================================================
-- 4) الإشعارات
-- ============================================================
create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  type        text not null,
  title       text not null,
  body        text,
  link        text,
  dedupe_key  text not null,
  read_at     timestamptz,
  created_at  timestamptz not null default now(),
  unique (user_id, dedupe_key)
);

create index if not exists notifications_user_idx
  on public.notifications(user_id, created_at desc);
create index if not exists notifications_unread_idx
  on public.notifications(user_id) where read_at is null;

alter table public.notifications enable row level security;

drop policy if exists "notifications_select_own_or_admin" on public.notifications;
create policy "notifications_select_own_or_admin"
  on public.notifications for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "notifications_admin_all" on public.notifications;
create policy "notifications_admin_all"
  on public.notifications for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on public.notifications from anon;
grant select, insert, update, delete on public.notifications to authenticated;
grant select on public.notifications to service_role;

-- 4.1 دالة داخلية لإنشاء إشعار بدون تكرار
create or replace function public.create_notification(
  p_user_id    uuid,
  p_type       text,
  p_title      text,
  p_body       text,
  p_link       text,
  p_dedupe_key text
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.notifications (user_id, type, title, body, link, dedupe_key)
  values (p_user_id, left(coalesce(p_type, 'general'), 60), left(coalesce(p_title, ''), 200),
          left(p_body, 1000), p_link, p_dedupe_key)
  on conflict (user_id, dedupe_key) do nothing;
$$;

revoke all on function public.create_notification(uuid, text, text, text, text, text) from public, anon, authenticated;

-- 4.2 RPCs: تحديد كمقروء
create or replace function public.mark_notification_read(p_notification_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;
  update public.notifications
     set read_at = coalesce(read_at, now())
   where id = p_notification_id and user_id = v_uid;
  return found;
end;
$$;

revoke all on function public.mark_notification_read(uuid) from public, anon;
grant execute on function public.mark_notification_read(uuid) to authenticated;

create or replace function public.mark_all_notifications_read()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_count int := 0;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;
  update public.notifications
     set read_at = now()
   where user_id = v_uid and read_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.mark_all_notifications_read() from public, anon;
grant execute on function public.mark_all_notifications_read() to authenticated;

-- 4.3 RPC: إرسال إعلان إداري (للأدمن فقط — بيتحقق جوه الدالة)
create or replace function public.send_admin_announcement(
  p_title    text,
  p_body     text,
  p_audience text default 'all'
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title    text := btrim(coalesce(p_title, ''));
  v_body     text := nullif(btrim(coalesce(p_body, '')), '');
  v_audience text := coalesce(nullif(btrim(p_audience), ''), 'all');
  v_batch    text := gen_random_uuid()::text;
  v_count    int := 0;
begin
  if not public.is_admin() then
    raise exception 'Admins only';
  end if;
  if v_title = '' then
    raise exception 'Title is required';
  end if;
  if v_audience not in ('all', 'students', 'teachers') then
    raise exception 'Invalid audience';
  end if;

  insert into public.notifications (user_id, type, title, body, link, dedupe_key)
  select p.id,
         'admin_announcement',
         left(v_title, 200),
         left(v_body, 1000),
         null,
         'announcement:' || v_batch || ':' || p.id
  from public.profiles p
  where (v_audience = 'all')
     or (v_audience = 'students' and p.role = 'student')
     or (v_audience = 'teachers' and p.role = 'teacher');

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.send_admin_announcement(text, text, text) from public, anon;
grant execute on function public.send_admin_announcement(text, text, text) to authenticated;

-- ============================================================
-- 5) طلبات تحويل الأرباح من المدرس
--    المدرس يطلب تحويل من رصيده المتاح (بعد خصم التحويلات والطلبات المعلقة)
--    الأدمن يراجع الطلب ويأكده (يتحول paid) أو يرفضه (يتشال).
-- ============================================================
create or replace function public.request_payout(
  p_amount  numeric,
  p_method  text default null,
  p_details text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid       uuid := auth.uid();
  v_role      text;
  v_approved  boolean := false;
  v_earned    numeric := 0;
  v_paid      numeric := 0;
  v_pending   numeric := 0;
  v_available numeric := 0;
  v_amount    numeric;
  v_id        uuid;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select role::text into v_role from public.profiles where id = v_uid;
  select coalesce(is_approved, false) into v_approved from public.teacher_profiles where id = v_uid;
  if v_role is distinct from 'teacher' or not v_approved then
    raise exception 'Not an approved teacher';
  end if;

  if p_amount is null or p_amount <= 0 or p_amount <> p_amount then
    raise exception 'Invalid amount';
  end if;
  v_amount := round(p_amount, 2);
  if v_amount < 1 then
    raise exception 'Invalid amount';
  end if;

  select coalesce(sum(o.teacher_share), 0) into v_earned
  from public.orders o
  join public.courses c on c.id = o.course_id
  where c.teacher_id = v_uid and o.status = 'paid';

  select
    coalesce(sum(amount) filter (where status = 'paid'), 0),
    coalesce(sum(amount) filter (where status = 'pending'), 0)
  into v_paid, v_pending
  from public.payouts
  where teacher_id = v_uid;

  v_available := round(v_earned - v_paid - v_pending, 2);
  if v_amount > v_available + 0.005 then
    raise exception 'Amount exceeds available balance';
  end if;

  insert into public.payouts (teacher_id, amount, method, note, status, created_by, paid_at)
  values (
    v_uid,
    v_amount,
    nullif(left(btrim(coalesce(p_method, '')), 100), ''),
    nullif(left(btrim(coalesce(p_details, '')), 500), ''),
    'pending',
    v_uid,
    null
  )
  returning id into v_id;

  return jsonb_build_object(
    'ok', true,
    'payout_id', v_id,
    'amount', v_amount,
    'available_after', round(v_available - v_amount, 2)
  );
end;
$$;

revoke all on function public.request_payout(numeric, text, text) from public, anon;
grant execute on function public.request_payout(numeric, text, text) to authenticated;

-- ============================================================
-- 6) Triggers: توليد الإشعارات + إصدار الشهادات تلقائيًا
-- ============================================================

-- 6.1 شهادة تلقائية عند إكمال درس
create or replace function public.trg_lesson_progress_certificate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.completed_at is not null then
    perform public.issue_certificate_if_eligible(new.student_id, new.course_id);
  end if;
  return new;
end;
$$;

drop trigger if exists lesson_progress_certificate_trg on public.lesson_progress;
create trigger lesson_progress_certificate_trg
  after insert or update of completed_at on public.lesson_progress
  for each row execute function public.trg_lesson_progress_certificate();

-- 6.2 شهادة تلقائية عند إظهار نتيجة امتحان (لو الامتحانات مطلوبة)
create or replace function public.trg_quiz_attempt_certificate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course uuid;
begin
  if new.results_released and not old.results_released and new.submitted_at is not null then
    select course_id into v_course from public.quizzes where id = new.quiz_id;
    if v_course is not null then
      perform public.issue_certificate_if_eligible(new.student_id, v_course);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists quiz_attempt_certificate_trg on public.quiz_attempts;
create trigger quiz_attempt_certificate_trg
  after update of results_released on public.quiz_attempts
  for each row execute function public.trg_quiz_attempt_certificate();

-- 6.3 إشعار عند نشر درس جديد
create or replace function public.trg_notify_new_lesson()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course  public.courses%rowtype;
  v_student uuid;
begin
  select * into v_course from public.courses where id = new.course_id;
  if found and v_course.status = 'published' then
    for v_student in select student_id from public.enrollments where course_id = new.course_id loop
      perform public.create_notification(
        v_student,
        'new_lesson',
        'درس جديد: ' || new.title,
        'تمت إضافة درس جديد في كورس ' || v_course.title,
        '/learn/' || new.course_id || '?lesson=' || new.id,
        'lesson:' || new.id
      );
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists lessons_notify_new_trg on public.lessons;
create trigger lessons_notify_new_trg
  after insert on public.lessons
  for each row execute function public.trg_notify_new_lesson();

-- 6.4 إشعار عند نشر امتحان جديد
create or replace function public.trg_notify_new_quiz()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_student uuid;
  v_changed boolean := false;
begin
  if tg_op = 'INSERT' then
    v_changed := coalesce(new.is_published, false);
  else
    v_changed := coalesce(new.is_published, false) and not coalesce(old.is_published, false);
  end if;
  if v_changed then
    for v_student in select student_id from public.enrollments where course_id = new.course_id loop
      perform public.create_notification(
        v_student,
        'new_quiz',
        'امتحان جديد: ' || new.title,
        'امتحان جديد متاح دلوقتي في كورسك',
        '/learn/' || new.course_id || '/quiz/' || new.id,
        'quiz:' || new.id
      );
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists quizzes_notify_new_trg on public.quizzes;
create trigger quizzes_notify_new_trg
  after insert or update of is_published on public.quizzes
  for each row execute function public.trg_notify_new_quiz();

-- 6.5 إشعار عند إظهار نتيجة امتحان
create or replace function public.trg_notify_quiz_result()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_quiz public.quizzes%rowtype;
begin
  if new.results_released and not old.results_released and new.submitted_at is not null then
    select * into v_quiz from public.quizzes where id = new.quiz_id;
    if found then
      perform public.create_notification(
        new.student_id,
        'exam_result',
        'نتيجة امتحان: ' || v_quiz.title,
        'ظهرت نتيجتك — النسبة ' || round(coalesce(new.percent, 0))::text || '%'
          || case when new.passed then ' (ناجح 🎉)' else ' (لم ينجح)' end,
        '/learn/' || v_quiz.course_id || '/quiz/' || v_quiz.id,
        'quiz_result:' || new.id
      );
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists quiz_attempts_notify_result_trg on public.quiz_attempts;
create trigger quiz_attempts_notify_result_trg
  after update of results_released on public.quiz_attempts
  for each row execute function public.trg_notify_quiz_result();

-- 6.6 إشعار عند إصدار شهادة
create or replace function public.trg_notify_certificate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
begin
  select title into v_title from public.courses where id = new.course_id;
  perform public.create_notification(
    new.student_id,
    'certificate',
    'مبروك! شهادتك جاهزة 🎓',
    coalesce(v_title, 'كورسك'),
    '/certificates/' || new.id,
    'certificate:' || new.id
  );
  return new;
end;
$$;

drop trigger if exists certificates_notify_trg on public.certificates;
create trigger certificates_notify_trg
  after insert on public.certificates
  for each row execute function public.trg_notify_certificate();

-- 6.7 إشعار للطالب عند تأكيد الدفع
create or replace function public.trg_notify_order_paid()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    select title into v_title from public.courses where id = new.course_id;
    perform public.create_notification(
      new.student_id,
      'order_paid',
      'تم تأكيد الدفع وتفعيل الكورس 🎉',
      coalesce(v_title, 'الكورس بتاعك') || ' بقى متاح في حسابك',
      '/learn/' || new.course_id,
      'order_paid:' || new.id
    );
  end if;
  return new;
end;
$$;

drop trigger if exists orders_notify_paid_trg on public.orders;
create trigger orders_notify_paid_trg
  after update of status on public.orders
  for each row execute function public.trg_notify_order_paid();

-- 6.8 إشعار للمدرس عند اشتراك طالب جديد
create or replace function public.trg_notify_new_enrollment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course public.courses%rowtype;
  v_name   text;
begin
  select * into v_course from public.courses where id = new.course_id;
  if found then
    select full_name into v_name from public.profiles where id = new.student_id;
    perform public.create_notification(
      v_course.teacher_id,
      'new_enrollment',
      'طالب جديد اشترك في كورسك 🎓',
      coalesce(v_name, 'طالب') || ' اشترك في ' || v_course.title,
      '/teacher/courses/' || new.course_id || '/students',
      'enrollment:' || new.id
    );
  end if;
  return new;
end;
$$;

drop trigger if exists enrollments_notify_new_trg on public.enrollments;
create trigger enrollments_notify_new_trg
  after insert on public.enrollments
  for each row execute function public.trg_notify_new_enrollment();

-- 6.9 إشعار للمدرس عند إتمام تحويل الأرباح
create or replace function public.trg_notify_payout_paid()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_changed boolean := false;
begin
  if tg_op = 'INSERT' then
    v_changed := new.status = 'paid';
  else
    v_changed := new.status = 'paid' and old.status is distinct from 'paid';
  end if;

  if not v_changed then
    return new;
  end if;

  perform public.create_notification(
    new.teacher_id,
    'payout_paid',
    'تم تحويل أرباحك 💸',
    'تم تسجيل تحويل بمبلغ ' || round(new.amount, 2)::text || ' ج.م',
    '/teacher/earnings',
    'payout:' || new.id
  );
  return new;
end;
$$;

drop trigger if exists payouts_notify_paid_trg on public.payouts;
create trigger payouts_notify_paid_trg
  after insert or update of status on public.payouts
  for each row execute function public.trg_notify_payout_paid();

-- 6.10 إشعارات الواجبات (لو patch_assignments.sql متشغّل)
create or replace function public.trg_notify_assignment_published()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_student uuid;
  v_course  text;
  v_changed boolean := false;
begin
  if tg_op = 'INSERT' then
    v_changed := coalesce(new.is_published, false);
  else
    v_changed := coalesce(new.is_published, false) and not coalesce(old.is_published, false);
  end if;
  if v_changed then
    select title into v_course from public.courses where id = new.course_id;
    for v_student in select student_id from public.enrollments where course_id = new.course_id loop
      perform public.create_notification(
        v_student,
        'new_assignment',
        'واجب جديد: ' || new.title,
        'واجب جديد متاح في كورس ' || coalesce(v_course, ''),
        '/learn/' || new.course_id || '/assignments/' || new.id,
        'assignment:' || new.id
      );
    end loop;
  end if;
  return new;
end;
$$;

create or replace function public.trg_notify_assignment_submission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_teacher uuid;
  v_course  uuid;
  v_title   text;
  v_name    text;
begin
  select a.title, a.course_id, c.teacher_id
    into v_title, v_course, v_teacher
  from public.assignments a
  join public.courses c on c.id = a.course_id
  where a.id = new.assignment_id;
  if v_teacher is not null then
    select full_name into v_name from public.profiles where id = new.student_id;
    perform public.create_notification(
      v_teacher,
      'assignment_submission',
      'تسليم جديد للواجب: ' || coalesce(v_title, ''),
      coalesce(v_name, 'طالب') || ' سلّم واجب جديد',
      '/teacher/assignments/' || new.assignment_id,
      'assignment_submission:' || new.id
    );
  end if;
  return new;
end;
$$;

create or replace function public.trg_notify_assignment_reviewed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title  text;
  v_course uuid;
begin
  if new.reviewed_at is not null and (old.reviewed_at is null or old.reviewed_at is distinct from new.reviewed_at) then
    select a.title, a.course_id into v_title, v_course
    from public.assignments a where a.id = new.assignment_id;
    perform public.create_notification(
      new.student_id,
      'assignment_grade',
      'تم تصحيح الواجب: ' || coalesce(v_title, ''),
      coalesce(new.grade::text, '—') || ' درجة' || coalesce(' — ' || nullif(btrim(new.feedback), ''), ''),
      '/learn/' || v_course || '/assignments/' || new.assignment_id,
      'assignment_grade:' || new.id
    );
  end if;
  return new;
end;
$$;

do $$
begin
  if to_regclass('public.assignments') is not null then
    execute 'drop trigger if exists assignments_notify_published_trg on public.assignments';
    execute 'create trigger assignments_notify_published_trg
      after insert or update of is_published on public.assignments
      for each row execute function public.trg_notify_assignment_published()';
  end if;

  if to_regclass('public.assignment_submissions') is not null then
    execute 'drop trigger if exists assignment_submissions_notify_new_trg on public.assignment_submissions';
    execute 'create trigger assignment_submissions_notify_new_trg
      after insert on public.assignment_submissions
      for each row execute function public.trg_notify_assignment_submission()';

    execute 'drop trigger if exists assignment_submissions_notify_reviewed_trg on public.assignment_submissions';
    execute 'create trigger assignment_submissions_notify_reviewed_trg
      after update of reviewed_at on public.assignment_submissions
      for each row execute function public.trg_notify_assignment_reviewed()';
  end if;
end $$;

-- ============================================================
-- 7) Grants إضافية (المستخدم النهائي فقط للـ RPCs)
-- ============================================================
grant execute on function public.get_my_certificates() to authenticated;
grant execute on function public.get_certificate_detail(uuid) to authenticated;
grant execute on function public.claim_certificate(uuid) to authenticated;
grant execute on function public.verify_certificate(text) to anon, authenticated;
grant execute on function public.revoke_certificate(uuid, text) to authenticated;
grant execute on function public.mark_notification_read(uuid) to authenticated;
grant execute on function public.mark_all_notifications_read() to authenticated;
grant execute on function public.send_admin_announcement(text, text, text) to authenticated;
grant execute on function public.request_payout(numeric, text, text) to authenticated;
grant execute on function public.get_my_quiz_history(uuid) to authenticated;
grant execute on function public.get_my_active_attempt(uuid) to authenticated;
grant execute on function public.start_quiz_attempt(uuid) to authenticated;
grant execute on function public.save_quiz_progress(uuid, uuid, jsonb, jsonb) to authenticated;
grant execute on function public.submit_quiz_attempt(uuid, jsonb, jsonb, uuid) to authenticated;
grant execute on function public.delete_course(uuid) to authenticated;

commit;

-- ============================================================
-- ملاحظات بعد التشغيل:
--  - الطالب يقدر يستلم شهادته من /certificates أو تلقائيًا عند إكمال الشروط.
--  - المدرس يطلب تحويل أرباحه من /teacher/earnings والأدمن يأكده من /admin/payouts.
--  - التحقق العام من الشهادات: /verify/<verification_code>
-- ============================================================
