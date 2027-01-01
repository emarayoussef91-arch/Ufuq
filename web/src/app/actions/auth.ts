"use server";

import { randomInt } from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { resolvePublicSignupTenantId } from "@/lib/utils/tenant";
import { DEMO_COOKIE, DEMO_USERS, isDemoRole, type DemoRole } from "@/lib/demo/demo-auth";
import { normalizeEgyptPhone, toE164 } from "@/lib/utils/phone";
import { isWhatsAppConfigured, sendWhatsAppCode } from "@/lib/services/whatsapp";
import { WHATSAPP_OTP_ENABLED } from "@/lib/utils/whatsapp-config";
import { resolvePostAuthDestination } from "@/lib/utils/safe-redirect";
import { getSiteUrl } from "@/lib/utils/site-url";
import { hashCode } from "@/lib/utils/otp";

export type AuthResult = {
  ok: boolean;
  error?: string;
  role?: string;
  needsConfirm?: boolean;
  /** مطلوب تسجيل الدخول يدويًا بعد التفعيل (لو الجلسة التلقائية فشلت) */
  needsLogin?: boolean;
  /** بيانات صفحة التفعيل */
  verifyTarget?: string;
  verifyChannel?: "email" | "whatsapp";
  verifyKind?: "email" | "phone";
};

const WHATSAPP_OTP_OFF_ERR =
  "كود التفعيل حاليًا بيتبعت على البريد الإلكتروني بس — سجّل ببريدك الإلكتروني وهنبعتلك الكود عليه.";

const DEMO_ERR = "الوضع التجريبي شغال دلوقتي — اختر حساب تجريبي من الأزرار تحت.";
function whatsappNotReady(): string {
  if (!isWhatsAppConfigured()) {
    return "إرسال الكود على واتساب (أو التسجيل بالموبايل) محتاج مفاتيح واتساب: ULTRAMSG_INSTANCE_ID و ULTRAMSG_TOKEN (أو مفاتيح Meta) في إعدادات Vercel / .env.local — أو اختار «الإيميل» مؤقتًا.";
  }
  return "إرسال الكود على واتساب محتاج SUPABASE_SERVICE_ROLE_KEY في إعدادات Vercel / .env.local (من Supabase → Project Settings → API Keys) — أو اختار «الإيميل» مؤقتًا.";
}

function isEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

/** إيميل داخلي ثابت لمستخدمي التليفون (عشان Supabase Auth) */
function phoneLoginEmail(local: string): string {
  return `${local}@phone.ufuq.app`;
}

function genCode(): string {
  return String(randomInt(0, 1000000)).padStart(6, "0");
}

// ============================================================
//  تسجيل الدخول (بالإيميل أو رقم الموبايل)
// ============================================================
export async function signInAction(identifier: string, password: string): Promise<AuthResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: DEMO_ERR };
  const raw = identifier.trim();
  if (!raw || !password) {
    return {
      ok: false,
      error: WHATSAPP_OTP_ENABLED
        ? "اكتب البريد الإلكتروني أو رقم الموبايل وكلمة المرور"
        : "اكتب البريد الإلكتروني وكلمة المرور",
    };
  }

  const supabase = await createClient();
  const byEmail = raw.includes("@");
  if (!WHATSAPP_OTP_ENABLED && !byEmail) {
    return { ok: false, error: "تسجيل الدخول حاليًا بالبريد الإلكتروني بس — اكتب بريدك الإلكتروني" };
  }
  let emailToUse = raw.toLowerCase();
  if (!byEmail) {
    const local = normalizeEgyptPhone(raw);
    if (!local) return { ok: false, error: "رقم الموبايل مش صحيح — اكتبه زي ما هو: 01xxxxxxxxx" };
    emailToUse = phoneLoginEmail(local);
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email: emailToUse, password });
  if (error || !data.user) {
    const msg = (error?.message ?? "").toLowerCase();
    if (msg.includes("invalid login")) {
      return {
        ok: false,
        error: byEmail ? "البريد الإلكتروني أو كلمة المرور غلط" : "رقم الموبايل أو كلمة المرور غلط",
      };
    }
    if (msg.includes("email not confirmed") || msg.includes("not confirmed")) {
      return {
        ok: false,
        error: byEmail
          ? "لازم تفعّل حسابك بالكود اللي وصلك على بريدك الأول"
          : "لازم تفعّل حسابك بكود التفعيل اللي وصلك على واتساب الأول",
      };
    }
    return { ok: false, error: "تعذر تسجيل الدخول، حاول تاني" };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();
  return { ok: true, role: (profile?.role as string | undefined) ?? "student" };
}

