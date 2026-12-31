/**
 * Escapes untrusted text before it is interpolated into an HTML email body/attribute.
 * Always wrap user-controlled values (names, course titles, rejection reasons, payout
 * references…) with this before putting them inside an HTML template.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
