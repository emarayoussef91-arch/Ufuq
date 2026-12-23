import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getTeacherProfileData } from "@/lib/dashboard-queries";
import TeacherProfileForm from "./TeacherProfileForm";

export default async function TeacherProfilePage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login");
  const data = await getTeacherProfileData(session.userId);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-black text-slate-900">بيانات المدرس</h2>
        <p className="mt-1 text-sm text-slate-500">البيانات دي بتظهر في صفحتك وصفحات كورساتك، وبنستخدم بيانات الاستلام في التحويلات.</p>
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