// ============================================================
//  إنشاء حساب جديد
//  identifier: email | phone   (يسجل بإيه)
//  codeChannel: email | whatsapp  (كود التفعيل يوصله فين)
// ============================================================
export type SignUpInput = {
  fullName: string;
  role: "student" | "teacher";
  password: string;
  identifier: "email" | "phone";
  email?: string;
  phone?: string;
  guardianPhone?: string;
  codeChannel: "email" | "whatsapp";
  next?: string;
};

export async function signUpAction(input: SignUpInput): Promise<AuthResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: DEMO_ERR };
  // مؤقتًا: كود التفعيل على الإيميل فقط (التسجيل بالموبايل/واتساب مقفول)
  if (!WHATSAPP_OTP_ENABLED && (input.identifier !== "email" || input.codeChannel !== "email")) {
    return { ok: false, error: WHATSAPP_OTP_OFF_ERR };
  }

  const fullName = input.fullName.trim();
  const role: "student" | "teacher" = input.role === "teacher" ? "teacher" : "student";
  const identifier: "email" | "phone" = input.identifier === "phone" ? "phone" : "email";
  // التسجيل بالتليفون الكود بيتبعت على واتساب إجباريًا
  const codeChannel: "email" | "whatsapp" =
    identifier === "phone" ? "whatsapp" : input.codeChannel === "whatsapp" ? "whatsapp" : "email";
  const password = input.password;

  if (!fullName) return { ok: false, error: "اكتب اسمك الكامل" };
  if (!password) return { ok: false, error: "اكتب كلمة المرور" };

  const email = (input.email ?? "").trim().toLowerCase();
  const phoneLocal = input.phone?.trim() ? normalizeEgyptPhone(input.phone) : null;
  if (input.phone?.trim() && !phoneLocal) {
    return { ok: false, error: "رقم الموبايل مش صحيح — اكتبه بصيغة 01xxxxxxxxx" };
  }

  if (identifier === "email") {
    if (!isEmail(email)) return { ok: false, error: "اكتب بريد إلكتروني صحيح" };
  } else if (!phoneLocal) {
    return { ok: false, error: "اكتب رقم موبايل مصري صحيح (مثال: 01012345678)" };
  }

  let guardianLocal: string | null = null;
  if (role === "student") {
    if (!input.guardianPhone?.trim()) return { ok: false, error: "اكتب رقم موبايل ولي الأمر" };
    guardianLocal = normalizeEgyptPhone(input.guardianPhone);
    if (!guardianLocal)
      return { ok: false, error: "رقم ولي الأمر مش صحيح — اكتبه بصيغة 01xxxxxxxxx" };
  }

  if (codeChannel === "whatsapp" && !phoneLocal) {
    return { ok: false, error: "عشان نبعت الكود على واتساب لازم تكتب رقم الموبايل بتاعك" };
  }

  // ---------- المسار 1: تسجيل بالإيميل + الكود على الإيميل (Supabase Email OTP) ----------
  if (identifier === "email" && codeChannel === "email") {
    const supabase = await createClient();
    const origin = await siteOrigin();
    const defaultNext = role === "teacher" ? "/teacher" : "/dashboard";
    const nextPath = resolvePostAuthDestination(role, input.next, defaultNext);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        data: {
          full_name: fullName,
          phone: phoneLocal,
          guardian_phone: guardianLocal,
          contact_email: email,
          role,
        },
      },
    });
    if (error) {
      return { ok: false, error: mapSignupError(error.message) };
    }
    if (!data.session) {
      return {
        ok: true,
        needsConfirm: true,
        verifyTarget: email,
        verifyChannel: "email",
        verifyKind: "email",
      };
    }
    return { ok: true, role };
  }

  // ---------- المسار 2: تسجيل بالتليفون أو الكود على واتساب (كود 6 أرقام من عندنا) ----------
  if (!isWhatsAppConfigured()) return { ok: false, error: whatsappNotReady() };
  // Public signup has no session; tenant comes from server config only (never form input).
  const tenantId = resolvePublicSignupTenantId();
  const adminCtx = createAdminClient(tenantId);
  if (!adminCtx) return { ok: false, error: whatsappNotReady() };
  const { client: admin } = adminCtx;

  const loginEmail = identifier === "phone" ? phoneLoginEmail(phoneLocal as string) : email;
  const target = identifier === "phone" ? (phoneLocal as string) : email;
  const phoneE164 = phoneLocal ? toE164(phoneLocal) : null;

  // منع التكرار (في نفس الـ tenant بس)
  if (identifier === "email") {
    const { data: existing } = await admin
      .from("profiles")
      .select("id")
      .eq("tenant_id", adminCtx.tenantId)
      .eq("email", email)
      .limit(1)
      .maybeSingle();
    if (existing) return { ok: false, error: "الإيميل ده مسجّل بالفعل — جرّب تسجيل الدخول" };
  } else {
    const { data: existing } = await admin
      .from("profiles")
      .select("id")
      .eq("tenant_id", adminCtx.tenantId)
      .eq("phone", phoneLocal)
      .limit(1)
      .maybeSingle();
    if (existing) return { ok: false, error: "رقم الموبايل ده مسجّل بالفعل — جرّب تسجيل الدخول" };
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: loginEmail,
    password,
    email_confirm: false,
    user_metadata: {
      full_name: fullName,
      phone: phoneLocal,
      guardian_phone: guardianLocal,
      contact_email: identifier === "email" ? email : null,
      role,
    },
  });

  if (createError || !created?.user) {
    const msg = (createError?.message ?? "").toLowerCase();
    if (msg.includes("already") || msg.includes("registered") || msg.includes("exists")) {
      return {
        ok: false,
        error:
          identifier === "email"
            ? "الإيميل ده مسجّل بالفعل — جرّب تسجيل الدخول"
            : "رقم الموبايل ده مسجّل بالفعل — جرّب تسجيل الدخول",
      };
    }
    if (msg.includes("password"))
      return { ok: false, error: "كلمة المرور غير مقبولة — جرّب كلمة تانية" };
    return { ok: false, error: "تعذر إنشاء الحساب، حاول تاني" };
  }

  const userId = created.user.id;
  const code = genCode();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const { error: codeError } = await admin.from("verification_codes").insert({
    tenant_id: adminCtx.tenantId,
    user_id: userId,
    target,
    channel: "whatsapp",
    login_email: loginEmail,
    phone_e164: phoneE164,
    code: hashCode(code),
    expires_at: expiresAt,
  });
  if (codeError) {
    try {
      await admin.auth.admin.deleteUser(userId);
    } catch {
      // تجاهل
    }
    return {
      ok: false,
      error: "قاعدة البيانات محتاجة تحديث patch_platform_updates.sql عشان أكواد واتساب تشتغل",
    };
  }

  const sent = await sendWhatsAppCode(phoneE164 as string, code);
  if (!sent) {
    // نرجع الحساب عشان المستخدم يقدر يعيد المحاولة
    await admin
      .from("verification_codes")
      .delete()
      .eq("tenant_id", adminCtx.tenantId)
      .eq("user_id", userId);
    try {
      await admin.auth.admin.deleteUser(userId);
    } catch {
      // تجاهل
    }
    return {
      ok: false,
      error: "تعذر إرسال الكود على واتساب — اتأكد من الرقم وحاول تاني أو استخدم الإيميل",
    };
  }

  return {
    ok: true,
    needsConfirm: true,
    verifyTarget: target,
    verifyChannel: "whatsapp",
    verifyKind: identifier,
  };
}

