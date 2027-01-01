import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  MAX_RECEIPT_BYTES,
  detectReceiptMagicType,
  sanitizeUploadFilename,
  validateReceiptBytes,
} from "../web/src/lib/utils/file-upload.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function readSource(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), "utf8");
}

const PNG_HEADER = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const JPEG_HEADER = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const GIF_HEADER = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00]);
const WEBP_HEADER = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);
const PDF_HEADER = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
const HEIC_HEADER = new Uint8Array([
  0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63,
]);
const HTML_HEADER = new Uint8Array([0x3c, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0x3e]);

test("detectReceiptMagicType recognizes allowed image and PDF signatures", () => {
  assert.equal(detectReceiptMagicType(PNG_HEADER), "image/png");
  assert.equal(detectReceiptMagicType(JPEG_HEADER), "image/jpeg");
  assert.equal(detectReceiptMagicType(GIF_HEADER), "image/gif");
  assert.equal(detectReceiptMagicType(WEBP_HEADER), "image/webp");
  assert.equal(detectReceiptMagicType(PDF_HEADER), "application/pdf");
  assert.equal(detectReceiptMagicType(HEIC_HEADER), "image/heic");
  assert.equal(detectReceiptMagicType(HTML_HEADER), null);
  assert.equal(detectReceiptMagicType(new Uint8Array([0x00, 0x01])), null);
});

test("validateReceiptBytes accepts valid receipts and uses detected MIME type", () => {
  const png = validateReceiptBytes({
    name: "my receipt.PNG",
    type: "",
    size: 1024,
    header: PNG_HEADER,
  });
  assert.equal(png.ok, true);
  if (png.ok) {
    assert.equal(png.contentType, "image/png");
    assert.equal(png.safeName, "my_receipt.PNG");
  }

  const pdf = validateReceiptBytes({
    name: "transfer.pdf",
    type: "application/pdf",
    size: 2048,
    header: PDF_HEADER,
  });
  assert.equal(pdf.ok, true);
  if (pdf.ok) {
    assert.equal(pdf.contentType, "application/pdf");
  }
});

test("validateReceiptBytes rejects oversized, spoofed, mismatched, and unsafe files", () => {
  assert.equal(
    validateReceiptBytes({ name: "a.png", type: "image/png", size: 0, header: PNG_HEADER }).ok,
    false,
  );
  assert.equal(
    validateReceiptBytes({
      name: "big.png",
      type: "image/png",
      size: MAX_RECEIPT_BYTES + 1,
      header: PNG_HEADER,
    }).ok,
    false,
  );
  assert.equal(
    validateReceiptBytes({ name: "xss.html", type: "text/html", size: 100, header: HTML_HEADER })
      .ok,
    false,
  );
  assert.equal(
    validateReceiptBytes({
      name: "xss.svg",
      type: "image/svg+xml",
      size: 100,
      header: HTML_HEADER,
    }).ok,
    false,
  );
  // Spoofed extension with HTML content
  assert.equal(
    validateReceiptBytes({ name: "fake.png", type: "image/png", size: 100, header: HTML_HEADER })
      .ok,
    false,
  );
  // Valid PDF bytes disguised as PNG
  assert.equal(
    validateReceiptBytes({ name: "doc.png", type: "image/png", size: 100, header: PDF_HEADER }).ok,
    false,
  );
  // Valid PNG bytes disguised as PDF
  assert.equal(
    validateReceiptBytes({
      name: "img.pdf",
      type: "application/pdf",
      size: 100,
      header: PNG_HEADER,
    }).ok,
    false,
  );
  // Disallowed MIME type even with valid bytes
  assert.equal(
    validateReceiptBytes({
      name: "a.png",
      type: "application/x-msdownload",
      size: 100,
      header: PNG_HEADER,
    }).ok,
    false,
  );
});

test("sanitizeUploadFilename strips traversal paths and leading dots", () => {
  assert.equal(sanitizeUploadFilename("../../etc/passwd.png"), "passwd.png");
  assert.equal(sanitizeUploadFilename("..\\..\\evil.pdf"), "evil.pdf");
  assert.equal(sanitizeUploadFilename("...hidden.jpg"), "hidden.jpg");
  assert.equal(sanitizeUploadFilename("", "receipt"), "receipt");
});

test("orders.ts and payments.ts fail closed on missing/mismatched course tenant_id", () => {
  const orders = readSource("web/src/app/actions/orders.ts");
  const payments = readSource("web/src/app/actions/payments.ts");

  assert.doesNotMatch(orders, /courseTenantId\s*&&\s*courseTenantId\s*!==\s*session\.tenantId/);
  assert.doesNotMatch(payments, /courseTenantId\s*&&\s*courseTenantId\s*!==\s*session\.tenantId/);
  assert.match(orders, /courseTenantId\s*!==\s*session\.tenantId/);
  assert.match(payments, /courseTenantId\s*!==\s*session\.tenantId/);
});

test("orders.ts validates receipt magic bytes and uses detected contentType", () => {
  const orders = readSource("web/src/app/actions/orders.ts");
  assert.match(orders, /validateReceiptBytes\(/);
  assert.match(orders, /contentType:\s*validation\.contentType/);
  assert.doesNotMatch(orders, /application\/octet-stream/);
});

test("auth.ts enforces a daily OTP resend cap scoped by tenant_id and target", () => {
  const auth = readSource("web/src/app/actions/auth.ts");
  assert.match(auth, /const MAX_OTP_PER_DAY = 5/);
  assert.match(
    auth,
    /\.from\("verification_codes"\)[\s\S]*?\.eq\("tenant_id",\s*adminCtx\.tenantId\)[\s\S]*?\.eq\("target",\s*cleanTarget\)[\s\S]*?\.gte\("created_at",\s*dayAgoIso\)/,
  );
});
