import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const loadJs = fs.readFileSync(path.join(here, "../../load.js"), "utf8");

test("k6 load script covers login gate and logged-in demo flows", () => {
  assert.match(loadJs, /login gate \(unauthenticated\)/);
  assert.match(loadJs, /logged-in flow \(demo login\)/);
  assert.match(loadJs, /ufuq_demo_role/);
  assert.match(loadJs, /http\.cookieJar\(\)/);
  assert.match(loadJs, /jar\.set\(COOKIE_URL, DEMO_COOKIE, role\)/);
  assert.match(loadJs, /redirects: 0/);
  assert.match(loadJs, /\/login\?next=/);
  for (const path of ["/dashboard", "/teacher", "/admin", "/profile", "/notifications", "/orders", "/certificates"]) {
    assert.ok(loadJs.includes(`"${path}"`), `missing protected route ${path}`);
  }
});

test("k6 load script stays in demo mode and meets p95 < 1000ms threshold", () => {
  assert.match(loadJs, /DEMO MODE ONLY/);
  assert.match(loadJs, /never reads \.env\.local/);
  assert.match(loadJs, /http_req_duration: \["p\(95\)<1000"\]/);
  assert.match(loadJs, /http_req_failed: \["rate<0\.01"\]/);
  assert.doesNotMatch(loadJs, /SUPABASE_SERVICE_ROLE_KEY|NEXT_PUBLIC_SUPABASE|dotenv|\.env\.local\s*['"]/);
});
