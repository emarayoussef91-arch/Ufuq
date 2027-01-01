-- =====================================================================
-- Ufuq Phase 2: Student Experience (idempotent, non-destructive)
-- Modules:
--   1. Personalized Learning Path (student_learning_goals)
--   2. Smart Notes (lesson_notes)
--   3. Gamification (gamification_events + gamification_profiles + RPCs)
--   4. Lesson Discussions (lesson_discussions)
--
-- Multi-tenant: every table has tenant_id NOT NULL + RLS + tenant policies.
-- Apply manually on Staging first after backup. NEVER run destructively.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Student Learning Goals
-- ---------------------------------------------------------------------
create table if not exists public.student_learning_goals (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id),
  student_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 2 and 160),
  target_date date,
  weekly_lessons_target integer not null default 3 check (weekly_lessons_target between 1 and 50),
  status text not null default 'active' check (status in ('active', 'completed', 'paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists student_learning_goals_tenant_student_idx
  on public.student_learning_goals (tenant_id, student_id, status, created_at desc);

alter table public.student_learning_goals enable row level security;

drop policy if exists "student_learning_goals_select" on public.student_learning_goals;
create policy "student_learning_goals_select"
  on public.student_learning_goals for select
  to authenticated
  using (
    tenant_id = public.current_tenant_id()
    and (
      student_id = auth.uid()
      or public.is_admin()
    )
  );

drop policy if exists "student_learning_goals_insert" on public.student_learning_goals;
create policy "student_learning_goals_insert"
  on public.student_learning_goals for insert
  to authenticated
  with check (
    tenant_id = public.current_tenant_id()
    and student_id = auth.uid()
  );

drop policy if exists "student_learning_goals_update" on public.student_learning_goals;
create policy "student_learning_goals_update"
  on public.student_learning_goals for update
  to authenticated
  using (
    tenant_id = public.current_tenant_id()
    and student_id = auth.uid()
  )
  with check (
    tenant_id = public.current_tenant_id()
    and student_id = auth.uid()
  );

drop policy if exists "student_learning_goals_delete" on public.student_learning_goals;
create policy "student_learning_goals_delete"
  on public.student_learning_goals for delete
  to authenticated
  using (
    tenant_id = public.current_tenant_id()
    and (student_id = auth.uid() or public.is_admin())
  );

grant select, insert, update, delete on public.student_learning_goals to authenticated;

-- ---------------------------------------------------------------------
-- 2. Smart Lesson Notes
-- ---------------------------------------------------------------------
create table if not exists public.lesson_notes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id),
  student_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  content text not null check (char_length(btrim(content)) between 1 and 4000),
  video_timestamp_seconds integer check (video_timestamp_seconds is null or video_timestamp_seconds >= 0),
  tag text check (tag is null or char_length(btrim(tag)) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists lesson_notes_tenant_student_lesson_idx
  on public.lesson_notes (tenant_id, student_id, course_id, lesson_id, created_at desc);

alter table public.lesson_notes enable row level security;

drop policy if exists "lesson_notes_select" on public.lesson_notes;
create policy "lesson_notes_select"
  on public.lesson_notes for select
  to authenticated
  using (
    tenant_id = public.current_tenant_id()
    and student_id = auth.uid()
  );

drop policy if exists "lesson_notes_insert" on public.lesson_notes;
create policy "lesson_notes_insert"
  on public.lesson_notes for insert
  to authenticated
  with check (
    tenant_id = public.current_tenant_id()
    and student_id = auth.uid()
    and (
      exists (
        select 1 from public.enrollments e
        where e.tenant_id = public.current_tenant_id()
          and e.course_id = lesson_notes.course_id
          and e.student_id = auth.uid()
      )
      or exists (
        select 1 from public.courses c
        where c.tenant_id = public.current_tenant_id()
          and c.id = lesson_notes.course_id
          and c.teacher_id = auth.uid()
      )
      or public.is_admin()
    )
  );

drop policy if exists "lesson_notes_update" on public.lesson_notes;
create policy "lesson_notes_update"
  on public.lesson_notes for update
  to authenticated
  using (
    tenant_id = public.current_tenant_id()
    and student_id = auth.uid()
  )
  with check (
    tenant_id = public.current_tenant_id()
    and student_id = auth.uid()
  );

drop policy if exists "lesson_notes_delete" on public.lesson_notes;
create policy "lesson_notes_delete"
  on public.lesson_notes for delete
  to authenticated
  using (
    tenant_id = public.current_tenant_id()
    and student_id = auth.uid()
  );

grant select, insert, update, delete on public.lesson_notes to authenticated;

-- ---------------------------------------------------------------------
-- 3. Gamification (Server-validated ledger + profile + leaderboard RPC)
-- ---------------------------------------------------------------------
create table if not exists public.gamification_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id),
  student_id uuid not null references public.profiles(id) on delete cascade,
  event_type text not null check (event_type in (
    'lesson_complete',
    'quiz_attempt',
    'quiz_pass',
    'assignment_submit',
    'note_created',
    'discussion_post',
    'goal_completed'
  )),
  source_id text not null check (char_length(source_id) between 1 and 160),
  xp_awarded integer not null check (xp_awarded > 0 and xp_awarded <= 500),
  created_at timestamptz not null default now(),
  unique (tenant_id, student_id, event_type, source_id)
);

