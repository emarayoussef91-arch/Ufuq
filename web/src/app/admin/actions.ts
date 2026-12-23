"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { emailHtml, getSiteOrigin, sendEmail } from "@/lib/email";

const DEMO_MSG = "ده وضع تجريبي — اربط Supabase عشان تنفّذ إجراءات الإدارة.";

type AdminCtx =
  | { session: NonNullable<Awaited<ReturnType<typeof getSession>>>; supabase: Awaited<ReturnType<typeof createClient>> }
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

export async function approveTeacherAction(formData: FormData): Promise<void> {
  const path = "/admin/teachers";
  const teacherId = String(formData.get("teacherId") ?? "");
  const approve = String(formData.get("approve") ?? "1") === "1";
  const rate = Number(formData.get("commissionRate") ?? 20);
  const ctx = await adminClient();
  if ("error" in ctx) back(path, "err", ctx.error);
  const { supabase } = ctx;

  if (!teacherId) back(path, "err", "المدرس غير محدد");
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) back(path, "err", "نسبة العمولة لازم تكون بين 0 و 100");

  const { error } = await supabase
    .from("teacher_profiles")
    .update({ is_approved: approve, commission_rate: rate })
    .eq("id", teacherId);
  if (error) back(path, "err", "تعذر تحديث بيانات المدرس");
  revalidatePath(path);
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
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) back(path, "err", "نسبة العمولة لازم تكون بين 0 و 100");

  const { error } = await supabase.from("teacher_profiles").update({ commission_rate: rate }).eq("id", teacherId);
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
  revalidatePath("/courses");
  back(path, "msg", "تم نشر الكورس وأصبح متاح للطلبة ✅");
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
    .select("amount, student:profiles!orders_student_id_fkey(email, full_name), course:courses(id, title, slug)")
    .eq("id", orderId)
    .maybeSingle();
  const info = infoRaw as unknown as
    | {
        amount: number;
        student: { email: string | null; full_name: string } | { email: string | null; full_name: string }[] | null;
        course: { id: string; title: string; slug: string } | { id: string; title: string; slug: string }[] | null;
      }
    | null;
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
      const legacy = await supabase.rpc("admin_review_order", { p_order_id: orderId, p_decision: decision });
      rpcErr = legacy.error;
    }
  } else {
    const res = await supabase.rpc("admin_review_order", { p_order_id: orderId, p_decision: decision });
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
      await supabase.from("orders").update({ notes: `سبب الرفض: ${reason}` }).eq("id", orderId);
    }
  }

  // إشعار الطالب بالإيميل (لو الإيميل متظبط)
  try {
    if (studentInfo?.email) {
      const origin = await getSiteOrigin();
      const courseTitle = courseInfo?.title ?? "الكورس";
      const amount = info ? Number(info.amount) : null;
      if (decision === "paid") {
        await sendEmail({
          to: studentInfo.email,
          subject: "أُفُق — تم تأكيد الدفع وتفعيل الكورس 🎉",
          html: emailHtml({
            title: "تم تأكيد الدفع وتفعيل الكورس 🎉",
            body: `أهلاً <b>${studentInfo.full_name}</b>،<br>تم تأكيد دفعتك لكورس <b>${courseTitle}</b>${amount ? ` بمبلغ <b>${amount} ج.م</b>` : ""}، والكورس بقى متاح في حسابك. ابدأ التعلم من «كورساتي».`,
            ctaLabel: "ابدأ التعلم",
            ctaUrl: courseInfo ? `${origin}/learn/${courseInfo.id}` : `${origin}/dashboard`,
          }),
        });
      } else {
        const reasonHtml = reason ? `<br><b>سبب الرفض:</b> ${reason}` : "";
        await sendEmail({
          to: studentInfo.email,
          subject: "أُفُق — تم رفض طلب الشراء",
          html: emailHtml({
            title: "تم رفض طلب الشراء",
            body: `أهلاً <b>${studentInfo.full_name}</b>،<br>للأسف طلبك لكورس <b>${courseTitle}</b> اترفض لأن الإيصال أو بيانات الدفع غير واضحة أو غير مطابقة.${reasonHtml}<br>تقدر تراجع تفاصيل طلبك وتبعت طلب جديد بإيصال صحيح.`,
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
  back(path, "msg", decision === "paid" ? "تم تأكيد الدفع وتفعيل الكورس للطالب ✅" : "تم رفض الطلب");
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
      const methodText = method ? ` عن طريق <b>${method}</b>` : "";
      const refText = reference ? ` (رقم مرجعي: <b>${reference}</b>)` : "";
      await sendEmail({
        to: email,
        subject: "أُفُق — تم تحويل أرباحك 💸",
        html: emailHtml({
          title: "تم تحويل أرباحك 💸",
          body: `أهلاً <b>${(teacherProfile?.full_name as string | undefined) ?? "أستاذنا"}</b>،<br>تم تسجيل تحويل بمبلغ <b>${amount} ج.م</b>${methodText}${refText}.<br>تقدر تراجع سجل التحويلات من لوحة المدرس.`,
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

// ---------- الكوبونات ----------

export async function createCouponAction(formData: FormData): Promise<void> {
  const path = "/admin/coupons";
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  const discount = Number(formData.get("discountPercent") ?? 0);
  const courseId = String(formData.get("courseId") ?? "").trim();
  const maxUsesRaw = String(formData.get("maxUses") ?? "").trim();
  const expiresRaw = String(formData.get("expiresAt") ?? "").trim();
  const ctx = await adminClient();
  if ("error" in ctx) back(path, "err", ctx.error);
  const { session, supabase } = ctx;

  if (!code) back(path, "err", "اكتب كود الكوبون");
  if (!Number.isFinite(discount) || discount <= 0 || discount > 100) back(path, "err", "نسبة الخصم لازم تكون بين 1 و 100");

  const maxUses = maxUsesRaw ? Number(maxUsesRaw) : null;
  if (maxUses !== null && (!Number.isFinite(maxUses) || maxUses <= 0)) back(path, "err", "حد الاستخدام غير صحيح");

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
    if ((error.message ?? "").toLowerCase().includes("duplicate")) back(path, "err", "الكود ده موجود بالفعل");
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
  const { error } = await supabase.from("coupons").update({ is_active: active }).eq("id", Number(id));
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

  const { error } = await supabase.from("site_settings").upsert({ id: 1, ...payload }, { onConflict: "id" });
  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (msg.includes("does not exist") || msg.includes("schema cache")) {
      back(path, "err", "جدول إعدادات الدفع لسه مش متفعّل — شغّل ملف patch_settings.sql في Supabase الأول");
    }
    back(path, "err", "تعذر حفظ بيانات الدفع، حاول تاني");
  }

  revalidatePath(path);
  revalidatePath("/", "layout");
  back(path, "msg", "تم حفظ بيانات الدفع ✅ هتظهر للطالب في صفحة الشراء على طول");
}
