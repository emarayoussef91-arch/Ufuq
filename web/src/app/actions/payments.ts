"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSession } from "@/lib/services/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSiteOrigin } from "@/lib/services/email";
import { createPaymobCheckout, isPaymobConfigured } from "@/lib/services/paymob";

export type StartPaymentResult = { ok: boolean; url?: string; error?: string };

function translateOrderError(raw: string): string {
  const msg = raw.toLowerCase();
  if (msg.includes("invalid coupon")) return "كود الكوبون غير صحيح";
  if (msg.includes("not valid for this course")) return "الكوبون ده مش صالح للكورس ده";
  if (msg.includes("coupon has expired")) return "انتهت صلاحية الكوبون";
  if (msg.includes("usage limit")) return "الكوبون ده وصل لحد الاستخدام";
  if (msg.includes("already own")) return "انت مشترك في الكورس ده بالفعل";
  if (msg.includes("already have an order"))
    return "عندك طلب بالفعل على الكورس ده — تابع حالته من «طلباتي»";
  if (msg.includes("no lessons"))
    return "الكورس ده قيد التجهيز ولا توجد به دروس منشورة بعد، لذلك الشراء غير متاح حاليًا.";
  if (msg.includes("only students")) return "الشراء متاح لحسابات الطلبة فقط";
  if (msg.includes("not available")) return "الكورس ده مش متاح للشراء حاليًا";
  return "تعذر إنشاء الطلب، حاول تاني";
}

export async function startPaymobPaymentAction(formData: FormData): Promise<StartPaymentResult> {
  const courseId = String(formData.get("courseId") ?? "");
  const coupon = String(formData.get("coupon") ?? "")
    .trim()
    .toUpperCase();

  if (!courseId) return { ok: false, error: "الكورس غير محدد" };
  if (!isPaymobConfigured()) {
    return { ok: false, error: "الدفع الإلكتروني مش مفعّل حاليًا — استخدم طرق الدفع اليدوية" };
  }

  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (session.profile.role !== "student")
    return { ok: false, error: "الشراء متاح لحسابات الطلبة فقط" };
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: false, error: "ده وضع تجريبي — الدفع الإلكتروني بيتفعّل بعد ربط Supabase." };
  }

  const supabase = await createClient();

  const { data: course } = await supabase
    .from("courses")
    .select("*")
    .eq("id", courseId)
    .maybeSingle();
  const courseTenantId = (course as { tenant_id?: string | null } | null)?.tenant_id;
  if (
    !course ||
    course.status !== "published" ||
    (courseTenantId && courseTenantId !== session.tenantId)
  ) {
    return { ok: false, error: "الكورس ده مش متاح للشراء حاليًا" };
  }

  const { count: lessonCount } = await supabase
    .from("lesson_outline")
    .select("id", { count: "exact", head: true })
    .eq("course_id", courseId);
  if ((lessonCount ?? 0) <= 0) {
    return {
      ok: false,
      error: "هذا الكورس قيد التجهيز حاليًا ولا توجد به دروس منشورة بعد، لذلك لا يمكن شراؤه الآن.",
    };
  }

  const { data: existingEnrollment } = await supabase
    .from("enrollments")
    .select("id")
    .eq("student_id", session.userId)
    .eq("course_id", courseId)
    .maybeSingle();
  if (existingEnrollment) {
    return { ok: false, error: "انت مشترك في الكورس ده بالفعل — تقدر تفتحه من «كورساتي»." };
  }

  // لو فيه طلب Paymob قديم لسه معلّق نكمّل بيه، ولو فيه طلب يدوي معلّق نقوله يتابعه
  const { data: existing } = await supabase
    .from("orders")
    .select("id, amount, status, payment_method")
    .eq("student_id", session.userId)
    .eq("course_id", courseId)
    .eq("status", "pending")
    .maybeSingle();

  let orderId = "";
  let amount = 0;

  if (existing) {
    if (existing.payment_method !== "paymob") {
      return {
        ok: false,
        error:
          "عندك طلب قيد المراجعة بالفعل على الكورس ده — تابع حالته من «طلباتي» أو كمّل تأكيد الإيصال",
      };
    }
    orderId = String(existing.id);
    amount = Number(existing.amount);
  } else {
    const { data, error } = await supabase.rpc("create_order", {
      p_course_id: courseId,
      p_payment_method: "paymob",
      p_payment_reference: null,
      p_receipt_url: null,
      p_coupon_code: coupon || null,
    });
    if (error) return { ok: false, error: translateOrderError(error.message ?? "") };

    const order = (Array.isArray(data) ? data[0] : data) as { id?: string; amount?: number } | null;
    if (!order?.id) return { ok: false, error: "تعذر إنشاء الطلب، حاول تاني" };
    orderId = order.id;
    amount = Number(order.amount ?? 0);
  }

  const amountCents = Math.round(amount * 100);
  if (amountCents <= 0) return { ok: false, error: "الكورس ده مجاني — مش محتاج دفع" };

  const origin = await getSiteOrigin();
  const checkout = await createPaymobCheckout({
    orderId,
    amountCents,
    courseTitle: String(course.title),
    studentName: session.profile.full_name,
    studentEmail: session.email ?? "",
    studentPhone: session.profile.phone,
    origin,
  });
  if (!checkout.ok) return { ok: false, error: checkout.error };

  // Bind the Paymob order reference server-side ONLY (service_role). The RPC is no longer
  // executable by authenticated users, so a student cannot repoint their order at another
  // (cheaper) Paymob reference. The admin client is bound to the tenant from the session.
  const adminCtx = createAdminClient(session.tenantId);
  if (!adminCtx) {
    console.error("startPaymobPaymentAction: admin client unavailable");
    return { ok: false, error: "تعذر تجهيز الطلب للدفع، حاول تاني" };
  }
  const { client: admin } = adminCtx;

  // Defense in depth: confirm the order still belongs to this student, tenant, and is pending Paymob.
  const { data: ownedOrder } = await admin
    .from("orders")
    .select("id")
    .eq("id", orderId)
    .eq("tenant_id", adminCtx.tenantId)
    .eq("student_id", session.userId)
    .eq("status", "pending")
    .eq("payment_method", "paymob")
    .maybeSingle();
  if (!ownedOrder) {
    console.error("startPaymobPaymentAction: order ownership check failed");
    return { ok: false, error: "تعذر تجهيز الطلب للدفع، حاول تاني" };
  }

  const { error: refError } = await admin.rpc("set_online_order_reference", {
    p_order_id: orderId,
    p_reference: `paymob:${checkout.paymobOrderId}`,
  });
  if (refError) {
    console.error("set_online_order_reference failed:", refError.message);
    return { ok: false, error: "تعذر تجهيز الطلب للدفع، حاول تاني" };
  }

  return { ok: true, url: checkout.url };
}
