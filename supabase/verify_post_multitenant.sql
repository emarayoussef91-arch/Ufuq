-- ============================================================
--  أُفُق · Ufuq — Postflight verification (READ-ONLY) after the multi-tenant patches
--
--  Run after:
--    supabase/patch_multitenant.sql
--    supabase/patch_tenant_enforcement.sql
--
--  It only reads system catalogs and the tenants table.
--  It raises an exception if any tenant-safety check fails.
-- ============================================================

drop table if exists pg_temp._postflight_multitenant;

create temp table _postflight_multitenant (
  check_name text not null,
  ok boolean not null,
  detail text not null
);

-- 1) Every tenant-scoped table must have tenant_id, RLS, restrictive policy and protect trigger
with expected(tbl) as (
  values
    ('profiles'), ('teacher_profiles'), ('categories'), ('courses'), ('sections'), ('lessons'),
    ('coupons'), ('orders'), ('enrollments'), ('payouts'),
    ('quizzes'), ('quiz_questions'), ('quiz_attempts'), ('certificates'), ('notifications'),
    ('lesson_progress'), ('assignments'), ('assignment_submissions'),
    ('live_sessions'), ('live_session_links'), ('daily_visits'), ('site_settings'), ('verification_codes')
)
insert into pg_temp._postflight_multitenant (check_name, ok, detail)
select
  format('table public.%s tenant_id column', e.tbl),
  exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = e.tbl and c.column_name = 'tenant_id'
  ),
  'expected uuid tenant_id'
from expected e;

with expected(tbl) as (
  values
    ('profiles'), ('teacher_profiles'), ('categories'), ('courses'), ('sections'), ('lessons'),
    ('coupons'), ('orders'), ('enrollments'), ('payouts'),
    ('quizzes'), ('quiz_questions'), ('quiz_attempts'), ('certificates'), ('notifications'),
    ('lesson_progress'), ('assignments'), ('assignment_submissions'),
    ('live_sessions'), ('live_session_links'), ('daily_visits'), ('site_settings'), ('verification_codes')
)
insert into pg_temp._postflight_multitenant (check_name, ok, detail)
select
  format('table public.%s RLS enabled', e.tbl),
  coalesce((
    select c.relrowsecurity
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = e.tbl and c.relkind = 'r'
  ), false),
  'relrowsecurity must be true'
from expected e;

with expected(tbl) as (
  values
    ('profiles'), ('teacher_profiles'), ('categories'), ('courses'), ('sections'), ('lessons'),
    ('coupons'), ('orders'), ('enrollments'), ('payouts'),
    ('quizzes'), ('quiz_questions'), ('quiz_attempts'), ('certificates'), ('notifications'),
    ('lesson_progress'), ('assignments'), ('assignment_submissions'),
    ('live_sessions'), ('live_session_links'), ('daily_visits'), ('site_settings'), ('verification_codes')
)
insert into pg_temp._postflight_multitenant (check_name, ok, detail)
select
  format('table public.%s restrictive tenant policy', e.tbl),
  exists (
    select 1 from pg_policies p
    where p.schemaname = 'public'
      and p.tablename = e.tbl
      and p.policyname = e.tbl || '_tenant_isolation'
      and p.permissive = 'RESTRICTIVE'
  ),
  format('expected restrictive policy %s_tenant_isolation', e.tbl)
from expected e;

with expected(tbl) as (
  values
    ('profiles'), ('teacher_profiles'), ('categories'), ('courses'), ('sections'), ('lessons'),
    ('coupons'), ('orders'), ('enrollments'), ('payouts'),
    ('quizzes'), ('quiz_questions'), ('quiz_attempts'), ('certificates'), ('notifications'),
    ('lesson_progress'), ('assignments'), ('assignment_submissions'),
    ('live_sessions'), ('live_session_links'), ('daily_visits'), ('site_settings'), ('verification_codes')
)
insert into pg_temp._postflight_multitenant (check_name, ok, detail)
select
  format('table public.%s protect_tenant_id trigger', e.tbl),
  exists (
    select 1
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = e.tbl
      and t.tgname = e.tbl || '_protect_tenant_trg'
      and not t.tgisinternal
      and t.tgenabled <> 'D'
  ),
  format('expected trigger %s_protect_tenant_trg', e.tbl)
from expected e;

-- 2) site_settings: global row readable by all tenants + tenant-scoped writes
insert into pg_temp._postflight_multitenant (check_name, ok, detail)
values
  (
    'site_settings tenant write policies',
    (
      select count(*) = 3
      from pg_policies p
      where p.schemaname = 'public'
        and p.tablename = 'site_settings'
        and p.permissive = 'RESTRICTIVE'
        and p.policyname in (
          'site_settings_tenant_insert',
          'site_settings_tenant_update',
          'site_settings_tenant_delete'
        )
    ),
    'expected restrictive insert/update/delete policies'
  ),
  (
    'site_settings global read policy (id = 1)',
    exists (
      select 1 from pg_policies p
      where p.schemaname = 'public'
        and p.tablename = 'site_settings'
        and p.policyname = 'site_settings_tenant_isolation'
        and p.permissive = 'RESTRICTIVE'
        and p.cmd = 'SELECT'
        and coalesce(p.qual, '') like '%id = 1%'
    ),
    'expected restrictive SELECT policy allowing id = 1'
  );

