import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { escapeHtml } from "../src/lib/html-escape.ts";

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
