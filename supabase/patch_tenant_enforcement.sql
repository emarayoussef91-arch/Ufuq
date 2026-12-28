-- ============================================================
--  أُفُق · Ufuq — Patch: Tenant Enforcement for SECURITY DEFINER RPCs
--  Run LAST (after schema.sql, every legacy patch, and patch_multitenant.sql).
--  Idempotent, non-destructive, backward-compatible signatures.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- 1) tenant_id columns for all remaining tenant-scoped tables
-- ------------------------------------------------------------
alter table public.quizzes
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);
alter table public.quiz_questions
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);
alter table public.quiz_attempts
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);
alter table public.certificates
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);
alter table public.notifications
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);
alter table public.lesson_progress
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);
alter table public.assignments
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);
alter table public.assignment_submissions
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);
alter table public.live_sessions
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);
alter table public.live_session_links
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);
alter table public.daily_visits
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);
alter table public.site_settings
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);
alter table public.verification_codes
  add column if not exists tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'
  references public.tenants(id);

-- daily_visits was keyed by date only; scope the counter per tenant.
do $$
declare
  v_pk text;
begin
  select conname into v_pk
  from pg_constraint
  where conrelid = 'public.daily_visits'::regclass and contype = 'p';
  if v_pk is not null and v_pk <> 'daily_visits_pkey' then
    execute format('alter table public.daily_visits drop constraint %I', v_pk);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.daily_visits'::regclass and contype = 'p'
  ) then
    alter table public.daily_visits add constraint daily_visits_pkey primary key (tenant_id, visit_date);
  elsif v_pk = 'daily_visits_pkey' then
    -- Upgrade the legacy single-column primary key (visit_date) to (tenant_id, visit_date).
    if (
      select count(*) from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
      where c.conrelid = 'public.daily_visits'::regclass and c.contype = 'p'
    ) = 1 then
      alter table public.daily_visits drop constraint daily_visits_pkey;
      alter table public.daily_visits add constraint daily_visits_pkey primary key (tenant_id, visit_date);
    end if;
  end if;
end $$;

-- Backfill child rows from their tenant-scoped parents.
update public.quizzes q set tenant_id = c.tenant_id
from public.courses c where q.course_id = c.id and q.tenant_id is distinct from c.tenant_id;

update public.quiz_questions qq set tenant_id = q.tenant_id
from public.quizzes q where qq.quiz_id = q.id and qq.tenant_id is distinct from q.tenant_id;

update public.quiz_attempts a set tenant_id = q.tenant_id
from public.quizzes q where a.quiz_id = q.id and a.tenant_id is distinct from q.tenant_id;

update public.certificates cert set tenant_id = c.tenant_id
from public.courses c where cert.course_id = c.id and cert.tenant_id is distinct from c.tenant_id;

update public.notifications n set tenant_id = p.tenant_id
from public.profiles p where n.user_id = p.id and n.tenant_id is distinct from p.tenant_id;

update public.lesson_progress lp set tenant_id = c.tenant_id
from public.courses c where lp.course_id = c.id and lp.tenant_id is distinct from c.tenant_id;

update public.assignments a set tenant_id = c.tenant_id
from public.courses c where a.course_id = c.id and a.tenant_id is distinct from c.tenant_id;

update public.assignment_submissions s set tenant_id = a.tenant_id
from public.assignments a where s.assignment_id = a.id and s.tenant_id is distinct from a.tenant_id;

update public.live_sessions ls set tenant_id = c.tenant_id
from public.courses c where ls.course_id = c.id and ls.tenant_id is distinct from c.tenant_id;

update public.live_session_links l set tenant_id = s.tenant_id
from public.live_sessions s where l.session_id = s.id and l.tenant_id is distinct from s.tenant_id;

update public.verification_codes vc set tenant_id = p.tenant_id
from public.profiles p where vc.user_id = p.id and vc.tenant_id is distinct from p.tenant_id;

create index if not exists quizzes_tenant_course_idx on public.quizzes(tenant_id, course_id);
create index if not exists quiz_questions_tenant_quiz_idx on public.quiz_questions(tenant_id, quiz_id);
create index if not exists quiz_attempts_tenant_quiz_idx on public.quiz_attempts(tenant_id, quiz_id, student_id);
create index if not exists certificates_tenant_idx on public.certificates(tenant_id);
create index if not exists notifications_tenant_user_idx on public.notifications(tenant_id, user_id, created_at desc);
create index if not exists lesson_progress_tenant_idx on public.lesson_progress(tenant_id, student_id);
create index if not exists assignments_tenant_course_idx on public.assignments(tenant_id, course_id);
create index if not exists assignment_submissions_tenant_idx on public.assignment_submissions(tenant_id, assignment_id);
create index if not exists live_sessions_tenant_idx on public.live_sessions(tenant_id, course_id);
create index if not exists live_session_links_tenant_idx on public.live_session_links(tenant_id);
create index if not exists daily_visits_tenant_idx on public.daily_visits(tenant_id, visit_date);
create index if not exists site_settings_tenant_idx on public.site_settings(tenant_id);
create index if not exists verification_codes_tenant_target_idx
  on public.verification_codes(tenant_id, target, created_at desc);

-- ------------------------------------------------------------
-- 2) Protect tenant_id + restrictive RLS on the remaining tables
-- ------------------------------------------------------------
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'quizzes', 'quiz_questions', 'quiz_attempts', 'certificates', 'notifications',
    'lesson_progress', 'assignments', 'assignment_submissions',
    'live_sessions', 'live_session_links', 'daily_visits', 'verification_codes'
  ] loop
    execute format('alter table public.%I enable row level security', tbl);

    execute format('drop trigger if exists %I_protect_tenant_trg on public.%I', tbl, tbl);
    execute format(
      'create trigger %I_protect_tenant_trg before insert or update on public.%I for each row execute function public.protect_tenant_id()',
      tbl, tbl
    );

    execute format('drop policy if exists %I_tenant_isolation on public.%I', tbl, tbl);
    execute format(
      'create policy %I_tenant_isolation on public.%I as restrictive for all to anon, authenticated using (tenant_id = public.current_tenant_id()) with check (tenant_id = public.current_tenant_id())',
      tbl, tbl
    );
  end loop;
end $$;

-- site_settings is a global singleton row (id = 1) that every tenant must be
-- able to read for manual payment details. Writes stay scoped to its owning tenant.
alter table public.site_settings enable row level security;

