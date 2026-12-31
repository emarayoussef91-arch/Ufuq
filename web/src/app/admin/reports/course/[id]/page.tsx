import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getCourseReportPayload } from "@/lib/services/reports";
import CourseReportView from "@/components/reports/CourseReportView";

type Params = Promise<{ id: string }>;

export default async function AdminCourseReportPage({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/login?next=/admin/reports");
  if (session.profile.role !== "admin") redirect("/dashboard");

  const payload = await getCourseReportPayload(id, null);
  if (!payload) notFound();

  return (
    <CourseReportView
      payload={payload}
      basePath="/admin"
      backHref="/admin/courses"
      backLabel="رجوع لكورسات المنصة"
    />
  );
}
