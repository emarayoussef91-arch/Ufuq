// Server-only Zoom OAuth & REST API service.
// Never exposes client secrets or teacher tokens to browsers.

import { createAdminClient } from "../supabase/admin.ts";
import { getSiteUrl } from "../utils/site-url.ts";
import { isZoomTokenExpired } from "../utils/zoom.ts";

export function getZoomConfig() {
  const clientId = process.env.ZOOM_CLIENT_ID ?? "";
  const clientSecret = process.env.ZOOM_CLIENT_SECRET ?? "";
  const redirectUri = `${getSiteUrl()}/api/integrations/zoom/callback`;
  const stateSecret = process.env.ZOOM_STATE_SECRET || clientSecret;
  return { clientId, clientSecret, redirectUri, stateSecret };
}

export function isZoomConfigured(): boolean {
  const cfg = getZoomConfig();
  return Boolean(cfg.clientId && cfg.clientSecret && cfg.stateSecret);
}

export function buildZoomAuthorizeUrl(state: string): string {
  const cfg = getZoomConfig();
  const params = new URLSearchParams({
    response_type: "code",
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    state,
  });
  return `https://zoom.us/oauth/authorize?${params.toString()}`;
}

export type ZoomTokens = {
  access_token: string;
  refresh_token: string;
  expires_at: string;
};

async function requestZoomToken(body: URLSearchParams): Promise<ZoomTokens | null> {
  const cfg = getZoomConfig();
  const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64");
  const res = await fetch("https://zoom.us/oauth/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (!data.access_token || !data.refresh_token) return null;
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: new Date(Date.now() + Number(data.expires_in ?? 3600) * 1000).toISOString(),
  };
}

export async function exchangeZoomCode(code: string): Promise<ZoomTokens | null> {
  const cfg = getZoomConfig();
  return requestZoomToken(
    new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: cfg.redirectUri,
    }),
  );
}

export async function getValidTeacherZoomToken(
  tenantId: string,
  teacherId: string,
): Promise<string | null> {
  const adminCtx = createAdminClient(tenantId);
  if (!adminCtx) return null;

  const { data: conn } = await adminCtx.client
    .from("zoom_connections")
    .select("access_token, refresh_token, expires_at")
    .eq("tenant_id", adminCtx.tenantId)
    .eq("teacher_id", teacherId)
    .maybeSingle();

  if (!conn) return null;
  if (!isZoomTokenExpired(String(conn.expires_at))) {
    return String(conn.access_token);
  }

  const refreshed = await requestZoomToken(
    new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: String(conn.refresh_token),
    }),
  );
  if (!refreshed) return null;

  await adminCtx.client
    .from("zoom_connections")
    .update({
      access_token: refreshed.access_token,
      refresh_token: refreshed.refresh_token,
      expires_at: refreshed.expires_at,
      updated_at: new Date().toISOString(),
    })
    .eq("tenant_id", adminCtx.tenantId)
    .eq("teacher_id", teacherId);

  return refreshed.access_token;
}

export async function createZoomMeetingApi(input: {
  accessToken: string;
  topic: string;
  startTimeIso: string;
  durationMinutes: number;
}): Promise<{ id: string; join_url: string; password: string | null } | null> {
  const res = await fetch("https://api.zoom.us/v2/users/me/meetings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      topic: input.topic,
      type: 2, // Scheduled meeting
      start_time: input.startTimeIso,
      duration: input.durationMinutes,
      settings: {
        waiting_room: true,
        join_before_host: false,
      },
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { id?: number | string; join_url?: string; password?: string };
  if (!data.id || !data.join_url) return null;
  return {
    id: String(data.id),
    join_url: data.join_url,
    password: data.password ?? null,
  };
}
