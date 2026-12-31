"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/services/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { eligibilityReasonLabel } from "@/lib/utils/certificate-utils";

export type ClaimCertificateResult =
  { ok: true; certificateId: string; alreadyIssued?: boolean } | { ok: false; error: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** إصدار شهادة للطالب بعد التحقق من الاستحقاق على السيرفر (claim_certificate) */
export async function claimCertificateAction(courseId: string): Promise<ClaimCertificateResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "الشهادات متاحة بعد ربط قاعدة البيانات." };
  }
  const id = String(courseId ?? "").trim();
  if (!UUID_RE.test(id)) return { ok: false, error: "الكورس غير محدد" };

  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (session.isDemo)
    return { ok: false, error: "ده وضع تجريبي — الشهادات بتتفعّل بعد ربط Supabase." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("claim_certificate", { p_course_id: id });

  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (
      msg.includes("could not find") ||
      msg.includes("schema cache") ||
      msg.includes("does not exist")
    ) {
      return {
        ok: false,
        error:
          "نظام الشهادات لسه مش متفعّل — الإدارة لازم تشغّل ملف patch_full_platform.sql في Supabase الأول",
      };
    }
    if (msg.includes("logged in")) return { ok: false, error: "لازم تسجّل الدخول الأول" };
    return { ok: false, error: "تعذر إصدار الشهادة، حاول تاني" };
  }

  const row = (data ?? null) as Record<string, unknown> | null;
  if (!row || row.ok !== true) {
    const reason = typeof row?.reason === "string" ? row.reason : null;
    return { ok: false, error: eligibilityReasonLabel(reason) };
  }

  const certificateId = String(row.certificate_id ?? "");
  if (!certificateId) return { ok: false, error: "تعذر إصدار الشهادة، حاول تاني" };

  revalidatePath("/certificates");
  revalidatePath("/dashboard");
  return { ok: true, certificateId, alreadyIssued: Boolean(row.already_issued) };
}
