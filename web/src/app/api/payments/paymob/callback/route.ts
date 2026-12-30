import { NextResponse } from "next/server";
import {
  confirmPaymobOrder,
  flattenPaymobParams,
  isPaymobConfigured,
  paymobHmacValid,
} from "@/lib/paymob";
import { parsePaymobAmountCents } from "@/lib/paymob-amount";

/**
 * صفحة الرجوع من Paymob بعد الدفع (GET).
 * بتتحقق من توقيع الـ HMAC، ولو الدفع ناجح بتأكد الطلب وتودّي الطالب لصفحة تفاصيل الطلب.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;

  const fail = (reason: string) =>
    NextResponse.redirect(new URL(`/orders?payment=${encodeURIComponent(reason)}`, origin));

  if (!isPaymobConfigured()) return fail("unavailable");

  const params = url.searchParams;
  const flat = flattenPaymobParams(params);
  const hmac = params.get("hmac");

  if (!paymobHmacValid(flat, hmac)) {
    console.error("paymob callback: invalid hmac");
    return fail("invalid");
  }

  const success = String(flat.success).toLowerCase() === "true";
  const pending = String(flat.pending).toLowerCase() === "true";
  const declined = String(flat.error_occured ?? "").toLowerCase() === "true";

  if (!success || pending || declined) return fail("failed");

  const amountCents = parsePaymobAmountCents(flat.amount_cents);
  if (amountCents === null) return fail("failed");

  const confirmed = await confirmPaymobOrder(String(flat.order ?? ""), String(flat.id ?? ""), amountCents);
  if (!confirmed) return fail("pending");

  return NextResponse.redirect(new URL(`/orders/${confirmed.id}?payment=success`, origin));
}
