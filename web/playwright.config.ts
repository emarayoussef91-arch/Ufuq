import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright E2E — يعمل في Demo Mode فقط (بدون Supabase أو Paymob حقيقيين).
 * السيرفر يُبنى ويُشغّل بمتغير NEXT_PUBLIC_UFUQ_DEMO_MODE=1 حتى لو كان
 * web/.env.local يحتوي متغيرات Supabase محلية.
 */
const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 3100);
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // عاملين محليًا كفاية على أجهزة التطوير (عدد أقل = موارد أقل لكل متصفح وثبات أعلى).
  workers: process.env.CI ? 1 : 2,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    locale: "ar-EG",
    timezoneId: "Africa/Cairo",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: `npm run build && npm run start -- --hostname 127.0.0.1 --port ${PORT}`,
        url: baseURL,
        timeout: 240_000,
        reuseExistingServer: !process.env.CI,
        env: {
          NEXT_PUBLIC_UFUQ_DEMO_MODE: "1",
          NEXT_PUBLIC_SITE_URL: baseURL,
          NEXT_TELEMETRY_DISABLED: "1",
          // امنع أي مفاتيح دفع/إدارة حقيقية من بيئة التطوير المحلية.
          PAYMOB_API_KEY: "",
          PAYMOB_INTEGRATION_ID: "",
          PAYMOB_IFRAME_ID: "",
          PAYMOB_HMAC_SECRET: "",
          SUPABASE_SERVICE_ROLE_KEY: "",
        },
      },
});
