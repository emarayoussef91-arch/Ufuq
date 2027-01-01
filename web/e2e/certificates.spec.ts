import { test, expect } from "@playwright/test";
import { gotoApp, loginAsDemoStudent } from "./fixtures";

test.describe("الشهادات والتحقق", () => {
  test("صفحة شهاداتي في Demo Mode توضح الحاجة لربط قاعدة البيانات", async ({ page }) => {
    await loginAsDemoStudent(page);
    await gotoApp(page, "/certificates");

    await expect(page.getByRole("heading", { level: 1, name: /شهاداتي/ })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "الشهادات جاهزة بعد ربط قاعدة البيانات" }),
    ).toBeVisible();
    await expect(page.getByText("أنت في الوضع التجريبي")).toBeVisible();
    await expect(page.getByRole("button", { name: /استلم الشهادة/ })).toHaveCount(0);
  });

  test("صفحة تفاصيل شهادة في Demo Mode تعرض رسالة واضحة ورابط الرجوع", async ({ page }) => {
    await loginAsDemoStudent(page);
    await gotoApp(page, "/certificates/demo-cert-123");

    await expect(
      page.getByRole("heading", { level: 1, name: "الشهادات جاهزة بعد ربط قاعدة البيانات" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /كل شهاداتي/ })).toBeVisible();
  });

  test("صفحة التحقق من الشهادة تعمل وترسل الكود لصفحة النتيجة", async ({ page }) => {
    await gotoApp(page, "/verify");
    await expect(
      page.getByRole("heading", { level: 1, name: "التحقق من صحة شهادة" }),
    ).toBeVisible();

    await page.locator("#verify-code-home").fill("UFUQ-TEST-0001");
    await page.getByRole("button", { name: "تحقق الآن" }).click();
    await expect(page).toHaveURL(/\/verify\/UFUQ-TEST-0001$/);
    await expect(
      page.getByText("خدمة التحقق من الشهادات هتشتغل أول ما يتم ربط المنصة بقاعدة البيانات."),
    ).toBeVisible();
  });

  test("صفحة الشهادات محمية وتعيد غير المسجل لصفحة الدخول مع next", async ({ page }) => {
    await page.goto("/certificates");
    await expect(page).toHaveURL(/\/login\?next=%2Fcertificates$/);
  });
});
