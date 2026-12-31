# دليل تنفيذ Staging — Multi-Tenant (Ufuq)

> **قاعدة أساسية:** الدليل ده للتنفيذ على **مشروع Staging منفصل**. ممنوع استخدام رابط/مفاتيح قاعدة الإنتاج، وممنوع تشغيل أي SQL على الإنتاج قبل Backup/PITR حديث وموافقة صريحة.

## الملفات الجاهزة

| الملف | الغرض |
|-------|-------|
| `supabase/verification/verify_pre_multitenant.sql` | فحص Read-only قبل الترقية: يتأكد إن الجداول/الأعمدة/الدوال القديمة موجودة، ويفشل بوضوح لو ناقصة. |
| `supabase/verification/verify_post_multitenant.sql` | فحص Read-only بعد الترحيل: `tenant_id` + RLS + سياسات restrictive + Triggers + الدوال + فهارس + `daily_visits` PK + `site_settings`. |
| `scripts/staging-migrate.ps1` | سكريبت PowerShell آمن: Backup إلزامي ← Preflight (في Upgrade) ← تطبيق الملفات بالترتيب ← Postflight. |
| `docs/MULTITENANT_MIGRATION.md` | المرجع الكامل لترتيب الـ patches والـ Rollback والتوافق أثناء النشر. |
| `tests/load/load.js` | k6 لصفحات العامة + Login Gate + Logged-in (وضع الديمو فقط). |

---

## 0) تجهيز مشروع Staging

1. اعمل مشروع Supabase جديد مخصص للـ Staging (أو استرجاع Backup الإنتاج في مشروع منفصل).
2. متخلطش متغيرات بيئة الإنتاج مع Staging في Vercel أو محليًا.
3. حدد الطريقة:
   - **Fresh:** مشروع فاضي جديد → السكريبت يشغّل كل الملفات بالترتيب من `schema.sql` لحد `patch_tenant_enforcement.sql`.
   - **Upgrade:** قاعدة Staging عليها كل الـ patches القديمة → السكريبت يشغّل `patch_multitenant.sql` ثم `patch_tenant_enforcement.sql` فقط.

> متنسخش رابط قاعدة بيانات أو كلمة مرور في الشات أو في ملفات git. خليها في متغير بيئة على جهازك فقط.

---

## 1) تشغيل الترحيل على Staging

السكريبت يحتاج إما `psql`/`pg_dump` مثبتين، أو Docker Desktop شغال (هيستخدم `postgres:16-alpine` تلقائيًا).

```powershell
# متغير بيئة محلي (Staging فقط) - لا تطبعه ولا تحفظه في git
$env:STAGING_DB_URL = "postgresql://postgres:<STAGING_DB_PASSWORD>@db.<STAGING_REF>.supabase.co:5432/postgres?sslmode=require"

# Fresh Staging
powershell -ExecutionPolicy Bypass -File .\scripts\staging-migrate.ps1 `
  -DatabaseUrl $env:STAGING_DB_URL -Mode fresh -ConfirmStaging

# أو Upgrade Staging
powershell -ExecutionPolicy Bypass -File .\scripts\staging-migrate.ps1 `
  -DatabaseUrl $env:STAGING_DB_URL -Mode upgrade -ConfirmStaging
```

السكريبت بيعمل بالترتيب:
1. يرفض التشغيل بدون `-ConfirmStaging`.
2. يعمل Backup تحت `backups/` (مستثنى في `.gitignore`) عن طريق `pg_dump --format=custom`.
3. في Upgrade: يشغّل `verify_pre_multitenant.sql` ولو فيه أي FAIL يقف وميكملش.
4. يشغّل ملفات SQL بالترتيب (`ON_ERROR_STOP=1`):
   - Fresh: `schema.sql` → `storage.sql` → `patch_exams_payments.sql` → `patch_quiz_review.sql` → `patch_platform_updates.sql` → `patch_settings.sql` → `patch_visits.sql` → `patch_assignments.sql` → `patch_live_sessions.sql` → `patch_audit_fixes.sql` → `patch_full_platform.sql` → `patch_multitenant.sql` → `patch_tenant_enforcement.sql`.
   - Upgrade: `patch_multitenant.sql` → `patch_tenant_enforcement.sql`.
5. يشغّل `verify_post_multitenant.sql` (142 فحص) ولو فيه أي FAIL يرمي Exception ويوقف.

### لو هتعمل الخطوات يدويًا في SQL Editor

- **Fresh:** نفس ترتيب الملفات أعلاه.
- **Upgrade:** `verify_pre_multitenant.sql` ثم `patch_multitenant.sql` ثم `patch_tenant_enforcement.sql` ثم `verify_post_multitenant.sql`.
- متشغّلش `patch_grants.sql` على تثبيت جديد، وشوف ملاحظات `docs/MULTITENANT_MIGRATION.md`.

---

## 2) التحقق بعد الترحيل

لازم تشوف في آخر مخرجات `verify_post_multitenant.sql`:

```
POSTFLIGHT OK: 142 checks passed
```

وللتأكد محليًا (بدون Supabase إنتاج):

```powershell
# من جذر المستودع — قاعدة Docker المحلية مهيأة بكل ملفات supabase/ بالترتيب
docker compose up -d db
$env:PG_CONTAINER = "ufuq-pg"
npm test
npm run verify   # format:check + typecheck + lint + test + build
```

---

## 3) ربط نسخة Staging من الويب

