export type AuthRoleOption = "student" | "teacher";

const APPROVED_INTERNAL_PREFIXES = [
  "/checkout/",
  "/courses",
  "/teachers",
  "/dashboard",
  "/orders",
  "/profile",
  "/notifications",
  "/certificates",
  "/learn/",
  "/teacher",
  "/admin",
] as const;

const DISALLOWED_NEXT_PREFIXES = [
  "/login",
  "/register",
  "/verify-email",
  "/forgot-password",
  "/reset-password",
  "/auth/",
  "/api/",
] as const;

function matchesPrefix(pathname: string, prefix: string): boolean {
  if (prefix.endsWith("/")) return pathname.startsWith(prefix);
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * Validates and normalizes an internal redirect target.
 * Prevents open redirects, protocol-relative URLs, backslashes, and auth loops.
 */
export function sanitizeNextPath(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const candidate = raw.trim();
  if (!candidate) return null;

  // Reject control chars, backslashes, and protocol-relative URLs
  if (/[\u0000-\u001F\u007F\\]/.test(candidate)) return null;
  if (!candidate.startsWith("/") || candidate.startsWith("//")) return null;

  // Attempt single decode check to catch encoded open-redirect tricks like /%2f/evil.com
  try {
    const decoded = decodeURIComponent(candidate);
    if (decoded.startsWith("//") || decoded.includes("\\")) return null;
  } catch {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate, "https://ufuq.internal");
  } catch {
    return null;
  }

  if (parsed.origin !== "https://ufuq.internal") return null;
  const pathname = parsed.pathname;

  if (DISALLOWED_NEXT_PREFIXES.some((prefix) => matchesPrefix(pathname, prefix))) {
    return null;
  }

  const isApproved =
    pathname === "/" ||
    APPROVED_INTERNAL_PREFIXES.some((prefix) => matchesPrefix(pathname, prefix));
  if (!isApproved) return null;

  return `${pathname}${parsed.search}${parsed.hash}`;
}

export function normalizeRegisterRole(raw: string | null | undefined): AuthRoleOption {
  return raw?.trim().toLowerCase() === "teacher" ? "teacher" : "student";
}

export function canRoleAccessPath(role: string | null | undefined, nextPath: string): boolean {
  const pathname = nextPath.split("?")[0].split("#")[0];
  if (matchesPrefix(pathname, "/checkout/")) return role === "student";
  if (matchesPrefix(pathname, "/admin")) return role === "admin";
  if (matchesPrefix(pathname, "/teacher")) return role === "teacher";
  return true;
}

export function extractCourseSlugFromPath(nextPath: string | null | undefined): string | null {
  if (!nextPath) return null;
  const pathname = nextPath.split("?")[0];
  const match = pathname.match(/^\/(?:checkout|courses)\/([^/?#]+)$/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export function resolvePostAuthDestination(
  role: string | null | undefined,
  rawNext: string | null | undefined,
  defaultHome: string,
): string {
  const safe = sanitizeNextPath(rawNext);
  if (safe && canRoleAccessPath(role, safe)) {
    return safe;
  }
  return defaultHome;
}

export function buildAuthUrl(
  base: "/login" | "/register" | "/verify-email",
  params: {
    next?: string | null;
    role?: AuthRoleOption | null;
    target?: string | null;
    channel?: "email" | "whatsapp" | null;
    kind?: "email" | "phone" | null;
  },
): string {
  const qs = new URLSearchParams();
  if (params.role && base === "/register") qs.set("role", params.role);
  const safeNext = sanitizeNextPath(params.next);
  if (safeNext) qs.set("next", safeNext);
  if (params.target && base === "/verify-email") qs.set("target", params.target);
  if (params.channel && base === "/verify-email") qs.set("channel", params.channel);
  if (params.kind && base === "/verify-email") qs.set("kind", params.kind);
  const query = qs.toString();
  return query ? `${base}?${query}` : base;
}
