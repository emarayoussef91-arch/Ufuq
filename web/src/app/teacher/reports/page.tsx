import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { roleHome } from "@/lib/demo/demo-auth";
import { getReportCoursesForTeacher } from "@/lib/services/reports";
import ReportIndex from "@/components/reports/ReportIndex";

export const metadata = { title: "تقارير الدرجات | لوحة المدرس" };

export default async function TeacherReportsPage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/teacher/reports");
  if (session.profile.role !== "teacher") redirect(roleHome(session.profile.role));
  const data = await getReportCoursesForTeacher(session.userId);
  return <ReportIndex basePath="/teacher" data={data} />;
}
