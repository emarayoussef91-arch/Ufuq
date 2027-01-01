import { expect, type Page } from "@playwright/test";

export const DEMO_COURSES = {
  math: {
    slug: "math-3rd-secondary",
    title: "الرياضيات الشاملة — الصف الثالث الثانوي",
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1",
  },
  physics: {
    slug: "physics-3rd-secondary",
    title: "الفيزياء من الصفر — الصف الثالث الثانوي",
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2",
  },
  python: {
    slug: "python-basics",
    title: "أساسيات البرمجة بلغة Python للمبتدئين",
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3",
  },
} as const;

export const DEMO_STUDENT_NAME = "يوسف محمد";

/**
 * ينتظر اكتمال الـ hydration بتاع React قبل التفاعل مع الأزرار.
 * عنصر route announcer بتاع Next بيتحقق في الـ DOM بعد ما الـ client يشتغل،
 * فوجوده دليل إن الـ handlers (زي أزرار الدخول التجريبي) بقت فعّالة.
 */
export async function waitForHydration(page: Page): Promise<void> {
  await page.locator("#__next-route-announcer__").waitFor({ state: "attached", timeout: 20_000 });
}

/** يفتح مسارًا داخليًا وينتظر تحميل الصفحة واكتمال الـ hydration. */
export async function gotoApp(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await waitForHydration(page);
}

/** يدخل بحساب تجريبي من صفحة /login عبر زر Demo الرسمي. */
export async function loginAsDemoRole(
  page: Page,
  role: "student" | "teacher" | "admin",
): Promise<void> {
  const label = role === "student" ? "طالب" : role === "teacher" ? "مدرس" : "إدارة";
  await gotoApp(page, "/login");
  await expect(page.getByRole("heading", { name: "تسجيل الدخول" })).toBeVisible();
  await page.getByRole("button", { name: new RegExp(`دخول كـ ${label}`) }).click();
  const home = role === "admin" ? "/admin" : role === "teacher" ? "/teacher" : "/dashboard";
  await expect(page).toHaveURL(new RegExp(`${home}$`), { timeout: 20_000 });
  await waitForHydration(page);
}

/** يدخل كطالب تجريبي من صفحة /login عبر زر Demo الرسمي. */
export async function loginAsDemoStudent(page: Page): Promise<void> {
  await loginAsDemoRole(page, "student");
}

/** يتحقق أن الكوكي التجريبي مضبوط بالدور المطلوب (httpOnly). */
export async function expectDemoRoleCookie(page: Page, role: string): Promise<void> {
  const cookies = await page.context().cookies();
  const cookie = cookies.find((c) => c.name === "ufuq_demo_role");
  expect(cookie?.value).toBe(role);
  expect(cookie?.httpOnly).toBe(true);
}
