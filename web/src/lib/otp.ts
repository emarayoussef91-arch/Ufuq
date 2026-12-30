import { createHash } from "crypto";

/**
 * Hashes a 6-digit verification code for storage. Only the hash is kept in
 * verification_codes.code; the plaintext is only sent to the user.
 * Must match the SQL check in public.verify_verification_code():
 *   encode(sha256(convert_to(code, 'UTF8')), 'hex')
 */
export function hashCode(code: string): string {
  return createHash("sha256").update(code, "utf8").digest("hex");
}
