-- ============================================================
--  أُفُق · Ufuq — Patch: عداد زيارات الموقع
--  شغّل الملف في Supabase Dashboard > SQL Editor (آمن للتشغيل أكثر من مرة)
-- ============================================================

alter table public.site_settings
  add column if not exists total_visits bigint not null default 0;

create table if not exists public.daily_visits (
  visit_date date primary key default (now() at time zone 'Africa/Cairo')::date,
  visits     bigint not null default 0
);

alter table public.daily_visits enable row level security;

drop policy if exists "daily_visits_admin_read" on public.daily_visits;
create policy "daily_visits_admin_read"
  on public.daily_visits for select to authenticated
  using (public.is_admin());

grant select on public.daily_visits to authenticated;

create or replace function public.increment_site_visit()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Africa/Cairo')::date;
begin
  insert into public.site_settings (id, total_visits)
  values (1, 1)
  on conflict (id) do update
    set total_visits = public.site_settings.total_visits + 1;

  insert into public.daily_visits (visit_date, visits)
  values (v_today, 1)
  on conflict (visit_date) do update
    set visits = public.daily_visits.visits + 1;
end;
$$;

revoke all on function public.increment_site_visit() from public;
grant execute on function public.increment_site_visit() to anon, authenticated;

-- ترقية حساب المالك إلى admin تلقائيًا إذا كان مسجّلًا
update public.profiles
set role = 'admin'
where lower(email) = 'emarayoussef91@gmail.com'
  and role <> 'admin';
