import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  DEFAULT_TENANT_ID,
  assertSameTenant,
  isSameTenant,
  resolveSessionTenantId,
} from "../web/src/lib/utils/tenant.ts";

const TENANT_A = "11111111-1111-1111-1111-111111111111";
const TENANT_B = "22222222-2222-2222-2222-222222222222";

test("resolveSessionTenantId falls back to default tenant on invalid client-like values", () => {
  assert.equal(resolveSessionTenantId(TENANT_A), TENANT_A);
  assert.equal(resolveSessionTenantId(null), DEFAULT_TENANT_ID);
  assert.equal(resolveSessionTenantId(""), DEFAULT_TENANT_ID);
  assert.equal(resolveSessionTenantId("not-a-uuid"), DEFAULT_TENANT_ID);
});

test("assertSameTenant blocks cross-tenant access", () => {
  assert.doesNotThrow(() => assertSameTenant(TENANT_A, TENANT_A));
  assert.doesNotThrow(() => assertSameTenant(` ${TENANT_A.toUpperCase()} `, TENANT_A));
  assert.equal(isSameTenant(TENANT_A, TENANT_A), true);
  assert.equal(isSameTenant(TENANT_A, TENANT_B), false);
  assert.throws(() => assertSameTenant(TENANT_A, TENANT_B), /TENANT_FORBIDDEN/);
});

test("assertSameTenant/isSameTenant fail closed on null, empty and invalid tenant ids", () => {
  const badValues = [null, undefined, "", "   ", "not-a-uuid", "1", DEFAULT_TENANT_ID.slice(0, -1) + "g"];

  for (const bad of badValues) {
    // A missing/invalid record tenant must never be treated as the default tenant.
    assert.throws(() => assertSameTenant(TENANT_A, bad), /TENANT_FORBIDDEN/);
    // A missing/invalid session tenant must also be rejected instead of falling back.
    assert.throws(() => assertSameTenant(bad, TENANT_A), /TENANT_FORBIDDEN/);
    assert.throws(() => assertSameTenant(bad, bad), /TENANT_FORBIDDEN/);
    assert.equal(isSameTenant(TENANT_A, bad), false);
    assert.equal(isSameTenant(bad, TENANT_A), false);
    assert.equal(isSameTenant(bad, bad), false);
  }

  // Even two values that would both resolve to DEFAULT_TENANT_ID are rejected.
  assert.throws(() => assertSameTenant(null, DEFAULT_TENANT_ID), /TENANT_FORBIDDEN/);
  assert.throws(() => assertSameTenant("", DEFAULT_TENANT_ID), /TENANT_FORBIDDEN/);
  assert.equal(isSameTenant(null, DEFAULT_TENANT_ID), false);
  assert.equal(isSameTenant("", DEFAULT_TENANT_ID), false);
});

