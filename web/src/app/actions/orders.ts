"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSession } from "@/lib/services/auth";
import { adminEmails, emailHtml, escapeHtml, getSiteOrigin, sendEmail } from "@/lib/services/email";
import { MAX_RECEIPT_BYTES, validateReceiptBytes } from "@/lib/utils/file-upload";

export type SubmitOrderResult = { ok: boolean; error?: string; orderId?: string };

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
  if (msg.includes("logged in")) return "لازم تسجّل الدخول الأول";
  return "تعذر إرسال الطلب، حاول تاني";
}

export async function submitOrderAction(formData: FormData): Promise<SubmitOrderResult> {
  const courseId = String(formData.get("courseId") ?? "");
  const paymentMethod = String(formData.get("paymentMethod") ?? "vodafone_cash");
  const reference = String(formData.get("reference") ?? "").trim();
  const coupon = String(formData.get("coupon") ?? "")
    .trim()
    .toUpperCase();
  const receipt = formData.get("receipt");

  if (!courseId) return { ok: false, error: "الكورس غير محدد" };
  if (!reference)
    return { ok: false, error: "اكتب رقم العملية أو آخر أرقام المحفظة اللي حوّلت منها" };
  if (!(receipt instanceof File) || receipt.size === 0) {
    return { ok: false, error: "ارفع صورة الإيصال عشان الإدارة تراجعها" };
  }
  if (receipt.size > MAX_RECEIPT_BYTES) return { ok: false, error: "حجم الإيصال أكبر من 5 ميجا" };

  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (session.profile.role !== "student")
    return { ok: false, error: "الشراء متاح لحسابات الطلبة فقط" };

  // وضع تجريبي: نقبل الطلب من غير قاعدة بيانات
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: true, orderId: "demo-order" };
  }

  const supabase = await createClient();

  // Server-side eligibility & tenant isolation check BEFORE uploading receipt or creating order
  const { data: courseCheck } = await supabase
    .from("courses")
    .select("*")
    .eq("id", courseId)
    .maybeSingle();
  const courseTenantId = (courseCheck as { tenant_id?: string | null } | null)?.tenant_id;
  if (!courseCheck || courseCheck.status !== "published" || courseTenantId !== session.tenantId) {
    return { ok: false, error: "الكورس ده مش متاح للشراء حاليًا" };
  }

  const { count: lessonCount } = await supabase
    .from("lesson_outline")
    .select("id", { count: "exact", head: true })
    .eq("course_id", courseId);
  if ((lessonCount ?? 0) <= 0) {
    return {
      ok: false,
      error:
        "هذا الكورس قيد التجهيز حاليًا ولا توجد به دروس منشورة بعد، لذلك لا يمكن إتمام الشراء الآن.",
    };
  }

  const [{ data: existingEnrollment }, { data: existingPendingOrder }] = await Promise.all([
    supabase
      .from("enrollments")
      .select("id")
      .eq("student_id", session.userId)
      .eq("course_id", courseId)
      .maybeSingle(),
    supabase
      .from("orders")
      .select("id, status")
      .eq("student_id", session.userId)
      .eq("course_id", courseId)
      .in("status", ["pending", "paid"])
      .maybeSingle(),
  ]);
  if (existingEnrollment) {
    return { ok: false, error: "انت مشترك في الكورس ده بالفعل — تقدر تفتحه من «كورساتي»." };
  }
  if (existingPendingOrder) {
    return {
      ok: false,
      error:
        existingPendingOrder.status === "paid"
          ? "انت مشترك في الكورس ده بالفعل."
          : "عندك طلب قيد المراجعة بالفعل على الكورس ده — تابع حالته من «طلباتي».",
    };
  }

  const allowedMethods = new Set(["vodafone_cash", "instapay", "bank_transfer"]);
  const safeMethod = allowedMethods.has(paymentMethod) ? paymentMethod : "vodafone_cash";

  const header = new Uint8Array(await receipt.slice(0, 16).arrayBuffer());
  const validation = validateReceiptBytes({
    name: receipt.name || "receipt",
    type: receipt.type || "",
    size: receipt.size,
    header,
  });
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const path = `${session.userId}/${Date.now()}-${validation.safeName}`;

  const { error: uploadError } = await supabase.storage.from("receipts").upload(path, receipt, {
    cacheControl: "3600",
    upsert: false,
    contentType: validation.contentType,
  });
  if (uploadError) {
    return { ok: false, error: "تعذر رفع صورة الإيصال — جرّب تاني أو استخدم صورة أصغر" };
  }

  const { data, error } = await supabase.rpc("create_order", {
    p_course_id: courseId,
    p_payment_method: safeMethod,
    p_payment_reference: reference,
    p_receipt_url: path,
    p_coupon_code: coupon || null,
  });

  if (error) return { ok: false, error: translateOrderError(error.message ?? "") };

  const order = Array.isArray(data) ? data[0] : data;
  revalidatePath("/orders");
  revalidatePath("/dashboard");

  // إشعارات الإيميل (بتشتغل لو RESEND_API_KEY متظبط)
  try {
    const origin = await getSiteOrigin();
    const courseTitle = escapeHtml((courseCheck.title as string | undefined) ?? "الكورس");
    const studentName = escapeHtml(session.profile.full_name);
    const amount = order && order.amount !== undefined ? Number(order.amount) : null;
    const amountText =
      amount !== null && Number.isFinite(amount) ? ` بمبلغ <b>${amount} ج.م</b>` : "";

    await Promise.all([
      sendEmail({
        to: session.email,
        subject: "أُفُق — تم استلام طلبك ✅",
        html: emailHtml({
          title: "تم استلام طلبك ✅",
          body: `وصلنا طلبك لكورس <b>${courseTitle}</b>${amountText}.<br>الإدارة بتراجع الإيصال وهتفعّل الكورس في حسابك أول ما الدفع يتأكد. تقدر تتابع حالة الطلب من صفحة «طلباتي».`,
          ctaLabel: "متابعة طلباتي",
          ctaUrl: `${origin}/orders`,
        }),
      }),
      sendEmail({
        to: adminEmails(),
        subject: "أُفُق — طلب شراء جديد مستني مراجعة 🧾",
        html: emailHtml({
          title: "طلب شراء جديد مستني مراجعة",
          body: `<b>${studentName}</b> أرسل طلب شراء لكورس <b>${courseTitle}</b>${amountText}.<br>راجع الإيصال وأكّد الدفع من لوحة الإدارة.`,
          ctaLabel: "مراجعة الطلبات",
          ctaUrl: `${origin}/admin/orders`,
        }),
      }),
    ]);
  } catch (err) {
    console.error("order notifications failed:", err);
  }

  return { ok: true, orderId: order?.id };
}
