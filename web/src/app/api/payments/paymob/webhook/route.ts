import {
  confirmPaymobOrder,
  flattenPaymobTransaction,
  isPaymobConfigured,
  paymobHmacValid,
} from "@/lib/paymob";
import { parsePaymobAmountCents } from "@/lib/paymob-amount";

/**
 * Webhook من Paymob (POST) — بيتنادى مباشرة من Paymob بعد كل عملية.
 * بيتحقق من الـ HMAC قبل أي حاجة، والتأكيد idempotent (ممكن يتكرر بأمان).
 */
export async function POST(request: Request) {
  if (!isPaymobConfigured()) {
    return Response.json({ ok: false, error: "paymob not configured" }, { status: 503 });
  }

  const url = new URL(request.url);
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "invalid body" }, { status: 400 });
  }

  const root = (body ?? {}) as Record<string, unknown>;
  const obj = ((root.obj as Record<string, unknown> | undefined) ?? root) as Record<string, unknown>;
  const hmac = url.searchParams.get("hmac") ?? (typeof root.hmac === "string" ? root.hmac : null);

  const flat = flattenPaymobTransaction(obj);
  if (!paymobHmacValid(flat, hmac)) {
    console.error("paymob webhook: invalid hmac");
    return Response.json({ ok: false, error: "invalid hmac" }, { status: 401 });
  }

  const success = String(flat.success).toLowerCase() === "true";
  const pending = String(flat.pending).toLowerCase() === "true";
  const declined = String(flat.error_occured ?? "").toLowerCase() === "true";

  if (!success || pending || declined) {
    return Response.json({ ok: true, ignored: true });
  }

  const amountCents = parsePaymobAmountCents(flat.amount_cents);
  if (amountCents === null) {
    return Response.json({ ok: false, error: "invalid amount" }, { status: 400 });
  }

  const confirmed = await confirmPaymobOrder(String(flat.order ?? ""), String(flat.id ?? ""), amountCents);
  if (!confirmed) {
    return Response.json({ ok: false, error: "order not confirmed" }, { status: 500 });
  }
  return Response.json({ ok: true, order_id: confirmed.id });
}
