import { NextResponse } from "next/server";
import { getSiteUrl } from "@/lib/utils/site-url";
import {
  confirmPaymobOrder,
  flattenPaymobParams,
  isPaymobConfigured,
  markPaymobOrderRefunded,
  paymobHmacValid,
} from "@/lib/services/paymob";
import { parsePaymobAmountCents } from "@/lib/utils/paymob-amount";
import { classifyPaymobTransaction } from "@/lib/utils/paymob-event";

/**
 * صفحة الرجوع من Paymob بعد الدفع (GET).
 * بتتحقق من توقيع الـ HMAC، ولو الدفع ناجح بتأكد الطلب وتودّي الطالب لصفحة تفاصيل الطلب.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = getSiteUrl();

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

  const event = classifyPaymobTransaction(flat);

  // Refund/void callbacks flag the order but never confirm it and never withdraw
  // the student's course access here.
  if (event.action === "refund" || event.action === "void") {
    const flagged = await markPaymobOrderRefunded(
      String(flat.order ?? ""),
      String(flat.id ?? ""),
      event.action,
    );
    return flagged
      ? NextResponse.redirect(new URL(`/orders/${flagged.id}?payment=refunded`, origin))
      : fail("refunded");
  }

  // Pending/failed payments and child transactions must never confirm an order.
  if (event.action !== "confirm") return fail("failed");

  const amountCents = parsePaymobAmountCents(flat.amount_cents);
  if (amountCents === null) return fail("failed");

  const confirmed = await confirmPaymobOrder(
    String(flat.order ?? ""),
    String(flat.id ?? ""),
    amountCents,
  );
  if (!confirmed) return fail("pending");

  return NextResponse.redirect(new URL(`/orders/${confirmed.id}?payment=success`, origin));
}
