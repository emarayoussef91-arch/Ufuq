import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import ProfileForm from "@/components/ProfileForm";
import ChangePasswordForm from "@/components/ChangePasswordForm";
import { roleHome } from "@/lib/demo-auth";

export default async function ProfilePage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/profile");

  const { profile } = session;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Link href={roleHome(profile.role)} className="text-xs font-bold text-slate-400 hover:text-brand">
        ← رجوع للوحة التحكم
      </Link>
      <h1 className="mt-2 text-3xl font-black text-slate-900">حسابي</h1>
      <p className="mt-1 text-sm text-slate-500">عدّل بياناتك الشخصية</p>

      <div className="mt-8 space-y-6">
        <ProfileForm
          fullName={profile.full_name}
          phone={profile.phone ?? ""}
          guardianPhone={profile.guardian_phone ?? ""}
          email={profile.email ?? ""}
          role={profile.role}
        />
        <ChangePasswordForm />
        {profile.role === "teacher" && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm font-semibold text-amber-900">
            عايز تعدّل نبذتك ومادتك وبيانات استلام الأرباح؟{" "}
            <Link href="/teacher/profile" className="font-extrabold text-amber-900 underline">
              من هنا
            </Link>
          </div>
        )}
        {session.isDemo && (
          <p className="rounded-2xl bg-slate-50 px-4 py-3 text-xs font-semibold leading-6 text-slate-500">
            🧪 ده حساب تجريبي — تعديل البيانات بيتفعّل بعد ربط Supabase.
          </p>
        )}
      </div>
    </div>
  );
}
