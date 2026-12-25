import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const VISIT_COOKIE = "ufuq_visit_session";
const BOT_UA_RE = /bot|crawl|spider|slurp|headless|lighthouse|pingdom|uptime/i;

export async function POST() {
  const h = await headers();
  const ua = h.get("user-agent") ?? "";
  if (BOT_UA_RE.test(ua)) {
    return NextResponse.json({ ok: true, counted: false });
  }

  const store = await cookies();
  if (store.get(VISIT_COOKIE)?.value === "1") {
    return NextResponse.json({ ok: true, counted: false });
  }

  let counted = false;
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.rpc("increment_site_visit");
      if (!error) counted = true;
    } catch {
      // ignore if migration not applied yet
    }
  }

  const res = NextResponse.json({ ok: true, counted });
  res.cookies.set(VISIT_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 30, // 30 دقيقة لكل زيارة
  });
  return res;
}
