import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default async function AdminBrandingPage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/admin/branding");
  if (session.profile.role !== "admin") redirect("/dashboard");

  let branding = {
    platform_name: "أُفُق",
    logo_url: null as string | null,
    primary_color: "#246afd",
    accent_color: "#17a99a",
  };
  let unavailable = false;

  if (isSupabaseConfigured() && !session.isDemo) {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("tenant_branding")
      .select("platform_name, logo_url, primary_color, accent_color")
      .eq("tenant_id", session.tenantId)
      .maybeSingle();
    if (error) unavailable = true;
    else if (data) {
      branding = {
        platform_name: String(data.platform_name ?? "أُفُق"),
        logo_url: (data.logo_url as string | null) ?? null,
        primary_color: String(data.primary_color ?? "#246afd"),
        accent_color: String(data.accent_color ?? "#17a99a"),
      };
    }
  } else {
    unavailable = true;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-black text-uf-ink">هوية المؤسسة (Tenant Branding)</h1>
        <p className="mt-1 text-xs font-medium text-uf-ink-3">
          تخصيص اسم المنصة والشعار والألوان الأساسية لمؤسستك فقط.
        </p>
      </div>

      {unavailable ? (
        <div className="rounded-uf-xl border border-dashed border-uf-border-strong bg-uf-surface p-6 text-sm text-uf-ink-3">
          تخصيص الهوية يتفعل بعد ربط Supabase وتطبيق ملف الترحيل patch_ai_and_zoom_admin.sql.
        </div>
      ) : (
        <div className="grid gap-4 rounded-uf-xl border border-uf-border bg-uf-surface p-5 sm:grid-cols-2">
          <div>
            <div className="text-xs font-bold text-uf-ink-3">اسم المنصة</div>
            <div className="mt-1 text-base font-black text-uf-ink">{branding.platform_name}</div>
          </div>
          <div>
            <div className="text-xs font-bold text-uf-ink-3">رابط الشعار</div>
            <div className="mt-1 text-xs font-semibold text-uf-ink-2">
              {branding.logo_url ?? "الشعار الافتراضي"}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span
              className="h-8 w-8 rounded-lg border border-uf-border"
              style={{ backgroundColor: branding.primary_color }}
            />
            <span className="text-xs font-bold text-uf-ink">
              اللون الأساسي: {branding.primary_color}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span
              className="h-8 w-8 rounded-lg border border-uf-border"
              style={{ backgroundColor: branding.accent_color }}
            />
            <span className="text-xs font-bold text-uf-ink">
              اللون المساند: {branding.accent_color}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
