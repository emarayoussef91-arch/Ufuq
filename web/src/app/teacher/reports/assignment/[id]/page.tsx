import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { roleHome } from "@/lib/demo/demo-auth";
import { getAssignmentReportPayload } from "@/lib/services/reports";
import AssignmentReportView from "@/components/reports/AssignmentReportView";

type Params = Promise<{ id: string }>;

export default async function TeacherAssignmentReportPage({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/login?next=/teacher/reports");
  if (session.profile.role !== "teacher") redirect(roleHome(session.profile.role));

  // الملكية بتتفحص جوه getAssignmentReportPayload (نفس شرط صفحات المدرس) — أي واجب مش بتاعه بيرجع null → 404
  const payload = await getAssignmentReportPayload(id, session.userId);
  if (!payload) notFound();

  return (
    <AssignmentReportView
      payload={payload}
      basePath="/teacher"
      backHref={`/teacher/assignments/${payload.assignment.id}`}
      backLabel="رجوع لإدارة الواجب"
    />
  );
}
