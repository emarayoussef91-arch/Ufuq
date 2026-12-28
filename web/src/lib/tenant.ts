export const DEFAULT_TENANT_ID = "00000000-0000-0000-0000-000000000001";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Tenant used by unauthenticated public signup / verification flows.
 * Always the server-side default tenant; never read from form fields, headers,
 * query params, or cookies.
 */
export function resolvePublicSignupTenantId(): string {
  return DEFAULT_TENANT_ID;
}

/**
 * Tenant whose public pages (home, courses, teachers) are served/cached.
 * Comes only from trusted server configuration (`UFUQ_PUBLIC_TENANT_ID`),
 * falling back to the default tenant. Never read from client input.
 */
export function resolvePublicTenantId(
  configuredTenantId: string | null | undefined = process.env.UFUQ_PUBLIC_TENANT_ID,
): string {
  const candidate = typeof configuredTenantId === "string" ? configuredTenantId.trim() : "";
  if (candidate && UUID_RE.test(candidate)) {
    return candidate.toLowerCase();
  }
  return DEFAULT_TENANT_ID;
}

/**
 * Strictly validates a tenant_id coming from a trusted server-side record
 * (e.g. an order row loaded by the server). Never pass client input here.
 * Unlike resolveSessionTenantId, invalid/missing values throw instead of
 * silently falling back to the default tenant.
 */
export function resolveTrustedTenantId(recordTenantId: string | null | undefined): string {
  const candidate = typeof recordTenantId === "string" ? recordTenantId.trim() : "";
  if (!candidate || !UUID_RE.test(candidate)) {
    throw new Error("TENANT_FORBIDDEN");
  }
  return candidate.toLowerCase();
}

/**
 * Resolves tenant_id strictly from the authenticated server-side session profile.
 * Never trusts client-supplied headers, query params, or request body fields.
 */
export function resolveSessionTenantId(profileTenantId: string | null | undefined): string {
  const candidate = typeof profileTenantId === "string" ? profileTenantId.trim() : "";
  if (candidate && UUID_RE.test(candidate)) {
    return candidate.toLowerCase();
  }
  return DEFAULT_TENANT_ID;
}

/**
 * Throws if a target record does not belong to the authenticated session's tenant.
 */
export function assertSameTenant(
  sessionTenantId: string,
  recordTenantId: string | null | undefined,
): void {
  const normalizedSession = resolveSessionTenantId(sessionTenantId);
  const normalizedRecord = resolveSessionTenantId(recordTenantId);
  if (normalizedSession !== normalizedRecord) {
    throw new Error("TENANT_FORBIDDEN");
  }
}

export function isSameTenant(
  sessionTenantId: string,
  recordTenantId: string | null | undefined,
): boolean {
  return resolveSessionTenantId(sessionTenantId) === resolveSessionTenantId(recordTenantId);
}
