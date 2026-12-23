import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { resolvePostAuthDestination, sanitizeNextPath } from "@/lib/safe-redirect";
import { roleHome } from "@/lib/demo-auth";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const rawNext = url.searchParams.get("next");
  const isRecovery = type === "recovery" || rawNext === "/reset-password";
  const safeNext = isRecovery ? "/reset-password" : sanitizeNextPath(rawNext);

  const failUrl = new URL(isRecovery ? "/forgot-password?error=link" : "/login?error=verify", url.origin);

  if (!isSupabaseConfigured()) return NextResponse.redirect(new URL("/login", url.origin));

  const supabase = await createClient();

  let ok = false;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as "recovery" | "email" | "signup" | "magiclink" | "invite" | "email_change",
    });
    ok = !error;
  }

  if (ok) {
    if (isRecovery) return NextResponse.redirect(new URL("/reset-password", url.origin));
    const {
      data: { user },
    } = await supabase.auth.getUser();
    let role = "student";
    if (user) {
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
      role = (profile?.role as string | undefined) ?? "student";
    }
    const destination = resolvePostAuthDestination(role, safeNext, roleHome(role));
    return NextResponse.redirect(new URL(destination, url.origin));
  }

  return NextResponse.redirect(failUrl);
}