drop trigger if exists site_settings_protect_tenant_trg on public.site_settings;
create trigger site_settings_protect_tenant_trg
  before insert or update on public.site_settings
  for each row execute function public.protect_tenant_id();

drop policy if exists site_settings_tenant_isolation on public.site_settings;
create policy site_settings_tenant_isolation
  on public.site_settings as restrictive for select
  to anon, authenticated
  using (id = 1);

drop policy if exists site_settings_tenant_write on public.site_settings;
drop policy if exists site_settings_tenant_insert on public.site_settings;
drop policy if exists site_settings_tenant_update on public.site_settings;
drop policy if exists site_settings_tenant_delete on public.site_settings;
create policy site_settings_tenant_insert
  on public.site_settings as restrictive for insert
  to authenticated
  with check (tenant_id = public.current_tenant_id());
create policy site_settings_tenant_update
  on public.site_settings as restrictive for update
  to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());
create policy site_settings_tenant_delete
  on public.site_settings as restrictive for delete
  to authenticated
  using (tenant_id = public.current_tenant_id());

-- ------------------------------------------------------------
-- 3) Assignments
-- ------------------------------------------------------------
create or replace function public.guard_course_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.tenant_id := public.current_tenant_id();
    elsif new.tenant_id is distinct from old.tenant_id then
      raise exception 'Cross-tenant move is forbidden';
    end if;

    if not public.is_admin() then
      if tg_op = 'INSERT' then
        new.status := 'draft';
        new.rejection_reason := null;
        new.published_at := null;
      elsif tg_op = 'UPDATE' then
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
  end if;
  return new;
end;
$$;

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
      and a.tenant_id = public.current_tenant_id()
      and public.owns_course(a.course_id)
  );
$$;

revoke all on function public.owns_assignment(uuid) from public;
grant execute on function public.owns_assignment(uuid) to authenticated;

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
  v_tenant   uuid := public.current_tenant_id();
  v_a        public.assignments%rowtype;
  v_existing public.assignment_submissions%rowtype;
  v_text     text := nullif(btrim(coalesce(p_answer_text, '')), '');
  v_file     text := nullif(btrim(coalesce(p_file_url, '')), '');
  v_id       uuid;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_a
  from public.assignments
  where id = p_assignment_id and tenant_id = v_tenant;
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
  where assignment_id = p_assignment_id
    and student_id = v_uid
    and tenant_id = v_tenant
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
     where id = v_existing.id and tenant_id = v_tenant
    returning id into v_id;
  else
    if v_text is null and v_file is null then
      raise exception 'Empty submission';
    end if;

    insert into public.assignment_submissions (tenant_id, assignment_id, student_id, answer_text, file_url)
    values (v_tenant, p_assignment_id, v_uid, v_text, v_file)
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
-- 4) Live sessions
-- ------------------------------------------------------------
create or replace function public.owns_live_session(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.live_sessions s
    where s.id = p_session_id
      and s.tenant_id = public.current_tenant_id()
      and public.owns_course(s.course_id)
  );
$$;

revoke all on function public.owns_live_session(uuid) from public;
grant execute on function public.owns_live_session(uuid) to authenticated;

create or replace function public.get_live_join_link(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid       uuid := auth.uid();
  v_tenant    uuid := public.current_tenant_id();
  v_course_id uuid;
  v_start     timestamptz;
  v_end       timestamptz;
  v_link      text;
  v_passcode  text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'auth');
  end if;

  select s.course_id, s.start_at, s.end_at
    into v_course_id, v_start, v_end
  from public.live_sessions s
  where s.id = p_session_id and s.tenant_id = v_tenant;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if public.owns_course(v_course_id) or public.is_admin() then
    null;
  elsif public.is_enrolled(v_course_id) then
    if now() < v_start then
      return jsonb_build_object('ok', false, 'reason', 'not_started', 'start_at', v_start);
    end if;
    if now() >= v_end then
      return jsonb_build_object('ok', false, 'reason', 'ended');
    end if;
  else
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;

  select l.zoom_link, l.passcode
    into v_link, v_passcode
  from public.live_session_links l
  where l.session_id = p_session_id and l.tenant_id = v_tenant;

  if v_link is null then
    return jsonb_build_object('ok', false, 'reason', 'no_link');
  end if;

  return jsonb_build_object('ok', true, 'zoom_link', v_link, 'passcode', v_passcode);
end;
$$;

revoke all on function public.get_live_join_link(uuid) from public, anon;
grant execute on function public.get_live_join_link(uuid) to authenticated;

-- ------------------------------------------------------------
-- 5) Site visits (tenant-scoped counters)
-- ------------------------------------------------------------
create or replace function public.increment_site_visit()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today  date := (now() at time zone 'Africa/Cairo')::date;
  v_tenant uuid := public.current_tenant_id();
begin
  insert into public.site_settings (id, tenant_id, total_visits)
  values (1, v_tenant, 1)
  on conflict (id) do update
    set total_visits = public.site_settings.total_visits + 1
    where public.site_settings.tenant_id = v_tenant;

  insert into public.daily_visits (tenant_id, visit_date, visits)
  values (v_tenant, v_today, 1)
  on conflict (tenant_id, visit_date) do update
    set visits = public.daily_visits.visits + 1;
end;
$$;

revoke all on function public.increment_site_visit() from public;
grant execute on function public.increment_site_visit() to anon, authenticated;

-- ------------------------------------------------------------
-- 6) Online payments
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
declare
  v_tenant uuid := public.current_tenant_id();
begin
  if auth.uid() is null then
    raise exception 'You must be logged in';
  end if;

  update public.orders
     set payment_reference = p_reference
   where id = p_order_id
     and tenant_id = v_tenant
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

  select * into v_order
  from public.orders
  where payment_method = 'paymob' and payment_reference = v_ref
  order by created_at desc
  limit 1
  for update;

  if not found then
    raise exception 'Order not found or not pending';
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

revoke all on function public.confirm_online_order(text, text) from public, anon, authenticated;
grant execute on function public.confirm_online_order(text, text) to service_role;

create or replace function public.orders_after_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'paid' and old.status <> 'paid' then
    insert into public.enrollments (tenant_id, student_id, course_id, order_id)
    values (new.tenant_id, new.student_id, new.course_id, new.id)
    on conflict (student_id, course_id) do nothing;
  end if;
  return new;
