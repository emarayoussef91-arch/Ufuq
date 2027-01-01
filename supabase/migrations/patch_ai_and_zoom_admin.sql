-- =====================================================================
-- Ufuq Phases 4–7 Consolidated Migration (idempotent, non-destructive)
--   Phase 4: AI usage logs, cache, saved lecture summaries
--   Phase 5: Zoom OAuth connections, attendance, recordings
--   Phase 6: Audit logs, support tickets & messages, tenant branding
--   Phase 7: Performance indexes on high-traffic lookups
--
-- Multi-tenant: every table has tenant_id NOT NULL + RLS + tenant policies.
-- Apply manually on Staging first after backup. NEVER run destructively.
-- =====================================================================

-- ---------------------------------------------------------------------
-- PHASE 4: AI Education
-- ---------------------------------------------------------------------
create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id),
  user_id uuid not null references public.profiles(id) on delete cascade,
  feature text not null check (feature in ('tutor', 'exam_generator', 'lecture_summary')),
  provider text not null,
  model text not null,
  prompt_tokens integer not null default 0 check (prompt_tokens >= 0),
  completion_tokens integer not null default 0 check (completion_tokens >= 0),
  estimated_cost_usd numeric(10, 6) not null default 0 check (estimated_cost_usd >= 0),
  cache_hit boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists ai_usage_logs_tenant_user_day_idx
  on public.ai_usage_logs (tenant_id, user_id, feature, created_at desc);

alter table public.ai_usage_logs enable row level security;

drop policy if exists "ai_usage_logs_select" on public.ai_usage_logs;
create policy "ai_usage_logs_select"
  on public.ai_usage_logs for select
  to authenticated
  using (tenant_id = public.current_tenant_id() and (user_id = auth.uid() or public.is_admin()));

revoke insert, update, delete on public.ai_usage_logs from public, anon, authenticated;
grant select on public.ai_usage_logs to authenticated;

create table if not exists public.ai_response_cache (
  cache_key text primary key,
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id),
  feature text not null check (feature in ('tutor', 'exam_generator', 'lecture_summary')),
  response_json jsonb not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists ai_response_cache_tenant_exp_idx
  on public.ai_response_cache (tenant_id, expires_at);

alter table public.ai_response_cache enable row level security;
revoke all on public.ai_response_cache from public, anon, authenticated;

create table if not exists public.ai_saved_summaries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id),
  student_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  summary text not null,
  key_concepts jsonb not null default '[]'::jsonb,
  revision_questions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (tenant_id, student_id, lesson_id)
);

alter table public.ai_saved_summaries enable row level security;

drop policy if exists "ai_saved_summaries_rw" on public.ai_saved_summaries;
create policy "ai_saved_summaries_rw"
  on public.ai_saved_summaries for all
  to authenticated
  using (tenant_id = public.current_tenant_id() and student_id = auth.uid())
  with check (tenant_id = public.current_tenant_id() and student_id = auth.uid());

grant select, insert, update, delete on public.ai_saved_summaries to authenticated;

-- ---------------------------------------------------------------------
-- PHASE 5: Zoom Live Classes (OAuth, Attendance, Recordings)
-- ---------------------------------------------------------------------
create table if not exists public.zoom_connections (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  zoom_user_id text,
  zoom_email text,
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now(),
  unique (tenant_id, teacher_id)
);

-- Tokens are strictly server/service-role only — NEVER readable directly by clients.
alter table public.zoom_connections enable row level security;
revoke all on public.zoom_connections from public, anon, authenticated;

create table if not exists public.live_session_attendance (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id),
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  unique (tenant_id, session_id, student_id)
);

alter table public.live_session_attendance enable row level security;

drop policy if exists "live_attendance_select" on public.live_session_attendance;
create policy "live_attendance_select"
  on public.live_session_attendance for select
  to authenticated
  using (
    tenant_id = public.current_tenant_id()
    and (
      student_id = auth.uid()
      or public.is_admin()
      or exists (
        select 1 from public.live_sessions ls
        join public.courses c on c.id = ls.course_id
        where ls.id = live_session_attendance.session_id
          and ls.tenant_id = public.current_tenant_id()
          and c.teacher_id = auth.uid()
      )
    )
  );

grant select on public.live_session_attendance to authenticated;
revoke insert, update, delete on public.live_session_attendance from public, anon, authenticated;

create table if not exists public.live_session_recordings (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id),
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 200),
  recording_url text not null check (recording_url ~ '^https://'),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.live_session_recordings enable row level security;

drop policy if exists "live_recordings_select" on public.live_session_recordings;
create policy "live_recordings_select"
  on public.live_session_recordings for select
  to authenticated
  using (
    tenant_id = public.current_tenant_id()
    and (
      public.is_admin()
      or exists (
        select 1 from public.courses c
        where c.id = live_session_recordings.course_id
          and c.tenant_id = public.current_tenant_id()
          and c.teacher_id = auth.uid()
      )
      or (
        is_published = true
        and exists (
          select 1 from public.enrollments e
          where e.course_id = live_session_recordings.course_id
            and e.tenant_id = public.current_tenant_id()
            and e.student_id = auth.uid()
        )
      )
    )
  );

