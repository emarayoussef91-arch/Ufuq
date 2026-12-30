import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../..");
const readRepo = (rel) => fs.readFileSync(path.join(repoRoot, rel), "utf8");

test("staging migration script is guarded, backs up first, and applies files in documented order", () => {
  const script = readRepo("scripts/staging-migrate.ps1");

  assert.match(script, /\[switch\]\$ConfirmStaging/);
  assert.match(script, /if \(-not \$ConfirmStaging\)/);
  assert.match(script, /exit 2/);
  assert.match(script, /pg_dump/);

  const freshOrder = [
    "schema.sql",
    "storage.sql",
    "patch_exams_payments.sql",
    "patch_quiz_review.sql",
    "patch_platform_updates.sql",
    "patch_settings.sql",
    "patch_visits.sql",
    "patch_assignments.sql",
    "patch_live_sessions.sql",
    "patch_audit_fixes.sql",
    "patch_full_platform.sql",
    "patch_multitenant.sql",
    "patch_tenant_enforcement.sql",
    "patch_security_audit.sql",
    "patch_paymob_refund_void.sql",
  ];
  let prev = -1;
  for (const name of freshOrder) {
    const idx = script.indexOf(`"${name}"`);
    assert.ok(idx > prev, `missing or out-of-order fresh SQL file: ${name}`);
    prev = idx;
  }
  assert.ok(script.indexOf('"patch_multitenant.sql"') < script.indexOf('"patch_tenant_enforcement.sql"'));
  assert.match(script, /verify_pre_multitenant\.sql/);
  assert.match(script, /verify_post_multitenant\.sql/);
  assert.match(script, /Invoke-Backup[\s\S]*Invoke-SqlFile -Name "verify_pre_multitenant\.sql"/);

  for (const file of [
    "supabase/verify_pre_multitenant.sql",
    "supabase/verify_post_multitenant.sql",
    "docs/STAGING_DEPLOY_RUNBOOK.md",
    "docs/MULTITENANT_MIGRATION.md",
  ]) {
    assert.ok(fs.existsSync(path.join(repoRoot, file)), `missing ${file}`);
  }
});

test("pre/postflight SQL files fail loudly and cover tenant safety", () => {
  const pre = readRepo("supabase/verify_pre_multitenant.sql");
  const post = readRepo("supabase/verify_post_multitenant.sql");
  const runbook = readRepo("docs/STAGING_DEPLOY_RUNBOOK.md");
  const gitignore = readRepo(".gitignore");

  assert.match(pre, /PREFLIGHT FAILED/);
  assert.match(pre, /PREFLIGHT OK/);
  assert.match(pre, /verification_codes/);
  assert.match(pre, /submit_quiz_attempt\(uuid,jsonb,jsonb,uuid\)/);

  assert.match(post, /POSTFLIGHT FAILED/);
  assert.match(post, /POSTFLIGHT OK/);
  assert.match(post, /_tenant_isolation/);
  assert.match(post, /protect_tenant_trg/);
  assert.match(post, /submit_quiz_attempt/);
  assert.match(post, /verification_codes_tenant_target_idx/);
  assert.match(post, /daily_visits PK/);
  assert.match(post, /teacher_private_profiles/);
  assert.match(post, /request_payout serializes concurrent calls/);
  assert.match(post, /storage admin policies are tenant-scoped/);

  assert.match(runbook, /Mode fresh -ConfirmStaging/);
  assert.match(runbook, /Mode upgrade -ConfirmStaging/);
  assert.match(runbook, /git push -u origin multitenant/);
  assert.match(runbook, /Preview/);
  assert.match(gitignore, /^backups\/$/m);
});

test("postflight SQL passes on the local patched PostgreSQL container", (t) => {
  const container = process.env.PG_CONTAINER;
  if (!container) {
    t.skip("Set PG_CONTAINER to run the live postflight verification check");
    return;
  }
  const res = spawnSync(
    "docker",
    ["exec", "-i", container, "psql", "-v", "ON_ERROR_STOP=1", "-U", "ufuq", "-d", "ufuq", "-X"],
    { input: readRepo("supabase/verify_post_multitenant.sql"), encoding: "utf8" },
  );
  assert.equal(res.status, 0, res.stderr);
  // RAISE NOTICE is emitted on stderr by psql.
  assert.match(`${res.stdout}\n${res.stderr}`, /POSTFLIGHT OK: 146 checks passed/);
});
