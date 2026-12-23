import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { DEMO_COOKIE, isDemoRole, roleHome } from "@/lib/demo-auth";

const protectedRoutes: Array<{ prefix: string; roles: string[] }> = [
  { prefix: "/dashboard", roles: ["student", "teacher", "admin"] },
  { prefix: "/orders", roles: ["student", "teacher", "admin"] },
  { prefix: "/profile", roles: ["student", "teacher", "admin"] },
  { prefix: "/learn", roles: ["student", "teacher", "admin"] },
  { prefix: "/checkout", roles: ["student"] },
  { prefix: "/teacher", roles: ["teacher"] },
  { prefix: "/admin", roles: ["admin"] },
];

function matches(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

function loginRedirect(request: NextRequest, path: string) {
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("next", path);
  return NextResponse.redirect(url);
}

function homeRedirect(request: NextRequest, role: string) {
  const url = request.nextUrl.clone();
  url.pathname = roleHome(role);
  url.search = "";
  return NextResponse.redirect(url);
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const route = protectedRoutes.find((r) => matches(path, r.prefix));
  const isAuthPage = path === "/login" || path === "/register";

  // ---------- الوضع التجريبي (Supabase مش متظبط) ----------
  if (!isSupabaseConfigured()) {
    const cookieRole = request.cookies.get(DEMO_COOKIE)?.value;
    const role = isDemoRole(cookieRole) ? cookieRole : null;

    if (!role) {
      if (route) return loginRedirect(request, path);
      return NextResponse.next();
    }
    if (isAuthPage) return homeRedirect(request, role);
    if (route && !route.roles.includes(role)) return homeRedirect(request, role);
    return NextResponse.next();
  }

  // ---------- وضع Supabase ----------
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    if (route) return loginRedirect(request, path);
    return response;
  }

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const role = (profile?.role as string | undefined) ?? "student";

  if (isAuthPage) return homeRedirect(request, role);
  if (route && !route.roles.includes(role)) return homeRedirect(request, role);

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
