import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getTeacherProfileData } from "@/lib/services/dashboard-queries";
import TeacherProfileForm from "./TeacherProfileForm";

export default async function TeacherProfilePage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login");
  const data = await getTeacherProfileData(session.userId);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-black text-uf-ink">بيانات المدرس</h2>
        <p className="mt-1 text-sm text-uf-ink-3">
          البيانات دي بتظهر في صفحتك وصفحات كورساتك، وبنستخدم بيانات الاستلام في التحويلات.
        </p>
      </div>
      <TeacherProfileForm
        subject={data.subject}
        bio={data.bio}
        experienceYears={Number(data.experience_years ?? 0)}
        payoutMethod={data.payout_method}
        payoutDetails={data.payout_details}
      />
    </div>
  );
}