function mapSignupError(message: string | undefined): string {
  const msg = (message ?? "").toLowerCase();
  if (msg.includes("already registered") || msg.includes("already exists")) {
    return "الإيميل ده مسجّل بالفعل — جرّب تسجيل الدخول";
  }
  if (msg.includes("password")) return "كلمة المرور قصيرة أو غير مقبولة — جرّب كلمة أطول";
  if (msg.includes("rate") || msg.includes("too many")) return "حاولت كتير — استنى شوية وحاول تاني";
  return "تعذر إنشاء الحساب، حاول تاني";
}

// ============================================================
//  تفعيل الحساب بكود الإيميل (Supabase OTP)
// ============================================================
export async function verifyEmailCodeAction(email: string, code: string): Promise<AuthResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: DEMO_ERR };
  const cleanEmail = email.trim().toLowerCase();
  const cleanCode = code.replace(/\s+/g, "");
  if (!cleanEmail || !cleanEmail.includes("@"))
    return { ok: false, error: "اكتب بريد إلكتروني صحيح" };
  if (!/^\d{6}$/.test(cleanCode)) return { ok: false, error: "كود التفعيل 6 أرقام — اكتبه كامل" };

  const supabase = await createClient();
  let data: { user?: { id: string } | null } | null = null;
  let error: { message?: string } | null = null;

  const first = await supabase.auth.verifyOtp({
    email: cleanEmail,
    token: cleanCode,
    type: "signup",
  });
  data = first.data;
  error = first.error;

  // بعض إعدادات Supabase بتبعت الكود بنوع "email" بدل "signup" — نجربها كمان
  if (error) {
    const second = await supabase.auth.verifyOtp({
      email: cleanEmail,
      token: cleanCode,
      type: "email",
    });
    if (!second.error && second.data?.user) {
      data = second.data;
      error = null;
    }
  }

  if (error || !data?.user?.id) {
    const msg = (error?.message ?? "").toLowerCase();
    if (msg.includes("expired"))
      return { ok: false, error: "الكود انتهت صلاحيته — اطلب كود جديد من تحت" };
    if (msg.includes("rate") || msg.includes("too many"))
      return { ok: false, error: "حاولت كتير — استنى شوية وحاول تاني" };
    if (msg.includes("invalid") || msg.includes("incorrect"))
      return { ok: false, error: "الكود غلط — اتأكد من الأرقام اللي في الإيميل" };
    return { ok: false, error: "تعذر تفعيل الحساب، حاول تاني أو اطلب كود جديد" };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();
  return { ok: true, role: (profile?.role as string | undefined) ?? "student" };
}

