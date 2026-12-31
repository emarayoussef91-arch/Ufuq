import { getSession } from "@/lib/services/auth";
import { buildReportExportResponse } from "@/lib/services/reports";

export const dynamic = "force-dynamic";

const NO_STORE = {
  "Cache-Control": "private, no-store",
  "Content-Type": "text/plain; charset=utf-8",
};

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return new Response("لازم تسجّل الدخول الأول.", { status: 401, headers: NO_STORE });
  if (session.profile.role !== "teacher") {
    return new Response("تصدير التقارير متاح للمدرس صاحب الكورس أو الإدارة فقط.", {
      status: 403,
      headers: NO_STORE,
    });
  }
  // نفس تحقق الملكية المستخدم في صفحات التقارير — التصدير بيعيد الفحص لكل كورس/امتحان/واجب
  return buildReportExportResponse(request, session.userId);
}
