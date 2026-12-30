import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { escapeHtml } from "../src/lib/html-escape.ts";
import { parsePaymobAmountCents } from "../src/lib/paymob-amount.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (...parts) => fs.readFileSync(path.join(here, "..", ...parts), "utf8");

// ---------------------------------------------------------------------------
// SEC-01: Canonical origin for auth / payment links (no header trust)
// ---------------------------------------------------------------------------

test("email.ts derives the site origin from trusted config, never request headers", () => {
  const src = read("src", "lib", "email.ts");
  assert.doesNotMatch(src, /from\s+["']next\/headers["']/);
  assert.doesNotMatch(src, /x-forwarded-host|x-forwarded-proto/i);
  assert.match(src, /export async function getSiteOrigin\(\): Promise<string> \{\s*return getSiteUrl\(\);/);
});

test("auth actions build confirmation/reset links from getSiteUrl() only", () => {
  const src = read("src", "app", "actions", "auth.ts");
  assert.doesNotMatch(src, /import\s*\{[^}]*\bheaders\b[^}]*\}\s*from\s*["']next\/headers["']/);
  assert.doesNotMatch(src, /h\.get\(["']origin["']\)/);
  assert.doesNotMatch(src, /x-forwarded-host/i);
  assert.match(src, /function siteOrigin\(\): string \{\s*return getSiteUrl\(\);/);
});

test("auth callback route never builds redirects from the request origin/host", () => {
  const src = read("src", "app", "auth", "callback", "route.ts");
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
  const admin = read("src", "app", "admin", "actions.ts");
  const orders = read("src", "app", "actions", "orders.ts");
  const paymob = read("src", "lib", "paymob.ts");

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
    config = (await import("../next.config.ts")).default;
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

test("Paymob wiring: reference bound server-side only, amount checked on confirm", () => {
  const payments = read("src", "app", "actions", "payments.ts");
  const paymob = read("src", "lib", "paymob.ts");
  const webhook = read("src", "app", "api", "payments", "paymob", "webhook", "route.ts");
  const callback = read("src", "app", "api", "payments", "paymob", "callback", "route.ts");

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
});

test("SQL patch: Paymob reference binding is service-role only and the paid amount is verified", () => {
  const sql = read("..", "supabase", "patch_security_audit.sql");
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