create index if not exists gamification_events_tenant_student_idx
  on public.gamification_events (tenant_id, student_id, created_at desc);

alter table public.gamification_events enable row level security;

drop policy if exists "gamification_events_select" on public.gamification_events;
create policy "gamification_events_select"
  on public.gamification_events for select
  to authenticated
  using (
    tenant_id = public.current_tenant_id()
    and (student_id = auth.uid() or public.is_admin())
  );

-- No direct insert/update/delete for authenticated clients (anti-abuse).
revoke insert, update, delete on public.gamification_events from public, anon, authenticated;
grant select on public.gamification_events to authenticated;

create table if not exists public.gamification_profiles (
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id),
  student_id uuid not null references public.profiles(id) on delete cascade,
  total_xp integer not null default 0 check (total_xp >= 0),
  level integer not null default 1 check (level >= 1),
  current_streak integer not null default 0 check (current_streak >= 0),
  longest_streak integer not null default 0 check (longest_streak >= 0),
  last_activity_date date,
  updated_at timestamptz not null default now(),
  primary key (tenant_id, student_id)
);

create index if not exists gamification_profiles_leaderboard_idx
  on public.gamification_profiles (tenant_id, total_xp desc, longest_streak desc);

alter table public.gamification_profiles enable row level security;

drop policy if exists "gamification_profiles_select" on public.gamification_profiles;
create policy "gamification_profiles_select"
  on public.gamification_profiles for select
  to authenticated
  using (
    tenant_id = public.current_tenant_id()
    and (student_id = auth.uid() or public.is_admin())
  );

revoke insert, update, delete on public.gamification_profiles from public, anon, authenticated;
grant select on public.gamification_profiles to authenticated;

