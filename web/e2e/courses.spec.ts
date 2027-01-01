import { test, expect } from "@playwright/test";
import { DEMO_COURSES, DEMO_STUDENT_NAME, gotoApp, loginAsDemoStudent } from "./fixtures";

test.describe("تصفح الكورسات ولوحة الطالب والتعلم", () => {
  test("صفحة الكورسات تعرض الكورسات المنشورة والبحث يعمل", async ({ page }) => {
    await gotoApp(page, "/courses");
    await expect(page.getByRole("heading", { level: 1, name: "كل الكورسات" })).toBeVisible();
    await expect(
      page.locator(`a[href="/courses/${DEMO_COURSES.math.slug}"]`).first(),
    ).toBeVisible();
    await expect(
      page.locator(`a[href="/courses/${DEMO_COURSES.python.slug}"]`).first(),
    ).toBeVisible();

    await page.locator("#courses-search").fill("Python");
    await page.getByRole("button", { name: "بحث" }).click();
    await expect(page).toHaveURL(/\/courses\?q=Python$/);
    await expect(
      page.locator(`a[href="/courses/${DEMO_COURSES.python.slug}"]`).first(),
    ).toBeVisible();
    await expect(page.locator(`a[href="/courses/${DEMO_COURSES.math.slug}"]`)).toHaveCount(0);
  });

  test("صفحة الكورس تعرض التفاصيل والمنهج وزر الشراء", async ({ page }) => {
    await gotoApp(page, `/courses/${DEMO_COURSES.math.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(DEMO_COURSES.math.title);
    await expect(page.getByText("التفاضل").first()).toBeVisible();
    await expect(page.getByText("مقدمة في النهايات والاتصال").first()).toBeVisible();

    const buyLink = page.getByRole("link", { name: "اشترِ الكورس الآن" });
    await expect(buyLink).toBeVisible();
    await expect(buyLink).toHaveAttribute("href", `/checkout/${DEMO_COURSES.math.slug}`);
  });

  test("كورس غير موجود يعرض صفحة 404", async ({ page }) => {
    await page.goto("/courses/does-not-exist-demo");
    await expect(page.getByText("404").first()).toBeVisible();
    await expect(page.getByText(DEMO_COURSES.math.title, { exact: false })).toHaveCount(0);
  });

  test("لوحة الطالب التجريبي تعرض الترحيب والإحصائيات وكورساته", async ({ page }) => {
    await loginAsDemoStudent(page);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(DEMO_STUDENT_NAME);
    await expect(page.getByText("كورساتي").first()).toBeVisible();
    await expect(page.getByText(DEMO_COURSES.math.title).first()).toBeVisible();
    await expect(page.getByText(DEMO_COURSES.physics.title).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /طلباتي/ }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /شهاداتي/ }).first()).toBeVisible();
  });

  test("مشغل الكورس في Demo Mode يعرض المحتوى والدروس التجريبية", async ({ page }) => {
    await loginAsDemoStudent(page);
    await gotoApp(page, `/learn/${DEMO_COURSES.math.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(DEMO_COURSES.math.title);
    await expect(page.getByRole("heading", { name: "محتوى الكورس" })).toBeVisible();
    await expect(page.getByText("مقدمة في النهايات والاتصال").first()).toBeVisible();
  });
});
