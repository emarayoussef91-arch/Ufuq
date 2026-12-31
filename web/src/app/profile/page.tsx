import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import ProfileForm from "@/components/account/ProfileForm";
import ChangePasswordForm from "@/components/account/ChangePasswordForm";
import { roleHome } from "@/lib/demo/demo-auth";

export default async function ProfilePage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/profile");

  const { profile } = session;

  return (
    <div className="bg-uf-canvas">
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-3xl px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-10">
          <nav
            aria-label="مسار التصفح"
            className="flex items-center gap-2 text-xs font-semibold text-[#a9b8d0]"
          >
            <Link href="/" className="rounded transition-colors hover:text-white">
              الرئيسية
            </Link>
            <span aria-hidden="true">/</span>
            <Link
              href={roleHome(profile.role)}
              className="rounded transition-colors hover:text-white"
            >
              لوحة التحكم
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-white">حسابي</span>
          </nav>
          <div className="mt-5 flex items-center gap-4">
            <span
              aria-hidden="true"
              className="grid h-14 w-14 shrink-0 place-items-center rounded-uf-lg bg-[linear-gradient(135deg,#246bfd,#17a99a)] text-xl font-extrabold text-white shadow-[0_12px_26px_-12px_rgba(36,107,253,.8)]"
            >
              {profile.full_name.slice(0, 1)}
            </span>
            <div className="min-w-0">
              <h1 className="text-[clamp(1.6rem,3.4vw,2.2rem)] font-extrabold leading-[1.3] text-white">
                حسابي
              </h1>
              <p className="mt-1 text-sm font-medium text-[#b6c5db]">
                <bdi>{profile.full_name}</bdi> — عدّل بياناتك الشخصية
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="space-y-6">
          <ProfileForm
            fullName={profile.full_name}
            phone={profile.phone ?? ""}
            guardianPhone={profile.guardian_phone ?? ""}
            email={profile.email ?? ""}
            role={profile.role}
          />
          <ChangePasswordForm />
          {profile.role === "teacher" && (
            <div className="rounded-uf-xl border border-uf-warning/25 bg-uf-warning-soft p-5 text-sm font-semibold text-uf-warning">
              عايز تعدّل نبذتك ومادتك وبيانات استلام الأرباح؟{" "}
              <Link href="/teacher/profile" className="font-extrabold underline underline-offset-4">
                من هنا
              </Link>
            </div>
          )}
          {session.isDemo && (
            <p className="rounded-uf-xl border border-uf-border bg-uf-surface px-4 py-3 text-xs font-semibold leading-[1.8] text-uf-ink-2">
              🧪 ده حساب تجريبي — تعديل البيانات بيتفعّل بعد ربط Supabase.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
