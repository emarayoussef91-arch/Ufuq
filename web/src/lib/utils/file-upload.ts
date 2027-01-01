// Pure, zero-I/O file upload validation helpers (safe to import in Node tests).

export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

const ALLOWED_RECEIPT_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".heic",
  ".heif",
  ".pdf",
]);

const ALLOWED_RECEIPT_MIME = /^(image\/(jpeg|png|webp|gif|heic|heif)|application\/pdf)$/i;

export type FileValidationResult =
  { ok: true; contentType: string; safeName: string } | { ok: false; error: string };

/**
 * Strips directory components and unsafe characters from an uploaded filename.
 */
export function sanitizeUploadFilename(name: string | null | undefined, fallback = "file"): string {
  const base = (name ?? "").split(/[\\/]/).pop() ?? "";
  const cleaned = base
    .replace(/[^\w.\-]+/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 120);
  return cleaned || fallback;
}

function getExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot < 0) return "";
  return name.slice(dot).toLowerCase();
}

/**
 * Checks common image / PDF magic bytes to reject spoofed file extensions or MIME types.
 * Returns null if the signature is not recognized as an allowed receipt format.
 */
export function detectReceiptMagicType(bytes: Uint8Array): string | null {
  if (bytes.length < 4) return null;

  // PDF: %PDF-
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return "application/pdf";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // GIF: GIF87a / GIF89a
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return "image/gif";
  }

  // WEBP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  // HEIC / HEIF (ISO BMFF): ....ftyp(heic|heix|hevc|hevx|mif1|msf1)
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(brand)) {
      return brand === "mif1" || brand === "msf1" ? "image/heif" : "image/heic";
    }
  }

  return null;
}

/**
 * Fail-closed receipt validation:
 * - Enforces non-empty file within MAX_RECEIPT_BYTES.
 * - Requires an allowed extension.
 * - Rejects disallowed MIME types if supplied.
 * - Requires valid magic bytes matching an allowed image/PDF format.
 */
export function validateReceiptBytes(input: {
  name: string;
  type: string;
  size: number;
  header: Uint8Array;
}): FileValidationResult {
  if (!Number.isFinite(input.size) || input.size <= 0) {
    return { ok: false, error: "ارفع صورة الإيصال عشان الإدارة تراجعها" };
  }
  if (input.size > MAX_RECEIPT_BYTES) {
    return { ok: false, error: "حجم الإيصال أكبر من 5 ميجا" };
  }

  const safeName = sanitizeUploadFilename(input.name, "receipt");
  const ext = getExtension(safeName);
  if (!ext || !ALLOWED_RECEIPT_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: "صيغة الملف غير مدعومة — ارفع صورة (JPG / PNG / WebP / HEIC) أو ملف PDF.",
    };
  }

  const mime = (input.type ?? "").trim().toLowerCase();
  if (mime && !ALLOWED_RECEIPT_MIME.test(mime)) {
    return {
      ok: false,
      error: "صيغة الملف غير مدعومة — ارفع صورة (JPG / PNG / WebP / HEIC) أو ملف PDF.",
    };
  }

  const detected = detectReceiptMagicType(input.header);
  if (!detected) {
    return {
      ok: false,
      error: "محتوى الملف لا يطابق صورة أو PDF صالح — جرّب رفع الملف مرة أخرى.",
    };
  }

  // Prevent uploading a valid PDF disguised as .png or vice versa
  const extIsPdf = ext === ".pdf";
  const detectedIsPdf = detected === "application/pdf";
  if (extIsPdf !== detectedIsPdf) {
    return {
      ok: false,
      error: "امتداد الملف لا يطابق محتواه — ارفع صورة صحيحة أو ملف PDF.",
    };
  }

  return { ok: true, contentType: detected, safeName };
}
