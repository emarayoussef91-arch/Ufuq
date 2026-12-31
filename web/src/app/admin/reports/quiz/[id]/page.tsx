import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getQuizReportPayload } from "@/lib/services/reports";
import QuizReportView from "@/components/reports/QuizReportView";

type Params = Promise<{ id: string }>;

export default async function AdminQuizReportPage({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/login?next=/admin/reports");
  if (session.profile.role !== "admin") redirect("/dashboard");

  // ownerId = null يعني أدمن — الـ RLS كمان بتسمح للأدمن بالقراءة فقط
  const payload = await getQuizReportPayload(id, null);
  if (!payload) notFound();

  return (
    <QuizReportView
      payload={payload}
      basePath="/admin"
      backHref="/admin/reports"
      backLabel="رجوع لكل التقارير"
    />
  );
}
