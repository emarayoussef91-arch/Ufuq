/**
 * Parses the paid amount (in piasters) coming from a Paymob transaction payload.
 * Returns a strictly positive safe integer, or null when the value is missing/invalid.
 * Used to verify that what the customer actually paid matches the order total.
 */
export function parsePaymobAmountCents(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const text = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  if (!/^\d{1,12}$/.test(text)) return null;
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value <= 0) return null;
  return value;
}