-- Service-role-only atomic XP awarding function (idempotent by unique event key).
create or replace function public.award_student_xp(
  p_tenant_id uuid,
  p_student_id uuid,
  p_event_type text,
  p_source_id text,
  p_xp integer,
  p_activity_date date default current_date
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inserted boolean := false;
  v_profile public.gamification_profiles%rowtype;
  v_new_xp integer;
  v_new_level integer;
  v_new_streak integer;
  v_new_longest integer;
begin
  if p_tenant_id is null or p_student_id is null or p_xp is null or p_xp <= 0 or p_xp > 500 then
    return jsonb_build_object('awarded', false, 'reason', 'invalid_input');
  end if;

  insert into public.gamification_events (tenant_id, student_id, event_type, source_id, xp_awarded)
  values (p_tenant_id, p_student_id, p_event_type, p_source_id, p_xp)
  on conflict (tenant_id, student_id, event_type, source_id) do nothing;

  v_inserted := found;

  select * into v_profile
  from public.gamification_profiles
  where tenant_id = p_tenant_id and student_id = p_student_id
  for update;

  if not v_inserted then
    return jsonb_build_object(
      'awarded', false,
      'reason', 'duplicate',
      'total_xp', coalesce(v_profile.total_xp, 0),
      'level', coalesce(v_profile.level, 1),
      'current_streak', coalesce(v_profile.current_streak, 0)
    );
  end if;

  if not found then
    v_new_xp := p_xp;
    v_new_level := greatest(1, floor(sqrt(v_new_xp::numeric / 50))::integer + 1);
    v_new_streak := 1;
    v_new_longest := 1;
    insert into public.gamification_profiles (
      tenant_id, student_id, total_xp, level, current_streak, longest_streak, last_activity_date, updated_at
    ) values (
      p_tenant_id, p_student_id, v_new_xp, v_new_level, v_new_streak, v_new_longest, p_activity_date, now()
    );
  else
    v_new_xp := v_profile.total_xp + p_xp;
    v_new_level := greatest(1, floor(sqrt(v_new_xp::numeric / 50))::integer + 1);
    if v_profile.last_activity_date = p_activity_date then
      v_new_streak := greatest(1, v_profile.current_streak);
    elsif v_profile.last_activity_date = p_activity_date - 1 then
      v_new_streak := v_profile.current_streak + 1;
    else
      v_new_streak := 1;
    end if;
    v_new_longest := greatest(v_profile.longest_streak, v_new_streak);

    update public.gamification_profiles
    set total_xp = v_new_xp,
        level = v_new_level,
        current_streak = v_new_streak,
        longest_streak = v_new_longest,
        last_activity_date = greatest(coalesce(v_profile.last_activity_date, p_activity_date), p_activity_date),
        updated_at = now()
    where tenant_id = p_tenant_id and student_id = p_student_id;
  end if;

  return jsonb_build_object(
    'awarded', true,
    'xp', p_xp,
    'total_xp', v_new_xp,
    'level', v_new_level,
    'current_streak', v_new_streak,
    'longest_streak', v_new_longest
  );
end;
$$;

revoke all on function public.award_student_xp(uuid, uuid, text, text, integer, date) from public, anon, authenticated;
grant execute on function public.award_student_xp(uuid, uuid, text, text, integer, date) to service_role;

-- Tenant-scoped leaderboard RPC exposing NO email/phone PII.
create or replace function public.get_tenant_leaderboard(p_limit integer default 10)
returns table (
  student_id uuid,
  display_name text,
  total_xp integer,
  level integer,
  current_streak integer,
  rank bigint
)
language sql
security definer
set search_path = public
stable
as $$
  select
    gp.student_id,
    coalesce(nullif(btrim(p.full_name), ''), 'طالب') as display_name,
    gp.total_xp,
    gp.level,
    gp.current_streak,
    row_number() over (order by gp.total_xp desc, gp.longest_streak desc, gp.updated_at asc) as rank
  from public.gamification_profiles gp
  join public.profiles p
    on p.id = gp.student_id and p.tenant_id = gp.tenant_id
  where gp.tenant_id = public.current_tenant_id()
    and p.role = 'student'
  order by gp.total_xp desc, gp.longest_streak desc, gp.updated_at asc
  limit greatest(1, least(50, coalesce(p_limit, 10)));
$$;

revoke all on function public.get_tenant_leaderboard(integer) from public, anon;
grant execute on function public.get_tenant_leaderboard(integer) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Lesson Discussions / Q&A
-- ---------------------------------------------------------------------
create table if not exists public.lesson_discussions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id),
  course_id uuid not null references public.courses(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  parent_id uuid references public.lesson_discussions(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 2 and 2500),
  is_pinned boolean not null default false,
  is_resolved boolean not null default false,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists lesson_discussions_tenant_lesson_idx
  on public.lesson_discussions (tenant_id, course_id, lesson_id, created_at desc);

alter table public.lesson_discussions enable row level security;

drop policy if exists "lesson_discussions_select" on public.lesson_discussions;
create policy "lesson_discussions_select"
  on public.lesson_discussions for select
  to authenticated
  using (
    tenant_id = public.current_tenant_id()
    and (
      public.is_admin()
      or exists (
        select 1 from public.courses c
        where c.tenant_id = public.current_tenant_id()
          and c.id = lesson_discussions.course_id
          and c.teacher_id = auth.uid()
      )
      or (
        (is_hidden = false or author_id = auth.uid())
        and exists (
          select 1 from public.enrollments e
          where e.tenant_id = public.current_tenant_id()
            and e.course_id = lesson_discussions.course_id
            and e.student_id = auth.uid()
        )
      )
    )
  );

drop policy if exists "lesson_discussions_insert" on public.lesson_discussions;
create policy "lesson_discussions_insert"
  on public.lesson_discussions for insert
  to authenticated
  with check (
    tenant_id = public.current_tenant_id()
    and author_id = auth.uid()
    and (
      public.is_admin()
      or exists (
        select 1 from public.courses c
        where c.tenant_id = public.current_tenant_id()
          and c.id = lesson_discussions.course_id
          and c.teacher_id = auth.uid()
      )
      or exists (
        select 1 from public.enrollments e
        where e.tenant_id = public.current_tenant_id()
          and e.course_id = lesson_discussions.course_id
          and e.student_id = auth.uid()
      )
    )
  );

drop policy if exists "lesson_discussions_update" on public.lesson_discussions;
create policy "lesson_discussions_update"
  on public.lesson_discussions for update
  to authenticated
  using (
    tenant_id = public.current_tenant_id()
    and (
      author_id = auth.uid()
      or public.is_admin()
      or exists (
        select 1 from public.courses c
        where c.tenant_id = public.current_tenant_id()
          and c.id = lesson_discussions.course_id
          and c.teacher_id = auth.uid()
      )
    )
  )
  with check (
    tenant_id = public.current_tenant_id()
  );

drop policy if exists "lesson_discussions_delete" on public.lesson_discussions;
create policy "lesson_discussions_delete"
  on public.lesson_discussions for delete
  to authenticated
  using (
    tenant_id = public.current_tenant_id()
    and (
      author_id = auth.uid()
      or public.is_admin()
      or exists (
        select 1 from public.courses c
        where c.tenant_id = public.current_tenant_id()
          and c.id = lesson_discussions.course_id
          and c.teacher_id = auth.uid()
      )
    )
  );

grant select, insert, update, delete on public.lesson_discussions to authenticated;
