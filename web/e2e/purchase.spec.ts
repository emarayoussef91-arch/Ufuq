import { Buffer } from "node:buffer";
import { test, expect } from "@playwright/test";
import { DEMO_COURSES, gotoApp, loginAsDemoStudent } from "./fixtures";

// أصغر PNG صالح (1×1) — إيصال وهمي للاختبار فقط.
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2n2kAAAAASUVORK5CYII=";

test.describe("الشراء والدفع الآمن في وضع Demo", () => {
  test("الطالب يكمل طلب شراء يدوي ببيانات وهمية بدون أي دفع حقيقي", async ({ page }) => {
    await loginAsDemoStudent(page);
    await gotoApp(page, `/checkout/${DEMO_COURSES.python.slug}`);

    await expect(page.getByRole("heading", { level: 1, name: "إتمام الشراء" })).toBeVisible();
    await expect(page.getByRole("heading", { name: DEMO_COURSES.python.title })).toHaveCount(0);
    await expect(page.getByText(DEMO_COURSES.python.title).first()).toBeVisible();
    await expect(page.getByRole("note")).toContainText("وضع تجريبي");

    // Paymob مقفول بدون مفاتيح → طريقة الدفع الإلكتروني غير معروضة أصلًا.
    await expect(page.getByRole("radio", { name: /دفع إلكتروني/ })).toHaveCount(0);

    // طرق الدفع اليدوي متاحة ببيانات وهمية واضحة.
    await expect(page.getByRole("radio", { name: /فودافون كاش/ })).toBeVisible();
    await expect(page.getByText("وضع تجريبي — مش رقم حقيقي")).toBeVisible();

    await page.locator("#checkout-reference").fill("DEMO-REF-12345");
    await page.locator("#checkout-receipt").setInputFiles({
      name: "demo-receipt.png",
      mimeType: "image/png",
      buffer: Buffer.from(TINY_PNG_BASE64, "base64"),
    });
    await expect(page.getByText("demo-receipt.png")).toBeVisible();

    await page.getByRole("button", { name: "إرسال الطلب للمراجعة" }).click();
    await expect(page.getByRole("heading", { name: "تم إرسال طلبك بنجاح" })).toBeVisible({
      timeout: 15_000,
    });

    // مفيش تحويل لبوابة دفع خارجية ومفيش رابط طلب حقيقي في وضع الديمو.
    await expect(page).toHaveURL(new RegExp(`/checkout/${DEMO_COURSES.python.slug}$`));
    await expect(page.getByRole("link", { name: "تفاصيل الطلب" })).toHaveCount(0);

    await page.getByRole("link", { name: "متابعة طلباتي" }).click();
    await expect(page).toHaveURL(/\/orders$/);
    await expect(page.getByRole("heading", { level: 1, name: "طلباتي" })).toBeVisible();
    await expect(page.getByText(DEMO_COURSES.physics.title).first()).toBeVisible();
  });

  test("تجربة الشراء تعرض رسالة تحقق عند نقص البيانات", async ({ page }) => {
    await loginAsDemoStudent(page);
    await gotoApp(page, `/checkout/${DEMO_COURSES.physics.slug}`);
    await page.getByRole("button", { name: "إرسال الطلب للمراجعة" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "اكتب رقم العملية أو آخر أرقام المحفظة" }),
    ).toBeVisible();
  });

  test("نقاط Paymob الآمنة مغلقة في Demo Mode وترفض الطلبات بدون مفاتيح", async ({ request }) => {
    const webhook = await request.post("/api/payments/paymob/webhook", {
      data: { obj: { id: 1, success: true } },
    });
    expect(webhook.status()).toBe(503);
    expect(await webhook.json()).toEqual({ ok: false, error: "paymob not configured" });

    const callback = await request.get(
      "/api/payments/paymob/callback?hmac=deadbeef&success=true&order=1",
      { maxRedirects: 0 },
    );
    expect(callback.status()).toBe(307);
    expect(callback.headers()["location"]).toContain("/orders?payment=unavailable");
  });
});
