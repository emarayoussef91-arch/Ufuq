import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { escapeHtml } from "../web/src/lib/utils/html-escape.ts";
import { parsePaymobAmountCents } from "../web/src/lib/utils/paymob-amount.ts";
import { hashCode } from "../web/src/lib/utils/otp.ts";
import { classifyPaymobTransaction, isPaymobFlagTrue } from "../web/src/lib/utils/paymob-event.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (...parts) => fs.readFileSync(path.join(here, "..", ...parts), "utf8");

// ---------------------------------------------------------------------------
// SEC-01: Canonical origin for auth / payment links (no header trust)
// ---------------------------------------------------------------------------

test("email.ts derives the site origin from trusted config, never request headers", () => {
  const src = read("web", "src", "lib", "services", "email.ts");
  assert.doesNotMatch(src, /from\s+["']next\/headers["']/);
  assert.doesNotMatch(src, /x-forwarded-host|x-forwarded-proto/i);
  assert.match(src, /export async function getSiteOrigin\(\): Promise<string> \{\s*return getSiteUrl\(\);/);
});

test("auth actions build confirmation/reset links from getSiteUrl() only", () => {
  const src = read("web", "src", "app", "actions", "auth.ts");
  assert.doesNotMatch(src, /import\s*\{[^}]*\bheaders\b[^}]*\}\s*from\s*["']next\/headers["']/);
  assert.doesNotMatch(src, /h\.get\(["']origin["']\)/);
  assert.doesNotMatch(src, /x-forwarded-host/i);
  assert.match(src, /function siteOrigin\(\): string \{\s*return getSiteUrl\(\);/);
});

test("auth callback route never builds redirects from the request origin/host", () => {
  const src = read("web", "src", "app", "auth", "callback", "route.ts");
  assert.match(src, /getSiteUrl\(\)/);
  assert.doesNotMatch(src, /url\.origin/);
});

test("paymob callback route derives redirect origin from getSiteUrl(), never url.origin", () => {
  const src = read("web", "src", "app", "api", "payments", "paymob", "callback", "route.ts");
  assert.match(src, /getSiteUrl\(\)/);
  assert.doesNotMatch(src, /url\.origin/);
});

// ---------------------------------------------------------------------------
// SEC-02: HTML escaping in email templates
// ---------------------------------------------------------------------------

test("escapeHtml neutralises tags, quotes and ampersands", () => {
  assert.equal(escapeHtml("<script>alert(1)</script>"), "&lt;script&gt;alert(1)&lt;/script&gt;");
  assert.equal(escapeHtml(`<img src=x onerror="alert('x')">`), "&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;");
  assert.equal(escapeHtml("A & B"), "A &amp; B");
  assert.equal(escapeHtml("محمد <b>علي</b>"), "محمد &lt;b&gt;علي&lt;/b&gt;");
  assert.equal(escapeHtml(null), "");
  assert.equal(escapeHtml(undefined), "");
  assert.equal(escapeHtml(123), "123");
});

test("email templates escape every user-controlled value before interpolation", () => {
  const admin = read("web", "src", "app", "admin", "actions.ts");
  const orders = read("web", "src", "app", "actions", "orders.ts");
  const paymob = read("web", "src", "lib", "services", "paymob.ts");

  for (const src of [admin, orders, paymob]) {
    assert.match(src, /escapeHtml/);
    // Raw user fields must never be interpolated straight into an HTML body.
    assert.doesNotMatch(src, /<b>\$\{(?:student|studentInfo)\.full_name\}<\/b>/);
    assert.doesNotMatch(src, /الكورس\}<\/b>/);
  }
  assert.match(admin, /const reasonHtml = reason \? `<br><b>سبب الرفض:<\/b> \$\{escapeHtml\(reason\)\}`/);
  assert.match(admin, /escapeHtml\(method\)/);
  assert.match(admin, /escapeHtml\(reference\)/);
  assert.match(orders, /const courseTitle = escapeHtml\(/);
  assert.match(orders, /const studentName = escapeHtml\(/);
  assert.match(paymob, /const studentName = escapeHtml\(/);
  assert.match(paymob, /const courseTitle = escapeHtml\(/);
});

// ---------------------------------------------------------------------------
// SEC-04: HTTP security headers
// ---------------------------------------------------------------------------

test("next.config.ts sends baseline security headers and a restrictive CSP on every route", async () => {
  // Evaluate the config the way a production build does.
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  let config;
  try {
    config = (await import("../web/next.config.ts")).default;
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
  }
  assert.equal(typeof config.headers, "function");
  const rules = await config.headers();
  const rule = rules.find((r) => r.source === "/(.*)");
  assert.ok(rule, "expected a catch-all header rule");
  const byKey = new Map(rule.headers.map((h) => [h.key.toLowerCase(), h.value]));

  assert.equal(byKey.get("x-content-type-options"), "nosniff");
  assert.equal(byKey.get("x-frame-options"), "SAMEORIGIN");
  assert.equal(byKey.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.equal(byKey.get("strict-transport-security"), "max-age=63072000; includeSubDomains; preload");
  assert.match(byKey.get("permissions-policy") ?? "", /camera=\(\)/);
  assert.match(byKey.get("permissions-policy") ?? "", /microphone=\(\)/);
  assert.match(byKey.get("permissions-policy") ?? "", /geolocation=\(\)/);

  const csp = byKey.get("content-security-policy") ?? "";
  for (const directive of [
    "default-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "script-src 'self'",
    "connect-src 'self' https://*.supabase.co",
    "frame-src 'self' https:",
  ]) {
    assert.ok(csp.includes(directive), `CSP missing: ${directive}`);
  }
  // Must not open scripting to the world.
  assert.doesNotMatch(csp, /script-src[^;]*unsafe-eval/);
  assert.doesNotMatch(csp, /default-src[^;]*\*/);
});

// ---------------------------------------------------------------------------
// SEC-03: Paymob reference binding + paid-amount verification
// ---------------------------------------------------------------------------

test("parsePaymobAmountCents accepts only positive integer piaster amounts", () => {
  assert.equal(parsePaymobAmountCents(25000), 25000);
  assert.equal(parsePaymobAmountCents("25000"), 25000);
  assert.equal(parsePaymobAmountCents(" 150 "), 150);
  assert.equal(parsePaymobAmountCents(0), null);
  assert.equal(parsePaymobAmountCents("0"), null);
  assert.equal(parsePaymobAmountCents(-100), null);
  assert.equal(parsePaymobAmountCents(""), null);
  assert.equal(parsePaymobAmountCents(null), null);
  assert.equal(parsePaymobAmountCents(undefined), null);
  assert.equal(parsePaymobAmountCents("12.5"), null);
  assert.equal(parsePaymobAmountCents("1e5"), null);
  assert.equal(parsePaymobAmountCents("abc"), null);
  assert.equal(parsePaymobAmountCents({}), null);
  assert.equal(parsePaymobAmountCents("999999999999999999999"), null);
});

test("classifyPaymobTransaction never confirms refunded, voided or child transactions", () => {
  const base = {
    success: "true",
    pending: "false",
    error_occured: "false",
    is_refunded: "false",
    is_voided: "false",
    has_parent_transaction: "false",
  };
  assert.deepEqual(classifyPaymobTransaction(base), { action: "confirm" });
  assert.deepEqual(classifyPaymobTransaction({ ...base, success: true, pending: false }), { action: "confirm" });

  // Explicit refund/void flags take precedence over success=true.
  assert.deepEqual(classifyPaymobTransaction({ ...base, is_refunded: "true" }), { action: "refund" });
  assert.deepEqual(classifyPaymobTransaction({ ...base, is_refunded: true }), { action: "refund" });
  assert.deepEqual(classifyPaymobTransaction({ ...base, is_voided: "True" }), { action: "void" });

  // Child transactions (refund/void/capture) must never confirm an order.
  assert.deepEqual(classifyPaymobTransaction({ ...base, has_parent_transaction: "true" }), {
    action: "ignore",
    reason: "child_transaction",
  });
  assert.deepEqual(classifyPaymobTransaction({ ...base, has_parent_transaction: true }), {
    action: "ignore",
    reason: "child_transaction",
  });

  assert.equal(classifyPaymobTransaction({ ...base, pending: "true" }).reason, "pending");
  assert.equal(classifyPaymobTransaction({ ...base, error_occured: "true" }).reason, "error");
  assert.equal(classifyPaymobTransaction({ ...base, success: "false" }).reason, "not_successful");
  assert.equal(classifyPaymobTransaction({}).reason, "not_successful");
});

test("Paymob wiring: reference bound server-side only, amount checked on confirm", () => {
  const payments = read("web", "src", "app", "actions", "payments.ts");
  const paymob = read("web", "src", "lib", "services", "paymob.ts");
  const webhook = read("web", "src", "app", "api", "payments", "paymob", "webhook", "route.ts");
  const callback = read("web", "src", "app", "api", "payments", "paymob", "callback", "route.ts");

  // Reference binding must go through the service-role client, never the user's client.
  assert.doesNotMatch(payments, /supabase\.rpc\(\s*"set_online_order_reference"/);
  assert.match(payments, /createAdminClient\(session\.tenantId\)/);
  assert.match(payments, /admin\.rpc\("set_online_order_reference"/);
  assert.match(payments, /\.eq\("student_id", session\.userId\)/);
  assert.match(payments, /\.eq\("tenant_id", adminCtx\.tenantId\)/);

  // Confirmations must carry and verify the paid amount.
  assert.match(paymob, /parsePaymobAmountCents\(amountCents\)/);
  assert.match(paymob, /p_amount_cents: paidAmountCents/);
  assert.match(webhook, /parsePaymobAmountCents\(flat\.amount_cents\)/);
  assert.match(webhook, /confirmPaymobOrder\(String\(flat\.order \?\? ""\), String\(flat\.id \?\? ""\), amountCents\)/);
  assert.match(callback, /parsePaymobAmountCents\(flat\.amount_cents\)/);
  assert.match(callback, /confirmPaymobOrder\(String\(flat\.order \?\? ""\), String\(flat\.id \?\? ""\), amountCents\)/);

  // Refund/void callbacks are classified before confirmation and only flag the order.
  for (const route of [webhook, callback]) {
    assert.match(route, /classifyPaymobTransaction\(flat\)/);
    assert.match(route, /markPaymobOrderRefunded\(/);
    assert.match(route, /event\.action === "refund" \|\| event\.action === "void"/);
    assert.doesNotMatch(route, /const success = String\(flat\.success\)/);
  }
  assert.match(paymob, /export async function markPaymobOrderRefunded\(/);
  assert.match(paymob, /admin\.rpc\("mark_online_order_refunded"/);
  assert.match(paymob, /p_kind: kind/);
});

test("SQL patch: Paymob reference binding is service-role only and the paid amount is verified", () => {
  const sql = read("supabase", "migrations", "patch_security_audit.sql");
  assert.match(sql, /revoke all on function public\.set_online_order_reference\(uuid, text\) from public, anon, authenticated/);
  assert.match(sql, /grant execute on function public\.set_online_order_reference\(uuid, text\) to service_role/);
  assert.match(sql, /drop function if exists public\.confirm_online_order\(text, text\)/);
  assert.match(sql, /p_amount_cents integer default null/);
  assert.match(sql, /Paid amount does not match order amount/);
  assert.match(sql, /orders_paymob_reference_uidx/);
  // create_order must never accept a client-supplied Paymob reference.
  assert.match(sql, /case when p_payment_method = 'paymob' then null else nullif\(trim\(p_payment_reference\), ''\) end/);
  assert.match(sql, /revoke all on function public\.create_order\(uuid, public\.payment_method, text, text, text\) from public, anon/);
});

test("SQL patch: refund/void flagging is service-role only, idempotent and blocks reconfirmation", () => {
  const sql = read("supabase", "migrations", "patch_paymob_refund_void.sql");
  assert.match(sql, /create or replace function public\.mark_online_order_refunded\(\s*p_paymob_order_id text,\s*p_transaction_id text default null,\s*p_kind text default 'refund'\s*\)/);
  assert.match(sql, /if v_order\.status = 'refunded' then\s+return v_order;/);
  assert.match(sql, /if v_order\.status not in \('paid', 'pending'\) then/);
  assert.match(sql, /for update;/);
  assert.match(sql, /set status = 'refunded'/);
  assert.doesNotMatch(sql, /delete from public\.enrollments/i);
  assert.match(sql, /if v_order\.status = 'refunded' then\s+raise exception 'Order was refunded or voided';/);
  assert.match(sql, /revoke all on function public\.mark_online_order_refunded\(text, text, text\) from public, anon, authenticated/);
  assert.match(sql, /grant execute on function public\.mark_online_order_refunded\(text, text, text\) to service_role/);
});

test("PostgreSQL: payment RPC hardening holds on the patched database", (t) => {
  const container = process.env.PG_CONTAINER;
  if (!container) {
    t.skip("Set PG_CONTAINER to run live PostgreSQL assertions for the security patch");
    return;
  }

  const TENANT = "99999999-0000-0000-0000-000000000009";
  const TEACHER = "99999999-0000-0000-0000-0000000000a1";
  const STUDENT = "99999999-0000-0000-0000-0000000000a2";
  const COURSE_A = "99999999-0000-0000-0000-0000000000c1";
  const COURSE_B = "99999999-0000-0000-0000-0000000000c2";
  const SECTION_A = "99999999-0000-0000-0000-0000000000d1";
  const SECTION_B = "99999999-0000-0000-0000-0000000000d2";
  const LESSON_A = "99999999-0000-0000-0000-0000000000e1";
  const LESSON_B = "99999999-0000-0000-0000-0000000000e2";
  const ORDER_A = "99999999-0000-0000-0000-0000000000f1";

  const sql = `
    BEGIN;
    INSERT INTO public.tenants (id, slug, name) VALUES
      ('${TENANT}', 'sec-audit-test', 'Security Audit Test')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
      ('${TEACHER}', 'sec-teacher@test.local', '{"role":"teacher","full_name":"Sec Teacher"}'),
      ('${STUDENT}', 'sec-student@test.local', '{"role":"student","full_name":"Sec Student"}')
    ON CONFLICT (id) DO NOTHING;

    UPDATE public.profiles SET tenant_id = '${TENANT}' WHERE id IN ('${TEACHER}', '${STUDENT}');
    UPDATE public.teacher_profiles SET tenant_id = '${TENANT}', is_approved = true WHERE id = '${TEACHER}';

    INSERT INTO public.courses (id, teacher_id, tenant_id, title, slug, price, status) VALUES
      ('${COURSE_A}', '${TEACHER}', '${TENANT}', 'Sec Course A', 'sec-course-a', 250, 'published'),
      ('${COURSE_B}', '${TEACHER}', '${TENANT}', 'Sec Course B', 'sec-course-b', 250, 'published');
    INSERT INTO public.sections (id, course_id, tenant_id, title) VALUES
      ('${SECTION_A}', '${COURSE_A}', '${TENANT}', 'Sec Section A'),
      ('${SECTION_B}', '${COURSE_B}', '${TENANT}', 'Sec Section B');
    INSERT INTO public.lessons (id, section_id, course_id, tenant_id, title) VALUES
      ('${LESSON_A}', '${SECTION_A}', '${COURSE_A}', '${TENANT}', 'Sec Lesson A'),
      ('${LESSON_B}', '${SECTION_B}', '${COURSE_B}', '${TENANT}', 'Sec Lesson B');

    INSERT INTO public.orders (id, student_id, course_id, tenant_id, payment_method, payment_reference) VALUES
      ('${ORDER_A}', '${STUDENT}', '${COURSE_A}', '${TENANT}', 'paymob', 'paymob:sec-paid-1');

    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${STUDENT}', true);

    DO $$
    DECLARE
      v_blocked boolean;
      v_order public.orders%rowtype;
    BEGIN
      -- 1) A student can no longer bind Paymob references directly.
      v_blocked := false;
      BEGIN
        PERFORM public.set_online_order_reference('${ORDER_A}', 'paymob:12345');
      EXCEPTION WHEN others THEN v_blocked := true;
      END;
      IF NOT v_blocked THEN RAISE EXCEPTION 'FAIL: authenticated user could call set_online_order_reference'; END IF;

      -- 2) create_order ignores any client-supplied Paymob reference.
      v_order := public.create_order('${COURSE_B}', 'paymob', 'paymob:cheap-paid-order', null, null);
      IF v_order.payment_reference IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL: create_order stored client-supplied paymob reference (%)', v_order.payment_reference;
      END IF;

      -- Manual methods still keep their reference.
      IF NOT EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.student_id = '${STUDENT}' AND o.course_id = '${COURSE_A}' AND o.id = '${ORDER_A}'
      ) THEN
        RAISE EXCEPTION 'FAIL: own order not readable';
      END IF;
    END $$;

    RESET ROLE;

    SET LOCAL ROLE service_role;
    DO $$
    DECLARE
      v_blocked boolean := false;
      v_order public.orders%rowtype;
      v_new_order uuid;
    BEGIN
      -- 3) Confirming with a wrong/cheap amount must fail.
      BEGIN
        PERFORM public.confirm_online_order('sec-paid-1', 'tx-1', 100);
      EXCEPTION WHEN others THEN v_blocked := true;
      END;
      IF NOT v_blocked THEN RAISE EXCEPTION 'FAIL: confirm_online_order accepted a mismatched paid amount'; END IF;

      -- 4) Confirming with the exact amount succeeds and enrolls the student.
      v_order := public.confirm_online_order('sec-paid-1', 'tx-1', 25000);
      IF v_order.status <> 'paid' OR v_order.tenant_id <> '${TENANT}' THEN
        RAISE EXCEPTION 'FAIL: confirm_online_order returned wrong status/tenant';
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM public.enrollments e
        WHERE e.student_id = '${STUDENT}' AND e.course_id = '${COURSE_A}' AND e.tenant_id = '${TENANT}'
      ) THEN
        RAISE EXCEPTION 'FAIL: paid order did not enroll the student';
      END IF;

      -- 5) Trusted server code can still bind a reference, and only for pending paymob orders.
      SELECT id INTO v_new_order FROM public.orders
      WHERE student_id = '${STUDENT}' AND course_id = '${COURSE_B}' AND tenant_id = '${TENANT}';
      PERFORM public.set_online_order_reference(v_new_order, 'paymob:777888');
      IF NOT EXISTS (SELECT 1 FROM public.orders WHERE id = v_new_order AND payment_reference = 'paymob:777888') THEN
        RAISE EXCEPTION 'FAIL: service_role could not bind a paymob reference';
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

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------

test("hashCode returns a stable sha256 hex digest and never the plaintext", () => {
  const digest = hashCode("123456");
  assert.match(digest, /^[0-9a-f]{64}$/);
  // sha256("123456") — computed with Node's crypto, matches SQL encode(sha256(convert_to('123456','UTF8')),'hex')
  assert.equal(digest, "8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92");
  assert.equal(hashCode("123456"), digest);
  assert.notEqual(hashCode("123456"), "123456");
  assert.notEqual(hashCode("654321"), digest);
});

test("auth.ts verifies codes through the atomic RPC, stores hashes, and keeps a legacy fallback", () => {
  const src = read("web", "src", "app", "actions", "auth.ts");
  assert.equal((src.match(/code: hashCode\(code\)/g) ?? []).length, 2, "both OTP inserts must store hashCode(code)");
  assert.match(src, /admin\.rpc\("verify_verification_code",\s*\{\s*p_tenant_id: adminCtx\.tenantId,\s*p_target: cleanTarget,\s*p_code: cleanCode,?\s*\}\)/);
  assert.match(src, /PGRST202|could not find the function/);
  assert.match(src, /stored\.code !== expectedHash && stored\.code !== cleanCode/);
  // The old read-then-increment update must be gone from the primary path.
  assert.doesNotMatch(src, /update\(\{ attempts: codeRow\.attempts \+ 1 \}\)/);
});

test("SQL patch: verify_verification_code is atomic, hashed, and service-role only", () => {
  const sql = read("supabase", "migrations", "patch_security_audit.sql");
  assert.match(sql, /create or replace function public\.verify_verification_code\(\s*p_tenant_id uuid,\s*p_target text,\s*p_code text\s*\)/);
  assert.match(sql, /create or replace function public\.verify_verification_code[\s\S]*?for update;/);
  assert.match(sql, /set attempts = attempts \+ 1/);
  assert.match(sql, /encode\(sha256\(convert_to\(v_code, 'UTF8'\)\), 'hex'\)/);
  assert.match(sql, /revoke all on function public\.verify_verification_code\(uuid, text, text\) from public, anon, authenticated/);
  assert.match(sql, /grant execute on function public\.verify_verification_code\(uuid, text, text\) to service_role/);
});

test("PostgreSQL: atomic OTP verification locks attempts, consumes once, accepts legacy plaintext", (t) => {
  const container = process.env.PG_CONTAINER;
  if (!container) {
    t.skip("Set PG_CONTAINER to run live PostgreSQL assertions for the OTP RPC");
    return;
  }

  const TENANT = "99999999-0000-0000-0000-00000000000b";
  const USER = "99999999-0000-0000-0000-0000000000b1";
  const TARGET_WRONG = "01000000001";
  const TARGET_OK = "01000000002";
  const TARGET_LEGACY = "01000000003";
  const HASH_OK = hashCode("123456");

  const sql = `
    BEGIN;
    INSERT INTO public.tenants (id, slug, name) VALUES
      ('${TENANT}', 'sec-otp-test', 'Security OTP Test')
    ON CONFLICT (id) DO NOTHING;
    INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
      ('${USER}', 'sec-otp@test.local', '{"role":"student","full_name":"OTP User"}')
    ON CONFLICT (id) DO NOTHING;
    UPDATE public.profiles SET tenant_id = '${TENANT}' WHERE id = '${USER}';

    INSERT INTO public.verification_codes (tenant_id, user_id, target, channel, login_email, code, expires_at) VALUES
      ('${TENANT}', '${USER}', '${TARGET_WRONG}', 'whatsapp', 'sec-otp@test.local', '${HASH_OK}', now() + interval '15 minutes'),
      ('${TENANT}', '${USER}', '${TARGET_OK}', 'whatsapp', 'sec-otp@test.local', '${HASH_OK}', now() + interval '15 minutes'),
      ('${TENANT}', '${USER}', '${TARGET_LEGACY}', 'whatsapp', 'sec-otp@test.local', '654321', now() + interval '15 minutes');

    SET LOCAL ROLE authenticated;
    DO $$
    DECLARE v_blocked boolean := false;
    BEGIN
      BEGIN
        PERFORM public.verify_verification_code('${TENANT}', '${TARGET_OK}', '123456');
      EXCEPTION WHEN others THEN v_blocked := true;
      END;
      IF NOT v_blocked THEN RAISE EXCEPTION 'FAIL: authenticated role could execute verify_verification_code'; END IF;
    END $$;

    RESET ROLE;

    SET LOCAL ROLE service_role;
    DO $$
    DECLARE
      v_res jsonb;
      v_attempts int;
      v_consumed timestamptz;
    BEGIN
      -- 1) Wrong code increments attempts atomically.
      v_res := public.verify_verification_code('${TENANT}', '${TARGET_WRONG}', '000000');
      IF v_res->>'status' <> 'wrong' THEN RAISE EXCEPTION 'FAIL: wrong code status %', v_res; END IF;
      SELECT attempts INTO v_attempts FROM public.verification_codes
       WHERE tenant_id = '${TENANT}' AND target = '${TARGET_WRONG}';
      IF v_attempts <> 1 THEN RAISE EXCEPTION 'FAIL: attempts should be 1, got %', v_attempts; END IF;

      -- 2) Four more wrong attempts lock the code; the real code no longer works.
      FOR i IN 2..5 LOOP
        v_res := public.verify_verification_code('${TENANT}', '${TARGET_WRONG}', '000000');
        IF v_res->>'status' <> 'wrong' THEN RAISE EXCEPTION 'FAIL: expected wrong at attempt %, got %', i, v_res; END IF;
      END LOOP;
      v_res := public.verify_verification_code('${TENANT}', '${TARGET_WRONG}', '123456');
      IF v_res->>'status' <> 'locked' THEN RAISE EXCEPTION 'FAIL: expected locked, got %', v_res; END IF;

      -- 3) Correct code is accepted exactly once (hashed row).
      v_res := public.verify_verification_code('${TENANT}', '${TARGET_OK}', '123456');
      IF v_res->>'status' <> 'ok' OR v_res->>'user_id' <> '${USER}' THEN RAISE EXCEPTION 'FAIL: expected ok, got %', v_res; END IF;
      SELECT consumed_at INTO v_consumed FROM public.verification_codes
       WHERE tenant_id = '${TENANT}' AND target = '${TARGET_OK}';
      IF v_consumed IS NULL THEN RAISE EXCEPTION 'FAIL: consumed_at not set'; END IF;
      v_res := public.verify_verification_code('${TENANT}', '${TARGET_OK}', '123456');
      IF v_res->>'status' <> 'consumed' THEN RAISE EXCEPTION 'FAIL: expected consumed on replay, got %', v_res; END IF;

      -- 4) Legacy plaintext rows still verify.
      v_res := public.verify_verification_code('${TENANT}', '${TARGET_LEGACY}', '654321');
      IF v_res->>'status' <> 'ok' THEN RAISE EXCEPTION 'FAIL: legacy plaintext code rejected: %', v_res; END IF;

      -- 5) Unknown target reports missing.
      v_res := public.verify_verification_code('${TENANT}', '01000009999', '123456');
      IF v_res->>'status' <> 'missing' THEN RAISE EXCEPTION 'FAIL: expected missing, got %', v_res; END IF;
    END $$;

    ROLLBACK;
  `;

  execFileSync(
    "docker",
    ["exec", "-i", container, "psql", "-v", "ON_ERROR_STOP=1", "-U", "ufuq", "-d", "ufuq"],
    { input: sql, stdio: ["pipe", "pipe", "pipe"] },
  );
});

// ---------------------------------------------------------------------------
// Paymob refund / void handling (non-destructive flagging)
// ---------------------------------------------------------------------------

test("isPaymobFlagTrue and classifyPaymobTransaction handle refund, void, and child events", () => {
  assert.equal(isPaymobFlagTrue(true), true);
  assert.equal(isPaymobFlagTrue("true"), true);
  assert.equal(isPaymobFlagTrue(" TRUE "), true);
  assert.equal(isPaymobFlagTrue(false), false);
  assert.equal(isPaymobFlagTrue("false"), false);
  assert.equal(isPaymobFlagTrue(""), false);
  assert.equal(isPaymobFlagTrue(null), false);
  assert.equal(isPaymobFlagTrue(undefined), false);
  assert.equal(isPaymobFlagTrue(1), false);

  // Normal successful parent transaction confirms the order.
  assert.deepEqual(
    classifyPaymobTransaction({ success: true, pending: false, error_occured: false, has_parent_transaction: false }),
    { action: "confirm" },
  );
  assert.deepEqual(
    classifyPaymobTransaction({ success: "true", pending: "false", error_occured: "false", has_parent_transaction: "false" }),
    { action: "confirm" },
  );

  // Authoritative parent refund/void callbacks take precedence over success/child flags.
  assert.deepEqual(
    classifyPaymobTransaction({ is_refunded: true, success: true, has_parent_transaction: true }),
    { action: "refund" },
  );
  assert.deepEqual(
    classifyPaymobTransaction({ is_refunded: "true", is_voided: "true", success: "false" }),
    { action: "refund" },
  );
  assert.deepEqual(
    classifyPaymobTransaction({ is_voided: true, success: true }),
    { action: "void" },
  );
  assert.deepEqual(
    classifyPaymobTransaction({ is_voided: "TRUE", has_parent_transaction: true }),
    { action: "void" },
  );

  // Child transactions must never confirm an order, even with success = true.
  assert.deepEqual(
    classifyPaymobTransaction({ has_parent_transaction: true, success: true }),
    { action: "ignore", reason: "child_transaction" },
  );
  assert.deepEqual(
    classifyPaymobTransaction({ has_parent_transaction: "true", success: "true" }),
    { action: "ignore", reason: "child_transaction" },
  );

  // Non-confirmable parent states.
  assert.deepEqual(
    classifyPaymobTransaction({ pending: true, success: true }),
    { action: "ignore", reason: "pending" },
  );
  assert.deepEqual(
    classifyPaymobTransaction({ error_occured: true, success: true }),
    { action: "ignore", reason: "error" },
  );
  assert.deepEqual(
    classifyPaymobTransaction({ success: false }),
    { action: "ignore", reason: "not_successful" },
  );
  assert.deepEqual(classifyPaymobTransaction({}), { action: "ignore", reason: "not_successful" });
});

test("Paymob refund/void wiring: routes classify events, call markPaymobOrderRefunded, and never revoke enrollments", () => {
  const paymob = read("web", "src", "lib", "services", "paymob.ts");
  const webhook = read("web", "src", "app", "api", "payments", "paymob", "webhook", "route.ts");
  const callback = read("web", "src", "app", "api", "payments", "paymob", "callback", "route.ts");
  const sql = read("supabase", "migrations", "patch_paymob_refund_void.sql");

  assert.match(paymob, /export async function markPaymobOrderRefunded\(/);
  assert.match(paymob, /admin\.rpc\("mark_online_order_refunded",\s*\{/);
  assert.match(paymob, /markPaymobOrderRefunded: refunded order tenant mismatch/);
  assert.match(paymob, /markPaymobOrderRefunded: refunded order id mismatch/);
  assert.doesNotMatch(paymob, /\.from\("enrollments"\)\s*\.delete\(/);

  for (const routeSrc of [webhook, callback]) {
    assert.match(routeSrc, /classifyPaymobTransaction\(flat\)/);
    assert.match(routeSrc, /if \(event\.action === "refund" \|\| event\.action === "void"\)/);
    assert.match(routeSrc, /markPaymobOrderRefunded\(/);
    assert.match(routeSrc, /if \(event\.action !== "confirm"\)/);
  }
  assert.match(webhook, /ignored:\s*true,\s*reason:\s*event\.reason/);
  assert.match(callback, /payment=refunded/);
  assert.match(callback, /fail\("refunded"\)/);

  assert.match(sql, /revoke all on function public\.mark_online_order_refunded\(text, text, text\) from public, anon, authenticated/);
  assert.match(sql, /grant execute on function public\.mark_online_order_refunded\(text, text, text\) to service_role/);
  assert.match(sql, /revoke all on function public\.confirm_online_order\(text, text, integer\) from public, anon, authenticated/);
  assert.match(sql, /grant execute on function public\.confirm_online_order\(text, text, integer\) to service_role/);
  assert.match(sql, /Order was refunded or voided/);
  assert.doesNotMatch(sql, /delete\s+from\s+public\.enrollments/i);
});

test("PostgreSQL: mark_online_order_refunded flags paid/pending orders, blocks reconfirmation, and preserves enrollment", (t) => {
  const container = process.env.PG_CONTAINER;
  if (!container) {
    t.skip("Set PG_CONTAINER to run live PostgreSQL assertions for refund/void flagging");
    return;
  }

  const TENANT = "99999999-0000-0000-0000-00000000000c";
  const TEACHER = "99999999-0000-0000-0000-0000000000c5";
  const STUDENT = "99999999-0000-0000-0000-0000000000c6";
  const COURSE_PAID = "99999999-0000-0000-0000-0000000000c7";
  const COURSE_PEND = "99999999-0000-0000-0000-0000000000c8";
  const COURSE_REJ = "99999999-0000-0000-0000-0000000000c9";
  const ORDER_PAID = "99999999-0000-0000-0000-0000000000f7";
  const ORDER_PEND = "99999999-0000-0000-0000-0000000000f8";
  const ORDER_REJ = "99999999-0000-0000-0000-0000000000f9";

  const sql = `
    BEGIN;
    INSERT INTO public.tenants (id, slug, name) VALUES
      ('${TENANT}', 'sec-refund-test', 'Security Refund Test')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
      ('${TEACHER}', 'sec-ref-teacher@test.local', '{"role":"teacher","full_name":"Sec Ref Teacher"}'),
      ('${STUDENT}', 'sec-ref-student@test.local', '{"role":"student","full_name":"Sec Ref Student"}')
    ON CONFLICT (id) DO NOTHING;

    UPDATE public.profiles SET tenant_id = '${TENANT}' WHERE id IN ('${TEACHER}', '${STUDENT}');
    UPDATE public.teacher_profiles SET tenant_id = '${TENANT}', is_approved = true WHERE id = '${TEACHER}';

    INSERT INTO public.courses (id, teacher_id, tenant_id, title, slug, price, status) VALUES
      ('${COURSE_PAID}', '${TEACHER}', '${TENANT}', 'Ref Course Paid', 'ref-course-paid', 300, 'published'),
      ('${COURSE_PEND}', '${TEACHER}', '${TENANT}', 'Ref Course Pend', 'ref-course-pend', 200, 'published'),
      ('${COURSE_REJ}', '${TEACHER}', '${TENANT}', 'Ref Course Rej', 'ref-course-rej', 150, 'published');

    INSERT INTO public.orders (id, student_id, course_id, tenant_id, payment_method, payment_reference, status, amount) VALUES
      ('${ORDER_PAID}', '${STUDENT}', '${COURSE_PAID}', '${TENANT}', 'paymob', 'paymob:ref-paid-1', 'pending', 300),
      ('${ORDER_PEND}', '${STUDENT}', '${COURSE_PEND}', '${TENANT}', 'paymob', 'paymob:ref-pend-1', 'pending', 200),
      ('${ORDER_REJ}', '${STUDENT}', '${COURSE_REJ}', '${TENANT}', 'paymob', 'paymob:ref-rej-1', 'pending', 150);

    -- orders_before_insert_trg forces status='pending' on insert, so set rejected via update.
    UPDATE public.orders SET status = 'rejected' WHERE id = '${ORDER_REJ}';

    SET LOCAL ROLE authenticated;
    DO $$
    DECLARE v_blocked boolean := false;
    BEGIN
      BEGIN
        PERFORM public.mark_online_order_refunded('ref-paid-1', 'tx-auth', 'refund');
      EXCEPTION WHEN others THEN v_blocked := true;
      END;
      IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL: authenticated role could execute mark_online_order_refunded';
      END IF;
    END $$;

    RESET ROLE;

    SET LOCAL ROLE service_role;
    DO $$
    DECLARE
      v_order public.orders%rowtype;
      v_notes_first text;
      v_blocked boolean;
    BEGIN
      -- 1) Confirm paid order and verify enrollment exists.
      v_order := public.confirm_online_order('ref-paid-1', 'tx-buy-1', 30000);
      IF v_order.status <> 'paid' THEN RAISE EXCEPTION 'FAIL: expected paid, got %', v_order.status; END IF;
      IF NOT EXISTS (
        SELECT 1 FROM public.enrollments
        WHERE student_id = '${STUDENT}' AND course_id = '${COURSE_PAID}' AND tenant_id = '${TENANT}'
      ) THEN
        RAISE EXCEPTION 'FAIL: enrollment missing after confirm';
      END IF;

      -- 2) Refund flags the order as refunded and preserves the enrollment.
      v_order := public.mark_online_order_refunded('ref-paid-1', 'tx-ref-1', 'refund');
      IF v_order.status <> 'refunded' THEN RAISE EXCEPTION 'FAIL: expected refunded, got %', v_order.status; END IF;
      IF position('tx-ref-1' in coalesce(v_order.notes, '')) = 0 THEN
        RAISE EXCEPTION 'FAIL: refund note missing transaction id: %', v_order.notes;
      END IF;
      v_notes_first := v_order.notes;
      IF NOT EXISTS (
        SELECT 1 FROM public.enrollments
        WHERE student_id = '${STUDENT}' AND course_id = '${COURSE_PAID}' AND tenant_id = '${TENANT}'
      ) THEN
        RAISE EXCEPTION 'FAIL: mark_online_order_refunded deleted enrollment';
      END IF;

      -- 3) Replaying the refund callback is idempotent and does not duplicate notes.
      v_order := public.mark_online_order_refunded('ref-paid-1', 'tx-ref-1', 'refund');
      IF v_order.status <> 'refunded' OR v_order.notes IS DISTINCT FROM v_notes_first THEN
        RAISE EXCEPTION 'FAIL: refund replay was not idempotent';
      END IF;

      -- 4) confirm_online_order refuses to confirm a refunded order.
      v_blocked := false;
      BEGIN
        PERFORM public.confirm_online_order('ref-paid-1', 'tx-buy-1', 30000);
      EXCEPTION WHEN others THEN v_blocked := true;
      END;
      IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL: confirm_online_order confirmed a refunded order';
      END IF;

      -- 5) Pending order quarantined by void callback cannot be confirmed later.
      v_order := public.mark_online_order_refunded('ref-pend-1', 'tx-void-1', 'void');
      IF v_order.status <> 'refunded' OR position('Void' in coalesce(v_order.notes, '')) = 0 THEN
        RAISE EXCEPTION 'FAIL: pending void quarantine failed: % / %', v_order.status, v_order.notes;
      END IF;
      v_blocked := false;
      BEGIN
        PERFORM public.confirm_online_order('ref-pend-1', 'tx-late-1', 20000);
      EXCEPTION WHEN others THEN v_blocked := true;
      END;
      IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL: confirm_online_order confirmed a void-quarantined order';
      END IF;

      -- 6) Rejected orders cannot be marked refunded.
      v_blocked := false;
      BEGIN
        PERFORM public.mark_online_order_refunded('ref-rej-1', 'tx-rej-1', 'refund');
      EXCEPTION WHEN others THEN v_blocked := true;
      END;
      IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL: rejected order was marked refunded';
      END IF;

      -- 7) Invalid kind is rejected.
      v_blocked := false;
      BEGIN
        PERFORM public.mark_online_order_refunded('ref-paid-1', 'tx-bad', 'chargeback');
      EXCEPTION WHEN others THEN v_blocked := true;
      END;
      IF NOT v_blocked THEN
        RAISE EXCEPTION 'FAIL: invalid refund kind was accepted';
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
