# دليل المساهمة في أُفُق

شكرًا لاهتمامك بالمساهمة! هذا الدليل يوضّح سير العمل والاصطلاحات المتبعة في المستودع. للتوثيق العام راجع [README.md](README.md) و[معمارية المشروع](docs/ARCHITECTURE.md).

---

## 1) الفروع وسير العمل

| الفرع | الغرض |
|-------|-------|
| `main` | خط الإنتاج/الإصدارات المستقرّة — لا تُدفع إليه مباشرة. |
| `multitenant` | فرع التطوير/التكامل الحالي — تتفرّع منه فروع الميزات. |

1. حدّث `multitenant` محليًا ثم أنشئ فرع ميزة/إصلاح:

   ```powershell
   git checkout multitenant
   git pull --ff-only
   git checkout -b feat/short-description
   ```

2. اعمل تغييراتك في commits صغيرة منطقية.
3. شغّل التحقق الكامل قبل فتح Pull Request.
4. افتح PR مستهدفًا `multitenant` (وليس `main`) مع تعبئة القالب.

> ممنوع: force-push، إعادة كتابة التاريخ، رفع أسرار أو ملفات `.env`، حذف فروع دون تنسيق، أو نشر إنتاجي تلقائي.

---

## 2) اصطلاح رسائل الالتزام (Conventional Commits)

```
<type>(<scope>): <subject>
```

- **الأنواع:** `feat`, `fix`, `refactor`, `perf`, `docs`, `test`, `chore`, `ci`, `build`, `db`, `style`.
- **أمثلة:**
  - `feat(subjects): add science category filter`
  - `fix(payments): verify paid amount in webhook`
  - `refactor(structure): organize web components by domain`
  - `db(multitenant): enforce tenant in SECURITY DEFINER RPCs`
- اكتب العنوان بصيغة أمرية وموجزة (يفضّل الإنجليزية للعناوين مع تفاصيل عربية/إنجليزية في الجسم عند الحاجة).

---

## 3) التحقق قبل الدمج

من **جذر المستودع**:

```powershell
npm run verify   # format:check + typecheck + lint + test + build
```

أو فرديًا:

```powershell
npm run format:check
npm run typecheck
npm run lint
npm test
npm run build
```

- التنسيق عبر **Prettier** (`npm run format` للإصلاح التلقائي) — الإعدادات في `web/.prettierrc.json` و`web/.prettierignore`، وESLint لا يتعارض معه بفضل `eslint-config-prettier`.

- لا تُعدّل إعدادات لتعطيل فحص lint/typecheck لإخفاء أخطاء.
- عند إضافة اختبار لاختبارات PostgreSQL الحيّة، تأكد أنه يُتخطّى بأمان بدون `PG_CONTAINER`.
- **اختبارات E2E (Playwright):** تُشغّل من الجذر عبر `npm run e2e` (أو `npm run e2e` داخل `web/`). تعمل في **Demo Mode فقط** ببيانات وحسابات وهمية وبدون أي اتصال حقيقي بـ Supabase أو Paymob أو أي بوابة دفع. الاختبارات موجودة في `web/e2e/` والإعداد في `web/playwright.config.ts`.
- **تجاهل commits التنسيق في `git blame`:** بعد الاستنساخ شغّل مرة واحدة:

  ```powershell
  git config blame.ignoreRevsFile .git-blame-ignore-revs
  ```

  الملف يحتوي commits التنسيق فقط (مثل اعتماد Prettier) حتى لا تشوّش على `git blame`.

---

## 4) قواعد تنظيم الكود

| النوع | المكان المناسب |
|-------|----------------|
| صفحة/مسار/Server Action/Route Handler | `web/src/app/` (الـ actions في `app/actions/`) |
| مكوّن واجهة | `web/src/components/<domain>/` (`layout`, `shared`, `courses`, `learning`, `account`, `subjects`, `reports`, `ui`) |
| وصول لـ Supabase/تكامل خارجي | `web/src/lib/services/` |
| منطق نقي بلا I/O (قابل للاختبار) | `web/src/lib/utils/` |
| استيراد/تحديث جلسة Supabase أو عملاء | `web/src/lib/supabase/` |
| أنواع مشتركة | `web/src/lib/types/` |
| بيانات/منطق Demo | `web/src/lib/demo/` |

**قواعد الاستيراد:**
- من `app/` و`components/`: استخدم alias `@/...`.
- داخل `lib/`: استخدم استيرادات **نسبية** بامتداد `.ts` (`./format.ts`, `../types/index.ts`) ومع `import type` للأنواع فقط — لأن اختبارات Node تستورد هذه الملفات مباشرة.
- لا تستورد `lib/supabase/admin.ts` أو أي شيء يستخدم `SUPABASE_SERVICE_ROLE_KEY` في مكوّنات `"use client"`.

---

## 5) قواعد تعديل قاعدة البيانات (SQL)

1. لا تُعدّل ملف patch قديمًا طُبّق على بيئة — أنشئ patch جديدًا في `supabase/migrations/`.
2. اجعل الـ patch **idempotent وغير مدمّر** (`create table if not exists`, `create or replace`, `drop policy if exists`, ...).
3. حافظ على `tenant_id` وسياسات RLS في أي جدول جديد، وحدّث `supabase/verification/verify_post_multitenant.sql` إن لزم.
4. أضف الملف إلى `$freshOrder` و`$upgradeOrder` في `scripts/staging-migrate.ps1`، وحدّث `tests/staging-artifacts.test.mjs` والاختبارات ذات الصلة.
5. وثّق التغيير في `supabase/README.md`.
6. **لا تشغّل أي SQL على قاعدة الإنتاج** — استخدم مشروع Staging أو Docker محليًا فقط.

---

## 6) الأسرار والبيانات الحساسة

- لا ترفع `.env` أو `.env.local` أو أي مفاتيح/توكنات. القوالب فقط: `.env.example` و`web/.env.local.example` بقيم وهمية.
- المتغيرات التي تبدأ بـ `NEXT_PUBLIC_` تظهر في المتصفح — لا تضع فيها أسرارًا أبدًا.
- `SUPABASE_SERVICE_ROLE_KEY`، `PAYMOB_*`، `RESEND_API_KEY`، وWhatsApp tokens سيرفرية فقط.
- عند الاشتباه في تسريب سرّي: أبلِغ وفق [SECURITY.md](SECURITY.md) ولا تفتح Issue عامًا يحتوي السر.

---

## 7) التوثيق

- حدّث `README.md` عند تغيير الأوامر/المتغيرات/البنية.
- حدّث `docs/ARCHITECTURE.md` عند تغيير المعمارية أو التدفقات.
- التوثيق بالعربية هو الافتراضي مع الإبقاء على المصطلحات التقنية الإنجليزية.
- لا تحذف التقارير التاريخية في `docs/reports/`.
