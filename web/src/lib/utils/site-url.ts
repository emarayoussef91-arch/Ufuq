const FALLBACK_PROD_SITE_URL = "https://ufuq-delta.vercel.app";
const FALLBACK_DEV_SITE_URL = "http://localhost:3000";

export const SITE_NAME = "أُفُق";
export const SITE_TAGLINE = "منصة تعليمية — كورسات من أفضل المدرسين";
export const SITE_DESCRIPTION =
  "أُفُق منصة تعليمية مصرية بتجمع أفضل المدرسين والطلبة: كورسات فيديو، ملفات، وتدريبات، مع متابعة تقدمك في أي وقت ومن أي مكان.";
export const DEFAULT_OG_IMAGE = "/og.png";
export const OWNER_EMAIL = "emarayoussef91@gmail.com";
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || OWNER_EMAIL;

function normalizeOrigin(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function isLocalhostOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return (
      host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host.endsWith(".local")
    );
  } catch {
    return false;
  }
}

/**
 * Centralized canonical site URL resolver.
 * Never emits http://localhost in production metadata.
 */
export function getSiteUrl(): string {
  const isProd = process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
  const envUrl = normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL);
  const vercelProd = normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  const vercelPreview = normalizeOrigin(process.env.VERCEL_URL);

  if (envUrl && !(isProd && isLocalhostOrigin(envUrl))) {
    return envUrl;
  }
  if (vercelProd) {
    return vercelProd;
  }
  if (process.env.VERCEL_ENV === "preview" && vercelPreview) {
    return vercelPreview;
  }
  if (isProd) {
    return FALLBACK_PROD_SITE_URL;
  }
  return envUrl ?? FALLBACK_DEV_SITE_URL;
}

export function getSiteUrlObject(): URL {
  return new URL(getSiteUrl());
}

export function absoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    try {
      const parsed = new URL(pathOrUrl);
      const isProd =
        process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
      if (isProd && isLocalhostOrigin(parsed.origin)) {
        return `${getSiteUrl()}${parsed.pathname}${parsed.search}${parsed.hash}`;
      }
      return parsed.toString();
    } catch {
      return `${getSiteUrl()}${DEFAULT_OG_IMAGE}`;
    }
  }
  const normalizedPath = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${getSiteUrl()}${normalizedPath}`;
}

export function resolveOgImageUrl(thumbnailUrl?: string | null): string {
  const candidate = thumbnailUrl?.trim();
  if (candidate && /^https?:\/\//i.test(candidate)) {
    return absoluteUrl(candidate);
  }
  return absoluteUrl(DEFAULT_OG_IMAGE);
}
