import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  DEFAULT_TENANT_ID,
  assertSameTenant,
  isSameTenant,
  resolveSessionTenantId,
} from "../src/lib/tenant.ts";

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
  assert.equal(isSameTenant(TENANT_A, TENANT_A), true);
  assert.equal(isSameTenant(TENANT_A, TENANT_B), false);
  assert.throws(() => assertSameTenant(TENANT_A, TENANT_B), /TENANT_FORBIDDEN/);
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
