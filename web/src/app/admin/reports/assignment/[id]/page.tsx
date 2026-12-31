import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getAssignmentReportPayload } from "@/lib/services/reports";
import AssignmentReportView from "@/components/reports/AssignmentReportView";

type Params = Promise<{ id: string }>;

export default async function AdminAssignmentReportPage({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/login?next=/admin/reports");
  if (session.profile.role !== "admin") redirect("/dashboard");

  const payload = await getAssignmentReportPayload(id, null);
  if (!payload) notFound();

  return (
    <AssignmentReportView
      payload={payload}
      basePath="/admin"
      backHref={`/admin/assignments/${payload.assignment.id}`}
      backLabel="رجوع لإدارة الواجب"
    />
  );
}