/** إعادة إرسال كود التفعيل على الإيميل */
export async function resendVerificationCodeAction(email: string): Promise<AuthResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: DEMO_ERR };
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@"))
    return { ok: false, error: "اكتب بريد إلكتروني صحيح" };

  const supabase = await createClient();
  const origin = await siteOrigin();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: cleanEmail,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent("/dashboard")}`,
    },
  });
  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (msg.includes("rate") || msg.includes("too many")) {
      return { ok: false, error: "استنى دقيقة قبل ما تطلب كود جديد" };
    }
    if (msg.includes("already confirmed") || msg.includes("already verified")) {
      return { ok: false, error: "الحساب ده اتفعّل بالفعل — سجّل دخولك على طول" };
    }
    return { ok: false, error: "تعذر إرسال كود جديد، حاول تاني" };
  }
  return { ok: true };
}

// ============================================================
//  تفعيل الحساب بكود واتساب (المخصص — للتسجيل بالتليفون أو إرسال الكود على واتساب)
// ============================================================
export async function verifyCustomCodeAction(target: string, code: string): Promise<AuthResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: DEMO_ERR };
  if (!WHATSAPP_OTP_ENABLED) {
    return {
      ok: false,
      error:
        "تفعيل الحساب بكود واتساب متوقف مؤقتًا — كود التفعيل حاليًا بيتبعت على البريد الإلكتروني بس.",
    };
  }
  // Verification has no session yet; tenant comes from server config only (never client input).
  const tenantId = resolvePublicSignupTenantId();
  const adminCtx = createAdminClient(tenantId);
  if (!adminCtx) return { ok: false, error: whatsappNotReady() };
  const { client: admin } = adminCtx;

  const raw = target.trim();
  const cleanTarget = raw.includes("@") ? raw.toLowerCase() : (normalizeEgyptPhone(raw) ?? raw);
  const cleanCode = code.replace(/\s+/g, "");
  if (!cleanTarget) return { ok: false, error: "اكتب الإيميل أو رقم الموبايل اللي سجّلت بيه" };
  if (!/^\d{6}$/.test(cleanCode)) return { ok: false, error: "كود التفعيل 6 أرقام — اكتبه كامل" };

  const MSG_MISSING = "مفيش كود تفعيل متبعت للبيانات دي — اطلب كود جديد أو سجّل حساب جديد";
  const MSG_CONSUMED = "الحساب ده اتفعّل بالفعل — سجّل دخولك على طول";
  const MSG_EXPIRED = "الكود انتهت صلاحيته — اطلب كود جديد من تحت";
  const MSG_LOCKED = "حاولت كتير — اطلب كود جديد من تحت";
  const MSG_WRONG = "الكود غلط — اتأكد من الأرقام اللي وصلك على واتساب";

  type VerifyResult = {
    status?: string;
    user_id?: string;
    login_email?: string;
  };
  type CodeRow = {
    id: number;
    user_id: string;
    target: string;
    login_email: string;
    code: string;
    attempts: number;
    expires_at: string;
    consumed_at: string | null;
  };

  // Atomic verification (row lock + attempt increment + consume in one transaction) via
  // verify_verification_code(), executable only by the service role. This closes the race
  // where parallel requests all read attempts = 0 against a 6-digit code.
  let codeRow: { user_id: string; login_email: string } | null = null;
  const { data: verifyData, error: verifyError } = await admin.rpc("verify_verification_code", {
    p_tenant_id: adminCtx.tenantId,
    p_target: cleanTarget,
    p_code: cleanCode,
  });

  if (!verifyError && verifyData && typeof verifyData === "object") {
    const result = verifyData as VerifyResult;
    if (result.status === "ok" && result.user_id && result.login_email) {
      codeRow = { user_id: result.user_id, login_email: result.login_email };
    } else if (result.status === "consumed") {
      return { ok: false, error: MSG_CONSUMED };
    } else if (result.status === "expired") {
      return { ok: false, error: MSG_EXPIRED };
    } else if (result.status === "locked") {
      return { ok: false, error: MSG_LOCKED };
    } else if (result.status === "wrong") {
      return { ok: false, error: MSG_WRONG };
    } else {
      return { ok: false, error: MSG_MISSING };
    }
  } else {
    const missingFunction =
      !!verifyError &&
      (verifyError.code === "PGRST202" ||
        /could not find the function|schema cache/i.test(verifyError.message ?? ""));
    if (!missingFunction) {
      console.error("verify_verification_code failed:", verifyError?.message ?? "unknown");
      return { ok: false, error: "تعذر التحقق من الكود، حاول تاني" };
    }

    // Fallback for databases where supabase/migrations/patch_security_audit.sql has not been applied yet.
    // Still accepts both hashed rows (new app code) and legacy plaintext rows.
    const { data: row } = await admin
      .from("verification_codes")
      .select("*")
      .eq("tenant_id", adminCtx.tenantId)
      .eq("target", cleanTarget)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const stored = row as CodeRow | null;
    if (!stored) return { ok: false, error: MSG_MISSING };
    if (stored.consumed_at) return { ok: false, error: MSG_CONSUMED };
    if (new Date(stored.expires_at).getTime() < Date.now())
      return { ok: false, error: MSG_EXPIRED };
    if (stored.attempts >= 5) return { ok: false, error: MSG_LOCKED };
    const expectedHash = hashCode(cleanCode);
    if (stored.code !== expectedHash && stored.code !== cleanCode) {
      await admin
        .from("verification_codes")
        .update({ attempts: stored.attempts + 1 })
        .eq("tenant_id", adminCtx.tenantId)
        .eq("id", stored.id);
      return { ok: false, error: MSG_WRONG };
    }
    await admin
      .from("verification_codes")
      .update({ consumed_at: new Date().toISOString() })
      .eq("tenant_id", adminCtx.tenantId)
      .eq("id", stored.id);
    codeRow = { user_id: stored.user_id, login_email: stored.login_email };
  }
  if (!codeRow) return { ok: false, error: MSG_MISSING };

  await admin.auth.admin.updateUserById(codeRow.user_id, { email_confirm: true });

  const { data: profile } = await admin
    .from("profiles")
    .select("role")
    .eq("tenant_id", adminCtx.tenantId)
    .eq("id", codeRow.user_id)
    .maybeSingle();
  const role = (profile?.role as string | undefined) ?? "student";

  // توليد جلسة دخول تلقائية للمستخدم بعد التفعيل
  try {
    const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: codeRow.login_email,
    });
    const hashedToken = linkData?.properties?.hashed_token;
    if (!linkError && hashedToken) {
      const supabase = await createClient();
      const { error: otpError } = await supabase.auth.verifyOtp({
        token_hash: hashedToken,
        type: "magiclink",
      });
      if (!otpError) return { ok: true, role };
    }
  } catch {
    // لو الجلسة التلقائية فشلت نكمّل ونخليه يسجل دخول يدوي
  }

  return { ok: true, role, needsLogin: true };
}

/** إعادة إرسال كود واتساب */
export async function resendCustomCodeAction(target: string): Promise<AuthResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: DEMO_ERR };
  if (!WHATSAPP_OTP_ENABLED) {
    return {
      ok: false,
      error:
        "إرسال الكود على واتساب متوقف مؤقتًا — كود التفعيل حاليًا بيتبعت على البريد الإلكتروني بس.",
    };
  }
  if (!isWhatsAppConfigured()) return { ok: false, error: whatsappNotReady() };
  // Resend has no session yet; tenant comes from server config only (never client input).
  const tenantId = resolvePublicSignupTenantId();
  const adminCtx = createAdminClient(tenantId);
  if (!adminCtx) return { ok: false, error: whatsappNotReady() };
  const { client: admin } = adminCtx;

  const raw = target.trim();
  const cleanTarget = raw.includes("@") ? raw.toLowerCase() : (normalizeEgyptPhone(raw) ?? raw);
  if (!cleanTarget) return { ok: false, error: "اكتب الإيميل أو رقم الموبايل اللي سجّلت بيه" };

  const { data: row } = await admin
    .from("verification_codes")
    .select("*")
    .eq("tenant_id", adminCtx.tenantId)
    .eq("target", cleanTarget)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  type CodeRow = {
    user_id: string;
    target: string;
    channel: string;
    login_email: string;
    phone_e164: string | null;
    consumed_at: string | null;
    created_at: string;
  };
  const last = row as CodeRow | null;
  if (!last) return { ok: false, error: "مفيش كود قديم — سجّل حساب جديد الأول" };
  if (last.consumed_at) return { ok: false, error: "الحساب ده اتفعّل بالفعل — سجّل دخولك على طول" };
  if (Date.now() - new Date(last.created_at).getTime() < 60 * 1000) {
    return { ok: false, error: "استنى دقيقة قبل ما تطلب كود جديد" };
  }
  if (!last.phone_e164) return { ok: false, error: "مفيش رقم واتساب محفوظ للحساب ده" };

  // Daily cap (SEC-09): prevent WhatsApp/SMS bombing and cost abuse per target.
  const MAX_OTP_PER_DAY = 5;
  const dayAgoIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count: recentCount } = await admin
    .from("verification_codes")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", adminCtx.tenantId)
    .eq("target", cleanTarget)
    .gte("created_at", dayAgoIso);
  if ((recentCount ?? 0) >= MAX_OTP_PER_DAY) {
    return {
      ok: false,
      error: "تجاوزت الحد اليومي لإرسال كود التفعيل — جرّب تاني بعد 24 ساعة أو تواصل مع الدعم.",
    };
  }

  const code = genCode();
  const { error: insertError } = await admin.from("verification_codes").insert({
    tenant_id: adminCtx.tenantId,
    user_id: last.user_id,
    target: last.target,
    channel: "whatsapp",
    login_email: last.login_email,
    phone_e164: last.phone_e164,
    code: hashCode(code),
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
  });
  if (insertError) return { ok: false, error: "تعذر إرسال كود جديد، حاول تاني" };

  const sent = await sendWhatsAppCode(last.phone_e164, code);
  if (!sent) return { ok: false, error: "تعذر إرسال الكود على واتساب — حاول تاني بعد شوية" };
  return { ok: true };
}

/**
 * Canonical origin for auth emails (confirmation / password reset links).
 * Uses trusted server config only — never the spoofable Origin / Host headers —
 * so an attacker cannot make reset emails point at their own domain.
 */
function siteOrigin(): string {
  return getSiteUrl();
}

export async function requestPasswordResetAction(email: string): Promise<AuthResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: DEMO_ERR };
  if (!email.trim() || !email.includes("@")) return { ok: false, error: "اكتب بريد إلكتروني صحيح" };

  const supabase = await createClient();
  const origin = await siteOrigin();
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });
  if (error) {
    if ((error.message ?? "").toLowerCase().includes("rate")) {
      return { ok: false, error: "جرّبت تطلب لينك كتير — استنى شوية وحاول تاني" };
    }
    return { ok: false, error: "تعذر إرسال لينك الاستعادة، حاول تاني" };
  }
  return { ok: true };
}

export async function updatePasswordAction(password: string): Promise<AuthResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: DEMO_ERR };
  if (!password) return { ok: false, error: "اكتب كلمة المرور الجديدة" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return {
      ok: false,
      error: "لينك الاستعادة انتهت صلاحيته — اطلب لينك جديد من «نسيت كلمة المرور»",
    };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (msg.includes("different") || msg.includes("should be different")) {
      return { ok: false, error: "كلمة المرور الجديدة لازم تكون مختلفة عن القديمة" };
    }
    if (msg.includes("weak") || msg.includes("password"))
      return { ok: false, error: "كلمة المرور ضعيفة — جرّب كلمة أقوى" };
    return { ok: false, error: "تعذر تغيير كلمة المرور، حاول تاني" };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  return { ok: true, role: (profile?.role as string | undefined) ?? "student" };
}

export async function demoSignInAction(role: DemoRole): Promise<AuthResult> {
  if (!isDemoRole(role)) return { ok: false, error: "دور غير معروف" };
  const store = await cookies();
  store.set(DEMO_COOKIE, role, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return { ok: true, role: DEMO_USERS[role].profile.role };
}

export async function signOutAction(): Promise<void> {
  const store = await cookies();
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.auth.signOut();
    } catch {
      // نتجاهل الخطأ ونكمل تسجيل الخروج
    }
  }
  store.delete(DEMO_COOKIE);
  redirect("/login");
}
