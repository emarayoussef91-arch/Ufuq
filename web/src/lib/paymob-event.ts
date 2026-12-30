/**
 * Classifies a Paymob transaction callback using only the HMAC-covered fields.
 *
 * Official Paymob refs:
 * - Refund: https://developers.paymob.com/paymob-docs/developers/manage-payment-apis/refund
 * - Void: https://developers.paymob.com/paymob-docs/developers/manage-payment-apis/void
 * - Transaction callbacks: https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/transaction-callbacks
 *
 * Refund/void API calls create a child transaction (has_parent_transaction = true)
 * and parent-transaction callbacks carry is_refunded/is_voided = true. A child
 * callback must never confirm an order, even when success = true.
 */
export type PaymobTransactionAction = "confirm" | "refund" | "void" | "ignore";

export type PaymobTransactionEvent =
  | { action: "confirm" }
  | { action: "refund" }
  | { action: "void" }
  | {
      action: "ignore";
      reason: "child_transaction" | "pending" | "error" | "not_successful";
    };

export function isPaymobFlagTrue(value: unknown): boolean {
  if (value === true) return true;
  if (typeof value === "string") return value.trim().toLowerCase() === "true";
  return false;
}

export function classifyPaymobTransaction(flat: Record<string, unknown>): PaymobTransactionEvent {
  // Refund/void parent callbacks are authoritative when signed by Paymob.
  if (isPaymobFlagTrue(flat.is_refunded)) return { action: "refund" };
  if (isPaymobFlagTrue(flat.is_voided)) return { action: "void" };

  // A child transaction (refund, void, capture, etc.) must never confirm an order.
  // The parent callback carries the authoritative is_refunded/is_voided flag.
  if (isPaymobFlagTrue(flat.has_parent_transaction)) {
    return { action: "ignore", reason: "child_transaction" };
  }

  if (isPaymobFlagTrue(flat.pending)) return { action: "ignore", reason: "pending" };
  if (isPaymobFlagTrue(flat.error_occured)) return { action: "ignore", reason: "error" };
  if (!isPaymobFlagTrue(flat.success)) return { action: "ignore", reason: "not_successful" };

  return { action: "confirm" };
}
