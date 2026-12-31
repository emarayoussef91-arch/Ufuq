"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/services/auth";
import { emailHtml, escapeHtml, getSiteOrigin, sendEmail } from "@/lib/services/email";
import { resolvePublicTenantId } from "@/lib/utils/tenant";
import {
  ASSIGN_PATCH_MSG,
  BOTH_ATTACH_MSG,
  MAX_GRADE_BELOW_GRADES_MSG,
  assignmentSchemaMissing,
  hasGradeAboveMax,
  parseAssignmentFields,
  parseAttachmentLink,
  validateAssignmentGrade,
} from "@/lib/utils/assignment-rules";
import {
  cleanupAssignmentStorage,
  removeStorageObjects,
  uploadAssignmentAttachment,
} from "@/lib/services/assignment-storage";
import { deleteCourseWithCleanup } from "@/lib/services/course-delete";

const DEMO_MSG = "ده وضع تجريبي — اربط Supabase عشان تنفّذ إجراءات الإدارة.";

type AdminCtx =
  | {
      session: NonNullable<Awaited<ReturnType<typeof getSession>>>;
      supabase: Awaited<ReturnType<typeof createClient>>;
    }
  | { error: string };

async function adminClient(): Promise<AdminCtx> {
  const session = await getSession();
  if (!session) return { error: "لازم تسجّل الدخول الأول" };
  if (session.profile.role !== "admin") return { error: "الإجراء ده للإدارة فقط" };
  if (session.isDemo) return { error: DEMO_MSG };
  const supabase = await createClient();
  return { session, supabase };
}

function back(path: string, key: "msg" | "err", text: string): never {
  redirect(`${path}?${key}=${encodeURIComponent(text)}`);
}

// ---------- المدرسون ----------

function revalidatePublicCatalog() {
  const tenantId = resolvePublicTenantId();
  revalidatePath("/");
  revalidatePath("/courses");
  revalidatePath("/teachers");
  revalidateTag(`public-courses-${tenantId}`, { expire: 0 });
  revalidateTag(`public-teachers-${tenantId}`, { expire: 0 });
}

export async function approveTeacherAction(formData: FormData): Promise<void> {
  const path = "/admin/teachers";
  const teacherId = String(formData.get("teacherId") ?? "");
  const approve = String(formData.get("approve") ?? "1") === "1";
  const rate = Number(formData.get("commissionRate") ?? 20);
  const ctx = await adminClient();
  if ("error" in ctx) back(path, "err", ctx.error);
  const { supabase } = ctx;

  if (!teacherId) back(path, "err", "المدرس غير محدد");
  if (!Number.isFinite(rate) || rate < 0 || rate > 100)
    back(path, "err", "نسبة العمولة لازم تكون بين 0 و 100");

  const { error } = await supabase
    .from("teacher_profiles")
    .update({ is_approved: approve, commission_rate: rate })
    .eq("id", teacherId);
  if (error) back(path, "err", "تعذر تحديث بيانات المدرس");
  revalidatePath(path);
  revalidatePublicCatalog();
  back(path, "msg", approve ? "تم اعتماد المدرس وتحديث نسبة العمولة ✅" : "تم إيقاف اعتماد المدرس");
}

export async function updateCommissionAction(formData: FormData): Promise<void> {
  const path = "/admin/teachers";
  const teacherId = String(formData.get("teacherId") ?? "");
  const rate = Number(formData.get("commissionRate") ?? 20);
  const ctx = await adminClient();
  if ("error" in ctx) back(path, "err", ctx.error);
  const { supabase } = ctx;

  if (!teacherId) back(path, "err", "المدرس غير محدد");
  if (!Number.isFinite(rate) || rate < 0 || rate > 100)
    back(path, "err", "نسبة العمولة لازم تكون بين 0 و 100");

  const { error } = await supabase
    .from("teacher_profiles")
    .update({ commission_rate: rate })
    .eq("id", teacherId);
  if (error) back(path, "err", "تعذر تحديث النسبة");
  revalidatePath(path);
  back(path, "msg", "تم تحديث نسبة العمولة ✅");
}

// ---------- الكورسات ----------

export async function publishCourseAction(formData: FormData): Promise<void> {
  const path = "/admin/courses";
  const courseId = String(formData.get("courseId") ?? "");
  const ctx = await adminClient();
  if ("error" in ctx) back(path, "err", ctx.error);
  const { supabase } = ctx;

  const { count: lessonCount } = await supabase
    .from("lessons")
    .select("id", { count: "exact", head: true })
    .eq("course_id", courseId);
  if ((lessonCount ?? 0) <= 0) {
    back(path, "err", "لا يمكن نشر كورس لا يحتوي على أي دروس. اطلب من المدرس إضافة الدروس أولًا.");
  }

  const { error } = await supabase
    .from("courses")
    .update({ status: "published", published_at: new Date().toISOString(), rejection_reason: null })
    .eq("id", courseId);
  if (error) back(path, "err", "تعذر نشر الكورس");
  revalidatePath(path);
  revalidatePublicCatalog();
  back(path, "msg", "تم نشر الكورس وأصبح متاح للطلبة وعلى الصفحة الرئيسية ✅");
}

