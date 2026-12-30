import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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