end;
$$;

-- ------------------------------------------------------------
-- 7) Course deletion
-- ------------------------------------------------------------
create or replace function public.delete_course(p_course_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_tenant  uuid := public.current_tenant_id();
  v_course  public.courses%rowtype;
  v_orders  int := 0;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_course
  from public.courses
  where id = p_course_id and tenant_id = v_tenant
  for update;
  if not found then
    raise exception 'Course not found';
  end if;

  if not (public.is_admin() or v_course.teacher_id = v_uid) then
    raise exception 'Not allowed';
  end if;

  select count(*) into v_orders
  from public.orders
  where course_id = p_course_id and tenant_id = v_tenant;

  begin
    if to_regclass('storage.objects') is not null then
      delete from storage.objects o
       where (o.bucket_id = 'course-files' and (o.name like p_course_id::text || '/%'))
          or (o.bucket_id = 'receipts' and exists (
                select 1 from public.orders ord
                where ord.course_id = p_course_id
                  and ord.tenant_id = v_tenant
                  and ord.receipt_url = o.name
              ))
          or (o.bucket_id = 'assignment-files' and exists (
                select 1
                from public.assignment_submissions s
                join public.assignments a on a.id = s.assignment_id and a.tenant_id = s.tenant_id
                where a.course_id = p_course_id
                  and a.tenant_id = v_tenant
                  and s.file_url = o.name
              ))
          or (o.bucket_id = 'quiz-answers' and exists (
                select 1 from public.quizzes q
                where q.course_id = p_course_id
                  and q.tenant_id = v_tenant
                  and o.name like q.id::text || '/%'
              ));
    end if;
  exception
    when others then
      null;
  end;

  delete from public.orders where course_id = p_course_id and tenant_id = v_tenant;
  delete from public.courses where id = p_course_id and tenant_id = v_tenant;

  return jsonb_build_object(
    'ok', true,
    'deleted_orders', v_orders,
    'course_title', v_course.title
  );
end;
$$;

revoke all on function public.delete_course(uuid) from public, anon;
grant execute on function public.delete_course(uuid) to authenticated;

-- ------------------------------------------------------------
-- 8) Quizzes / exams RPCs
-- ------------------------------------------------------------
drop function if exists public.submit_quiz_attempt(uuid, jsonb);
drop function if exists public.submit_quiz_attempt(uuid, jsonb, jsonb);

