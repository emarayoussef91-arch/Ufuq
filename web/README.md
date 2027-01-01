# Ufuq — تطبيق الويب (Next.js 16)

هذا المجلد يحتوي تطبيق Next.js لتطبيق أُفُق. للتوثيق الكامل للمشروع (الميزات، البنية، الإعداد، قاعدة البيانات، النشر) راجع [README الرئيسي](../README.md).

## التشغيل السريع

```powershell
npm install
Copy-Item .env.local.example .env.local
npm run dev
```

- التطبيق: `http://localhost:3000`
- بدون إعداد Supabase يعمل التطبيق في **Demo Mode** من `/login`.
- إعداد Supabase خطوة بخطوة: [../docs/SETUP.md](../docs/SETUP.md).

## الأوامر

| الأمر | الوصف |
|-------|-------|
| `npm run dev` | تشغيل سيرفر التطوير |
| `npm run build` | بناء إنتاجي (Next.js standalone) |
| `npm run start` | تشغيل النسخة المبنية |
| `npm run lint` | ESLint (flat config + `eslint-config-prettier`) |
| `npm run typecheck` | فحص أنواع TypeScript (`tsc --noEmit`) |
| `npm run format` · `npm run format:check` | تنسيق Prettier (`web/.prettierrc.json`) / التحقق منه |
| `npm test` | تشغيل اختبارات `node:test` الموجودة في `../tests/` |
| `npm run e2e` | تشغيل Playwright E2E (`e2e/*.spec.ts`) ضد build إنتاجي في Demo Mode على منفذ 3100 — بدون Supabase/Paymob حقيقيين |

> من جذر المستودع يمكنك تشغيل نفس الأوامر عبر `npm run <script>` (بما فيها `npm run verify` الذي يجمع format:check + typecheck + lint + test + build، و`npm run e2e`).
>
> إعداد Playwright في `playwright.config.ts`: يبني ويشغّل التطبيق تلقائيًا مع `NEXT_PUBLIC_UFUQ_DEMO_MODE=1` (حتى لو كان `.env.local` يحتوي متغيرات Supabase) وبمفاتيح Paymob/service-role فارغة. ثبّت المتصفح مرة واحدة بـ `npx playwright install chromium`.

## بنية `src`

- `src/app/` — الصفحات (App Router)، Server Actions، وAPI Route Handlers (`api/health`, `api/payments/paymob/...`).
- `src/components/` — مكونات الواجهة مقسّمة حسب المجال: `layout`, `courses`, `learning`, `account`, `subjects`, `reports`, `shared`, `ui`.
- `src/lib/` — منطق التطبيق: `services` (Supabase/التكاملات)، `utils` (منطق نقي)، `supabase` (العملاء)، `types`، `demo` (وضع العرض التجريبي).
- `src/proxy.ts` — تحديث جلسة Supabase لكل طلب.

## ملاحظات

- `src/lib/utils/*` تُستورد مباشرة في اختبارات Node من `../tests/`، لذلك تستخدم استيرادات نسبية بامتداد `.ts` و`import type` للأنواع (انظر `tsconfig.json` → `allowImportingTsExtensions`).
- `SUPABASE_SERVICE_ROLE_KEY` سيرفري فقط ولا يجب وضعه في أي متغير `NEXT_PUBLIC_*`.
- `AGENTS.md` مُولَّد تلقائيًا بواسطة Next.js CLI ويُعاد إنشاؤه عند `next dev`/`next build`؛ لا تحذفه يدويًا.
