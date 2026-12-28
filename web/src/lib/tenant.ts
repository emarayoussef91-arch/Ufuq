export const DEFAULT_TENANT_ID = "00000000-0000-0000-0000-000000000001";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
