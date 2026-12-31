import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { roleHome } from "@/lib/demo/demo-auth";
import { getQuizReportPayload } from "@/lib/services/reports";
import QuizReportView from "@/components/reports/QuizReportView";

type Params = Promise<{ id: string }>;

export default async function TeacherQuizReportPage({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/login?next=/teacher/reports");
  if (session.profile.role !== "teacher") redirect(roleHome(session.profile.role));

  // الملكية بتتفحص جوه getQuizReportPayload (نفس شرط checkOwnQuiz) — أي كورس مش بتاع المدرس بيرجع null → 404
  const payload = await getQuizReportPayload(id, session.userId);
  if (!payload) notFound();

  return (
    <QuizReportView
      payload={payload}
      basePath="/teacher"
      backHref={`/teacher/quizzes/${payload.quiz.id}`}
      backLabel="رجوع لإدارة الامتحان"
    />
  );
}
