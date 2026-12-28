import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";

const TENANT_A = "11111111-aaaa-4111-8111-111111111111";
const TENANT_B = "22222222-bbbb-4222-8222-222222222222";

const TEACHER_A = "aaaa0001-0000-4000-8000-000000000001";
const TEACHER_A2 = "aaaa0002-0000-4000-8000-000000000002";
const ADMIN_A = "aaaa0003-0000-4000-8000-000000000003";
const STUDENT_A = "aaaa0004-0000-4000-8000-000000000004";
const INJECTOR_A = "aaaa0005-0000-4000-8000-000000000005";
const TEACHER_B = "bbbb0001-0000-4000-8000-000000000001";
const ADMIN_B = "bbbb0003-0000-4000-8000-000000000003";
const STUDENT_B = "bbbb0004-0000-4000-8000-000000000004";

const COURSE_A = "cccc0001-0000-4000-8000-000000000001";
const COURSE_B = "cccc0002-0000-4000-8000-000000000002";
const SECTION_A = "dddd0001-0000-4000-8000-000000000001";
const SECTION_B = "dddd0002-0000-4000-8000-000000000002";
const LESSON_A = "eeee0001-0000-4000-8000-000000000001";
const LESSON_B = "eeee0002-0000-4000-8000-000000000002";
const ASSIGNMENT_A = "ffff0001-0000-4000-8000-000000000001";
const ASSIGNMENT_B = "ffff0002-0000-4000-8000-000000000002";
const QUIZ_A = "abcd0001-0000-4000-8000-000000000001";
const QUIZ_B = "abcd0002-0000-4000-8000-000000000002";

const PATHS_A = [
  `${ASSIGNMENT_A}/${STUDENT_A}/answer.txt`,
  `${QUIZ_A}/${STUDENT_A}/answer.txt`,
  `${COURSE_A}/lesson.pdf`,
  `${STUDENT_A}/receipt.jpg`,
];
const PATHS_B = [
  `${ASSIGNMENT_B}/${STUDENT_B}/answer.txt`,
  `${QUIZ_B}/${STUDENT_B}/answer.txt`,
  `${COURSE_B}/lesson.pdf`,
  `${STUDENT_B}/receipt.jpg`,
];

