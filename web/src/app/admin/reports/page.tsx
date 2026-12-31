import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getReportCoursesForAdmin } from "@/lib/services/reports";
import ReportIndex from "@/components/reports/ReportIndex";

export const metadata = { title: "تقارير الدرجات | لوحة الإدارة" };

export default async function AdminReportsPage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/admin/reports");
  if (session.profile.role !== "admin") redirect("/dashboard");
  const data = await getReportCoursesForAdmin();
  return <ReportIndex basePath="/admin" data={data} />;
}