test("PostgreSQL RLS enforces strict tenant isolation (read, update, delete, tenant_id move)", (t) => {
  const container = process.env.PG_CONTAINER;
  if (!container) {
    t.skip("Set PG_CONTAINER to run live PostgreSQL RLS isolation assertions");
    return;
  }

  const sql = `
    BEGIN;
    INSERT INTO public.tenants (id, slug, name) VALUES
      ('${TENANT_A}', 'tenant-a-test', 'Tenant A'),
      ('${TENANT_B}', 'tenant-b-test', 'Tenant B')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
      ('aaaaaaaa-0000-0000-0000-000000000001', 'ta-teacher@test.local', '{"role":"teacher","full_name":"TA Teacher"}'),
      ('bbbbbbbb-0000-0000-0000-000000000001', 'tb-teacher@test.local', '{"role":"teacher","full_name":"TB Teacher"}')
    ON CONFLICT (id) DO NOTHING;

    UPDATE public.profiles SET tenant_id = '${TENANT_A}' WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001';
    UPDATE public.profiles SET tenant_id = '${TENANT_B}' WHERE id = 'bbbbbbbb-0000-0000-0000-000000000001';
    UPDATE public.teacher_profiles SET tenant_id = '${TENANT_A}', is_approved = true WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001';
    UPDATE public.teacher_profiles SET tenant_id = '${TENANT_B}', is_approved = true WHERE id = 'bbbbbbbb-0000-0000-0000-000000000001';

    INSERT INTO public.courses (id, teacher_id, tenant_id, title, slug, price, status) VALUES
      ('cccccccc-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', '${TENANT_A}', 'Course A', 'course-a-iso', 100, 'published'),
      ('cccccccc-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000001', '${TENANT_B}', 'Course B', 'course-b-iso', 200, 'published')
    ON CONFLICT (id) DO NOTHING;

    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', true);

    DO $$
    DECLARE
      v_count int;
      v_blocked boolean := false;
    BEGIN
      -- READ: Tenant A must NOT see Tenant B's course
      SELECT count(*) INTO v_count FROM public.courses WHERE id = 'cccccccc-0000-0000-0000-00000000000b';
      IF v_count <> 0 THEN
        RAISE EXCEPTION 'FAIL: Tenant A read Tenant B course (% rows)', v_count;
      END IF;

      -- UPDATE: Tenant A must affect 0 rows on Tenant B's course
      UPDATE public.courses SET title = 'HACKED' WHERE id = 'cccccccc-0000-0000-0000-00000000000b';
      GET DIAGNOSTICS v_count = ROW_COUNT;
      IF v_count <> 0 THEN
        RAISE EXCEPTION 'FAIL: Tenant A updated Tenant B course (% rows)', v_count;
      END IF;

      -- DELETE: Tenant A must delete 0 rows on Tenant B's course
      DELETE FROM public.courses WHERE id = 'cccccccc-0000-0000-0000-00000000000b';
      GET DIAGNOSTICS v_count = ROW_COUNT;
      IF v_count <> 0 THEN
        RAISE EXCEPTION 'FAIL: Tenant A deleted Tenant B course (% rows)', v_count;
      END IF;

      -- MOVE TENANT_ID: Tenant A must NOT move its own course to Tenant B
      BEGIN
        UPDATE public.courses SET tenant_id = '${TENANT_B}' WHERE id = 'cccccccc-0000-0000-0000-00000000000a';
      EXCEPTION WHEN others THEN
        v_blocked := true;
      END;
      IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL: Tenant A was allowed to change tenant_id';
      END IF;

      -- SECURITY DEFINER helpers must reject cross-tenant course ownership/enrollment
      IF public.owns_course('cccccccc-0000-0000-0000-00000000000b') THEN
        RAISE EXCEPTION 'FAIL: owns_course returned true for Tenant B course';
      END IF;
      IF public.is_enrolled('cccccccc-0000-0000-0000-00000000000b') THEN
        RAISE EXCEPTION 'FAIL: is_enrolled returned true for Tenant B course';
      END IF;
    END $$;

    -- Cross-tenant admin_review_order must fail even for an admin of Tenant A
    RESET ROLE;
    SELECT set_config('request.jwt.claim.sub', '', true);
    INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
      ('dddddddd-0000-0000-0000-00000000000a', 'ta-admin@test.local', '{"role":"student","full_name":"TA Admin"}'),
      ('eeeeeeee-0000-0000-0000-00000000000b', 'tb-student@test.local', '{"role":"student","full_name":"TB Student"}')
    ON CONFLICT (id) DO NOTHING;
    UPDATE public.profiles SET tenant_id = '${TENANT_A}', role = 'admin' WHERE id = 'dddddddd-0000-0000-0000-00000000000a';
    UPDATE public.profiles SET tenant_id = '${TENANT_B}' WHERE id = 'eeeeeeee-0000-0000-0000-00000000000b';
    INSERT INTO public.orders (id, student_id, course_id, tenant_id, payment_method) VALUES
      ('ffffffff-0000-0000-0000-00000000000b', 'eeeeeeee-0000-0000-0000-00000000000b', 'cccccccc-0000-0000-0000-00000000000b', '${TENANT_B}', 'vodafone_cash');

    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', 'dddddddd-0000-0000-0000-00000000000a', true);
    DO $$
    DECLARE
      v_blocked boolean := false;
    BEGIN
      BEGIN
        PERFORM public.admin_review_order('ffffffff-0000-0000-0000-00000000000b', 'paid');
      EXCEPTION WHEN others THEN
        v_blocked := true;
      END;
      IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL: Tenant A admin reviewed Tenant B order';
      END IF;
    END $$;

    ROLLBACK;
  `;

  execFileSync(
    "docker",
    ["exec", "-i", container, "psql", "-v", "ON_ERROR_STOP=1", "-U", "ufuq", "-d", "ufuq"],
    { input: sql, stdio: ["pipe", "pipe", "pipe"] },
  );
});