export async function rejectCourseAction(formData: FormData): Promise<void> {
  const path = "/admin/courses";
  const courseId = String(formData.get("courseId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  const ctx = await adminClient();
  if ("error" in ctx) back(path, "err", ctx.error);
  const { supabase } = ctx;

  if (!reason) back(path, "err", "اكتب سبب الرفض عشان المدرس يعرف يعدّل إيه");
  const { error } = await supabase
    .from("courses")
    .update({ status: "rejected", rejection_reason: reason })
    .eq("id", courseId);
  if (error) back(path, "err", "تعذر رفض الكورس");
  revalidatePath(path);
  revalidatePublicCatalog();
  back(path, "msg", "تم رفض الكورس وإبلاغ المدرس بالسبب");
}

// ---------- الطلبات ----------

export async function reviewOrderAction(formData: FormData): Promise<void> {
  const path = "/admin/orders";
  const orderId = String(formData.get("orderId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  const ctx = await adminClient();
  if ("error" in ctx) back(path, "err", ctx.error);
  const { supabase } = ctx;

  if (decision !== "paid" && decision !== "rejected") back(path, "err", "القرار غير صحيح");

  const { data: infoRaw } = await supabase
    .from("orders")
    .select(
      "amount, student:profiles!orders_student_id_fkey(email, full_name), course:courses(id, title, slug)",
    )
    .eq("id", orderId)
    .maybeSingle();
  const info = infoRaw as unknown as {
    amount: number;
    student:
      | { email: string | null; full_name: string }
      | { email: string | null; full_name: string }[]
      | null;
    course:
      | { id: string; title: string; slug: string }
      | { id: string; title: string; slug: string }[]
      | null;
  } | null;
  const studentInfo = Array.isArray(info?.student) ? info?.student[0] : info?.student;
  const courseInfo = Array.isArray(info?.course) ? info?.course[0] : info?.course;

  // Backward-compatible RPC invocation: try with p_reason first, fallback to 2-arg signature if migration not yet applied
  let rpcErr: { message?: string } | null = null;
  if (decision === "rejected" && reason) {
    const withReason = await supabase.rpc("admin_review_order", {
      p_order_id: orderId,
      p_decision: decision,
      p_reason: reason,
    });
    rpcErr = withReason.error;
    if (rpcErr && (rpcErr.message ?? "").toLowerCase().includes("function")) {
      const legacy = await supabase.rpc("admin_review_order", {
        p_order_id: orderId,
        p_decision: decision,
      });
      rpcErr = legacy.error;
    }
  } else {
    const res = await supabase.rpc("admin_review_order", {
      p_order_id: orderId,
      p_decision: decision,
    });
    rpcErr = res.error;
  }
  if (rpcErr) back(path, "err", "تعذر مراجعة الطلب — يمكن الطلب اتعالج قبل كده");

  // Save rejection reason in notes as fallback if column doesn't exist yet
  if (decision === "rejected" && reason) {
    const { error: reasonColErr } = await supabase
      .from("orders")
      .update({ rejection_reason: reason })
      .eq("id", orderId);
    if (reasonColErr) {
      await supabase
        .from("orders")
        .update({ notes: `سبب الرفض: ${reason}` })
        .eq("id", orderId);
    }
  }

  // إشعار الطالب بالإيميل (لو الإيميل متظبط)
  try {
    if (studentInfo?.email) {
      const origin = await getSiteOrigin();
      const courseTitle = escapeHtml(courseInfo?.title ?? "الكورس");
      const studentName = escapeHtml(studentInfo.full_name);
      const amount = info ? Number(info.amount) : null;
      if (decision === "paid") {
        await sendEmail({
          to: studentInfo.email,
          subject: "أُفُق — تم تأكيد الدفع وتفعيل الكورس 🎉",
          html: emailHtml({
            title: "تم تأكيد الدفع وتفعيل الكورس 🎉",
            body: `أهلاً <b>${studentName}</b>،<br>تم تأكيد دفعتك لكورس <b>${courseTitle}</b>${amount ? ` بمبلغ <b>${amount} ج.م</b>` : ""}، والكورس بقى متاح في حسابك. ابدأ التعلم من «كورساتي».`,
            ctaLabel: "ابدأ التعلم",
            ctaUrl: courseInfo ? `${origin}/learn/${courseInfo.id}` : `${origin}/dashboard`,
          }),
        });
      } else {
        const reasonHtml = reason ? `<br><b>سبب الرفض:</b> ${escapeHtml(reason)}` : "";
        await sendEmail({
          to: studentInfo.email,
          subject: "أُفُق — تم رفض طلب الشراء",
          html: emailHtml({
            title: "تم رفض طلب الشراء",
            body: `أهلاً <b>${studentName}</b>،<br>للأسف طلبك لكورس <b>${courseTitle}</b> اترفض لأن الإيصال أو بيانات الدفع غير واضحة أو غير مطابقة.${reasonHtml}<br>تقدر تراجع تفاصيل طلبك وتبعت طلب جديد بإيصال صحيح.`,
            ctaLabel: "إعادة المحاولة",
            ctaUrl: courseInfo ? `${origin}/checkout/${courseInfo.slug}` : `${origin}/orders`,
          }),
        });
      }
    }
  } catch (err) {
    console.error("review order email failed:", err);
  }

  revalidatePath(path);
  revalidatePath("/admin");
  back(
    path,
    "msg",
    decision === "paid" ? "تم تأكيد الدفع وتفعيل الكورس للطالب ✅" : "تم رفض الطلب",
  );
}

// ---------- التحويلات ----------

export async function recordPayoutAction(formData: FormData): Promise<void> {
  const path = "/admin/payouts";
  const teacherId = String(formData.get("teacherId") ?? "");
  const amount = Number(formData.get("amount") ?? 0);
  const method = String(formData.get("method") ?? "").trim();
  const reference = String(formData.get("reference") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  const ctx = await adminClient();
  if ("error" in ctx) back(path, "err", ctx.error);
  const { session, supabase } = ctx;

  if (!teacherId) back(path, "err", "اختار المدرس");
  if (!Number.isFinite(amount) || amount <= 0) back(path, "err", "المبلغ لازم يكون أكبر من صفر");

  const { data: teacherProfile } = await supabase
    .from("profiles")
    .select("email, full_name")
    .eq("id", teacherId)
    .maybeSingle();

  const { error } = await supabase.from("payouts").insert({
    teacher_id: teacherId,
    amount,
    method: method || null,
    reference: reference || null,
    note: note || null,
    status: "paid",
    created_by: session.userId,
  });
  if (error) back(path, "err", "تعذر تسجيل التحويل");

  // إشعار المدرس بالإيميل
  try {
    const email = teacherProfile?.email as string | null | undefined;
    if (email) {
      const origin = await getSiteOrigin();
      const teacherName = escapeHtml(
        (teacherProfile?.full_name as string | undefined) ?? "أستاذنا",
      );
      const methodText = method ? ` عن طريق <b>${escapeHtml(method)}</b>` : "";
      const refText = reference ? ` (رقم مرجعي: <b>${escapeHtml(reference)}</b>)` : "";
      await sendEmail({
        to: email,
        subject: "أُفُق — تم تحويل أرباحك 💸",
        html: emailHtml({
          title: "تم تحويل أرباحك 💸",
          body: `أهلاً <b>${teacherName}</b>،<br>تم تسجيل تحويل بمبلغ <b>${amount} ج.م</b>${methodText}${refText}.<br>تقدر تراجع سجل التحويلات من لوحة المدرس.`,
          ctaLabel: "الأرباح والتحويلات",
          ctaUrl: `${origin}/teacher/earnings`,
        }),
      });
    }
  } catch (err) {
    console.error("payout email failed:", err);
  }

  revalidatePath(path);
  back(path, "msg", "تم تسجيل التحويل للمدرس ✅");
}

/** تأكيد طلب تحويل معلّق من المدرس (pending → paid) */
export async function approvePayoutAction(formData: FormData): Promise<void> {
  const path = "/admin/payouts";
  const payoutId = String(formData.get("payoutId") ?? "").trim();
  const reference = String(formData.get("reference") ?? "").trim();
  if (!payoutId) back(path, "err", "طلب التحويل غير محدد");

  const ctx = await adminClient();
  if ("error" in ctx) back(path, "err", ctx.error);
  const { supabase } = ctx;

  const { data: existing } = await supabase
    .from("payouts")
    .select("id, teacher_id, amount, method, status, reference")
    .eq("id", payoutId)
    .maybeSingle();
  if (!existing) back(path, "err", "طلب التحويل مش موجود");
  if ((existing as { status?: string }).status !== "pending") {
    back(path, "err", "الطلب ده اتعالج قبل كده — حدّث الصفحة");
  }
  const pay = existing as {
    teacher_id: string;
    amount: number;
    method: string | null;
    reference: string | null;
  };

  const { data: updated, error } = await supabase
    .from("payouts")
    .update({
      status: "paid",
      paid_at: new Date().toISOString(),
      reference: reference || pay.reference || null,
    })
    .eq("id", payoutId)
    .eq("status", "pending")
    .select("id");

  if (error || !updated || updated.length === 0) {
    back(path, "err", "تعذر تأكيد التحويل — يمكن الطلب اتعالج قبل كده");
  }

  await notifyTeacherPayout(
    pay.teacher_id,
    Number(pay.amount) || 0,
    pay.method,
    reference || pay.reference || null,
  );

  revalidatePath(path);
  revalidatePath("/teacher/earnings");
  back(path, "msg", "تم تأكيد التحويل وتسجيله كمدفوع ✅");
}

/** رفض/إلغاء طلب تحويل معلّق (يتشال ويرجع المبلغ للرصيد المتاح) */
export async function rejectPayoutAction(formData: FormData): Promise<void> {
  const path = "/admin/payouts";
  const payoutId = String(formData.get("payoutId") ?? "").trim();
  if (!payoutId) back(path, "err", "طلب التحويل غير محدد");

  const ctx = await adminClient();
  if ("error" in ctx) back(path, "err", ctx.error);
  const { supabase } = ctx;

  const { data: deleted, error } = await supabase
    .from("payouts")
    .delete()
    .eq("id", payoutId)
    .eq("status", "pending")
    .select("id");
  if (error) back(path, "err", "تعذر رفض طلب التحويل، حاول تاني");
  if (!deleted || deleted.length === 0) {
    back(path, "err", "الطلب ده اتعالج قبل كده أو مش موجود — حدّث الصفحة");
  }

  revalidatePath(path);
  revalidatePath("/teacher/earnings");
  back(path, "msg", "تم رفض طلب التحويل ورجع المبلغ للرصيد المتاح للمدرس");
}

async function notifyTeacherPayout(
  teacherId: string,
  amount: number,
  method: string | null,
  reference: string | null,
): Promise<void> {
  try {
    const ctx = await adminClient();
    if ("error" in ctx) return;
    const { data: teacherProfile } = await ctx.supabase
      .from("profiles")
      .select("email, full_name")
      .eq("id", teacherId)
      .maybeSingle();
    const email = teacherProfile?.email as string | null | undefined;
    if (!email) return;
    const origin = await getSiteOrigin();
    const teacherName = escapeHtml((teacherProfile?.full_name as string | undefined) ?? "أستاذنا");
    const methodText = method ? ` عن طريق <b>${escapeHtml(method)}</b>` : "";
    const refText = reference ? ` (رقم مرجعي: <b>${escapeHtml(reference)}</b>)` : "";
    await sendEmail({
      to: email,
      subject: "أُفُق — تم تحويل أرباحك 💸",
      html: emailHtml({
        title: "تم تحويل أرباحك 💸",
        body: `أهلاً <b>${teacherName}</b>،<br>تم تأكيد تحويل بمبلغ <b>${amount} ج.م</b>${methodText}${refText}.<br>تقدر تراجع سجل التحويلات من لوحة المدرس.`,
        ctaLabel: "الأرباح والتحويلات",
        ctaUrl: `${origin}/teacher/earnings`,
      }),
    });
  } catch (err) {
    console.error("payout email failed:", err);
  }
}

// ---------- إعلانات الإدارة ----------

export async function sendAnnouncementAction(formData: FormData): Promise<void> {
  const path = "/admin/announcements";
  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const audienceRaw = String(formData.get("audience") ?? "all").trim();
  const audience = ["all", "students", "teachers"].includes(audienceRaw) ? audienceRaw : "all";

  const ctx = await adminClient();
  if ("error" in ctx) back(path, "err", ctx.error);
  const { supabase } = ctx;

  if (!title) back(path, "err", "اكتب عنوان الإعلان");
  if (title.length > 200) back(path, "err", "عنوان الإعلان طويل جدًا (200 حرف كحد أقصى)");
  if (body.length > 1000) back(path, "err", "نص الإعلان طويل جدًا (1000 حرف كحد أقصى)");

  const { data, error } = await supabase.rpc("send_admin_announcement", {
    p_title: title,
    p_body: body || null,
    p_audience: audience,
  });

  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (
      msg.includes("could not find") ||
      msg.includes("schema cache") ||
      msg.includes("does not exist")
    ) {
      back(
        path,
        "err",
        "نظام الإشعارات لسه مش متفعّل — شغّل ملف patch_full_platform.sql في Supabase الأول",
      );
    }
    if (msg.includes("admins only")) back(path, "err", "الإعلانات للإدارة فقط");
    if (msg.includes("title is required")) back(path, "err", "اكتب عنوان الإعلان");
    back(path, "err", "تعذر إرسال الإعلان، حاول تاني");
  }

  const count = typeof data === "number" ? data : 0;
  revalidatePath(path);
  revalidatePath("/notifications");
  back(path, "msg", `تم إرسال الإعلان لـ ${count.toLocaleString("ar-EG")} مستخدم ✅`);
}

// ---------- الكوبونات ----------

export async function createCouponAction(formData: FormData): Promise<void> {
  const path = "/admin/coupons";
  const code = String(formData.get("code") ?? "")
    .trim()
    .toUpperCase();
  const discount = Number(formData.get("discountPercent") ?? 0);
  const courseId = String(formData.get("courseId") ?? "").trim();
  const maxUsesRaw = String(formData.get("maxUses") ?? "").trim();
  const expiresRaw = String(formData.get("expiresAt") ?? "").trim();
  const ctx = await adminClient();
  if ("error" in ctx) back(path, "err", ctx.error);
  const { session, supabase } = ctx;

  if (!code) back(path, "err", "اكتب كود الكوبون");
  if (!Number.isFinite(discount) || discount <= 0 || discount > 100)
    back(path, "err", "نسبة الخصم لازم تكون بين 1 و 100");

  const maxUses = maxUsesRaw ? Number(maxUsesRaw) : null;
  if (maxUses !== null && (!Number.isFinite(maxUses) || maxUses <= 0))
    back(path, "err", "حد الاستخدام غير صحيح");

  let expiresAt: string | null = null;
  if (expiresRaw) {
    const d = new Date(expiresRaw);
    if (Number.isNaN(d.getTime())) back(path, "err", "تاريخ الانتهاء غير صحيح");
    expiresAt = d.toISOString();
  }

  const { error } = await supabase.from("coupons").insert({
    code,
    discount_percent: discount,
    course_id: courseId || null,
    max_uses: maxUses,
    expires_at: expiresAt,
    created_by: session.userId,
    is_active: true,
  });
  if (error) {
    if ((error.message ?? "").toLowerCase().includes("duplicate"))
      back(path, "err", "الكود ده موجود بالفعل");
    back(path, "err", "تعذر إنشاء الكوبون");
  }
  revalidatePath(path);
  back(path, "msg", "تم إنشاء الكوبون ✅");
}

export async function toggleCouponAction(formData: FormData): Promise<void> {
  const path = "/admin/coupons";
  const id = String(formData.get("id") ?? "");
  const active = String(formData.get("active") ?? "1") === "1";
  const ctx = await adminClient();
  if ("error" in ctx) back(path, "err", ctx.error);
  const { supabase } = ctx;
  const { error } = await supabase
    .from("coupons")
    .update({ is_active: active })
    .eq("id", Number(id));
  if (error) back(path, "err", "تعذر تحديث الكوبون");
  revalidatePath(path);
  back(path, "msg", active ? "تم تفعيل الكوبون" : "تم تعطيل الكوبون");
}

export async function deleteCouponAction(formData: FormData): Promise<void> {
  const path = "/admin/coupons";
  const id = String(formData.get("id") ?? "");
  const ctx = await adminClient();
  if ("error" in ctx) back(path, "err", ctx.error);
  const { supabase } = ctx;
  const { error } = await supabase.from("coupons").delete().eq("id", Number(id));
  if (error) back(path, "err", "تعذر حذف الكوبون");
  revalidatePath(path);
  back(path, "msg", "تم حذف الكوبون");
}

// ---------- إعدادات الدفع اليدوي ----------

export async function updatePaymentSettingsAction(formData: FormData): Promise<void> {
  const path = "/admin/settings";
  const ctx = await adminClient();
  if ("error" in ctx) back(path, "err", ctx.error);
  const { supabase } = ctx;

  const val = (key: string) => {
    const v = String(formData.get(key) ?? "").trim();
    return v || null;
  };

  const payload = {
    wallet_number: val("walletNumber"),
    wallet_name: val("walletName"),
    instapay_address: val("instapayAddress"),
    instapay_name: val("instapayName"),
    bank_name: val("bankName"),
    bank_account_name: val("bankAccountName"),
    bank_account_number: val("bankAccountNumber"),
    bank_iban: val("bankIban"),
  };

  const { error } = await supabase
    .from("site_settings")
    .upsert({ id: 1, ...payload }, { onConflict: "id" });
  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (msg.includes("does not exist") || msg.includes("schema cache")) {
      back(
        path,
        "err",
        "جدول إعدادات الدفع لسه مش متفعّل — شغّل ملف patch_settings.sql في Supabase الأول",
      );
    }
    back(path, "err", "تعذر حفظ بيانات الدفع، حاول تاني");
  }

  revalidatePath(path);
  revalidatePath("/", "layout");
  back(path, "msg", "تم حفظ بيانات الدفع ✅ هتظهر للطالب في صفحة الشراء على طول");
}

// ---------- حذف الكورس (مع طلباته) ----------

export async function deleteCourseAction(formData: FormData): Promise<void> {
  const path = "/admin/courses";
  const courseId = String(formData.get("courseId") ?? "").trim();
  const ctx = await adminClient();
  if ("error" in ctx) back(path, "err", ctx.error);
  if (!courseId) back(path, "err", "الكورس غير محدد");
  const { supabase } = ctx;

  const res = await deleteCourseWithCleanup(supabase, courseId);
  if (!res.ok) back(path, "err", res.error);

  revalidatePath("/admin");
  revalidatePath(path);
  revalidatePath("/admin/orders");
  revalidatePath("/admin/assignments");
  revalidatePath("/admin/payouts");
  revalidatePublicCatalog();
  revalidatePath("/dashboard");
  revalidatePath("/teacher");
  const msg =
    res.deleted_orders > 0
      ? `تم حذف الكورس "${res.course_title}" و${res.deleted_orders} طلب شراء مرتبط بيه — التحويلات السابقة محفوظة`
      : `تم حذف الكورس "${res.course_title}"`;
  back(path, "msg", msg);
}

// ---------- إدارة الواجبات والتسليمات (كل الكورسات) ----------

const ADMIN_ASSIGNMENTS_PATH = "/admin/assignments";

type AdminAssignmentRowLite = {
  id: string;
  course_id: string;
  title: string;
  max_grade: number;
  attachment_url: string | null;
};

async function loadAssignmentForAdmin(
  supabase: Awaited<ReturnType<typeof createClient>>,
  assignmentId: string,
  path: string,
): Promise<AdminAssignmentRowLite> {
  const { data, error } = await supabase
    .from("assignments")
    .select("id, course_id, title, max_grade, attachment_url")
    .eq("id", assignmentId)
    .maybeSingle();
  if (error) {
    if (assignmentSchemaMissing(error)) back(path, "err", ASSIGN_PATCH_MSG);
    back(path, "err", "تعذر تحميل الواجب، حاول تاني");
  }
  if (!data) back(path, "err", "الواجب مش موجود — يمكن اتحذف");
  const row = data as AdminAssignmentRowLite;
  return {
    id: row.id,
    course_id: row.course_id,
    title: row.title,
    max_grade: Number(row.max_grade ?? 100),
    attachment_url: row.attachment_url ?? null,
  };
}

export async function adminCreateAssignmentAction(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "").trim();
  const ctx = await adminClient();
  if ("error" in ctx) back(ADMIN_ASSIGNMENTS_PATH, "err", ctx.error);
  const { supabase } = ctx;
  if (!courseId) back(ADMIN_ASSIGNMENTS_PATH, "err", "اختار الكورس");

  const { data: course, error: courseErr } = await supabase
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .maybeSingle();
  if (courseErr || !course) back(ADMIN_ASSIGNMENTS_PATH, "err", "الكورس مش موجود");

  const parsed = parseAssignmentFields(formData);
  if (!parsed.ok) back(ADMIN_ASSIGNMENTS_PATH, "err", parsed.error);
  const v = parsed.value;

  const linkParsed = parseAttachmentLink(formData);
  if (!linkParsed.ok) back(ADMIN_ASSIGNMENTS_PATH, "err", linkParsed.error);
  const attachmentLink = linkParsed.value;
  const file = formData.get("attachmentFile");
  const hasFile = file instanceof File && file.size > 0;
  if (hasFile && attachmentLink) back(ADMIN_ASSIGNMENTS_PATH, "err", BOTH_ATTACH_MSG);

  let attachmentUrl: string | null = attachmentLink;
  if (hasFile && file instanceof File) {
    const up = await uploadAssignmentAttachment(supabase, courseId, file);
    if (!up.ok) back(ADMIN_ASSIGNMENTS_PATH, "err", up.error);
    attachmentUrl = up.path;
  }

  const { count } = await supabase
    .from("assignments")
    .select("id", { count: "exact", head: true })
    .eq("course_id", courseId);
  const { data, error } = await supabase
    .from("assignments")
    .insert({
      course_id: courseId,
      title: v.title,
      description: v.description,
      attachment_url: attachmentUrl,
      due_at: v.dueAt,
      max_grade: v.maxGrade,
      is_published: v.isPublished,
      position: count ?? 0,
    })
    .select("id")
    .single();

  if (error || !data) {
    if (attachmentUrl && !/^https?:\/\//i.test(attachmentUrl)) {
      await removeStorageObjects(supabase, "course-files", [attachmentUrl]);
    }
    if (assignmentSchemaMissing(error)) back(ADMIN_ASSIGNMENTS_PATH, "err", ASSIGN_PATCH_MSG);
    const msg = (error?.message ?? "").toLowerCase();
    if (msg.includes("row-level security") || msg.includes("row level security")) {
      back(ADMIN_ASSIGNMENTS_PATH, "err", "مش مسموح بإضافة واجب للكورس ده");
    }
    back(ADMIN_ASSIGNMENTS_PATH, "err", "تعذر إنشاء الواجب، حاول تاني");
  }

  revalidatePath(ADMIN_ASSIGNMENTS_PATH);
  revalidatePath(`/admin/assignments/${data.id}`);
  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath(`/learn/${courseId}`);
  redirect(
    `/admin/assignments/${data.id}?msg=${encodeURIComponent("تم إنشاء الواجب ✅ — تقدر تعدّل بياناته وتصحح تسليمات الطلبة من هنا")}`,
  );
}

export async function adminUpdateAssignmentAction(formData: FormData): Promise<void> {
  const assignmentId = String(formData.get("assignmentId") ?? "").trim();
  const ctx = await adminClient();
  if ("error" in ctx) back(ADMIN_ASSIGNMENTS_PATH, "err", ctx.error);
  if (!assignmentId) back(ADMIN_ASSIGNMENTS_PATH, "err", "الواجب غير محدد");
  const { supabase } = ctx;
  const path = `/admin/assignments/${assignmentId}`;

  const assignment = await loadAssignmentForAdmin(supabase, assignmentId, path);

  const parsed = parseAssignmentFields(formData);
  if (!parsed.ok) back(path, "err", parsed.error);
  const v = parsed.value;

  const linkParsed = parseAttachmentLink(formData);
  if (!linkParsed.ok) back(path, "err", linkParsed.error);
  const attachmentLink = linkParsed.value;
  const file = formData.get("attachmentFile");
  const hasFile = file instanceof File && file.size > 0;
  if (hasFile && attachmentLink) back(path, "err", BOTH_ATTACH_MSG);

  // منع تقليل الدرجة العظمى عن أي درجة متصححة بالفعل
  if (v.maxGrade !== assignment.max_grade) {
    const { data: gradedRows, error: gradedErr } = await supabase
      .from("assignment_submissions")
      .select("grade")
      .eq("assignment_id", assignmentId)
      .not("grade", "is", null);
    if (gradedErr) {
      if (assignmentSchemaMissing(gradedErr)) back(path, "err", ASSIGN_PATCH_MSG);
      back(path, "err", "تعذر التحقق من الدرجات الموجودة، حاول تاني");
    }
    const grades = ((gradedRows ?? []) as Array<{ grade: number | string | null }>).map(
      (r) => r.grade,
    );
    if (hasGradeAboveMax(grades, v.maxGrade)) back(path, "err", MAX_GRADE_BELOW_GRADES_MSG);
  }

  const oldAttachment = assignment.attachment_url;
  let attachmentUrl: string | null = oldAttachment;
  const removeAttachment =
    formData.get("removeAttachment") === "on" || formData.get("removeAttachment") === "1";
  if (removeAttachment) attachmentUrl = null;
  if (attachmentLink) attachmentUrl = attachmentLink;

  if (hasFile && file instanceof File) {
    const up = await uploadAssignmentAttachment(supabase, assignment.course_id, file);
    if (!up.ok) back(path, "err", up.error);
    attachmentUrl = up.path;
  }

  const { error } = await supabase
    .from("assignments")
    .update({
      title: v.title,
      description: v.description,
      attachment_url: attachmentUrl,
      due_at: v.dueAt,
      max_grade: v.maxGrade,
      is_published: v.isPublished,
    })
    .eq("id", assignmentId);

  if (error) {
    if (attachmentUrl && attachmentUrl !== oldAttachment && !/^https?:\/\//i.test(attachmentUrl)) {
      await removeStorageObjects(supabase, "course-files", [attachmentUrl]);
    }
    if (assignmentSchemaMissing(error)) back(path, "err", ASSIGN_PATCH_MSG);
    back(path, "err", "تعذر حفظ تعديلات الواجب، حاول تاني");
  }

  if (oldAttachment && oldAttachment !== attachmentUrl && !/^https?:\/\//i.test(oldAttachment)) {
    await removeStorageObjects(supabase, "course-files", [oldAttachment]);
  }

  revalidatePath(path);
  revalidatePath(ADMIN_ASSIGNMENTS_PATH);
  revalidatePath(`/teacher/assignments/${assignmentId}`);
  revalidatePath(`/teacher/courses/${assignment.course_id}`);
  revalidatePath(`/learn/${assignment.course_id}`);
  back(path, "msg", "تم حفظ تعديلات الواجب ✅");
}

export async function adminDeleteAssignmentAction(formData: FormData): Promise<void> {
  const assignmentId = String(formData.get("assignmentId") ?? "").trim();
  const ctx = await adminClient();
  if ("error" in ctx) back(ADMIN_ASSIGNMENTS_PATH, "err", ctx.error);
  if (!assignmentId) back(ADMIN_ASSIGNMENTS_PATH, "err", "الواجب غير محدد");
  const { supabase } = ctx;

  const assignment = await loadAssignmentForAdmin(supabase, assignmentId, ADMIN_ASSIGNMENTS_PATH);

  const { data: subRows } = await supabase
    .from("assignment_submissions")
    .select("file_url")
    .eq("assignment_id", assignmentId);
  const submissionPaths = ((subRows ?? []) as Array<{ file_url: string | null }>)
    .map((s) => s.file_url ?? "")
    .filter(Boolean);

  const { error } = await supabase.from("assignments").delete().eq("id", assignmentId);
  if (error) {
    if (assignmentSchemaMissing(error)) back(ADMIN_ASSIGNMENTS_PATH, "err", ASSIGN_PATCH_MSG);
    back(ADMIN_ASSIGNMENTS_PATH, "err", "تعذر حذف الواجب، حاول تاني");
  }

  await cleanupAssignmentStorage(supabase, {
    assignmentId,
    attachmentUrl: assignment.attachment_url,
    submissionPaths,
  });

  revalidatePath(ADMIN_ASSIGNMENTS_PATH);
  revalidatePath(`/admin/assignments/${assignmentId}`);
  revalidatePath(`/teacher/courses/${assignment.course_id}`);
  revalidatePath(`/learn/${assignment.course_id}`);
  revalidatePath("/teacher");
  back(ADMIN_ASSIGNMENTS_PATH, "msg", `تم حذف الواجب "${assignment.title}"`);
}

export async function adminGradeAssignmentSubmissionAction(formData: FormData): Promise<void> {
  const assignmentId = String(formData.get("assignmentId") ?? "").trim();
  const submissionId = String(formData.get("submissionId") ?? "").trim();
  const gradeRaw = String(formData.get("grade") ?? "").trim();
  const feedback = String(formData.get("feedback") ?? "").trim();

  const ctx = await adminClient();
  if ("error" in ctx) back(ADMIN_ASSIGNMENTS_PATH, "err", ctx.error);
  const { session, supabase } = ctx;
  if (!assignmentId) back(ADMIN_ASSIGNMENTS_PATH, "err", "الواجب غير محدد");
  const path = `/admin/assignments/${assignmentId}`;
  const assignment = await loadAssignmentForAdmin(supabase, assignmentId, path);
  if (!submissionId) back(path, "err", "التسليم غير محدد");

  const gradeParsed = validateAssignmentGrade(gradeRaw, assignment.max_grade);
  if (!gradeParsed.ok) back(path, "err", gradeParsed.error);
  if (feedback.length > 2000) back(path, "err", "التقييم طويل جدًا (2000 حرف كحد أقصى)");

  const { data: updated, error } = await supabase
    .from("assignment_submissions")
    .update({
      grade: gradeParsed.grade,
      feedback: feedback || null,
      reviewed_at: new Date().toISOString(),
      reviewed_by: session.userId,
    })
    .eq("id", submissionId)
    .eq("assignment_id", assignmentId)
    .select("id");

  if (error) {
    if (assignmentSchemaMissing(error)) back(path, "err", ASSIGN_PATCH_MSG);
    back(path, "err", "تعذر حفظ الدرجة والتقييم، حاول تاني");
  }
  if (!updated || updated.length === 0) back(path, "err", "التسليم مش موجود أو مش تابع للواجب ده");

  revalidatePath(path);
  revalidatePath(ADMIN_ASSIGNMENTS_PATH);
  revalidatePath(`/teacher/assignments/${assignmentId}`);
  revalidatePath(`/learn/${assignment.course_id}`);
  revalidatePath(`/learn/${assignment.course_id}/assignments/${assignmentId}`);
  back(path, "msg", "تم حفظ الدرجة والتقييم ✅ — الطالب هيشوفهم على طول");
}
