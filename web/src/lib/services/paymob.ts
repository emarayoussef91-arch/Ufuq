import crypto from "node:crypto";
import { createAdminClient, createServiceRoleClient } from "../supabase/admin.ts";
import { resolveTrustedTenantId } from "../utils/tenant.ts";
import { adminEmails, emailHtml, escapeHtml, getSiteOrigin, sendEmail } from "./email.ts";
import { parsePaymobAmountCents } from "../utils/paymob-amount.ts";
import { classifyPaymobTransaction } from "../utils/paymob-event.ts";

const PAYMOB_BASE = "https://accept.paymob.com/api";

/** الدفع الإلكتروني يشتغل بس لما كل المفاتيح (بما فيها service_role) تكون متظبطة */
export function isPaymobConfigured(): boolean {
  return Boolean(
    process.env.PAYMOB_API_KEY &&
    process.env.PAYMOB_INTEGRATION_ID &&
    process.env.PAYMOB_IFRAME_ID &&
    process.env.PAYMOB_HMAC_SECRET &&
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

// ترتيب الحقول المطلوب من Paymob لحساب الـ HMAC
export const PAYMOB_HMAC_FIELDS = [
  "amount_cents",
  "created_at",
  "currency",
  "error_occured",
  "has_parent_transaction",
  "id",
  "integration_id",
  "is_3d_secure",
  "is_auth",
  "is_capture",
  "is_refunded",
  "is_standalone_payment",
  "is_voided",
  "order",
  "owner",
  "pending",
  "source_data.pan",
  "source_data.sub_type",
  "source_data.type",
  "success",
] as const;

function hmacString(flat: Record<string, unknown>): string {
  return PAYMOB_HMAC_FIELDS.map((key) => {
    const v = flat[key];
    if (v === null || v === undefined) return "";
    if (typeof v === "boolean") return v ? "true" : "false";
    return String(v);
  }).join("");
}

export function paymobHmacValid(
  flat: Record<string, unknown>,
  received: string | null | undefined,
): boolean {
  const secret = process.env.PAYMOB_HMAC_SECRET;
  if (!secret || !received) return false;
  const expected = crypto.createHmac("sha512", secret).update(hmacString(flat)).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(received.trim().toLowerCase(), "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** تحويل جسم معاملة Paymob (webhook POST) لخريطة الحقول المطلوبة للـ HMAC */
export function flattenPaymobTransaction(obj: Record<string, unknown>): Record<string, unknown> {
  const order = (obj.order ?? {}) as Record<string, unknown>;
  const source = (obj.source_data ?? {}) as Record<string, unknown>;
  return {
    amount_cents: obj.amount_cents,
    created_at: obj.created_at,
    currency: obj.currency,
    error_occured: obj.error_occured,
    has_parent_transaction: obj.has_parent_transaction,
    id: obj.id,
    integration_id: obj.integration_id,
    is_3d_secure: obj.is_3d_secure,
    is_auth: obj.is_auth,
    is_capture: obj.is_capture,
    is_refunded: obj.is_refunded,
    is_standalone_payment: obj.is_standalone_payment,
    is_voided: obj.is_voided,
    order: order.id ?? obj.order,
    owner: obj.owner,
    pending: obj.pending,
    "source_data.pan": source.pan,
    "source_data.sub_type": source.sub_type,
    "source_data.type": source.type,
    success: obj.success,
  };
}

/** تحويل query params بتاعة صفحة الرجوع (GET) لخريطة الحقول المطلوبة للـ HMAC */
export function flattenPaymobParams(params: URLSearchParams): Record<string, unknown> {
  const flat: Record<string, unknown> = {};
  for (const key of PAYMOB_HMAC_FIELDS) flat[key] = params.get(key) ?? "";
  return flat;
}

type PaymobCheckoutInput = {
  orderId: string;
  amountCents: number;
  courseTitle: string;
  studentName: string;
  studentEmail: string;
  studentPhone: string | null;
  origin: string;
};

export type PaymobCheckoutResult =
  { ok: true; url: string; paymobOrderId: string } | { ok: false; error: string };

export async function createPaymobCheckout(
  input: PaymobCheckoutInput,
): Promise<PaymobCheckoutResult> {
  const apiKey = process.env.PAYMOB_API_KEY;
  const integrationId = Number(process.env.PAYMOB_INTEGRATION_ID);
  const iframeId = process.env.PAYMOB_IFRAME_ID;
  if (!apiKey || !integrationId || !iframeId) {
    return { ok: false, error: "الدفع الإلكتروني مش مفعّل حاليًا" };
  }

  try {
    // 1) تسجيل الدخول والحصول على auth token
    const authRes = await fetch(`${PAYMOB_BASE}/auth/tokens`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: apiKey }),
      cache: "no-store",
    });
    const authJson = (await authRes.json()) as { token?: string };
    if (!authRes.ok || !authJson.token) {
      console.error("paymob auth failed:", authRes.status);
      return { ok: false, error: "تعذر الاتصال ببوابة الدفع، حاول تاني" };
    }
    const token = authJson.token;

    // 2) إنشاء الأوردر عند Paymob (لو merchant_order_id مرفوض نجرب من غيره)
    const orderPayload: Record<string, unknown> = {
      auth_token: token,
      delivery_needed: false,
      amount_cents: input.amountCents,
      currency: "EGP",
      items: [
        {
          name: input.courseTitle.slice(0, 100),
          amount_cents: input.amountCents,
          quantity: 1,
        },
      ],
    };

    async function createPaymobOrder(payload: Record<string, unknown>) {
      const res = await fetch(`${PAYMOB_BASE}/ecommerce/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        cache: "no-store",
      });
      const json = (await res.json()) as { id?: number | string };
      return { ok: res.ok && Boolean(json.id), status: res.status, json };
    }

    let orderAttempt = await createPaymobOrder({
      ...orderPayload,
      merchant_order_id: input.orderId,
    });
    if (!orderAttempt.ok) {
      orderAttempt = await createPaymobOrder(orderPayload);
    }
    if (!orderAttempt.ok || !orderAttempt.json.id) {
      console.error(
        "paymob order failed:",
        orderAttempt.status,
        JSON.stringify(orderAttempt.json).slice(0, 300),
      );
      return { ok: false, error: "تعذر إنشاء طلب الدفع، حاول تاني" };
    }
    const paymobOrderId = String(orderAttempt.json.id);
    const paymobOrderRawId = orderAttempt.json.id;

    // 3) إنشاء payment key
    const nameParts = input.studentName.trim().split(/\s+/).filter(Boolean);
    const firstName = nameParts[0] ?? "Student";
    const lastName = nameParts.slice(1).join(" ") || "Ufuq";
    const phone = (input.studentPhone ?? "").replace(/[^\d+]/g, "") || "01000000000";

    const keyRes = await fetch(`${PAYMOB_BASE}/acceptance/payment_keys`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        auth_token: token,
        amount_cents: input.amountCents,
        expiration: 3600,
        order_id: paymobOrderRawId,
        currency: "EGP",
        integration_id: integrationId,
        billing_data: {
          first_name: firstName,
          last_name: lastName,
          email: input.studentEmail || "student@ufuq.app",
          phone_number: phone,
          apartment: "NA",
          floor: "NA",
          street: "NA",
          building: "NA",
          shipping_method: "NA",
          postal_code: "NA",
          city: "NA",
          state: "NA",
          country: "EG",
        },
        redirection_url: `${input.origin}/api/payments/paymob/callback`,
      }),
      cache: "no-store",
    });
    const keyJson = (await keyRes.json()) as { token?: string };
    if (!keyRes.ok || !keyJson.token) {
      console.error(
        "paymob payment key failed:",
        keyRes.status,
        JSON.stringify(keyJson).slice(0, 300),
      );
      return { ok: false, error: "تعذر تجهيز جلسة الدفع، حاول تاني" };
    }

    return {
      ok: true,
      paymobOrderId,
      url: `https://accept.paymob.com/api/acceptance/iframes/${iframeId}?payment_token=${keyJson.token}`,
    };
  } catch (err) {
    console.error("createPaymobCheckout error:", err);
    return { ok: false, error: "تعذر الاتصال ببوابة الدفع، حاول تاني" };
  }
}

async function notifyOrderPaid(orderId: string, rawTenantId: string | null | undefined) {
  try {
    // Tenant must come from the trusted order row loaded on the server, never from the request.
    let tenantId: string;
    try {
      tenantId = resolveTrustedTenantId(rawTenantId);
    } catch {
      return;
    }
    const adminCtx = createAdminClient(tenantId);
    if (!adminCtx) return;
    const { client: admin } = adminCtx;
    const { data } = await admin
      .from("orders")
      .select(
        "tenant_id, amount, student:profiles!orders_student_id_fkey(email, full_name), course:courses(id, title, slug)",
      )
      .eq("id", orderId)
      .eq("tenant_id", adminCtx.tenantId)
      .maybeSingle();
    if (!data) return;

    type Row = {
      tenant_id?: string | null;
      amount: number;
      student:
        | { email: string | null; full_name: string }
        | Array<{ email: string | null; full_name: string }>
        | null;
      course:
        | { id: string; title: string; slug: string }
        | Array<{ id: string; title: string; slug: string }>
        | null;
    };
    const row = data as unknown as Row;
    if (resolveTrustedTenantId(row.tenant_id) !== adminCtx.tenantId) return;
    const student = Array.isArray(row.student) ? row.student[0] : row.student;
    const course = Array.isArray(row.course) ? row.course[0] : row.course;
    if (!student?.email) return;

    const origin = await getSiteOrigin();
    const courseTitle = escapeHtml(course?.title ?? "الكورس");
    const studentName = escapeHtml(student.full_name);
    const amount = Number(row.amount);

    await Promise.all([
      sendEmail({
        to: student.email,
        subject: "أُفُق — تم تأكيد الدفع وتفعيل الكورس 🎉",
        html: emailHtml({
          title: "تم تأكيد الدفع وتفعيل الكورس 🎉",
          body: `أهلاً <b>${studentName}</b>،<br>تم استلام دفعتك الإلكترونية لكورس <b>${courseTitle}</b> بمبلغ <b>${amount.toLocaleString("ar-EG")} ج.م</b>، والكورس بقى متاح في حسابك. ابدأ التعلم من «كورساتي».`,
          ctaLabel: "ابدأ التعلم",
          ctaUrl: course ? `${origin}/learn/${course.id}` : `${origin}/dashboard`,
        }),
      }),
      sendEmail({
        to: adminEmails(),
        subject: "أُفُق — دفعة إلكترونية جديدة 🎉",
        html: emailHtml({
          title: "دفعة إلكترونية جديدة",
          body: `<b>${studentName}</b> دفع إلكترونيًا (Paymob) لكورس <b>${courseTitle}</b> بمبلغ <b>${amount.toLocaleString("ar-EG")} ج.م</b> وتم تفعيل الكورس تلقائيًا.`,
          ctaLabel: "عرض الطلبات",
          ctaUrl: `${origin}/admin/orders`,
        }),
      }),
    ]);
  } catch (err) {
    console.error("notifyOrderPaid failed:", err);
  }
}

/**
 * تأكيد الدفع بعد التحقق من توقيع Paymob (يتنادى من الـ webhook أو صفحة الرجوع).
 * Idempotent: لو اتأكد قبل كده بيرجع نفس الطلب بدون إرسال إيميل تاني.
 */
export async function confirmPaymobOrder(
  paymobOrderId: string | null | undefined,
  transactionId?: string | null,
  amountCents?: number | string | null,
): Promise<{ id: string } | null> {
  const pid = String(paymobOrderId ?? "").trim();
  if (!pid) return null;

  // The paid amount is HMAC-covered by Paymob and must match the order total server-side.
  const paidAmountCents = parsePaymobAmountCents(amountCents);
  if (paidAmountCents === null) {
    console.error("confirmPaymobOrder: missing or invalid paid amount");
    return null;
  }

  const bootstrap = createServiceRoleClient();
  if (!bootstrap) {
    console.error("confirmPaymobOrder: SUPABASE_SERVICE_ROLE_KEY مش موجود في متغيرات البيئة");
    return null;
  }

  const ref = `paymob:${pid}`;
  // Bootstrap lookup: Paymob order id is HMAC-verified and the tenant is read from
  // the matched order row itself (trusted DB data), then every operation below is
  // performed by an admin client bound to that tenant.
  const { data: existingRow } = await bootstrap
    .from("orders")
    .select("id, status, tenant_id")
    .eq("payment_method", "paymob")
    .eq("payment_reference", ref)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  type ExistingOrder = { id?: string; status?: string; tenant_id?: string | null };
  const existing = existingRow as ExistingOrder | null;

  let tenantId: string;
  try {
    tenantId = resolveTrustedTenantId(existing?.tenant_id);
  } catch {
    console.error("confirmPaymobOrder: order not found or missing tenant");
    return null;
  }

  const adminCtx = createAdminClient(tenantId);
  if (!adminCtx) {
    console.error("confirmPaymobOrder: SUPABASE_SERVICE_ROLE_KEY مش موجود في متغيرات البيئة");
    return null;
  }
  const { client: admin } = adminCtx;

  const { data, error } = await admin.rpc("confirm_online_order", {
    p_paymob_order_id: pid,
    p_transaction_id: transactionId ?? null,
    p_amount_cents: paidAmountCents,
  });
  if (error) {
    console.error("confirm_online_order failed:", error.message);
    return null;
  }

  const row = (Array.isArray(data) ? data[0] : data) as {
    id?: string;
    tenant_id?: string | null;
  } | null;
  const orderId = row?.id ? String(row.id) : null;
  if (!orderId) return null;

  let confirmedTenant: string;
  try {
    confirmedTenant = resolveTrustedTenantId(row?.tenant_id);
  } catch {
    return null;
  }
  if (confirmedTenant !== adminCtx.tenantId) {
    console.error("confirmPaymobOrder: confirmed order tenant mismatch");
    return null;
  }
  if (existing?.id && String(existing.id) !== orderId) {
    console.error("confirmPaymobOrder: confirmed order id mismatch");
    return null;
  }

  if (existing?.id && existing.status !== "paid") {
    await notifyOrderPaid(orderId, adminCtx.tenantId);
  }
  return { id: orderId };
}

/**
 * Marks the matching confirmed (paid) order as refunded after a HMAC-verified
 * Paymob refund/void callback. Idempotent: replaying the callback returns the
 * same order without changing notes twice. The student's enrollment is left
 * untouched (course access revocation is a separate owner decision).
 */
export async function markPaymobOrderRefunded(
  paymobOrderId: string | null | undefined,
  transactionId?: string | null,
  kind: "refund" | "void" = "refund",
): Promise<{ id: string } | null> {
  const pid = String(paymobOrderId ?? "").trim();
  if (!pid) return null;

  const bootstrap = createServiceRoleClient();
  if (!bootstrap) {
    console.error("markPaymobOrderRefunded: SUPABASE_SERVICE_ROLE_KEY مش موجود في متغيرات البيئة");
    return null;
  }

  const ref = `paymob:${pid}`;
  // Bootstrap lookup: Paymob order id is HMAC-verified and the tenant is read from
  // the matched order row itself (trusted DB data), then the RPC runs through an
  // admin client bound to that tenant.
  const { data: existingRow } = await bootstrap
    .from("orders")
    .select("id, status, tenant_id")
    .eq("payment_method", "paymob")
    .eq("payment_reference", ref)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  type ExistingOrder = { id?: string; status?: string; tenant_id?: string | null };
  const existing = existingRow as ExistingOrder | null;

  let tenantId: string;
  try {
    tenantId = resolveTrustedTenantId(existing?.tenant_id);
  } catch {
    console.error("markPaymobOrderRefunded: order not found or missing tenant");
    return null;
  }

  const adminCtx = createAdminClient(tenantId);
  if (!adminCtx) {
    console.error("markPaymobOrderRefunded: SUPABASE_SERVICE_ROLE_KEY مش موجود في متغيرات البيئة");
    return null;
  }
  const { client: admin } = adminCtx;

  const cleanTransactionId = String(transactionId ?? "").trim() || null;
  const { data, error } = await admin.rpc("mark_online_order_refunded", {
    p_paymob_order_id: pid,
    p_transaction_id: cleanTransactionId,
    p_kind: kind,
  });
  if (error) {
    console.error("mark_online_order_refunded failed:", error.message);
    return null;
  }

  const row = (Array.isArray(data) ? data[0] : data) as {
    id?: string;
    tenant_id?: string | null;
  } | null;
  const orderId = row?.id ? String(row.id) : null;
  if (!orderId) return null;

  let refundedTenant: string;
  try {
    refundedTenant = resolveTrustedTenantId(row?.tenant_id);
  } catch {
    return null;
  }
  if (refundedTenant !== adminCtx.tenantId) {
    console.error("markPaymobOrderRefunded: refunded order tenant mismatch");
    return null;
  }
  if (existing?.id && String(existing.id) !== orderId) {
    console.error("markPaymobOrderRefunded: refunded order id mismatch");
    return null;
  }
  return { id: orderId };
}
