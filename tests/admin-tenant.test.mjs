import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_TENANT_ID,
  resolvePublicSignupTenantId,
  resolveTrustedTenantId,
} from "../web/src/lib/utils/tenant.ts";
import { createAdminClient, createServiceRoleClient } from "../web/src/lib/supabase/admin.ts";

const OTHER_TENANT = "22222222-2222-4222-8222-222222222222";
const here = path.dirname(fileURLToPath(import.meta.url));

test("public signup tenant is always the server default and ignores any client-like argument", () => {
  assert.equal(resolvePublicSignupTenantId(), DEFAULT_TENANT_ID);
  // Extra arguments simulate a caller accidentally forwarding client input.
  assert.equal(resolvePublicSignupTenantId(OTHER_TENANT), DEFAULT_TENANT_ID);
  assert.equal(resolvePublicSignupTenantId({ tenantId: OTHER_TENANT }), DEFAULT_TENANT_ID);
});

test("resolveTrustedTenantId accepts only valid tenant UUIDs from trusted records", () => {
  assert.equal(resolveTrustedTenantId(` ${OTHER_TENANT.toUpperCase()} `), OTHER_TENANT);
  for (const bad of [null, undefined, "", "   ", "default", "1", "00000000-0000-0000-0000-00000000000g"]) {
    assert.throws(() => resolveTrustedTenantId(bad), /TENANT_FORBIDDEN/);
  }
});

test("createAdminClient requires a trusted tenant id and binds the client to it", () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    assert.throws(() => createAdminClient(), /TENANT_FORBIDDEN/);
    assert.throws(() => createAdminClient(""), /TENANT_FORBIDDEN/);
    assert.throws(() => createAdminClient("not-a-tenant"), /TENANT_FORBIDDEN/);
    assert.equal(createAdminClient(DEFAULT_TENANT_ID), null);
    assert.equal(createServiceRoleClient(), null);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";

    const ctx = createAdminClient(` ${DEFAULT_TENANT_ID.toUpperCase()} `);
    assert.ok(ctx);
    assert.equal(ctx.tenantId, DEFAULT_TENANT_ID);
    assert.equal(typeof ctx.client.from, "function");
    assert.equal(typeof ctx.client.rpc, "function");
    assert.equal(typeof ctx.client.auth.admin.createUser, "function");
    assert.ok(createServiceRoleClient());
  } finally {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test("auth.ts and paymob.ts wiring: admin clients always get a server-derived tenant and scoped queries", () => {
  const authSrc = fs.readFileSync(path.join(here, "../web/src/app/actions/auth.ts"), "utf8");
  const paymobSrc = fs.readFileSync(path.join(here, "../web/src/lib/services/paymob.ts"), "utf8");

  assert.doesNotMatch(authSrc, /createAdminClient\(\s*\)/);
  assert.doesNotMatch(paymobSrc, /createAdminClient\(\s*\)/);
  assert.match(authSrc, /resolvePublicSignupTenantId\(\)/);
  assert.match(paymobSrc, /resolveTrustedTenantId\(/);

  // Every verification code insert must pin tenant_id explicitly.
  assert.equal((authSrc.match(/from\("verification_codes"\)\.insert\(\{\s*\n\s*tenant_id:/g) ?? []).length, 2);
  // Tenant-scoped admin table queries must filter by tenant_id.
  assert.equal((authSrc.match(/\.eq\("tenant_id", adminCtx\.tenantId\)/g) ?? []).length, 8);
  assert.equal((paymobSrc.match(/\.eq\("tenant_id", adminCtx\.tenantId\)/g) ?? []).length, 1);
  // Paymob confirms through the service-role-only RPC using the tenant-bound client.
  assert.match(paymobSrc, /admin\.rpc\("confirm_online_order"/);
});