grant select on public.live_session_recordings to authenticated;

-- ---------------------------------------------------------------------
-- PHASE 6: Audit Logs, Support Tickets, Tenant Branding
-- ---------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null check (char_length(action) between 2 and 120),
  entity_type text not null check (char_length(entity_type) between 2 and 80),
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_tenant_created_idx
  on public.audit_logs (tenant_id, created_at desc);

alter table public.audit_logs enable row level security;

drop policy if exists "audit_logs_admin_select" on public.audit_logs;
create policy "audit_logs_admin_select"
  on public.audit_logs for select
  to authenticated
  using (tenant_id = public.current_tenant_id() and public.is_admin());

revoke insert, update, delete on public.audit_logs from public, anon, authenticated;
grant select on public.audit_logs to authenticated;

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null check (char_length(btrim(subject)) between 3 and 160),
  category text not null default 'general' check (category in ('general', 'billing', 'technical', 'course')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists support_tickets_tenant_status_idx
  on public.support_tickets (tenant_id, status, created_at desc);

alter table public.support_tickets enable row level security;

drop policy if exists "support_tickets_select" on public.support_tickets;
create policy "support_tickets_select"
  on public.support_tickets for select
  to authenticated
  using (tenant_id = public.current_tenant_id() and (user_id = auth.uid() or public.is_admin()));

drop policy if exists "support_tickets_insert" on public.support_tickets;
create policy "support_tickets_insert"
  on public.support_tickets for insert
  to authenticated
  with check (tenant_id = public.current_tenant_id() and user_id = auth.uid());

drop policy if exists "support_tickets_update" on public.support_tickets;
create policy "support_tickets_update"
  on public.support_tickets for update
  to authenticated
  using (tenant_id = public.current_tenant_id() and public.is_admin())
  with check (tenant_id = public.current_tenant_id() and public.is_admin());

grant select, insert, update on public.support_tickets to authenticated;

create table if not exists public.support_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.current_tenant_id() references public.tenants(id),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 3000),
  created_at timestamptz not null default now()
);

alter table public.support_ticket_messages enable row level security;

drop policy if exists "support_ticket_messages_select" on public.support_ticket_messages;
create policy "support_ticket_messages_select"
  on public.support_ticket_messages for select
  to authenticated
  using (
    tenant_id = public.current_tenant_id()
    and (
      public.is_admin()
      or exists (
        select 1 from public.support_tickets t
        where t.id = support_ticket_messages.ticket_id
          and t.tenant_id = public.current_tenant_id()
          and t.user_id = auth.uid()
      )
    )
  );

drop policy if exists "support_ticket_messages_insert" on public.support_ticket_messages;
create policy "support_ticket_messages_insert"
  on public.support_ticket_messages for insert
  to authenticated
  with check (
    tenant_id = public.current_tenant_id()
    and sender_id = auth.uid()
    and (
      public.is_admin()
      or exists (
        select 1 from public.support_tickets t
        where t.id = support_ticket_messages.ticket_id
          and t.tenant_id = public.current_tenant_id()
          and t.user_id = auth.uid()
      )
    )
  );

grant select, insert on public.support_ticket_messages to authenticated;

create table if not exists public.tenant_branding (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  platform_name text not null default 'أُفُق' check (char_length(btrim(platform_name)) between 2 and 80),
  logo_url text check (logo_url is null or logo_url ~ '^(https://|/)'),
  primary_color text not null default '#246afd' check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  accent_color text not null default '#17a99a' check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  updated_at timestamptz not null default now()
);

alter table public.tenant_branding enable row level security;

drop policy if exists "tenant_branding_select" on public.tenant_branding;
create policy "tenant_branding_select"
  on public.tenant_branding for select
  to authenticated
  using (tenant_id = public.current_tenant_id());

drop policy if exists "tenant_branding_admin_write" on public.tenant_branding;
create policy "tenant_branding_admin_write"
  on public.tenant_branding for all
  to authenticated
  using (tenant_id = public.current_tenant_id() and public.is_admin())
  with check (tenant_id = public.current_tenant_id() and public.is_admin());

grant select, insert, update on public.tenant_branding to authenticated;

-- ---------------------------------------------------------------------
-- PHASE 7: Performance Indexes (idempotent)
-- ---------------------------------------------------------------------
create index if not exists courses_tenant_status_created_idx
  on public.courses (tenant_id, status, created_at desc);

create index if not exists enrollments_tenant_student_course_idx
  on public.enrollments (tenant_id, student_id, course_id);

create index if not exists lesson_progress_student_course_idx
  on public.lesson_progress (student_id, course_id);

create index if not exists orders_tenant_status_created_idx
  on public.orders (tenant_id, status, created_at desc);