test("SECURITY DEFINER RPCs enforce tenant boundaries and tenant tables have RLS", (t) => {
  const container = process.env.PG_CONTAINER;
  if (!container) {
    t.skip("Set PG_CONTAINER to run live PostgreSQL tenant enforcement assertions");
    return;
  }

  const sql = `
    BEGIN;
    INSERT INTO public.tenants (id, slug, name) VALUES
      ('${TENANT_A}', 'tenant-a-rpc', 'Tenant A RPC'),
      ('${TENANT_B}', 'tenant-b-rpc', 'Tenant B RPC')
    ON CONFLICT (id) DO NOTHING;

    DO $$
    DECLARE
      tbl text;
      expected text[] := array[
        'profiles','teacher_profiles','categories','courses','sections','lessons','coupons',
        'orders','enrollments','payouts','quizzes','quiz_questions','quiz_attempts',
        'certificates','notifications','lesson_progress','assignments','assignment_submissions',
        'live_sessions','live_session_links','daily_visits','site_settings','verification_codes'
      ];
    BEGIN
      FOREACH tbl IN ARRAY expected LOOP
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = tbl AND column_name = 'tenant_id'
        ) THEN
          RAISE EXCEPTION 'FAIL: public.% missing tenant_id', tbl;
        END IF;
        IF NOT EXISTS (
          SELECT 1 FROM pg_policies
          WHERE schemaname = 'public' AND tablename = tbl AND policyname = tbl || '_tenant_isolation'
        ) THEN
          RAISE EXCEPTION 'FAIL: public.% missing restrictive tenant policy', tbl;
        END IF;
      END LOOP;
    END $$;

    INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
      ('aaaaaaaa-0000-0000-0000-000000000011', 'rpc-ta-teacher@test.local', '{"role":"teacher","full_name":"RPC TA Teacher"}'),
      ('bbbbbbbb-0000-0000-0000-000000000021', 'rpc-tb-teacher@test.local', '{"role":"teacher","full_name":"RPC TB Teacher"}'),
      ('aaaaaaaa-0000-0000-0000-000000000012', 'rpc-ta-student@test.local', '{"role":"student","full_name":"RPC TA Student"}'),
      ('bbbbbbbb-0000-0000-0000-000000000022', 'rpc-tb-student@test.local', '{"role":"student","full_name":"RPC TB Student"}')
    ON CONFLICT (id) DO NOTHING;

    UPDATE public.profiles SET tenant_id = '${TENANT_A}' WHERE id IN ('aaaaaaaa-0000-0000-0000-000000000011','aaaaaaaa-0000-0000-0000-000000000012');
    UPDATE public.profiles SET tenant_id = '${TENANT_B}' WHERE id IN ('bbbbbbbb-0000-0000-0000-000000000021','bbbbbbbb-0000-0000-0000-000000000022');
    UPDATE public.teacher_profiles SET tenant_id = '${TENANT_A}', is_approved = true WHERE id IN ('aaaaaaaa-0000-0000-0000-000000000011','aaaaaaaa-0000-0000-0000-000000000012');
    UPDATE public.teacher_profiles SET tenant_id = '${TENANT_B}', is_approved = true WHERE id IN ('bbbbbbbb-0000-0000-0000-000000000021','bbbbbbbb-0000-0000-0000-000000000022');

    INSERT INTO public.courses (id, teacher_id, tenant_id, title, slug, price, status) VALUES
      ('cccccccc-0000-0000-0000-00000000001a', 'aaaaaaaa-0000-0000-0000-000000000011', '${TENANT_A}', 'RPC Course A', 'rpc-course-a', 100, 'published'),
      ('cccccccc-0000-0000-0000-00000000001b', 'bbbbbbbb-0000-0000-0000-000000000021', '${TENANT_B}', 'RPC Course B', 'rpc-course-b', 200, 'published');
    INSERT INTO public.sections (id, course_id, tenant_id, title) VALUES
      ('dddddddd-0000-0000-0000-00000000001a', 'cccccccc-0000-0000-0000-00000000001a', '${TENANT_A}', 'Section A'),
      ('dddddddd-0000-0000-0000-00000000001b', 'cccccccc-0000-0000-0000-00000000001b', '${TENANT_B}', 'Section B');
    INSERT INTO public.lessons (id, section_id, course_id, tenant_id, title) VALUES
      ('eeeeeeee-0000-0000-0000-00000000001a', 'dddddddd-0000-0000-0000-00000000001a', 'cccccccc-0000-0000-0000-00000000001a', '${TENANT_A}', 'Lesson A'),
      ('eeeeeeee-0000-0000-0000-00000000001b', 'dddddddd-0000-0000-0000-00000000001b', 'cccccccc-0000-0000-0000-00000000001b', '${TENANT_B}', 'Lesson B');
    INSERT INTO public.enrollments (student_id, course_id, tenant_id) VALUES
      ('aaaaaaaa-0000-0000-0000-000000000012', 'cccccccc-0000-0000-0000-00000000001a', '${TENANT_A}'),
      ('bbbbbbbb-0000-0000-0000-000000000022', 'cccccccc-0000-0000-0000-00000000001b', '${TENANT_B}');
    INSERT INTO public.quizzes (id, course_id, tenant_id, title, is_published) VALUES
      ('11111111-0000-0000-0000-00000000001a', 'cccccccc-0000-0000-0000-00000000001a', '${TENANT_A}', 'Quiz A', true),
      ('22222222-0000-0000-0000-00000000001b', 'cccccccc-0000-0000-0000-00000000001b', '${TENANT_B}', 'Quiz B', true);
    INSERT INTO public.quiz_questions (id, quiz_id, tenant_id, question_text, options, correct_option) VALUES
      ('11111111-1111-0000-0000-00000000001a', '11111111-0000-0000-0000-00000000001a', '${TENANT_A}', 'Q A', '["a","b"]'::jsonb, 0),
      ('22222222-2222-0000-0000-00000000001b', '22222222-0000-0000-0000-00000000001b', '${TENANT_B}', 'Q B', '["a","b"]'::jsonb, 0);
    INSERT INTO public.assignments (id, course_id, tenant_id, title, is_published) VALUES
      ('33333333-0000-0000-0000-00000000001a', 'cccccccc-0000-0000-0000-00000000001a', '${TENANT_A}', 'Assignment A', true),
      ('44444444-0000-0000-0000-00000000001b', 'cccccccc-0000-0000-0000-00000000001b', '${TENANT_B}', 'Assignment B', true);
    INSERT INTO public.live_sessions (id, course_id, tenant_id, title, start_at, end_at, created_by) VALUES
      ('55555555-0000-0000-0000-00000000001a', 'cccccccc-0000-0000-0000-00000000001a', '${TENANT_A}', 'Live A', now() - interval '5 min', now() + interval '1 hour', 'aaaaaaaa-0000-0000-0000-000000000011'),
      ('66666666-0000-0000-0000-00000000001b', 'cccccccc-0000-0000-0000-00000000001b', '${TENANT_B}', 'Live B', now() - interval '5 min', now() + interval '1 hour', 'bbbbbbbb-0000-0000-0000-000000000021');
    INSERT INTO public.live_session_links (session_id, tenant_id, zoom_link, passcode) VALUES
      ('55555555-0000-0000-0000-00000000001a', '${TENANT_A}', 'https://zoom.us/j/111', 'a1'),
      ('66666666-0000-0000-0000-00000000001b', '${TENANT_B}', 'https://zoom.us/j/222', 'b2');
    INSERT INTO public.orders (id, student_id, course_id, tenant_id, payment_method, payment_reference) VALUES
      ('77777777-0000-0000-0000-00000000001a', 'aaaaaaaa-0000-0000-0000-000000000012', 'cccccccc-0000-0000-0000-00000000001a', '${TENANT_A}', 'paymob', 'paymob:order-a-test'),
      ('77777777-0000-0000-0000-00000000001b', 'bbbbbbbb-0000-0000-0000-000000000022', 'cccccccc-0000-0000-0000-00000000001b', '${TENANT_B}', 'paymob', 'paymob:tenant-b-test');
    INSERT INTO public.notifications (id, user_id, tenant_id, type, title, dedupe_key) VALUES
      ('88888888-0000-0000-0000-00000000001b', 'bbbbbbbb-0000-0000-0000-000000000022', '${TENANT_B}', 'test', 'Tenant B notification', 'rpc-test-b');

    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000012', true);

    DO $$
    DECLARE
      v_blocked boolean;
      v_json jsonb;
      v_count int;
    BEGIN
      -- Cross-tenant reads/writes through SECURITY DEFINER RPCs must fail or be empty
      v_blocked := false;
      BEGIN PERFORM public.get_quiz_for_student('22222222-0000-0000-0000-00000000001b'); EXCEPTION WHEN others THEN v_blocked := true; END;
      IF NOT v_blocked THEN RAISE EXCEPTION 'FAIL: cross-tenant get_quiz_for_student allowed'; END IF;

      v_blocked := false;
      BEGIN PERFORM public.start_quiz_attempt('22222222-0000-0000-0000-00000000001b'); EXCEPTION WHEN others THEN v_blocked := true; END;
      IF NOT v_blocked THEN RAISE EXCEPTION 'FAIL: cross-tenant start_quiz_attempt allowed'; END IF;

      v_blocked := false;
      BEGIN PERFORM public.submit_assignment('44444444-0000-0000-0000-00000000001b', 'hacked'); EXCEPTION WHEN others THEN v_blocked := true; END;
      IF NOT v_blocked THEN RAISE EXCEPTION 'FAIL: cross-tenant submit_assignment allowed'; END IF;

      v_blocked := false;
      BEGIN PERFORM public.set_online_order_reference('77777777-0000-0000-0000-00000000001b', 'hacked'); EXCEPTION WHEN others THEN v_blocked := true; END;
      IF NOT v_blocked THEN RAISE EXCEPTION 'FAIL: cross-tenant set_online_order_reference allowed'; END IF;

      IF public.owns_assignment('44444444-0000-0000-0000-00000000001b') THEN
        RAISE EXCEPTION 'FAIL: owns_assignment true for another tenant';
      END IF;
      IF public.owns_live_session('66666666-0000-0000-0000-00000000001b') THEN
        RAISE EXCEPTION 'FAIL: owns_live_session true for another tenant';
      END IF;

      v_json := public.get_live_join_link('66666666-0000-0000-0000-00000000001b');
      IF coalesce((v_json ->> 'ok')::boolean, false) OR (v_json ->> 'reason') IS DISTINCT FROM 'not_found' THEN
        RAISE EXCEPTION 'FAIL: cross-tenant live link returned %', v_json;
      END IF;

      IF public.mark_notification_read('88888888-0000-0000-0000-00000000001b') THEN
        RAISE EXCEPTION 'FAIL: cross-tenant notification marked read';
      END IF;

      SELECT count(*) INTO v_count FROM public.quizzes WHERE tenant_id = '${TENANT_B}';
      IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: RLS exposed another tenant quiz'; END IF;

      -- Own-tenant operations still work
      IF (public.get_quiz_for_student('11111111-0000-0000-0000-00000000001a') ->> 'id') IS NULL THEN
        RAISE EXCEPTION 'FAIL: own quiz not readable';
      END IF;
      IF (public.submit_assignment('33333333-0000-0000-0000-00000000001a', 'my answer') ->> 'ok')::boolean IS NOT TRUE THEN
        RAISE EXCEPTION 'FAIL: own assignment submission failed';
      END IF;
      IF (public.start_quiz_attempt('11111111-0000-0000-0000-00000000001a') ->> 'attempt_id') IS NULL THEN
        RAISE EXCEPTION 'FAIL: own quiz attempt failed';
      END IF;
      IF coalesce((public.get_live_join_link('55555555-0000-0000-0000-00000000001a') ->> 'ok')::boolean, false) IS NOT TRUE THEN
        RAISE EXCEPTION 'FAIL: own live link failed';
      END IF;
      PERFORM public.increment_site_visit();

      -- Global singleton payment settings must stay readable for every tenant.
      PERFORM set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000022', true);
      SELECT count(*) INTO v_count FROM public.site_settings WHERE id = 1;
      IF v_count <> 1 THEN RAISE EXCEPTION 'FAIL: global site_settings hidden from tenant B'; END IF;
      PERFORM set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000012', true);
    END $$;

    RESET ROLE;
    SELECT set_config('request.jwt.claim.sub', '', true);

    DO $$
    DECLARE
      v_count int;
    BEGIN
      SELECT count(*) INTO v_count FROM public.daily_visits
      WHERE tenant_id = '${TENANT_A}' AND visits >= 1;
      IF v_count = 0 THEN RAISE EXCEPTION 'FAIL: own tenant visit counter not incremented'; END IF;
    END $$;

    SET LOCAL ROLE service_role;

    DO $$
    DECLARE
      v_order public.orders%rowtype;
      v_count int;
    BEGIN
      v_order := public.confirm_online_order('tenant-b-test', null);
      IF v_order.tenant_id <> '${TENANT_B}' OR v_order.status <> 'paid' THEN
        RAISE EXCEPTION 'FAIL: confirm_online_order returned wrong tenant/status';
      END IF;
      SELECT count(*) INTO v_count
      FROM public.enrollments
      WHERE tenant_id = '${TENANT_B}'
        AND student_id = 'bbbbbbbb-0000-0000-0000-000000000022'
        AND course_id = 'cccccccc-0000-0000-0000-00000000001b';
      IF v_count <> 1 THEN RAISE EXCEPTION 'FAIL: paid order enrollment missing tenant B row'; END IF;

      SELECT count(*) INTO v_count FROM public.notifications
      WHERE tenant_id = '${TENANT_B}' AND user_id = 'bbbbbbbb-0000-0000-0000-000000000022';
      IF v_count < 2 THEN RAISE EXCEPTION 'FAIL: paid order notification missing tenant B row'; END IF;
    END $$;

    ROLLBACK;
  `;

  execFileSync(
    "docker",
    ["exec", "-i", container, "psql", "-v", "ON_ERROR_STOP=1", "-U", "ufuq", "-d", "ufuq"],
    { input: sql, stdio: ["pipe", "pipe", "pipe"] },
  );
});

