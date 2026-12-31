-- ============================================================
--  أُفُق · Ufuq — Preflight check (READ-ONLY) before the multi-tenant patches
--
--  Run this on an EXISTING Staging/Production database BEFORE:
--    supabase/migrations/patch_multitenant.sql
--    supabase/migrations/patch_tenant_enforcement.sql
--
--  It only reads system catalogs and the tenants table (if it exists).
--  It raises an exception if any legacy object required by the upgrade is missing.
-- ============================================================

drop table if exists pg_temp._preflight_multitenant;

create temp table _preflight_multitenant (
  check_name text not null,
  ok boolean not null,
  detail text not null
);

-- 1) Tables expected from schema.sql + all legacy patches
insert into pg_temp._preflight_multitenant (check_name, ok, detail)
select
  'table public.' || t,
  to_regclass('public.' || t) is not null,
  case
    when to_regclass('public.' || t) is null
      then 'missing - run the missing legacy patch first (see docs/MULTITENANT_MIGRATION.md)'
    else 'present'
  end
from unnest(array[
  'profiles', 'teacher_profiles', 'categories', 'courses', 'sections', 'lessons', 'coupons',
  'orders', 'enrollments', 'payouts',
  'quizzes', 'quiz_questions', 'quiz_attempts', 'certificates', 'notifications', 'lesson_progress',
  'assignments', 'assignment_submissions', 'live_sessions', 'live_session_links',
  'site_settings', 'daily_visits', 'verification_codes'
]) as t;

-- 2) Critical columns expected from legacy patches
insert into pg_temp._preflight_multitenant (check_name, ok, detail)
select
  'column ' || v.tbl || '.' || v.col,
  exists (
    select 1
    from information_schema.columns c
    where c.table_schema = 'public'
      and c.table_name = v.tbl
      and c.column_name = v.col
  ),
  'expected by multi-tenant patches / web code'
from (values
  ('orders', 'payment_method'),
  ('orders', 'payment_reference'),
  ('orders', 'status'),
  ('orders', 'amount'),
  ('site_settings', 'id'),
  ('site_settings', 'total_visits'),
  ('daily_visits', 'visit_date'),
  ('daily_visits', 'visits'),
  ('verification_codes', 'user_id'),
  ('verification_codes', 'target'),
  ('verification_codes', 'code'),
  ('profiles', 'role'),
  ('courses', 'status'),
  ('teacher_profiles', 'is_approved')
) as v(tbl, col);

-- 3) Functions expected from legacy patches (exact signatures)
insert into pg_temp._preflight_multitenant (check_name, ok, detail)
select
  'function public.' || f.sig,
  to_regprocedure('public.' || f.sig) is not null,
  case
    when to_regprocedure('public.' || f.sig) is null
      then 'missing - run the missing legacy patch first'
    else 'present'
  end
from unnest(array[
  'handle_new_user()',
  'submit_quiz_attempt(uuid,jsonb,jsonb,uuid)',
  'get_quiz_for_student(uuid)',
  'get_my_course_results(uuid)',
  'confirm_online_order(text,text)',
  'increment_site_visit()',
  'get_live_join_link(uuid)',
  'submit_assignment(uuid,text,text)',
  'claim_certificate(uuid)',
  'verify_certificate(text)'
]) as f(sig);

-- 4) Default tenant slug must not already belong to a different id
do $$
declare
  v_other uuid;
begin
  if to_regclass('public.tenants') is null then
    insert into pg_temp._preflight_multitenant (check_name, ok, detail)
    values ('tenants default mapping', true, 'tenants table will be created by patch_multitenant.sql');
  else
    select t.id into v_other
    from public.tenants t
    where t.slug = 'ufuq-default'
      and t.id <> '00000000-0000-0000-0000-000000000001'::uuid
    limit 1;

    if v_other is not null then
      insert into pg_temp._preflight_multitenant (check_name, ok, detail)
      values (
        'tenants default mapping',
        false,
        'slug ufuq-default already belongs to tenant ' || v_other::text ||
        ' (expected 00000000-0000-0000-0000-000000000001)'
      );
    else
      insert into pg_temp._preflight_multitenant (check_name, ok, detail)
      values ('tenants default mapping', true, 'ok');
    end if;
  end if;
end $$;

-- 5) Report + fail loudly if anything is missing
select
  check_name,
  case when ok then 'OK' else 'FAIL' end as status,
  detail
from pg_temp._preflight_multitenant
order by ok, check_name;

do $$
declare
  v_fail text;
begin
  select string_agg(check_name || ' (' || detail || ')', '; ' order by check_name)
    into v_fail
  from pg_temp._preflight_multitenant
  where not ok;

  if v_fail is not null then
    raise exception 'PREFLIGHT FAILED: %', v_fail;
  end if;

  raise notice 'PREFLIGHT OK: % checks passed',
    (select count(*) from pg_temp._preflight_multitenant);
end $$;
