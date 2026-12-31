-- ============================================================
--  أُفُق · Ufuq — Postflight verification (READ-ONLY) after the multi-tenant patches
--
--  Run after:
--    supabase/migrations/patch_multitenant.sql
--    supabase/migrations/patch_tenant_enforcement.sql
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
  'confirm_online_order(text,text,integer)',
  'mark_online_order_refunded(text,text,text)',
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

-- 8b) Phase 1 security hardening (tenant isolation + least privilege)
insert into pg_temp._postflight_multitenant (check_name, ok, detail)
values
  (
    'lesson_outline view is tenant-filtered and security_barrier',
    coalesce((
      select position('current_tenant_id' in pg_get_viewdef(c.oid, true)) > 0
        and coalesce('security_barrier=true' = any(c.reloptions), false)
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = 'lesson_outline' and c.relkind = 'v'
    ), false),
    'expected current_tenant_id predicate + security_barrier in lesson_outline'
  ),
  (
    'teacher_private_profiles view is tenant/admin/self-scoped and authenticated-only',
    coalesce((
      select position('current_tenant_id' in pg_get_viewdef(c.oid, true)) > 0
        and position('is_admin' in pg_get_viewdef(c.oid, true)) > 0
        and coalesce('security_barrier=true' = any(c.reloptions), false)
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = 'teacher_private_profiles' and c.relkind = 'v'
    ), false)
      and not exists (
        select 1 from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relname = 'teacher_private_profiles' and c.relkind = 'v'
          and has_table_privilege('anon', c.oid, 'SELECT')
      )
      and exists (
        select 1 from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relname = 'teacher_private_profiles' and c.relkind = 'v'
          and has_table_privilege('authenticated', c.oid, 'SELECT')
      ),
    'expected restricted view granted only to authenticated'
  ),
  (
    'teacher_profiles anon sensitive columns revoked',
    not coalesce(has_column_privilege('anon', 'public.teacher_profiles', 'payout_details', 'SELECT'), false)
      and not coalesce(has_column_privilege('anon', 'public.teacher_profiles', 'payout_method', 'SELECT'), false)
      and not coalesce(has_column_privilege('anon', 'public.teacher_profiles', 'commission_rate', 'SELECT'), false),
    'expected payout/commission columns not selectable by anon'
  ),
  (
    'teacher_profiles authenticated sensitive columns revoked',
    not coalesce(has_column_privilege('authenticated', 'public.teacher_profiles', 'payout_details', 'SELECT'), false)
      and not coalesce(has_column_privilege('authenticated', 'public.teacher_profiles', 'payout_method', 'SELECT'), false)
      and not coalesce(has_column_privilege('authenticated', 'public.teacher_profiles', 'commission_rate', 'SELECT'), false),
    'expected payout/commission columns not selectable directly by authenticated'
  ),
  (
    'profiles anon PII columns revoked',
    not coalesce(has_column_privilege('anon', 'public.profiles', 'email', 'SELECT'), false)
      and not coalesce(has_column_privilege('anon', 'public.profiles', 'phone', 'SELECT'), false)
      and not coalesce(has_column_privilege('anon', 'public.profiles', 'guardian_phone', 'SELECT'), false),
    'expected email/phone/guardian_phone not selectable by anon'
  ),
  (
    'public teacher/profile columns still granted',
    coalesce(has_column_privilege('anon', 'public.profiles', 'full_name', 'SELECT'), false)
      and coalesce(has_column_privilege('anon', 'public.profiles', 'avatar_url', 'SELECT'), false)
      and coalesce(has_column_privilege('anon', 'public.teacher_profiles', 'subject', 'SELECT'), false)
      and coalesce(has_column_privilege('anon', 'public.teacher_profiles', 'bio', 'SELECT'), false)
      and coalesce(has_column_privilege('anon', 'public.teacher_profiles', 'experience_years', 'SELECT'), false)
      and coalesce(has_column_privilege('authenticated', 'public.teacher_profiles', 'subject', 'SELECT'), false)
      and coalesce(has_column_privilege('authenticated', 'public.teacher_profiles', 'is_approved', 'SELECT'), false),
    'expected public catalog columns to remain readable'
  ),
  (
    'teacher_profiles least-privilege select policies',
    not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = 'teacher_profiles' and policyname = 'teacher_profiles_select_all'
    )
      and exists (
        select 1 from pg_policies
        where schemaname = 'public' and tablename = 'teacher_profiles' and policyname = 'teacher_profiles_select_public'
      )
      and exists (
        select 1 from pg_policies
        where schemaname = 'public' and tablename = 'teacher_profiles' and policyname = 'teacher_profiles_select_own'
      ),
    'expected select_public/select_own and no select_all policy'
  ),
  (
    'teacher_profiles_protect_fields covers INSERT and UPDATE',
    exists (
      select 1
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      join pg_proc p on p.oid = t.tgfoid
      where n.nspname = 'public'
        and c.relname = 'teacher_profiles'
        and t.tgname = 'teacher_profiles_protect_fields'
        and not t.tgisinternal
        and t.tgenabled <> 'D'
        and (t.tgtype & 4) = 4
        and (t.tgtype & 16) = 16
        and position('new.is_approved := false' in lower(p.prosrc)) > 0
        and position('new.commission_rate := 20.00' in lower(p.prosrc)) > 0
        and position('only admins can approve teachers' in lower(p.prosrc)) > 0
        and position('only admins can change the commission rate' in lower(p.prosrc)) > 0
    ),
    'expected BEFORE INSERT OR UPDATE trigger and guard logic'
  ),
  (
    'paymob reference binding is service-role only and confirmation checks amount',
    not has_function_privilege('anon', 'public.set_online_order_reference(uuid,text)', 'EXECUTE')
      and not has_function_privilege('authenticated', 'public.set_online_order_reference(uuid,text)', 'EXECUTE')
      and coalesce(has_function_privilege('service_role', 'public.set_online_order_reference(uuid,text)', 'EXECUTE'), false)
      and not has_function_privilege('anon', 'public.confirm_online_order(text,text,integer)', 'EXECUTE')
      and not has_function_privilege('authenticated', 'public.confirm_online_order(text,text,integer)', 'EXECUTE')
      and coalesce((
        select position('Paid amount does not match order amount' in p.prosrc) > 0
        from pg_proc p
        where p.oid = to_regprocedure('public.confirm_online_order(text,text,integer)')
      ), false)
      and to_regclass('public.orders_paymob_reference_uidx') is not null,
    'expected service_role-only reference binding, unique paymob reference index and amount verification'
  ),
  (
    'paymob refund/void flagging is service-role only and blocks reconfirmation',
    not has_function_privilege('anon', 'public.mark_online_order_refunded(text,text,text)', 'EXECUTE')
      and not has_function_privilege('authenticated', 'public.mark_online_order_refunded(text,text,text)', 'EXECUTE')
      and coalesce(has_function_privilege('service_role', 'public.mark_online_order_refunded(text,text,text)', 'EXECUTE'), false)
      and coalesce((
        select p.prosecdef
          and position('for update' in lower(p.prosrc)) > 0
          and position('status = ''refunded''' in p.prosrc) > 0
          and position('status in (''paid'', ''pending'')' in p.prosrc) > 0
        from pg_proc p
        where p.oid = to_regprocedure('public.mark_online_order_refunded(text,text,text)')
      ), false)
      and coalesce((
        select position('Order was refunded or voided' in p.prosrc) > 0
        from pg_proc p
        where p.oid = to_regprocedure('public.confirm_online_order(text,text,integer)')
      ), false),
    'expected service_role-only idempotent refund flagging and a refunded guard in confirm_online_order'
  ),
  (
    'verification code check is atomic and service-role only',
    coalesce((
      select p.prosecdef
      from pg_proc p
      where p.oid = to_regprocedure('public.verify_verification_code(uuid,text,text)')
    ), false)
      and not has_function_privilege('anon', 'public.verify_verification_code(uuid,text,text)', 'EXECUTE')
      and not has_function_privilege('authenticated', 'public.verify_verification_code(uuid,text,text)', 'EXECUTE')
      and coalesce(has_function_privilege('service_role', 'public.verify_verification_code(uuid,text,text)', 'EXECUTE'), false)
      and coalesce((
        select position('for update' in lower(p.prosrc)) > 0
           and position('attempts = attempts + 1' in p.prosrc) > 0
        from pg_proc p
        where p.oid = to_regprocedure('public.verify_verification_code(uuid,text,text)')
      ), false),
    'expected FOR UPDATE row lock and atomic attempts increment inside verify_verification_code'
  ),
  (
    'request_payout serializes concurrent calls',
    exists (
      select 1 from pg_proc p
      where p.oid = to_regprocedure('public.request_payout(numeric,text,text)')
        and position('pg_advisory_xact_lock' in lower(p.prosrc)) > 0
    ),
    'expected pg_advisory_xact_lock in request_payout'
  ),
  (
    'storage admin policies are tenant-scoped',
    (
      select count(*) = 0
      from pg_policies
      where schemaname = 'storage' and tablename = 'objects'
        and (coalesce(qual, '') || ' ' || coalesce(with_check, '')) ilike '%is_admin%'
        and (coalesce(qual, '') || ' ' || coalesce(with_check, '')) not ilike '%current_tenant_id%'
    ),
    'every storage admin policy must also filter current_tenant_id'
  ),
  (
    'storage private bucket policies present',
    not exists (
      select 1
      from unnest(array[
        'assignment_files_insert_student','assignment_files_select','assignment_files_delete_admin',
        'quiz_answers_insert_student','quiz_answers_select','quiz_answers_delete_admin',
        'receipts_insert_own','receipts_select_own_or_admin','receipts_delete_admin',
        'thumbnails_public_read','thumbnails_insert_own','thumbnails_update_own','thumbnails_delete_own',
        'course_files_select','course_files_insert','course_files_update','course_files_delete'
      ]) as expected(policy_name)
      where not exists (
        select 1 from pg_policies p
        where p.schemaname = 'storage' and p.tablename = 'objects' and p.policyname = expected.policy_name
      )
    ),
    'expected all 17 private bucket storage policies'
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
