-- ============================================================
--  أُفُق — Patch: جلسات البث المباشر (Zoom) داخل الكورس
--
--  شغّل الملف كله مرة واحدة من: Supabase Dashboard > SQL Editor
--  آمن لو شغلته أكتر من مرة — لازم schema.sql متشغّل قبله.
--
--  الفكرة:
--   - المدرس يضيف جلسة (عنوان + وقت بداية/نهاية + رابط زوم + كلمة سر اختيارية).
--   - رابط الزوم بيتخزن في جدول منفصل (live_session_links) ممنوع على الطلبة قراءته مباشرة.
--   - الطالب المشترك في الكورس يقدر يجيب الرابط وقت البث بس عن طريق دالة get_live_join_link.
--   - صاحب الكورس والإدارة ليهم وصول للرابط في أي وقت.
-- ============================================================

-- ------------------------------------------------------------
-- 1) جدول الجلسات (البيانات العامة اللي الطالب يشوفها)
-- ------------------------------------------------------------
create table if not exists public.live_sessions (
  id         uuid primary key default gen_random_uuid(),
  course_id  uuid not null references public.courses(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 200),
  start_at   timestamptz not null,
  end_at     timestamptz not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_at > start_at)
);

create index if not exists live_sessions_course_start_idx
  on public.live_sessions(course_id, start_at);

drop trigger if exists live_sessions_set_updated_at on public.live_sessions;
create trigger live_sessions_set_updated_at
  before update on public.live_sessions
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 2) جدول الأسرار (رابط الزوم + كلمة السر) — للمدرس والإدارة فقط
-- ------------------------------------------------------------
create table if not exists public.live_session_links (
  session_id uuid primary key references public.live_sessions(id) on delete cascade,
  zoom_link  text not null check (zoom_link ~ '^https://'),
  passcode   text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists live_session_links_set_updated_at on public.live_session_links;
create trigger live_session_links_set_updated_at
  before update on public.live_session_links
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 3) دالة مساعدة: هل المستخدم الحالي صاحب الكورس بتاع الجلسة؟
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
      and public.owns_course(s.course_id)
  );
$$;

revoke all on function public.owns_live_session(uuid) from public;
grant execute on function public.owns_live_session(uuid) to authenticated;

-- ------------------------------------------------------------
-- 4) RLS: live_sessions
-- ------------------------------------------------------------
alter table public.live_sessions enable row level security;

drop policy if exists "live_sessions_select" on public.live_sessions;
create policy "live_sessions_select"
  on public.live_sessions for select to authenticated
  using (
    public.owns_course(course_id)
    or public.is_enrolled(course_id)
    or public.is_admin()
  );

drop policy if exists "live_sessions_insert_owner" on public.live_sessions;
create policy "live_sessions_insert_owner"
  on public.live_sessions for insert to authenticated
  with check (
    public.owns_course(course_id)
    and created_by = auth.uid()
  );

drop policy if exists "live_sessions_update_owner" on public.live_sessions;
create policy "live_sessions_update_owner"
  on public.live_sessions for update to authenticated
  using (public.owns_course(course_id))
  with check (public.owns_course(course_id));

drop policy if exists "live_sessions_delete_owner" on public.live_sessions;
create policy "live_sessions_delete_owner"
  on public.live_sessions for delete to authenticated
  using (public.owns_course(course_id));

drop policy if exists "live_sessions_admin_all" on public.live_sessions;
create policy "live_sessions_admin_all"
  on public.live_sessions for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on public.live_sessions from anon;
grant select, insert, update, delete on public.live_sessions to authenticated;
grant select on public.live_sessions to service_role;

-- ------------------------------------------------------------
-- 5) RLS: live_session_links  (الطالب مالوش أي وصول مباشر)
-- ------------------------------------------------------------
alter table public.live_session_links enable row level security;

drop policy if exists "live_session_links_select_owner" on public.live_session_links;
create policy "live_session_links_select_owner"
  on public.live_session_links for select to authenticated
  using (public.owns_live_session(session_id) or public.is_admin());

drop policy if exists "live_session_links_insert_owner" on public.live_session_links;
create policy "live_session_links_insert_owner"
  on public.live_session_links for insert to authenticated
  with check (public.owns_live_session(session_id) or public.is_admin());

drop policy if exists "live_session_links_update_owner" on public.live_session_links;
create policy "live_session_links_update_owner"
  on public.live_session_links for update to authenticated
  using (public.owns_live_session(session_id) or public.is_admin())
  with check (public.owns_live_session(session_id) or public.is_admin());

drop policy if exists "live_session_links_delete_owner" on public.live_session_links;
create policy "live_session_links_delete_owner"
  on public.live_session_links for delete to authenticated
  using (public.owns_live_session(session_id) or public.is_admin());

revoke all on public.live_session_links from anon;
grant select, insert, update, delete on public.live_session_links to authenticated;
grant select on public.live_session_links to service_role;

-- ------------------------------------------------------------
-- 6) RPC: get_live_join_link — رابط الزوم وقت البث فقط
--    بيرجع jsonb:
--      { ok: true, zoom_link, passcode }
--      { ok: false, reason: auth | not_found | forbidden | not_started | ended | no_link, start_at? }
-- ------------------------------------------------------------
create or replace function public.get_live_join_link(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_course_id uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_link text;
  v_passcode text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'auth');
  end if;

  select s.course_id, s.start_at, s.end_at
    into v_course_id, v_start, v_end
  from public.live_sessions s
  where s.id = p_session_id;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if public.owns_course(v_course_id) or public.is_admin() then
    -- صاحب الكورس أو الإدارة: مسموح في أي وقت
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
  where l.session_id = p_session_id;

  if v_link is null then
    return jsonb_build_object('ok', false, 'reason', 'no_link');
  end if;

  return jsonb_build_object('ok', true, 'zoom_link', v_link, 'passcode', v_passcode);
end;
$$;

revoke all on function public.get_live_join_link(uuid) from public, anon;
grant execute on function public.get_live_join_link(uuid) to authenticated;