- اعمل Deploy للفرع `multitenant` على **Vercel Preview/Staging** أو شغّل محليًا.
- في Vercel: راجع **Settings → Environment Variables** وخلي متغيرات Staging مربوطة ببيئة Preview/Staging ومش متداخلة مع Production.
- المتغيرات المطلوبة:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY` (سيرفر فقط)
  - `NEXT_PUBLIC_SITE_URL` (رابط Staging)
  - إعدادات Paymob/Resend/WhatsApp الاختيارية لو هتختبرها.
- في Supabase Staging: **Authentication → URL Configuration** حط Site URL/Redirect URLs على رابط Staging.
- `UFUQ_PUBLIC_TENANT_ID` اختياري؛ لو مش موجود بيستخدم الـ tenant الافتراضي `00000000-0000-0000-0000-000000000001`.

---

## 4) Smoke Test وظيفي على Staging (إلزامي)

| # | الاختبار | النتيجة المطلوبة |
|---|----------|------------------|
| 1 | `/api/health` | 200 `status: ok` |
| 2 | `/` و`/courses` و`/teachers` | 200 وسريعة (كاش 60 ثانية) |
| 3 | `/login` بدون تسجيل | 200 |
| 4 | فتح `/dashboard` بدون Login | تحويل لـ `/login?next=%2Fdashboard` |
| 5 | تسجيل طالب جديد + كود التفعيل | الحساب يتعمل ويتفعّل |
| 6 | تسجيل مدرس + موافقة أدمن عليه | يظهر في `/teachers` |
| 7 | إنشاء كورس ونشره | يظهر في `/` و`/courses` خلال ≤ 60 ثانية |
| 8 | شراء يدوي (إيصال) + مراجعة أدمن | الطلب `paid` والطالب يتسجل في الكورس |
| 9 | Paymob تجريبي (Callback/Webhook) | الطلب يتأكد مرة واحدة والإشعار يتبعت |
| 10 | امتحان: بدء/إجابة/تسليم/اعتماد | المحاولة والدرجة صح |
| 11 | واجب: تسليم/مراجعة | الدرجة والإشعار للطرفين |
| 12 | شهادة: استحقاق/إصدار/تحقق برقم | الشهادة تظهر وتتحقق |
| 13 | إشعارات: فتح الكل/واحد | العداد والقراءة صح |
| 14 | إعدادات الدفع من الأدمن | تتحدث وتظهر في صفحة الشراء |
| 15 | عزل Tenant: مستخدم/كورس في Tenant تاني | مايشوفش ولا يعدّل بيانات Tenant الأول |

> اختبار k6 (`tests/load/load.js`) شغال في **Demo Mode** فقط حاليًا (كوكي `ufuq_demo_role`). متشغّلوش على نسخة Staging متصلة بـ Supabase وتتوقع منه Login حقيقي.

### تشغيل k6 في Demo Mode محليًا

```powershell
# شغّل السيرفر بدون NEXT_PUBLIC_SUPABASE_URL/ANON_KEY (Demo Mode)
cd web
$env:NEXT_PUBLIC_SUPABASE_URL = ""
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = ""
$env:SUPABASE_SERVICE_ROLE_KEY = ""
npm.cmd run build
npm.cmd run start -- -p 3100

# في تيرمينال تاني من جذر المشروع:
k6 run -e BASE_URL=http://127.0.0.1:3100 tests/load/load.js
```

---

## 5) النشر على الإنتاج (لاحقًا وبعد نجاح Staging وموافقة صريحة)

الترتيب الإلزامي:
1. **Backup/PITR حديث** لقاعدة الإنتاج وتحقق من إمكانية الـ Restore.
2. **Preflight Read-only على الإنتاج:** `verify_pre_multitenant.sql` (لو فيه FAIL أوقف وشغّل الـ patch القديم الناقص بالترتيب).
3. شغّل `patch_multitenant.sql` ثم `patch_tenant_enforcement.sql` عن طريق SQL Editor أو `psql` (بـ Backup).
4. شغّل `verify_post_multitenant.sql` وتأكد `POSTFLIGHT OK`.
5. Deploy لكود الويب الجديد على Vercel (بعد ما SQL ينجح).
6. Smoke Test سريع على الإنتاج + مراقبة الـ Logs و`/api/health`.

### Git / Vercel (تنفذها أنت، مش الـ Agent)

```powershell
# راجع الفروع والكوميتات المحلية أولًا
git status
git log --oneline -6

# ارفع الفرع وافتح PR لمراجعة قبل الدمج في main
git push -u origin multitenant
```

- **تنبيه:** لو Vercel مفعّل Preview Deployments لكل الفروع ومتغيرات البيئة مشتركة بين Preview وProduction، أي push للفرع هيعمل Preview متصل بقاعدة الإنتاج. جهّز متغيرات بيئة Staging منفصلة أو نفّذ SQL على الإنتاج قبل الدفع للفرع.
- Vercel هيعمل Deploy تلقائي لـ `main` بعد الدمج؛ خلي خطوة SQL قبل الدمج/النشر.

### Rollback

راجع قسم Rollback في `docs/MULTITENANT_MIGRATION.md`:
- مشكلة في الكود فقط: ارجع نشر Vercel السابق وسيب SQL كما هو.
- مشكلة في البيانات: أوقف الكتابة مؤقتًا واسترجع Backup/PITR (الأفضل في مشروع استرجاع منفصل ثم تبديل متغيرات البيئة).

---

## حالة التحقق الحالية (بدون إنتاج)

- تم تنفيذ الـ migrations والاختبارات محليًا على Docker PostgreSQL فقط.
- تم اختبار `scripts/staging-migrate.ps1` على قاعدة Staging محلية مؤقتة (Fresh) + فحص Upgrade/Postflight على قاعدة عليها كل الـ patches.
- **لم يتم** تشغيل أي SQL أو k6 على Supabase/Vercel الخاصين بالمستخدم.
- **لم يتم** اختبار Auth/Paymob الحقيقي على Staging لحد الآن — ده اللي محتاج يتعمل في الخطوة 4.
