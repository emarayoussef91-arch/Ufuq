import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { roleHome } from "@/lib/demo/demo-auth";
import { getCourseReportPayload } from "@/lib/services/reports";
import CourseReportView from "@/components/reports/CourseReportView";

type Params = Promise<{ id: string }>;

export default async function TeacherCourseReportPage({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/login?next=/teacher/reports");
  if (session.profile.role !== "teacher") redirect(roleHome(session.profile.role));

  // الملكية بتتفحص جوه getCourseReportPayload — كورس مش بتاع المدرس بيرجع null → 404
  const payload = await getCourseReportPayload(id, session.userId);
  if (!payload) notFound();

  return (
    <CourseReportView
      payload={payload}
      basePath="/teacher"
      backHref={`/teacher/courses/${payload.course.id}`}
      backLabel="رجوع لإدارة الكورس"
    />
  );
}