function runPsql(container, sql) {
  try {
    return execFileSync(
      "docker",
      ["exec", "-i", container, "psql", "-v", "ON_ERROR_STOP=1", "-U", "ufuq", "-d", "ufuq", "-At", "-X"],
      { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
    );
  } catch (error) {
    throw new Error(`psql failed: ${String(error.stderr ?? error.message)}`);
  }
}

test("Phase 1 DB hardening blocks cross-tenant/PII leaks and self-approval while keeping legitimate flows", (t) => {
  const container = process.env.PG_CONTAINER;
  if (!container) {
    t.skip("Set PG_CONTAINER to run live Phase 1 security assertions");
    return;
  }

  const sql = `
    BEGIN;
    INSERT INTO public.tenants (id, slug, name) VALUES
      ('${TENANT_A}', 'phase1-tenant-a', 'Phase 1 Tenant A'),
      ('${TENANT_B}', 'phase1-tenant-b', 'Phase 1 Tenant B');

    INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
      ('${TEACHER_A}', 'p1-ta-teacher@test.local', '{"role":"teacher","full_name":"P1 TA Teacher","phone":"01000000001"}'),
      ('${TEACHER_A2}', 'p1-ta-teacher2@test.local', '{"role":"teacher","full_name":"P1 TA Teacher 2","phone":"01000000002"}'),
      ('${ADMIN_A}', 'p1-ta-admin@test.local', '{"role":"student","full_name":"P1 TA Admin"}'),
      ('${STUDENT_A}', 'p1-ta-student@test.local', '{"role":"student","full_name":"P1 TA Student"}'),
      ('${INJECTOR_A}', 'p1-ta-injector@test.local', '{"role":"student","full_name":"P1 TA Injector"}'),
      ('${TEACHER_B}', 'p1-tb-teacher@test.local', '{"role":"teacher","full_name":"P1 TB Teacher","phone":"02000000001"}'),
      ('${ADMIN_B}', 'p1-tb-admin@test.local', '{"role":"student","full_name":"P1 TB Admin"}'),
      ('${STUDENT_B}', 'p1-tb-student@test.local', '{"role":"student","full_name":"P1 TB Student"}');

    UPDATE public.profiles SET tenant_id = '${TENANT_A}' WHERE id IN ('${TEACHER_A}','${TEACHER_A2}','${ADMIN_A}','${STUDENT_A}','${INJECTOR_A}');
    UPDATE public.profiles SET tenant_id = '${TENANT_B}' WHERE id IN ('${TEACHER_B}','${ADMIN_B}','${STUDENT_B}');
    UPDATE public.profiles SET role = 'admin' WHERE id IN ('${ADMIN_A}','${ADMIN_B}');
    -- A student promoted to teacher without a teacher_profiles row, used to test INSERT self-approval.
    UPDATE public.profiles SET role = 'teacher' WHERE id = '${INJECTOR_A}';

    UPDATE public.teacher_profiles SET tenant_id = '${TENANT_A}', is_approved = true, commission_rate = 20, payout_details = 'TA-PAYOUT'
      WHERE id IN ('${TEACHER_A}','${TEACHER_A2}');
    UPDATE public.teacher_profiles SET commission_rate = 20, payout_details = 'TA2-PAYOUT-SECRET'
      WHERE id = '${TEACHER_A2}';
    UPDATE public.teacher_profiles SET tenant_id = '${TENANT_B}', is_approved = true, commission_rate = 20, payout_details = 'TB-PAYOUT'
      WHERE id = '${TEACHER_B}';

    INSERT INTO public.courses (id, teacher_id, tenant_id, title, slug, price, status) VALUES
      ('${COURSE_A}', '${TEACHER_A}', '${TENANT_A}', 'Phase 1 Course A', 'phase1-course-a', 100, 'published'),
      ('${COURSE_B}', '${TEACHER_B}', '${TENANT_B}', 'Phase 1 Course B', 'phase1-course-b', 100, 'published');
    INSERT INTO public.sections (id, course_id, tenant_id, title) VALUES
      ('${SECTION_A}', '${COURSE_A}', '${TENANT_A}', 'Section A'),
      ('${SECTION_B}', '${COURSE_B}', '${TENANT_B}', 'Section B');
    INSERT INTO public.lessons (id, section_id, course_id, tenant_id, title) VALUES
      ('${LESSON_A}', '${SECTION_A}', '${COURSE_A}', '${TENANT_A}', 'LEARN-A-SECRET'),
      ('${LESSON_B}', '${SECTION_B}', '${COURSE_B}', '${TENANT_B}', 'LEARN-B-SECRET');
    INSERT INTO public.assignments (id, course_id, tenant_id, title, is_published) VALUES
      ('${ASSIGNMENT_A}', '${COURSE_A}', '${TENANT_A}', 'Assignment A', true),
      ('${ASSIGNMENT_B}', '${COURSE_B}', '${TENANT_B}', 'Assignment B', true);
    INSERT INTO public.quizzes (id, course_id, tenant_id, title, is_published) VALUES
      ('${QUIZ_A}', '${COURSE_A}', '${TENANT_A}', 'Quiz A', true),
      ('${QUIZ_B}', '${COURSE_B}', '${TENANT_B}', 'Quiz B', true);
    INSERT INTO public.enrollments (student_id, course_id, tenant_id) VALUES
      ('${STUDENT_A}', '${COURSE_A}', '${TENANT_A}'),
      ('${STUDENT_B}', '${COURSE_B}', '${TENANT_B}');

    INSERT INTO storage.buckets (id, name, public) VALUES
      ('receipts', 'receipts', false),
      ('thumbnails', 'thumbnails', true),
      ('course-files', 'course-files', false),
      ('assignment-files', 'assignment-files', false),
      ('quiz-answers', 'quiz-answers', false)
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO storage.objects (bucket_id, name) VALUES
      ('assignment-files', '${PATHS_A[0]}'),
      ('quiz-answers', '${PATHS_A[1]}'),
      ('course-files', '${PATHS_A[2]}'),
      ('receipts', '${PATHS_A[3]}'),
      ('assignment-files', '${PATHS_B[0]}'),
      ('quiz-answers', '${PATHS_B[1]}'),
      ('course-files', '${PATHS_B[2]}'),
      ('receipts', '${PATHS_B[3]}');

    -- The local storage stub has no Supabase API grants; add them inside this rolled-back transaction.
    GRANT USAGE ON SCHEMA storage TO anon, authenticated;
    GRANT SELECT ON storage.objects TO anon;
    GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA storage TO anon, authenticated;

    -- 1) anon: public catalog works, private columns are blocked, private storage is empty.
    SET LOCAL ROLE anon;
    DO $$
    DECLARE
      n int;
      blocked boolean;
    BEGIN
      SELECT count(*) INTO n FROM public.lesson_outline
      WHERE course_id = '${COURSE_A}' AND title = 'LEARN-A-SECRET';
      IF n <> 1 THEN RAISE EXCEPTION 'FAIL: anon public lesson_outline expected 1 row, got %', n; END IF;

      SELECT count(*) INTO n FROM public.teacher_profiles WHERE id = '${TEACHER_A}' AND is_approved;
      IF n <> 1 THEN RAISE EXCEPTION 'FAIL: anon public teacher_profiles columns rejected'; END IF;

      SELECT count(*) INTO n FROM public.profiles WHERE id = '${TEACHER_A}' AND full_name = 'P1 TA Teacher';
      IF n <> 1 THEN RAISE EXCEPTION 'FAIL: anon public profiles columns rejected'; END IF;

      blocked := false;
      BEGIN PERFORM email FROM public.profiles WHERE id = '${TEACHER_A}';
      EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
      IF NOT blocked THEN RAISE EXCEPTION 'FAIL: anon read profiles.email'; END IF;

      blocked := false;
      BEGIN PERFORM phone FROM public.profiles WHERE id = '${TEACHER_A}';
      EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
      IF NOT blocked THEN RAISE EXCEPTION 'FAIL: anon read profiles.phone'; END IF;

      blocked := false;
      BEGIN PERFORM guardian_phone FROM public.profiles WHERE id = '${TEACHER_A}';
      EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
      IF NOT blocked THEN RAISE EXCEPTION 'FAIL: anon read profiles.guardian_phone'; END IF;

      blocked := false;
      BEGIN PERFORM payout_details FROM public.teacher_profiles WHERE id = '${TEACHER_A}';
      EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
      IF NOT blocked THEN RAISE EXCEPTION 'FAIL: anon read teacher_profiles.payout_details'; END IF;

      blocked := false;
      BEGIN PERFORM commission_rate FROM public.teacher_profiles WHERE id = '${TEACHER_A}';
      EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
      IF NOT blocked THEN RAISE EXCEPTION 'FAIL: anon read teacher_profiles.commission_rate'; END IF;

      SELECT count(*) INTO n FROM storage.objects;
      IF n <> 0 THEN RAISE EXCEPTION 'FAIL: anon read % private storage rows', n; END IF;
    END $$;

    -- 2) Tenant B student: lesson_outline and teacher_profiles are tenant-scoped; storage is own-only.
    RESET ROLE;
    SELECT set_config('request.jwt.claim.sub', '${STUDENT_B}', true);
    SET LOCAL ROLE authenticated;
    DO $$
    DECLARE
      n int;
      blocked boolean;
    BEGIN
      SELECT count(*) INTO n FROM public.lesson_outline WHERE course_id = '${COURSE_A}';
      IF n <> 0 THEN RAISE EXCEPTION 'FAIL: Tenant B student saw % Tenant A lesson_outline rows', n; END IF;
      SELECT count(*) INTO n FROM public.lesson_outline WHERE course_id = '${COURSE_B}';
      IF n <> 1 THEN RAISE EXCEPTION 'FAIL: Tenant B student lesson_outline own count = %', n; END IF;

      SELECT count(*) INTO n FROM public.teacher_profiles WHERE id = '${TEACHER_A}';
      IF n <> 0 THEN RAISE EXCEPTION 'FAIL: Tenant B student saw Tenant A teacher_profiles row'; END IF;
      SELECT count(*) INTO n FROM public.teacher_profiles WHERE id = '${TEACHER_B}';
      IF n <> 1 THEN RAISE EXCEPTION 'FAIL: Tenant B student cannot see own public teacher row'; END IF;

      SELECT count(*) INTO n FROM public.teacher_private_profiles;
      IF n <> 0 THEN RAISE EXCEPTION 'FAIL: Tenant B student read % private teacher rows', n; END IF;

      blocked := false;
      BEGIN PERFORM payout_details FROM public.teacher_profiles WHERE id = '${TEACHER_B}';
      EXCEPTION WHEN insufficient_privilege THEN blocked := true; END;
      IF NOT blocked THEN RAISE EXCEPTION 'FAIL: authenticated read teacher_profiles.payout_details'; END IF;

      SELECT count(*) INTO n FROM storage.objects WHERE name IN (
        '${PATHS_B[0]}','${PATHS_B[1]}','${PATHS_B[2]}','${PATHS_B[3]}'
      );
      IF n <> 4 THEN RAISE EXCEPTION 'FAIL: Tenant B student storage own count = %', n; END IF;
      SELECT count(*) INTO n FROM storage.objects WHERE name IN (
        '${PATHS_A[0]}','${PATHS_A[1]}','${PATHS_A[2]}','${PATHS_A[3]}'
      );
      IF n <> 0 THEN RAISE EXCEPTION 'FAIL: Tenant B student saw % Tenant A storage rows', n; END IF;
    END $$;

    -- 3) Tenant A teacher: outline scoped, own private view works, self-approval/commission blocked.
    RESET ROLE;
    SELECT set_config('request.jwt.claim.sub', '${TEACHER_A}', true);
    SET LOCAL ROLE authenticated;
    DO $$
    DECLARE
      n int;
      v_approved boolean;
      v_rate numeric;
      v_payout text;
      blocked boolean;
    BEGIN
      SELECT count(*) INTO n FROM public.lesson_outline WHERE course_id = '${COURSE_B}';
      IF n <> 0 THEN RAISE EXCEPTION 'FAIL: Tenant A teacher saw Tenant B lesson_outline'; END IF;
      SELECT count(*) INTO n FROM public.lesson_outline WHERE course_id = '${COURSE_A}';
      IF n <> 1 THEN RAISE EXCEPTION 'FAIL: Tenant A teacher own lesson_outline count = %', n; END IF;

      SELECT count(*) INTO n FROM public.teacher_private_profiles;
      IF n <> 1 THEN RAISE EXCEPTION 'FAIL: teacher_private_profiles own count = %', n; END IF;
      SELECT is_approved, commission_rate, payout_details INTO v_approved, v_rate, v_payout
        FROM public.teacher_private_profiles WHERE id = '${TEACHER_A}';
      IF v_approved IS NOT TRUE OR v_rate <> 20 OR v_payout IS DISTINCT FROM 'TA-PAYOUT' THEN
        RAISE EXCEPTION 'FAIL: teacher private view values unexpected: % % %', v_approved, v_rate, v_payout;
      END IF;

      -- Legitimate self-update of bio/payout columns must succeed.
      UPDATE public.teacher_profiles
        SET bio = 'UPDATED BIO', payout_method = 'vodafone_cash', payout_details = 'UPDATED PAYOUT'
        WHERE id = '${TEACHER_A}';
      GET DIAGNOSTICS n = ROW_COUNT;
      IF n <> 1 THEN RAISE EXCEPTION 'FAIL: teacher self-update row count = %', n; END IF;
      SELECT payout_details INTO v_payout FROM public.teacher_private_profiles WHERE id = '${TEACHER_A}';
      IF v_payout IS DISTINCT FROM 'UPDATED PAYOUT' THEN RAISE EXCEPTION 'FAIL: teacher self-update not stored'; END IF;

      blocked := false;
      BEGIN UPDATE public.teacher_profiles SET is_approved = false WHERE id = '${TEACHER_A}';
      EXCEPTION WHEN others THEN blocked := true; END;
      IF NOT blocked THEN RAISE EXCEPTION 'FAIL: teacher self-approved via UPDATE'; END IF;

      blocked := false;
      BEGIN UPDATE public.teacher_profiles SET commission_rate = 99 WHERE id = '${TEACHER_A}';
      EXCEPTION WHEN others THEN blocked := true; END;
      IF NOT blocked THEN RAISE EXCEPTION 'FAIL: teacher changed own commission'; END IF;

      SELECT count(*) INTO n FROM storage.objects WHERE name IN (
        '${PATHS_A[0]}','${PATHS_A[1]}','${PATHS_A[2]}','${PATHS_A[3]}'
      );
      IF n <> 3 THEN RAISE EXCEPTION 'FAIL: Tenant A teacher own storage count = % (expected 3)', n; END IF;
      SELECT count(*) INTO n FROM storage.objects WHERE name IN (
        '${PATHS_B[0]}','${PATHS_B[1]}','${PATHS_B[2]}','${PATHS_B[3]}'
      );
      IF n <> 0 THEN RAISE EXCEPTION 'FAIL: Tenant A teacher saw Tenant B storage'; END IF;
    END $$;

    -- 3b) Fresh teacher row INSERT must be forced unapproved with the default commission.
    RESET ROLE;
    SELECT set_config('request.jwt.claim.sub', '${INJECTOR_A}', true);
    SET LOCAL ROLE authenticated;
    DO $$
    DECLARE
      v_id uuid;
      v_approved boolean;
      v_rate numeric;
      v_payout text;
      blocked boolean;
    BEGIN
      INSERT INTO public.teacher_profiles (id, is_approved, commission_rate, payout_details)
      VALUES ('${INJECTOR_A}', true, 100, 'INJECTED') RETURNING id INTO v_id;

      SELECT is_approved, commission_rate, payout_details INTO v_approved, v_rate, v_payout
      FROM public.teacher_private_profiles WHERE id = '${INJECTOR_A}';
      IF v_approved IS DISTINCT FROM false OR v_rate <> 20 OR v_payout IS DISTINCT FROM 'INJECTED' THEN
        RAISE EXCEPTION 'FAIL: self-insert guard values unexpected: % % %', v_approved, v_rate, v_payout;
      END IF;

      blocked := false;
      BEGIN UPDATE public.teacher_profiles SET is_approved = true WHERE id = '${INJECTOR_A}';
      EXCEPTION WHEN others THEN blocked := true; END;
      IF NOT blocked THEN RAISE EXCEPTION 'FAIL: inserted teacher self-approved via UPDATE'; END IF;

      blocked := false;
      BEGIN UPDATE public.teacher_profiles SET commission_rate = 100 WHERE id = '${INJECTOR_A}';
      EXCEPTION WHEN others THEN blocked := true; END;
      IF NOT blocked THEN RAISE EXCEPTION 'FAIL: inserted teacher set own commission'; END IF;
    END $$;

    -- 4) Tenant A admin: sees own tenant private profiles/storage only, can approve/commission and delete own receipt.
    RESET ROLE;
    SELECT set_config('request.jwt.claim.sub', '${ADMIN_A}', true);
    SET LOCAL ROLE authenticated;
    DO $$
    DECLARE
      n int;
      v_rate numeric;
    BEGIN
      SELECT count(*) INTO n FROM public.teacher_private_profiles WHERE tenant_id <> '${TENANT_A}';
      IF n <> 0 THEN RAISE EXCEPTION 'FAIL: Tenant A admin saw other-tenant private teacher rows'; END IF;
      SELECT count(*) INTO n FROM public.teacher_private_profiles WHERE id = '${TEACHER_B}';
      IF n <> 0 THEN RAISE EXCEPTION 'FAIL: Tenant A admin saw Tenant B teacher private row'; END IF;
      SELECT count(*) INTO n FROM public.teacher_private_profiles WHERE tenant_id = '${TENANT_A}';
      IF n <> 3 THEN RAISE EXCEPTION 'FAIL: Tenant A admin private teacher count = % (expected 3)', n; END IF;

      UPDATE public.teacher_profiles SET is_approved = true, commission_rate = 35 WHERE id = '${TEACHER_A}';
      GET DIAGNOSTICS n = ROW_COUNT;
      IF n <> 1 THEN RAISE EXCEPTION 'FAIL: Tenant A admin commission update row count = %', n; END IF;
      SELECT commission_rate INTO v_rate FROM public.teacher_private_profiles WHERE id = '${TEACHER_A}';
      IF v_rate <> 35 THEN RAISE EXCEPTION 'FAIL: admin commission update not stored: %', v_rate; END IF;

      UPDATE public.teacher_profiles SET commission_rate = 40 WHERE id = '${TEACHER_B}';
      GET DIAGNOSTICS n = ROW_COUNT;
      IF n <> 0 THEN RAISE EXCEPTION 'FAIL: Tenant A admin updated Tenant B teacher'; END IF;

      SELECT count(*) INTO n FROM storage.objects;
      IF n <> 4 THEN RAISE EXCEPTION 'FAIL: Tenant A admin storage count = % (expected 4)', n; END IF;
      SELECT count(*) INTO n FROM storage.objects WHERE name IN (
        '${PATHS_B[0]}','${PATHS_B[1]}','${PATHS_B[2]}','${PATHS_B[3]}'
      );
      IF n <> 0 THEN RAISE EXCEPTION 'FAIL: Tenant A admin saw Tenant B storage'; END IF;

      DELETE FROM storage.objects WHERE bucket_id = 'receipts' AND name = '${PATHS_A[3]}';
      GET DIAGNOSTICS n = ROW_COUNT;
      IF n <> 1 THEN RAISE EXCEPTION 'FAIL: Tenant A admin could not delete own receipt (%)', n; END IF;
      DELETE FROM storage.objects WHERE bucket_id = 'receipts' AND name = '${PATHS_B[3]}';
      GET DIAGNOSTICS n = ROW_COUNT;
      IF n <> 0 THEN RAISE EXCEPTION 'FAIL: Tenant A admin deleted Tenant B receipt'; END IF;
    END $$;

    -- 5) Tenant B admin: isolated from Tenant A; Tenant B receipt survived.
    RESET ROLE;
    SELECT set_config('request.jwt.claim.sub', '${ADMIN_B}', true);
    SET LOCAL ROLE authenticated;
    DO $$
    DECLARE
      n int;
    BEGIN
      SELECT count(*) INTO n FROM public.teacher_private_profiles WHERE tenant_id <> '${TENANT_B}';
      IF n <> 0 THEN RAISE EXCEPTION 'FAIL: Tenant B admin saw other-tenant private teacher rows'; END IF;
      SELECT count(*) INTO n FROM public.teacher_private_profiles WHERE id = '${TEACHER_A}';
      IF n <> 0 THEN RAISE EXCEPTION 'FAIL: Tenant B admin saw Tenant A teacher private row'; END IF;

      UPDATE public.teacher_profiles SET commission_rate = 50 WHERE id = '${TEACHER_A}';
      GET DIAGNOSTICS n = ROW_COUNT;
      IF n <> 0 THEN RAISE EXCEPTION 'FAIL: Tenant B admin updated Tenant A teacher'; END IF;

      SELECT count(*) INTO n FROM storage.objects WHERE name = '${PATHS_B[3]}';
      IF n <> 1 THEN RAISE EXCEPTION 'FAIL: Tenant B receipt missing after Tenant A admin delete attempt'; END IF;
      SELECT count(*) INTO n FROM storage.objects;
      IF n <> 4 THEN RAISE EXCEPTION 'FAIL: Tenant B admin storage count = % (expected 4)', n; END IF;
      SELECT count(*) INTO n FROM storage.objects WHERE name IN (
        '${PATHS_A[0]}','${PATHS_A[1]}','${PATHS_A[2]}'
      );
      IF n <> 0 THEN RAISE EXCEPTION 'FAIL: Tenant B admin saw Tenant A storage'; END IF;
    END $$;

    -- 6) Final catalog/state sanity as table owner.
    RESET ROLE;
    SELECT set_config('request.jwt.claim.sub', '', true);
    DO $$
    DECLARE
      n int;
      v_approved boolean;
      v_rate numeric;
      v_text text;
      v_view text;
    BEGIN
      SELECT is_approved, commission_rate INTO v_approved, v_rate
      FROM public.teacher_profiles WHERE id = '${TEACHER_A}';
      IF v_approved IS NOT TRUE OR v_rate <> 35 THEN
        RAISE EXCEPTION 'FAIL: admin update final state unexpected: % %', v_approved, v_rate;
      END IF;

      SELECT is_approved, commission_rate INTO v_approved, v_rate
      FROM public.teacher_profiles WHERE id = '${INJECTOR_A}';
      IF v_approved IS DISTINCT FROM false OR v_rate <> 20 THEN
        RAISE EXCEPTION 'FAIL: self-insert final state unexpected: % %', v_approved, v_rate;
      END IF;

      SELECT count(*) INTO n FROM storage.objects WHERE bucket_id = 'receipts' AND name = '${PATHS_B[3]}';
      IF n <> 1 THEN RAISE EXCEPTION 'FAIL: Tenant B receipt physically missing'; END IF;

      IF has_column_privilege('anon', 'public.profiles', 'email', 'SELECT') THEN
        RAISE EXCEPTION 'FAIL: anon still has profiles.email SELECT';
      END IF;
      IF has_column_privilege('anon', 'public.teacher_profiles', 'payout_details', 'SELECT') THEN
        RAISE EXCEPTION 'FAIL: anon still has teacher_profiles.payout_details SELECT';
      END IF;
      IF has_column_privilege('authenticated', 'public.teacher_profiles', 'payout_details', 'SELECT') THEN
        RAISE EXCEPTION 'FAIL: authenticated still has teacher_profiles.payout_details SELECT';
      END IF;
      IF NOT has_column_privilege('anon', 'public.profiles', 'full_name', 'SELECT') THEN
        RAISE EXCEPTION 'FAIL: anon lost public profiles.full_name SELECT';
      END IF;
      IF NOT has_column_privilege('anon', 'public.teacher_profiles', 'subject', 'SELECT') THEN
        RAISE EXCEPTION 'FAIL: anon lost public teacher_profiles.subject SELECT';
      END IF;

      IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'teacher_profiles' AND policyname = 'teacher_profiles_select_all'
      ) THEN
        RAISE EXCEPTION 'FAIL: legacy teacher_profiles_select_all policy still present';
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'teacher_profiles'
          AND policyname IN ('teacher_profiles_select_public','teacher_profiles_select_own')
        GROUP BY policyname HAVING count(*) = 1
      ) THEN
        RAISE EXCEPTION 'FAIL: teacher_profiles least-privilege policies missing';
      END IF;

      SELECT pg_get_viewdef('public.lesson_outline'::regclass, true) INTO v_view;
      IF position('current_tenant_id' in v_view) = 0 THEN
        RAISE EXCEPTION 'FAIL: lesson_outline view is not tenant-filtered';
      END IF;

      SELECT pg_get_viewdef('public.teacher_private_profiles'::regclass, true) INTO v_view;
      IF position('current_tenant_id' in v_view) = 0 OR position('is_admin' in v_view) = 0 THEN
        RAISE EXCEPTION 'FAIL: teacher_private_profiles view missing tenant/admin guard';
      END IF;

      SELECT p.prosrc INTO v_text FROM pg_proc p
      WHERE p.oid = 'public.request_payout(numeric,text,text)'::regprocedure;
      IF position('pg_advisory_xact_lock' in v_text) = 0 THEN
        RAISE EXCEPTION 'FAIL: request_payout lock missing';
      END IF;

      SELECT count(*) INTO n FROM pg_policies
      WHERE schemaname = 'storage' AND tablename = 'objects'
        AND (coalesce(qual,'') || coalesce(with_check,'')) ILIKE '%is_admin%'
        AND (coalesce(qual,'') || coalesce(with_check,'')) NOT ILIKE '%current_tenant_id%';
      IF n <> 0 THEN
        RAISE EXCEPTION 'FAIL: % storage policies use tenant-unaware is_admin', n;
      END IF;
    END $$;

    ROLLBACK;
  `;

  runPsql(container, sql);
});

const RACE_TENANT = "33333333-cccc-4333-8333-333333333333";
const RACE_TEACHER = "cc330001-0000-4000-8000-000000000001";
const RACE_STUDENT = "cc330002-0000-4000-8000-000000000002";
const RACE_COURSE = "cc330003-0000-4000-8000-000000000003";
const RACE_ORDER = "cc330004-0000-4000-8000-000000000004";
const RACE_READY = "/tmp/ufuq-race-ready";

function raceCleanup(container) {
  spawnSync("docker", ["exec", container, "rm", "-f", RACE_READY]);
  const sql = `
    DELETE FROM public.payouts WHERE tenant_id = '${RACE_TENANT}' OR teacher_id = '${RACE_TEACHER}';
    DELETE FROM public.enrollments WHERE tenant_id = '${RACE_TENANT}' OR student_id = '${RACE_STUDENT}';
    DELETE FROM public.notifications WHERE tenant_id = '${RACE_TENANT}' OR user_id IN ('${RACE_TEACHER}','${RACE_STUDENT}');
    DELETE FROM public.orders WHERE tenant_id = '${RACE_TENANT}' OR id = '${RACE_ORDER}';
    DELETE FROM public.courses WHERE tenant_id = '${RACE_TENANT}' OR id = '${RACE_COURSE}';
    DELETE FROM public.teacher_profiles WHERE tenant_id = '${RACE_TENANT}' OR id = '${RACE_TEACHER}';
    DELETE FROM public.profiles WHERE tenant_id = '${RACE_TENANT}' OR id IN ('${RACE_TEACHER}','${RACE_STUDENT}');
    DELETE FROM auth.users WHERE id IN ('${RACE_TEACHER}','${RACE_STUDENT}');
    DELETE FROM public.tenants WHERE id = '${RACE_TENANT}';
  `;
  spawnSync(
    "docker",
    ["exec", "-i", container, "psql", "-v", "ON_ERROR_STOP=1", "-U", "ufuq", "-d", "ufuq", "-X"],
    { input: sql, encoding: "utf8" },
  );
}

function waitForExit(child) {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("request_payout serializes concurrent requests and rejects the overdraw", async (t) => {
  const container = process.env.PG_CONTAINER;
  if (!container) {
    t.skip("Set PG_CONTAINER to run live payout concurrency assertion");
    return;
  }

  raceCleanup(container);
  const setupSql = `
    INSERT INTO public.tenants (id, slug, name) VALUES ('${RACE_TENANT}', 'phase1-race', 'Phase 1 Race');
    INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
      ('${RACE_TEACHER}', 'p1-race-teacher@test.local', '{"role":"teacher","full_name":"Race Teacher"}'),
      ('${RACE_STUDENT}', 'p1-race-student@test.local', '{"role":"student","full_name":"Race Student"}');
    UPDATE public.profiles SET tenant_id = '${RACE_TENANT}' WHERE id IN ('${RACE_TEACHER}','${RACE_STUDENT}');
    UPDATE public.teacher_profiles SET tenant_id = '${RACE_TENANT}', is_approved = true, commission_rate = 20
      WHERE id = '${RACE_TEACHER}';
    INSERT INTO public.courses (id, teacher_id, tenant_id, title, slug, price, status) VALUES
      ('${RACE_COURSE}', '${RACE_TEACHER}', '${RACE_TENANT}', 'Race Course', 'phase1-race-course', 100, 'published');
    INSERT INTO public.orders (id, student_id, course_id, tenant_id, payment_method) VALUES
      ('${RACE_ORDER}', '${RACE_STUDENT}', '${RACE_COURSE}', '${RACE_TENANT}', 'vodafone_cash');
    UPDATE public.orders SET status = 'paid' WHERE id = '${RACE_ORDER}';
  `;

  try {
    runPsql(container, setupSql);

    const psqlArgs = ["exec", "-i", container, "psql", "-v", "ON_ERROR_STOP=1", "-U", "ufuq", "-d", "ufuq", "-At", "-X"];
    const sql1 = `
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${RACE_TEACHER}', true);
SELECT public.request_payout(60, 'vodafone_cash', 'race-1');
\\! touch ${RACE_READY}
SELECT pg_sleep(2);
COMMIT;
`;
    const sql2 = `
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${RACE_TEACHER}', true);
SELECT public.request_payout(60, 'vodafone_cash', 'race-2');
COMMIT;
`;

    const first = spawn("docker", psqlArgs, { stdio: ["pipe", "pipe", "pipe"] });
    const firstDone = waitForExit(first);
    first.stdin.end(sql1);

    let ready = false;
    for (let i = 0; i < 60; i += 1) {
      const check = spawnSync("docker", ["exec", container, "test", "-f", RACE_READY]);
      if (check.status === 0) {
        ready = true;
        break;
      }
      await delay(50);
    }
    assert.ok(ready, "first payout transaction did not reach the lock-hold marker");

    const startedSecond = Date.now();
    const second = spawn("docker", psqlArgs, { stdio: ["pipe", "pipe", "pipe"] });
    const secondDone = waitForExit(second);
    second.stdin.end(sql2);

    const secondStartedAt = Date.now();
    const [result1, result2] = await Promise.all([firstDone, secondDone]);
    const secondElapsed = Date.now() - secondStartedAt;

    assert.equal(result1.status, 0, `first payout failed: ${result1.stderr}`);
    assert.match(result1.stdout, /"ok": true/, "first payout should succeed");

    assert.notEqual(result2.status, 0, "second payout should be rejected after the first commits");
    assert.match(result2.stderr, /Amount exceeds available balance/);
    assert.ok(
      secondElapsed >= 600,
      `second payout should wait on the advisory lock (elapsed ${secondElapsed}ms, started after ${startedSecond})`,
    );

    const count = runPsql(
      container,
      `SELECT count(*) FROM public.payouts WHERE teacher_id = '${RACE_TEACHER}' AND tenant_id = '${RACE_TENANT}';`,
    ).trim();
    assert.equal(count, "1", "exactly one payout row should exist");
  } finally {
    raceCleanup(container);
  }
});