test("PostgreSQL RLS isolates two teachers within the same tenant", (t) => {
  const container = process.env.PG_CONTAINER;
  if (!container) {
    t.skip("Set PG_CONTAINER to run live PostgreSQL same-tenant teacher RLS assertions");
    return;
  }

  const T1 = "77777777-0000-0000-0000-0000000000t1".replace("t1", "01");
  const T2 = "77777777-0000-0000-0000-000000000002";
  const C1 = "77777777-1111-0000-0000-000000000001";
  const C2_PUB = "77777777-1111-0000-0000-000000000002";
  const C2_DRAFT = "77777777-1111-0000-0000-000000000003";
  const S1 = "77777777-2222-0000-0000-000000000001";
  const S2 = "77777777-2222-0000-0000-000000000002";
  const L1 = "77777777-3333-0000-0000-000000000001";
  const L2 = "77777777-3333-0000-0000-000000000002";
  const Q1 = "77777777-4444-0000-0000-000000000001";
  const Q2 = "77777777-4444-0000-0000-000000000002";
  const QQ2 = "77777777-4444-1111-0000-000000000002";
  const A1 = "77777777-5555-0000-0000-000000000001";
  const A2 = "77777777-5555-0000-0000-000000000002";
  const LV1 = "77777777-6666-0000-0000-000000000001";
  const LV2 = "77777777-6666-0000-0000-000000000002";
  const PAY2 = "77777777-8888-0000-0000-000000000002";

  const sql = `
    BEGIN;
    INSERT INTO public.tenants (id, slug, name) VALUES
      ('${TENANT_A}', 'tenant-a-same', 'Tenant A Same')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
      ('${T1}', 'same-t1@test.local', '{"role":"teacher","full_name":"Same Teacher 1"}'),
      ('${T2}', 'same-t2@test.local', '{"role":"teacher","full_name":"Same Teacher 2"}')
    ON CONFLICT (id) DO NOTHING;

    UPDATE public.profiles SET tenant_id = '${TENANT_A}' WHERE id IN ('${T1}', '${T2}');
    UPDATE public.teacher_profiles SET tenant_id = '${TENANT_A}', is_approved = true WHERE id IN ('${T1}', '${T2}');

    INSERT INTO public.courses (id, teacher_id, tenant_id, title, slug, price, status) VALUES
      ('${C1}', '${T1}', '${TENANT_A}', 'T1 Course', 'same-t1-course', 100, 'published'),
      ('${C2_PUB}', '${T2}', '${TENANT_A}', 'T2 Pub Course', 'same-t2-pub', 200, 'published'),
      ('${C2_DRAFT}', '${T2}', '${TENANT_A}', 'T2 Draft Course', 'same-t2-draft', 200, 'draft');

    INSERT INTO public.sections (id, course_id, tenant_id, title) VALUES
      ('${S1}', '${C1}', '${TENANT_A}', 'S1'),
      ('${S2}', '${C2_PUB}', '${TENANT_A}', 'S2');

    INSERT INTO public.lessons (id, section_id, course_id, tenant_id, title) VALUES
      ('${L1}', '${S1}', '${C1}', '${TENANT_A}', 'L1'),
      ('${L2}', '${S2}', '${C2_PUB}', '${TENANT_A}', 'L2');

    INSERT INTO public.quizzes (id, course_id, tenant_id, title, is_published) VALUES
      ('${Q1}', '${C1}', '${TENANT_A}', 'Q1', false),
      ('${Q2}', '${C2_PUB}', '${TENANT_A}', 'Q2', false);

    INSERT INTO public.quiz_questions (id, quiz_id, tenant_id, question_text, options, correct_option) VALUES
      ('${QQ2}', '${Q2}', '${TENANT_A}', 'Secret Q2', '["a","b"]'::jsonb, 0);

    INSERT INTO public.assignments (id, course_id, tenant_id, title, is_published) VALUES
      ('${A1}', '${C1}', '${TENANT_A}', 'A1', false),
      ('${A2}', '${C2_PUB}', '${TENANT_A}', 'A2', false);

    INSERT INTO public.live_sessions (id, course_id, tenant_id, title, start_at, end_at, created_by) VALUES
      ('${LV1}', '${C1}', '${TENANT_A}', 'Live 1', now(), now() + interval '1 hour', '${T1}'),
      ('${LV2}', '${C2_PUB}', '${TENANT_A}', 'Live 2', now(), now() + interval '1 hour', '${T2}');

    INSERT INTO public.live_session_links (session_id, tenant_id, zoom_link, passcode) VALUES
      ('${LV1}', '${TENANT_A}', 'https://zoom.us/j/7771', 'p1'),
      ('${LV2}', '${TENANT_A}', 'https://zoom.us/j/7772', 'p2');

    INSERT INTO public.payouts (id, teacher_id, tenant_id, amount, status) VALUES
      ('${PAY2}', '${T2}', '${TENANT_A}', 500, 'pending');

    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${T1}', true);

    DO $$
    DECLARE
      v_count int;
      v_blocked boolean;
    BEGIN
      -- Ownership helpers distinguish teachers within the same tenant.
      IF NOT public.owns_course('${C1}') THEN RAISE EXCEPTION 'FAIL: T1 does not own C1'; END IF;
      IF public.owns_course('${C2_PUB}') THEN RAISE EXCEPTION 'FAIL: T1 owns T2 published course'; END IF;
      IF public.owns_course('${C2_DRAFT}') THEN RAISE EXCEPTION 'FAIL: T1 owns T2 draft course'; END IF;
      IF NOT public.owns_assignment('${A1}') THEN RAISE EXCEPTION 'FAIL: T1 does not own A1'; END IF;
      IF public.owns_assignment('${A2}') THEN RAISE EXCEPTION 'FAIL: T1 owns T2 assignment'; END IF;
      IF NOT public.owns_live_session('${LV1}') THEN RAISE EXCEPTION 'FAIL: T1 does not own LV1'; END IF;
      IF public.owns_live_session('${LV2}') THEN RAISE EXCEPTION 'FAIL: T1 owns T2 live session'; END IF;

      -- T1 cannot read T2's draft course, unpublished quiz/questions/assignment, live link, or payout.
      SELECT count(*) INTO v_count FROM public.courses WHERE id = '${C2_DRAFT}';
      IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: T1 read T2 draft course'; END IF;
      SELECT count(*) INTO v_count FROM public.quizzes WHERE id = '${Q2}';
      IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: T1 read T2 unpublished quiz'; END IF;
      SELECT count(*) INTO v_count FROM public.quiz_questions WHERE id = '${QQ2}';
      IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: T1 read T2 quiz question'; END IF;
      SELECT count(*) INTO v_count FROM public.assignments WHERE id = '${A2}';
      IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: T1 read T2 unpublished assignment'; END IF;
      SELECT count(*) INTO v_count FROM public.live_session_links WHERE session_id = '${LV2}';
      IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: T1 read T2 live session link'; END IF;
      SELECT count(*) INTO v_count FROM public.payouts WHERE id = '${PAY2}';
      IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: T1 read T2 payout'; END IF;

      -- T1 cannot update or delete T2's resources.
      UPDATE public.courses SET title = 'HIJACKED' WHERE id = '${C2_PUB}';
      GET DIAGNOSTICS v_count = ROW_COUNT;
      IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: T1 updated T2 course'; END IF;
      DELETE FROM public.courses WHERE id = '${C2_PUB}';
      GET DIAGNOSTICS v_count = ROW_COUNT;
      IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: T1 deleted T2 course'; END IF;

      UPDATE public.sections SET title = 'HIJACKED' WHERE id = '${S2}';
      GET DIAGNOSTICS v_count = ROW_COUNT;
      IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: T1 updated T2 section'; END IF;
      DELETE FROM public.sections WHERE id = '${S2}';
      GET DIAGNOSTICS v_count = ROW_COUNT;
      IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: T1 deleted T2 section'; END IF;

      UPDATE public.lessons SET title = 'HIJACKED' WHERE id = '${L2}';
      GET DIAGNOSTICS v_count = ROW_COUNT;
      IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: T1 updated T2 lesson'; END IF;
      DELETE FROM public.lessons WHERE id = '${L2}';
      GET DIAGNOSTICS v_count = ROW_COUNT;
      IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: T1 deleted T2 lesson'; END IF;

      UPDATE public.quizzes SET title = 'HIJACKED' WHERE id = '${Q2}';
      GET DIAGNOSTICS v_count = ROW_COUNT;
      IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: T1 updated T2 quiz'; END IF;
      UPDATE public.assignments SET title = 'HIJACKED' WHERE id = '${A2}';
      GET DIAGNOSTICS v_count = ROW_COUNT;
      IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: T1 updated T2 assignment'; END IF;
      UPDATE public.live_sessions SET title = 'HIJACKED' WHERE id = '${LV2}';
      GET DIAGNOSTICS v_count = ROW_COUNT;
      IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: T1 updated T2 live session'; END IF;

      -- T1 cannot insert a section into T2's course.
      v_blocked := false;
      BEGIN
        INSERT INTO public.sections (course_id, tenant_id, title) VALUES ('${C2_PUB}', '${TENANT_A}', 'Injected');
      EXCEPTION WHEN others THEN v_blocked := true;
      END;
      IF NOT v_blocked THEN RAISE EXCEPTION 'FAIL: T1 inserted section into T2 course'; END IF;

      -- T1 cannot insert a live session link for T2's live session.
      v_blocked := false;
      BEGIN
        INSERT INTO public.live_session_links (session_id, tenant_id, zoom_link) VALUES ('${LV2}', '${TENANT_A}', 'https://evil.example/z');
      EXCEPTION WHEN others THEN v_blocked := true;
      END;
      IF NOT v_blocked THEN RAISE EXCEPTION 'FAIL: T1 inserted link into T2 live session'; END IF;

      -- T1 can still manage own resources.
      UPDATE public.courses SET title = 'T1 Course Updated' WHERE id = '${C1}';
      GET DIAGNOSTICS v_count = ROW_COUNT;
      IF v_count <> 1 THEN RAISE EXCEPTION 'FAIL: T1 could not update own course'; END IF;
      SELECT count(*) INTO v_count FROM public.quizzes WHERE id = '${Q1}';
      IF v_count <> 1 THEN RAISE EXCEPTION 'FAIL: T1 could not read own unpublished quiz'; END IF;
      SELECT count(*) INTO v_count FROM public.live_session_links WHERE session_id = '${LV1}';
      IF v_count <> 1 THEN RAISE EXCEPTION 'FAIL: T1 could not read own live session link'; END IF;
    END $$;

    ROLLBACK;
  `;

  execFileSync(
    "docker",
    ["exec", "-i", container, "psql", "-v", "ON_ERROR_STOP=1", "-U", "ufuq", "-d", "ufuq"],
    { input: sql, stdio: ["pipe", "pipe", "pipe"] },
  );
});
