import { test, expect } from "@playwright/test";
import {
  DEMO_COURSES,
  DEMO_STUDENT_NAME,
  expectDemoRoleCookie,
  gotoApp,
  loginAsDemoRole,
  loginAsDemoStudent,
  waitForHydration,
} from "./fixtures";

test.describe("المصادقة ووضع Demo", () => {
  test("صفحة الدخول في Demo Mode تعرض الحسابات التجريبية فقط", async ({ page }) => {
    await gotoApp(page, "/login");
    await expect(page.getByRole("heading", { name: "تسجيل الدخول" })).toBeVisible();
    await expect(page.getByText("الوضع التجريبي شغال")).toBeVisible();
    await expect(page.getByRole("button", { name: /دخول كـ طالب/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /دخول كـ مدرس/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /دخول كـ إدارة/ })).toBeVisible();
    await expect(page.locator("#login-password")).toHaveCount(0);
  });

  test("دخول الطالب التجريبي يضبط كوكي httpOnly ويوصل للوحة الطالب", async ({ page }) => {
    await loginAsDemoStudent(page);
    await expectDemoRoleCookie(page, "student");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(DEMO_STUDENT_NAME);
    await expect(page.getByText("مساحتك التعليمية")).toBeVisible();
    // الهيدر بيعرض حالة الجلسة في Demo Mode كمان (حسابي + خروج).
    await expect(page.locator("header").getByRole("button", { name: "خروج" })).toBeVisible();
  });

  test("المسار المحمي بدون جلسة يرجع لصفحة الدخول مع next ثم يكمل للوجهة", async ({ page }) => {
    const checkoutPath = `/checkout/${DEMO_COURSES.math.slug}`;
    await page.goto(checkoutPath);
    await expect(page).toHaveURL(/\/login\?next=%2Fcheckout%2F/);
    await waitForHydration(page);
    await page.getByRole("button", { name: /دخول كـ طالب/ }).click();
    await expect(page).toHaveURL(new RegExp(`${checkoutPath}$`), { timeout: 20_000 });
    await expect(page.getByRole("heading", { level: 1, name: "إتمام الشراء" })).toBeVisible();
  });

  test("صفحة التسجيل في Demo Mode توضح البديل وتمنع إنشاء حساب حقيقي", async ({ page }) => {
    await gotoApp(page, "/register");
    await expect(page.getByText("الوضع التجريبي: إنشاء الحسابات الجديدة")).toBeVisible();
    await expect(page.getByRole("link", { name: "صفحة الدخول" })).toBeVisible();
    await page.getByRole("button", { name: "إنشاء حساب طالب" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "التسجيل الحقيقي محتاج Supabase" }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test("لوحة الأدمن تفتح لدور الأدمن فقط والطالب يُعاد للوحته", async ({ page }) => {
    await loginAsDemoRole(page, "admin");
    await expectDemoRoleCookie(page, "admin");

    // الأدمن مش مسموح له بمسار الطلبة /checkout → يرجع للوحة دوره
    await page.goto(`/checkout/${DEMO_COURSES.math.slug}`);
    await expect(page).toHaveURL(/\/admin$/);
  });

  test("الطالب مش قادر يفتح لوحة الإدارة أو المدرس", async ({ page }) => {
    await loginAsDemoStudent(page);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/teacher");
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("تسجيل الخروج يمسح الكوكي ويرجع يحمي المسارات", async ({ page }) => {
    await loginAsDemoStudent(page);
    await page.locator("header").getByRole("button", { name: "خروج" }).click();
    await expect(page).toHaveURL(/\/login$/, { timeout: 20_000 });
    const cookies = await page.context().cookies();
    expect(cookies.find((c) => c.name === "ufuq_demo_role")).toBeUndefined();

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/);
  });
});