create or replace function public.get_quiz_for_student(p_quiz_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tenant    uuid := public.current_tenant_id();
  v_quiz      public.quizzes%rowtype;
  v_questions jsonb;
begin
  select * into v_quiz
  from public.quizzes
  where id = p_quiz_id and tenant_id = v_tenant;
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
  where q.quiz_id = p_quiz_id and q.tenant_id = v_tenant;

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

create or replace function public.finalize_quiz_attempt(p_attempt_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant   uuid := public.current_tenant_id();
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
  select * into v_a
  from public.quiz_attempts
  where id = p_attempt_id and tenant_id = v_tenant
  for update;
  if not found then
    return;
  end if;
  if v_a.submitted_at is not null then
    return;
  end if;

  select * into v_quiz
  from public.quizzes
  where id = v_a.quiz_id and tenant_id = v_tenant;

  for v_q in
    select id, question_type, options, correct_option, points
    from public.quiz_questions
    where quiz_id = v_a.quiz_id and tenant_id = v_tenant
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
   where id = v_a.id and tenant_id = v_tenant;
end;
$$;

revoke all on function public.finalize_quiz_attempt(uuid) from public, anon, authenticated;

create or replace function public.start_quiz_attempt(p_quiz_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid       uuid := auth.uid();
  v_tenant    uuid := public.current_tenant_id();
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

  select * into v_quiz
  from public.quizzes
  where id = p_quiz_id and tenant_id = v_tenant;
  if not found then
    raise exception 'Quiz not found';
  end if;
  if not v_quiz.is_published then
    raise exception 'Quiz is not published';
  end if;
  if not public.is_enrolled(v_quiz.course_id) then
    raise exception 'Not enrolled';
  end if;
  if not exists (
    select 1 from public.quiz_questions
    where quiz_id = p_quiz_id and tenant_id = v_tenant
  ) then
    raise exception 'Quiz has no questions';
  end if;

  select * into v_attempt
  from public.quiz_attempts
  where quiz_id = p_quiz_id
    and student_id = v_uid
    and tenant_id = v_tenant
    and submitted_at is null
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
  where quiz_id = p_quiz_id
    and student_id = v_uid
    and tenant_id = v_tenant
    and submitted_at is not null;

  if v_submitted >= coalesce(v_quiz.max_attempts, 1) then
    raise exception 'Max attempts reached';
  end if;

  v_expires := case
    when v_quiz.time_limit_minutes is not null
      then now() + make_interval(mins => v_quiz.time_limit_minutes)
    else null
  end;

  insert into public.quiz_attempts
    (tenant_id, quiz_id, student_id, answers, answer_files, started_at, expires_at, attempt_number, created_at)
  values
    (v_tenant, p_quiz_id, v_uid, '{}'::jsonb, '{}'::jsonb, now(), v_expires, v_next, now())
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
  v_tenant   uuid := public.current_tenant_id();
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
  where id = p_attempt_id
    and quiz_id = p_quiz_id
    and student_id = v_uid
    and tenant_id = v_tenant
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
    select id, question_type, options
    from public.quiz_questions
    where quiz_id = p_quiz_id and tenant_id = v_tenant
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
   where id = v_attempt.id and tenant_id = v_tenant;

  return jsonb_build_object('ok', true, 'saved_at', now());
end;
$$;

revoke all on function public.save_quiz_progress(uuid, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_quiz_progress(uuid, uuid, jsonb, jsonb) to authenticated;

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
  v_tenant    uuid := public.current_tenant_id();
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

  select * into v_quiz
  from public.quizzes
  where id = p_quiz_id and tenant_id = v_tenant;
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
    where id = p_attempt_id
      and quiz_id = p_quiz_id
      and student_id = v_uid
      and tenant_id = v_tenant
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
    where quiz_id = p_quiz_id
      and student_id = v_uid
      and tenant_id = v_tenant
      and submitted_at is null
    order by created_at desc
    limit 1
    for update;

    if not found then
      select count(*), coalesce(max(attempt_number), 0) + 1
        into v_submitted, v_next
      from public.quiz_attempts
      where quiz_id = p_quiz_id
        and student_id = v_uid
        and tenant_id = v_tenant
        and submitted_at is not null;

      if v_submitted >= coalesce(v_quiz.max_attempts, 1) then
        raise exception 'Max attempts reached';
      end if;

      insert into public.quiz_attempts
        (tenant_id, quiz_id, student_id, answers, answer_files, started_at, expires_at, attempt_number, created_at)
      values
        (
          v_tenant, p_quiz_id, v_uid, '{}'::jsonb, '{}'::jsonb, now(),
          case when v_quiz.time_limit_minutes is not null
            then now() + make_interval(mins => v_quiz.time_limit_minutes)
            else null
          end,
          v_next, now()
        )
      returning * into v_attempt;
    end if;
  end if;

  v_expired := v_attempt.expires_at is not null and now() > v_attempt.expires_at + interval '20 seconds';

  if not v_expired then
    for v_q in
      select id, question_type, options
      from public.quiz_questions
      where quiz_id = p_quiz_id and tenant_id = v_tenant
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
     where id = v_attempt.id and tenant_id = v_tenant;
  end if;

  perform public.finalize_quiz_attempt(v_attempt.id);

  select * into v_attempt
  from public.quiz_attempts
  where id = v_attempt.id and tenant_id = v_tenant;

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

create or replace function public.get_my_quiz_attempt(p_quiz_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid      uuid := auth.uid();
  v_tenant   uuid := public.current_tenant_id();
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

  select * into v_quiz
  from public.quizzes
  where id = p_quiz_id and tenant_id = v_tenant;
  if not found then
    raise exception 'Quiz not found';
  end if;
  if not (public.is_enrolled(v_quiz.course_id) or public.owns_course(v_quiz.course_id) or public.is_admin()) then
    raise exception 'Not allowed';
  end if;
  v_show := coalesce(v_quiz.show_answers, false);

  select * into v_attempt
  from public.quiz_attempts
  where quiz_id = p_quiz_id
    and student_id = v_uid
    and tenant_id = v_tenant
    and submitted_at is not null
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
    where quiz_id = p_quiz_id and tenant_id = v_tenant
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

create or replace function public.get_my_active_attempt(p_quiz_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_tenant  uuid := public.current_tenant_id();
  v_quiz    public.quizzes%rowtype;
  v_attempt public.quiz_attempts%rowtype;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_quiz
  from public.quizzes
  where id = p_quiz_id and tenant_id = v_tenant;
  if not found then
    raise exception 'Quiz not found';
  end if;
  if not (public.is_enrolled(v_quiz.course_id) or public.owns_course(v_quiz.course_id) or public.is_admin()) then
    raise exception 'Not allowed';
  end if;

  select * into v_attempt
  from public.quiz_attempts
  where quiz_id = p_quiz_id
    and student_id = v_uid
    and tenant_id = v_tenant
    and submitted_at is null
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

create or replace function public.get_my_quiz_history(p_quiz_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_tenant uuid := public.current_tenant_id();
  v_quiz   public.quizzes%rowtype;
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_quiz
  from public.quizzes
  where id = p_quiz_id and tenant_id = v_tenant;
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
  where a.quiz_id = p_quiz_id
    and a.student_id = v_uid
    and a.tenant_id = v_tenant
    and a.submitted_at is not null;

  return v_result;
end;
$$;

revoke all on function public.get_my_quiz_history(uuid) from public, anon;
grant execute on function public.get_my_quiz_history(uuid) to authenticated;

create or replace function public.get_course_quizzes_for_student(p_course_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_tenant uuid := public.current_tenant_id();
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
      'questions_count', (
        select count(*) from public.quiz_questions qq
        where qq.quiz_id = q.id and qq.tenant_id = v_tenant
      ),
      'attempts_count', (
        select count(*) from public.quiz_attempts a
        where a.quiz_id = q.id and a.student_id = v_uid
          and a.tenant_id = v_tenant and a.submitted_at is not null
      ),
      'pending_review', exists (
        select 1 from public.quiz_attempts a
        where a.quiz_id = q.id and a.student_id = v_uid
          and a.tenant_id = v_tenant and a.results_released
      ) = false and exists (
        select 1 from public.quiz_attempts a
        where a.quiz_id = q.id and a.student_id = v_uid
          and a.tenant_id = v_tenant and a.submitted_at is not null and not a.results_released
      ),
      'in_progress', exists (
        select 1 from public.quiz_attempts a
        where a.quiz_id = q.id and a.student_id = v_uid
          and a.tenant_id = v_tenant and a.submitted_at is null
      ),
      'best_percent', (
        select max(a.percent) from public.quiz_attempts a
        where a.quiz_id = q.id and a.student_id = v_uid
          and a.tenant_id = v_tenant and a.submitted_at is not null and a.results_released
      ),
      'passed', exists (
        select 1 from public.quiz_attempts a
        where a.quiz_id = q.id and a.student_id = v_uid
          and a.tenant_id = v_tenant and a.submitted_at is not null and a.results_released and a.passed
      ),
      'max_attempts', coalesce(q.max_attempts, 1),
      'attempts_left', greatest(
        coalesce(q.max_attempts, 1) - (
          select count(*) from public.quiz_attempts a
          where a.quiz_id = q.id and a.student_id = v_uid
            and a.tenant_id = v_tenant and a.submitted_at is not null
        ),
        0
      ),
      'position', q.position,
      'created_at', q.created_at
    ) as row_data
    from public.quizzes q
    where q.course_id = p_course_id
      and q.tenant_id = v_tenant
      and q.is_published
  ) t;

  return v_result;
end;
$$;

revoke all on function public.get_course_quizzes_for_student(uuid) from public;
grant execute on function public.get_course_quizzes_for_student(uuid) to authenticated;

create or replace function public.get_my_course_results(p_course_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_tenant uuid := public.current_tenant_id();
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
        'questions_count', (
          select count(*) from public.quiz_questions qq
          where qq.quiz_id = q.id and qq.tenant_id = v_tenant
        ),
        'max_attempts', coalesce(q.max_attempts, 1),
        'attempts_count', (
          select count(*) from public.quiz_attempts x
          where x.quiz_id = q.id and x.student_id = v_uid
            and x.tenant_id = v_tenant and x.submitted_at is not null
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
      where a.quiz_id = q.id
        and a.student_id = v_uid
        and a.tenant_id = v_tenant
        and a.submitted_at is not null
      order by a.submitted_at desc, a.attempt_number desc
      limit 1
    ) a on true
    where q.course_id = p_course_id
      and q.tenant_id = v_tenant
      and q.is_published = true
  ) t;

  return v_result;
end;
$$;

revoke all on function public.get_my_course_results(uuid) from public;
grant execute on function public.get_my_course_results(uuid) to authenticated;

-- ------------------------------------------------------------
-- 9) Certificates
-- ------------------------------------------------------------
create or replace function public.certificate_eligibility(p_student_id uuid, p_course_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_course     public.courses%rowtype;
  v_tenant     uuid;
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
  v_tenant := v_course.tenant_id;

  if not exists (
    select 1 from public.profiles p
    where p.id = p_student_id and p.tenant_id = v_tenant
  ) then
    return jsonb_build_object('eligible', false, 'reason', 'not_enrolled');
  end if;

  if not coalesce(v_course.certificate_enabled, true) then
    return jsonb_build_object('eligible', false, 'reason', 'disabled');
  end if;

  if not exists (
    select 1 from public.enrollments
    where student_id = p_student_id
      and course_id = p_course_id
      and tenant_id = v_tenant
  ) then
    return jsonb_build_object('eligible', false, 'reason', 'not_enrolled');
  end if;

  select count(*) into v_total
  from public.lessons l
  where l.course_id = p_course_id and l.tenant_id = v_tenant;

  select count(*) into v_completed
  from public.lesson_progress lp
  join public.lessons l on l.id = lp.lesson_id and l.tenant_id = lp.tenant_id
  where lp.student_id = p_student_id
    and lp.course_id = p_course_id
    and lp.tenant_id = v_tenant
    and l.course_id = p_course_id
    and l.tenant_id = v_tenant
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
    where q.course_id = p_course_id and q.tenant_id = v_tenant and q.is_published;

    select count(*) into v_passed
    from public.quizzes q
    where q.course_id = p_course_id
      and q.tenant_id = v_tenant
      and q.is_published
      and exists (
        select 1 from public.quiz_attempts a
        where a.quiz_id = q.id
          and a.tenant_id = v_tenant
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

create or replace function public.issue_certificate_if_eligible(p_student_id uuid, p_course_id uuid)
returns public.certificates
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant   uuid;
  v_existing public.certificates%rowtype;
  v_cert     public.certificates%rowtype;
  v_elig     jsonb;
  v_num      text;
  v_code     text;
  v_try      int := 0;
begin
  select tenant_id into v_tenant
  from public.courses
  where id = p_course_id;
  if v_tenant is null then
    return null;
  end if;

  select * into v_existing
  from public.certificates
  where student_id = p_student_id
    and course_id = p_course_id
    and tenant_id = v_tenant;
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
      insert into public.certificates (tenant_id, certificate_number, verification_code, student_id, course_id)
      values (v_tenant, v_num, v_code, p_student_id, p_course_id)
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
    where student_id = p_student_id
      and course_id = p_course_id
      and tenant_id = v_tenant;
  end if;

  return v_cert;
end;
$$;

revoke all on function public.issue_certificate_if_eligible(uuid, uuid) from public, anon, authenticated;

create or replace function public.claim_certificate(p_course_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_tenant uuid := public.current_tenant_id();
  v_elig   jsonb;
  v_cert   public.certificates%rowtype;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  if not exists (
    select 1 from public.courses
    where id = p_course_id and tenant_id = v_tenant
  ) then
    return jsonb_build_object('ok', false, 'reason', 'course_not_found');
  end if;

  select * into v_cert
  from public.certificates
  where student_id = v_uid
    and course_id = p_course_id
    and tenant_id = v_tenant;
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

create or replace function public.get_my_certificates()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_tenant uuid := public.current_tenant_id();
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
    join public.courses c on c.id = e.course_id and c.tenant_id = e.tenant_id
    left join public.profiles tp on tp.id = c.teacher_id and tp.tenant_id = c.tenant_id
    left join public.certificates cert
      on cert.student_id = e.student_id
     and cert.course_id = e.course_id
     and cert.tenant_id = e.tenant_id
    where e.student_id = v_uid and e.tenant_id = v_tenant
  ) t;

  return v_result;
end;
$$;

revoke all on function public.get_my_certificates() from public, anon;
grant execute on function public.get_my_certificates() to authenticated;

create or replace function public.get_certificate_detail(p_certificate_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_tenant uuid := public.current_tenant_id();
  v_cert   public.certificates%rowtype;
  v_row    record;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_cert
  from public.certificates
  where id = p_certificate_id and tenant_id = v_tenant;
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
  left join public.profiles tp on tp.id = c.teacher_id and tp.tenant_id = c.tenant_id
  left join public.profiles sp on sp.id = v_cert.student_id and sp.tenant_id = c.tenant_id
  where c.id = v_cert.course_id and c.tenant_id = v_tenant;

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
  join public.profiles p on p.id = c.student_id and p.tenant_id = c.tenant_id
  join public.courses co on co.id = c.course_id and co.tenant_id = c.tenant_id
  left join public.profiles tp on tp.id = co.teacher_id and tp.tenant_id = c.tenant_id
  where c.verification_code = trim(p_code);

  return coalesce(v_result, jsonb_build_object('found', false));
end;
$$;

revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;

create or replace function public.revoke_certificate(p_certificate_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_tenant uuid := public.current_tenant_id();
  v_cert   public.certificates%rowtype;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;

  select * into v_cert
  from public.certificates
  where id = p_certificate_id and tenant_id = v_tenant
  for update;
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
   where id = p_certificate_id and tenant_id = v_tenant;

  return jsonb_build_object('ok', true, 'certificate_number', v_cert.certificate_number);
end;
$$;

revoke all on function public.revoke_certificate(uuid, text) from public, anon;
grant execute on function public.revoke_certificate(uuid, text) to authenticated;

-- ------------------------------------------------------------
-- 10) Notifications
-- ------------------------------------------------------------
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
  insert into public.notifications (tenant_id, user_id, type, title, body, link, dedupe_key)
  select p.tenant_id,
         p.id,
         left(coalesce(p_type, 'general'), 60),
         left(coalesce(p_title, ''), 200),
         left(p_body, 1000),
         p_link,
         p_dedupe_key
  from public.profiles p
  where p.id = p_user_id
    and (auth.uid() is null or p.tenant_id = public.current_tenant_id())
  on conflict (user_id, dedupe_key) do nothing;
$$;

revoke all on function public.create_notification(uuid, text, text, text, text, text) from public, anon, authenticated;

create or replace function public.mark_notification_read(p_notification_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_tenant uuid := public.current_tenant_id();
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;
  update public.notifications
     set read_at = coalesce(read_at, now())
   where id = p_notification_id
     and user_id = v_uid
     and tenant_id = v_tenant;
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
  v_uid    uuid := auth.uid();
  v_tenant uuid := public.current_tenant_id();
  v_count  int := 0;
begin
  if v_uid is null then
    raise exception 'You must be logged in';
  end if;
  update public.notifications
     set read_at = now()
   where user_id = v_uid
     and tenant_id = v_tenant
     and read_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.mark_all_notifications_read() from public, anon;
grant execute on function public.mark_all_notifications_read() to authenticated;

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
  v_tenant   uuid := public.current_tenant_id();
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

  insert into public.notifications (tenant_id, user_id, type, title, body, link, dedupe_key)
  select p.tenant_id,
         p.id,
         'admin_announcement',
         left(v_title, 200),
         left(v_body, 1000),
         null,
         'announcement:' || v_batch || ':' || p.id
  from public.profiles p
  where p.tenant_id = v_tenant
    and (
      (v_audience = 'all')
      or (v_audience = 'students' and p.role = 'student')
      or (v_audience = 'teachers' and p.role = 'teacher')
    );

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.send_admin_announcement(text, text, text) from public, anon;
grant execute on function public.send_admin_announcement(text, text, text) to authenticated;

-- ------------------------------------------------------------
-- 11) Teacher payouts
-- ------------------------------------------------------------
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
  v_tenant    uuid := public.current_tenant_id();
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

  select role::text into v_role
  from public.profiles
  where id = v_uid and tenant_id = v_tenant;
  select coalesce(is_approved, false) into v_approved
  from public.teacher_profiles
  where id = v_uid and tenant_id = v_tenant;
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
  join public.courses c on c.id = o.course_id and c.tenant_id = o.tenant_id
  where c.teacher_id = v_uid
    and c.tenant_id = v_tenant
    and o.tenant_id = v_tenant
    and o.status = 'paid';

  select
    coalesce(sum(amount) filter (where status = 'paid'), 0),
    coalesce(sum(amount) filter (where status = 'pending'), 0)
  into v_paid, v_pending
  from public.payouts
  where teacher_id = v_uid and tenant_id = v_tenant;

  v_available := round(v_earned - v_paid - v_pending, 2);
  if v_amount > v_available + 0.005 then
    raise exception 'Amount exceeds available balance';
  end if;

  insert into public.payouts (tenant_id, teacher_id, amount, method, note, status, created_by, paid_at)
  values (
    v_tenant,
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

-- ------------------------------------------------------------
-- 12) Trigger functions (notifications/certificates)
-- ------------------------------------------------------------
create or replace function public.trg_lesson_progress_certificate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.completed_at is not null then
    if exists (
      select 1 from public.courses c
      where c.id = new.course_id and c.tenant_id = new.tenant_id
    ) then
      perform public.issue_certificate_if_eligible(new.student_id, new.course_id);
    end if;
  end if;
  return new;
end;
$$;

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
    select course_id into v_course
    from public.quizzes
    where id = new.quiz_id and tenant_id = new.tenant_id;
    if v_course is not null then
      perform public.issue_certificate_if_eligible(new.student_id, v_course);
    end if;
  end if;
  return new;
end;
$$;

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
  select * into v_course
  from public.courses
  where id = new.course_id and tenant_id = new.tenant_id;
  if found and v_course.status = 'published' then
    for v_student in
      select student_id from public.enrollments
      where course_id = new.course_id and tenant_id = new.tenant_id
    loop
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
    for v_student in
      select student_id from public.enrollments
      where course_id = new.course_id and tenant_id = new.tenant_id
    loop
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
    select * into v_quiz
    from public.quizzes
    where id = new.quiz_id and tenant_id = new.tenant_id;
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

create or replace function public.trg_notify_certificate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
begin
  select title into v_title
  from public.courses
  where id = new.course_id and tenant_id = new.tenant_id;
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
    select title into v_title
    from public.courses
    where id = new.course_id and tenant_id = new.tenant_id;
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
  select * into v_course
  from public.courses
  where id = new.course_id and tenant_id = new.tenant_id;
  if found then
    select full_name into v_name
    from public.profiles
    where id = new.student_id and tenant_id = new.tenant_id;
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
    select title into v_course
    from public.courses
    where id = new.course_id and tenant_id = new.tenant_id;
    for v_student in
      select student_id from public.enrollments
      where course_id = new.course_id and tenant_id = new.tenant_id
    loop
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
  join public.courses c on c.id = a.course_id and c.tenant_id = a.tenant_id
  where a.id = new.assignment_id and a.tenant_id = new.tenant_id;
  if v_teacher is not null then
    select full_name into v_name
    from public.profiles
    where id = new.student_id and tenant_id = new.tenant_id;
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
    from public.assignments a
    where a.id = new.assignment_id and a.tenant_id = new.tenant_id;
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

-- ------------------------------------------------------------
-- 13) Phase 1 security hardening (tenant isolation + least privilege)
-- ------------------------------------------------------------

-- 13.1 lesson_outline: keep safe public metadata for anon public pages, but
-- authenticated users must only see the outline of their own tenant.
create or replace view public.lesson_outline
with (security_barrier = true) as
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
join public.courses c
  on c.id = l.course_id
 and c.tenant_id = l.tenant_id
where (
    c.status = 'published'
    or public.owns_course(l.course_id)
    or public.is_admin()
  )
  and (
    auth.uid() is null
    or l.tenant_id = public.current_tenant_id()
  );

grant select on public.lesson_outline to anon, authenticated;

-- 13.2 teacher_profiles: never expose payout/commission columns through the
-- public API. Teachers/admins read private fields through the guarded view.
revoke select on public.teacher_profiles from anon, authenticated;
grant select (id, tenant_id, bio, subject, experience_years, is_approved)
  on public.teacher_profiles to anon, authenticated;

drop policy if exists "teacher_profiles_select_all" on public.teacher_profiles;
drop policy if exists "teacher_profiles_select_public" on public.teacher_profiles;
drop policy if exists "teacher_profiles_select_own" on public.teacher_profiles;

create policy "teacher_profiles_select_public"
  on public.teacher_profiles for select to anon, authenticated
  using (is_approved = true);

create policy "teacher_profiles_select_own"
  on public.teacher_profiles for select to authenticated
  using (id = auth.uid());

create or replace view public.teacher_private_profiles
with (security_barrier = true) as
select
  tp.id,
  tp.tenant_id,
  p.full_name,
  p.email,
  tp.bio,
  tp.subject,
  tp.experience_years,
  tp.commission_rate,
  tp.payout_method,
  tp.payout_details,
  tp.is_approved,
  tp.created_at,
  tp.updated_at
from public.teacher_profiles tp
join public.profiles p
  on p.id = tp.id
 and p.tenant_id = tp.tenant_id
where tp.tenant_id = public.current_tenant_id()
  and (tp.id = auth.uid() or public.is_admin());

revoke all on public.teacher_private_profiles from public, anon, authenticated;
grant select on public.teacher_private_profiles to authenticated;

-- 13.3 profiles: anon visitors only need the public teacher card columns.
revoke select on public.profiles from anon;
grant select (id, tenant_id, full_name, avatar_url)
  on public.profiles to anon;

-- 13.4 A non-admin must not be able to self-approve or pick their commission
-- on the first INSERT into teacher_profiles; the same guard applies to UPDATE.
create or replace function public.protect_teacher_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.is_approved := false;
      new.commission_rate := 20.00;
    else
      if new.is_approved is distinct from old.is_approved then
        raise exception 'Only admins can approve teachers';
      end if;
      if new.commission_rate is distinct from old.commission_rate then
        raise exception 'Only admins can change the commission rate';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists teacher_profiles_protect_fields on public.teacher_profiles;
create trigger teacher_profiles_protect_fields
  before insert or update on public.teacher_profiles
  for each row execute function public.protect_teacher_fields();

-- 13.5 Serialize payout requests per tenant/teacher so concurrent calls cannot
-- both pass the available-balance check and overdraw the balance.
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
  v_tenant    uuid := public.current_tenant_id();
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

  select role::text into v_role
  from public.profiles
  where id = v_uid and tenant_id = v_tenant;
  select coalesce(is_approved, false) into v_approved
  from public.teacher_profiles
  where id = v_uid and tenant_id = v_tenant;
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

  perform pg_advisory_xact_lock(
    hashtextextended('request_payout:' || v_tenant::text || ':' || v_uid::text, 0)
  );

  select coalesce(sum(o.teacher_share), 0) into v_earned
  from public.orders o
  join public.courses c on c.id = o.course_id and c.tenant_id = o.tenant_id
  where c.teacher_id = v_uid
    and c.tenant_id = v_tenant
    and o.tenant_id = v_tenant
    and o.status = 'paid';

  select
    coalesce(sum(amount) filter (where status = 'paid'), 0),
    coalesce(sum(amount) filter (where status = 'pending'), 0)
  into v_paid, v_pending
  from public.payouts
  where teacher_id = v_uid and tenant_id = v_tenant;

  v_available := round(v_earned - v_paid - v_pending, 2);
  if v_amount > v_available + 0.005 then
    raise exception 'Amount exceeds available balance';
  end if;

  insert into public.payouts (tenant_id, teacher_id, amount, method, note, status, created_by, paid_at)
  values (
    v_tenant,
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

-- 13.6 Storage policies: admin access must be scoped to the admin's tenant
-- (storage.objects has no tenant_id column, so derive it from the path parent).
do $storage_security$
begin
  if to_regclass('storage.objects') is null then
    return;
  end if;

  execute $pol$drop policy if exists "assignment_files_insert_student" on storage.objects$pol$;
  execute $pol$create policy "assignment_files_insert_student"
    on storage.objects for insert to authenticated
    with check (
      bucket_id = 'assignment-files'
      and (storage.foldername(name))[2] = auth.uid()::text
      and exists (
        select 1 from public.assignments a
        where a.id::text = (storage.foldername(name))[1]
          and a.tenant_id = public.current_tenant_id()
          and a.is_published
          and (
            public.is_enrolled(a.course_id)
            or public.owns_course(a.course_id)
            or public.is_admin()
          )
      )
    )$pol$;

  execute $pol$drop policy if exists "assignment_files_select" on storage.objects$pol$;
  execute $pol$create policy "assignment_files_select"
    on storage.objects for select to authenticated
    using (
      bucket_id = 'assignment-files'
      and (
        (storage.foldername(name))[2] = auth.uid()::text
        or exists (
          select 1 from public.assignments a
          where a.id::text = (storage.foldername(name))[1]
            and a.tenant_id = public.current_tenant_id()
            and (public.owns_course(a.course_id) or public.is_admin())
        )
      )
    )$pol$;

  execute $pol$drop policy if exists "assignment_files_delete_admin" on storage.objects$pol$;
  execute $pol$create policy "assignment_files_delete_admin"
    on storage.objects for delete to authenticated
    using (
      bucket_id = 'assignment-files'
      and public.is_admin()
      and exists (
        select 1 from public.assignments a
        where a.id::text = (storage.foldername(name))[1]
          and a.tenant_id = public.current_tenant_id()
      )
    )$pol$;

  execute $pol$drop policy if exists "quiz_answers_insert_student" on storage.objects$pol$;
  execute $pol$create policy "quiz_answers_insert_student"
    on storage.objects for insert to authenticated
    with check (
      bucket_id = 'quiz-answers'
      and (storage.foldername(name))[2] = auth.uid()::text
      and exists (
        select 1 from public.quizzes q
        where q.id::text = (storage.foldername(name))[1]
          and q.tenant_id = public.current_tenant_id()
          and q.is_published
          and (
            public.is_enrolled(q.course_id)
            or public.owns_course(q.course_id)
            or public.is_admin()
          )
      )
    )$pol$;

  execute $pol$drop policy if exists "quiz_answers_select" on storage.objects$pol$;
  execute $pol$create policy "quiz_answers_select"
    on storage.objects for select to authenticated
    using (
      bucket_id = 'quiz-answers'
      and (
        (storage.foldername(name))[2] = auth.uid()::text
        or exists (
          select 1 from public.quizzes q
          where q.id::text = (storage.foldername(name))[1]
            and q.tenant_id = public.current_tenant_id()
            and (public.owns_course(q.course_id) or public.is_admin())
        )
      )
    )$pol$;

  execute $pol$drop policy if exists "quiz_answers_delete_admin" on storage.objects$pol$;
  execute $pol$create policy "quiz_answers_delete_admin"
    on storage.objects for delete to authenticated
    using (
      bucket_id = 'quiz-answers'
      and public.is_admin()
      and exists (
        select 1 from public.quizzes q
        where q.id::text = (storage.foldername(name))[1]
          and q.tenant_id = public.current_tenant_id()
      )
    )$pol$;

  if to_regclass('storage.buckets') is not null then
    execute $pol$drop policy if exists "receipts_insert_own" on storage.objects$pol$;
    execute $pol$create policy "receipts_insert_own"
      on storage.objects for insert to authenticated
      with check (
        bucket_id = 'receipts'
        and (storage.foldername(name))[1] = auth.uid()::text
      )$pol$;

    execute $pol$drop policy if exists "receipts_select_own_or_admin" on storage.objects$pol$;
    execute $pol$create policy "receipts_select_own_or_admin"
      on storage.objects for select to authenticated
      using (
        bucket_id = 'receipts'
        and (
          (storage.foldername(name))[1] = auth.uid()::text
          or (
            public.is_admin()
            and exists (
              select 1 from public.profiles p
              where p.id::text = (storage.foldername(name))[1]
                and p.tenant_id = public.current_tenant_id()
            )
          )
        )
      )$pol$;

    execute $pol$drop policy if exists "receipts_delete_admin" on storage.objects$pol$;
    execute $pol$create policy "receipts_delete_admin"
      on storage.objects for delete to authenticated
      using (
        bucket_id = 'receipts'
        and public.is_admin()
        and exists (
          select 1 from public.profiles p
          where p.id::text = (storage.foldername(name))[1]
            and p.tenant_id = public.current_tenant_id()
        )
      )$pol$;

    execute $pol$drop policy if exists "thumbnails_public_read" on storage.objects$pol$;
    execute $pol$create policy "thumbnails_public_read"
      on storage.objects for select to anon, authenticated
      using (bucket_id = 'thumbnails')$pol$;

    execute $pol$drop policy if exists "thumbnails_insert_own" on storage.objects$pol$;
    execute $pol$create policy "thumbnails_insert_own"
      on storage.objects for insert to authenticated
      with check (
        bucket_id = 'thumbnails'
        and (
          (storage.foldername(name))[1] = auth.uid()::text
          or (
            public.is_admin()
            and exists (
              select 1 from public.profiles p
              where p.id::text = (storage.foldername(name))[1]
                and p.tenant_id = public.current_tenant_id()
            )
          )
        )
      )$pol$;

    execute $pol$drop policy if exists "thumbnails_update_own" on storage.objects$pol$;
    execute $pol$create policy "thumbnails_update_own"
      on storage.objects for update to authenticated
      using (
        bucket_id = 'thumbnails'
        and (
          (storage.foldername(name))[1] = auth.uid()::text
          or (
            public.is_admin()
            and exists (
              select 1 from public.profiles p
              where p.id::text = (storage.foldername(name))[1]
                and p.tenant_id = public.current_tenant_id()
            )
          )
        )
      )$pol$;

    execute $pol$drop policy if exists "thumbnails_delete_own" on storage.objects$pol$;
    execute $pol$create policy "thumbnails_delete_own"
      on storage.objects for delete to authenticated
      using (
        bucket_id = 'thumbnails'
        and (
          (storage.foldername(name))[1] = auth.uid()::text
          or (
            public.is_admin()
            and exists (
              select 1 from public.profiles p
              where p.id::text = (storage.foldername(name))[1]
                and p.tenant_id = public.current_tenant_id()
            )
          )
        )
      )$pol$;

    execute $pol$drop policy if exists "course_files_select" on storage.objects$pol$;
    execute $pol$create policy "course_files_select"
      on storage.objects for select to authenticated
      using (
        bucket_id = 'course-files'
        and (
          public.owns_course(((storage.foldername(name))[1])::uuid)
          or public.is_enrolled(((storage.foldername(name))[1])::uuid)
          or (
            public.is_admin()
            and exists (
              select 1 from public.courses c
              where c.id::text = (storage.foldername(name))[1]
                and c.tenant_id = public.current_tenant_id()
            )
          )
        )
      )$pol$;

    execute $pol$drop policy if exists "course_files_insert" on storage.objects$pol$;
    execute $pol$create policy "course_files_insert"
      on storage.objects for insert to authenticated
      with check (
        bucket_id = 'course-files'
        and (
          public.owns_course(((storage.foldername(name))[1])::uuid)
          or (
            public.is_admin()
            and exists (
              select 1 from public.courses c
              where c.id::text = (storage.foldername(name))[1]
                and c.tenant_id = public.current_tenant_id()
            )
          )
        )
      )$pol$;

    execute $pol$drop policy if exists "course_files_update" on storage.objects$pol$;
    execute $pol$create policy "course_files_update"
      on storage.objects for update to authenticated
      using (
        bucket_id = 'course-files'
        and (
          public.owns_course(((storage.foldername(name))[1])::uuid)
          or (
            public.is_admin()
            and exists (
              select 1 from public.courses c
              where c.id::text = (storage.foldername(name))[1]
                and c.tenant_id = public.current_tenant_id()
            )
          )
        )
      )$pol$;

    execute $pol$drop policy if exists "course_files_delete" on storage.objects$pol$;
    execute $pol$create policy "course_files_delete"
      on storage.objects for delete to authenticated
      using (
        bucket_id = 'course-files'
        and (
          public.owns_course(((storage.foldername(name))[1])::uuid)
          or (
            public.is_admin()
            and exists (
              select 1 from public.courses c
              where c.id::text = (storage.foldername(name))[1]
                and c.tenant_id = public.current_tenant_id()
            )
          )
        )
      )$pol$;
  end if;
end
$storage_security$;

commit;