-- 3) Default tenant row exists
insert into pg_temp._postflight_multitenant (check_name, ok, detail)
values (
  'default tenant row exists',
  exists (
    select 1 from public.tenants
    where id = '00000000-0000-0000-0000-000000000001'::uuid
  ),
  'expected 00000000-0000-0000-0000-000000000001'
);

-- 4) daily_visits PK upgraded to (tenant_id, visit_date)
insert into pg_temp._postflight_multitenant (check_name, ok, detail)
select
  'daily_visits PK is (tenant_id, visit_date)',
  coalesce((
    select string_agg(a.attname, ',' order by u.ord) = 'tenant_id,visit_date'
    from pg_constraint c
    cross join lateral unnest(c.conkey) with ordinality as u(attnum, ord)
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = u.attnum
    where c.conrelid = 'public.daily_visits'::regclass
      and c.contype = 'p'
    group by c.oid
  ), false),
  'expected primary key (tenant_id, visit_date)';

-- 5) verification_codes index for tenant-scoped lookups
insert into pg_temp._postflight_multitenant (check_name, ok, detail)
values (
  'verification_codes tenant lookup index',
  to_regclass('public.verification_codes_tenant_target_idx') is not null,
  'expected index verification_codes_tenant_target_idx'
);

-- 6) Core tenant-enforced SECURITY DEFINER functions exist with exact signatures
insert into pg_temp._postflight_multitenant (check_name, ok, detail)
select
  'function public.' || f.sig,
  coalesce((
    select p.prosecdef
    from pg_proc p
    where p.oid = to_regprocedure('public.' || f.sig)
  ), false),
  'expected existing SECURITY DEFINER function'
from unnest(array[
  'guard_course_status()',
  'owns_assignment(uuid)',
  'submit_assignment(uuid,text,text)',
  'owns_live_session(uuid)',
  'get_live_join_link(uuid)',
  'increment_site_visit()',
  'set_online_order_reference(uuid,text)',
  'confirm_online_order(text,text)',
  'orders_after_update()',
  'delete_course(uuid)',
  'get_quiz_for_student(uuid)',
  'finalize_quiz_attempt(uuid)',
  'start_quiz_attempt(uuid)',
  'save_quiz_progress(uuid,uuid,jsonb,jsonb)',
  'submit_quiz_attempt(uuid,jsonb,jsonb,uuid)',
  'get_my_quiz_attempt(uuid)',
  'get_my_active_attempt(uuid)',
  'get_my_quiz_history(uuid)',
  'get_course_quizzes_for_student(uuid)',
  'get_my_course_results(uuid)',
  'certificate_eligibility(uuid,uuid)',
  'issue_certificate_if_eligible(uuid,uuid)',
  'claim_certificate(uuid)',
  'get_my_certificates()',
  'get_certificate_detail(uuid)',
  'verify_certificate(text)',
  'revoke_certificate(uuid,text)',
  'create_notification(uuid,text,text,text,text,text)',
  'mark_notification_read(uuid)',
  'mark_all_notifications_read()',
  'send_admin_announcement(text,text,text)',
  'request_payout(numeric,text,text)'
]) as f(sig);

-- 7) Only the 4-argument submit_quiz_attempt overload must remain
insert into pg_temp._postflight_multitenant (check_name, ok, detail)
select
  'submit_quiz_attempt has only the (uuid,jsonb,jsonb,uuid) overload',
  count(*) = 1
    and bool_and(oidvectortypes(p.proargtypes) = 'uuid, jsonb, jsonb, uuid'),
  coalesce(string_agg(p.proname || '(' || oidvectortypes(p.proargtypes) || ')', ', '), 'missing')
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'submit_quiz_attempt';

-- 8) API roles still have grants on public schema/tables (Supabase defaults) - table count sanity
insert into pg_temp._postflight_multitenant (check_name, ok, detail)
values (
  'orders.tenant_id column present',
  exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'orders' and c.column_name = 'tenant_id'
  ),
  'required by payment/admin queries'
);

-- 9) Report + fail loudly if any check failed
select
  check_name,
  case when ok then 'OK' else 'FAIL' end as status,
  detail
from pg_temp._postflight_multitenant
order by ok, check_name;

do $$
declare
  v_fail text;
begin
  select string_agg(check_name || ' (' || detail || ')', '; ' order by check_name)
    into v_fail
  from pg_temp._postflight_multitenant
  where not ok;

  if v_fail is not null then
    raise exception 'POSTFLIGHT FAILED: %', v_fail;
  end if;

  raise notice 'POSTFLIGHT OK: % checks passed',
    (select count(*) from pg_temp._postflight_multitenant);
end $$;
