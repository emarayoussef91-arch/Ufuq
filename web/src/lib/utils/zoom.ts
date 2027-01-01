// Pure, zero-I/O Zoom OAuth & Live Class validation helpers.
import { createHmac, timingSafeEqual } from "node:crypto";

export type ZoomStatePayload = {
  tenantId: string;
  teacherId: string;
  exp: number;
};

export function signZoomOAuthState(payload: ZoomStatePayload, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyZoomOAuthState(
  token: string | null | undefined,
  secret: string,
  nowMs = Date.now(),
): ZoomStatePayload | null {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = createHmac("sha256", secret).update(encoded).digest("base64url");
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as ZoomStatePayload;
    if (!parsed.tenantId || !parsed.teacherId || typeof parsed.exp !== "number") return null;
    if (parsed.exp < nowMs) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isZoomTokenExpired(expiresAtIso: string, bufferSeconds = 60): boolean {
  const expMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expMs)) return true;
  return expMs <= Date.now() + bufferSeconds * 1000;
}

export function validateZoomMeetingInput(input: {
  topic: string;
  startTimeIso: string;
  durationMinutes: number;
}):
  | { ok: true; topic: string; startTimeIso: string; durationMinutes: number }
  | { ok: false; error: string } {
  const topic = (input.topic ?? "").trim();
  if (topic.length < 3 || topic.length > 200) {
    return { ok: false, error: "اكتب عنوان الجلسة (3 إلى 200 حرف)" };
  }
  const startMs = Date.parse(input.startTimeIso);
  if (!Number.isFinite(startMs)) {
    return { ok: false, error: "موعد الجلسة غير صالح" };
  }
  const duration = Math.floor(Number(input.durationMinutes));
  if (!Number.isFinite(duration) || duration < 15 || duration > 480) {
    return { ok: false, error: "مدة الجلسة يجب أن تكون بين 15 و 480 دقيقة" };
  }
  return {
    ok: true,
    topic,
    startTimeIso: new Date(startMs).toISOString(),
    durationMinutes: duration,
  };
}

export function isSafeRecordingUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}
