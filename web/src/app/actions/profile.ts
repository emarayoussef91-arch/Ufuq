"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/services/auth";
import { normalizeEgyptPhone } from "@/lib/utils/phone";

export type ActionResult = { ok: boolean; error?: string };

export async function updateProfileAction(formData: FormData): Promise<ActionResult> {
  const fullName = String(formData.get("fullName") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const guardianRaw = String(formData.get("guardianPhone") ?? "").trim();

  if (!fullName) return { ok: false, error: "الاسم مطلوب" };

  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (session.isDemo)
    return { ok: false, error: "ده وضع تجريبي — اربط Supabase عشان نحفظ بياناتك." };

  const update: Record<string, unknown> = { full_name: fullName, phone: phone || null };

  if (session.profile.role === "student" && formData.has("guardianPhone")) {
    if (guardianRaw) {
      const guardian = normalizeEgyptPhone(guardianRaw);
      if (!guardian) return { ok: false, error: "رقم ولي الأمر مش صحيح — اكتبه بصيغة 01xxxxxxxxx" };
      update.guardian_phone = guardian;
    } else {
      update.guardian_phone = null;
    }
  }

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(update).eq("id", session.userId);
  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (
      msg.includes("guardian_phone") ||
      msg.includes("schema cache") ||
      msg.includes("does not exist")
    ) {
      return {
        ok: false,
        error:
          "حقل رقم ولي الأمر لسه مش متفعّل — شغّل ملف patch_platform_updates.sql في Supabase الأول",
      };
    }
    return { ok: false, error: "تعذر حفظ البيانات، حاول تاني" };
  }

  revalidatePath("/profile");
  revalidatePath("/");
  return { ok: true };
}

export async function changePasswordAction(current: string, next: string): Promise<ActionResult> {
  if (!current || !next) return { ok: false, error: "اكتب كلمة المرور الحالية والجديدة" };

  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (session.isDemo)
    return { ok: false, error: "ده وضع تجريبي — اربط Supabase عشان تغيّر كلمة المرور." };
  if (!session.email)
    return { ok: false, error: "حسابك مش مربوط بإيميل — مش هينفع تغيّر كلمة المرور من هنا" };

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: session.email,
    password: current,
  });
  if (signInError) return { ok: false, error: "كلمة المرور الحالية غلط" };

  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (msg.includes("different"))
      return { ok: false, error: "كلمة المرور الجديدة لازم تكون مختلفة عن القديمة" };
    if (msg.includes("weak") || msg.includes("password"))
      return { ok: false, error: "كلمة المرور ضعيفة — جرّب كلمة أقوى" };
    return { ok: false, error: "تعذر تغيير كلمة المرور، حاول تاني" };
  }

  return { ok: true };
}
