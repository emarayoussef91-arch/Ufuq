# قاعدة بيانات أُفُق (Supabase / PostgreSQL)

هذا المجلد يحتوي كل تعريفات قاعدة البيانات: المخطط الأساسي، ملفات الترحيل (patches)، فحوصات التحقق، التشخيص، الصيانة، والقوالب.

> **قبل أي تطبيق على قاعدة بيانات غير محلية:** خذ Backup/PITR وتأكد أنك على بيئة **Staging** أو مشروع جديد. لا تشغّل سكربت الترحيل على الإنتاج. راجع [../docs/MULTITENANT_MIGRATION.md](../docs/MULTITENANT_MIGRATION.md) و[../docs/STAGING_DEPLOY_RUNBOOK.md](../docs/STAGING_DEPLOY_RUNBOOK.md).

## البنية

```
supabase/
├── schema.sql                  # المخطط الأساسي: الجداول + Enums + Triggers + RLS + RPCs + Views + Grants
├── storage.sql                 # Buckets (receipts, thumbnails, course-files) وسياسات Storage
├── migrations/                 # Patches تراكمية idempotent (patch_*.sql)
│   ├── patch_exams_payments.sql
│   ├── patch_quiz_review.sql
│   ├── patch_platform_updates.sql
│   ├── patch_settings.sql
│   ├── patch_visits.sql
│   ├── patch_assignments.sql
│   ├── patch_live_sessions.sql
│   ├── patch_audit_fixes.sql
│   ├── patch_full_platform.sql
│   ├── patch_multitenant.sql
│   ├── patch_tenant_enforcement.sql
│   ├── patch_security_audit.sql
│   ├── patch_paymob_refund_void.sql
│   ├── patch_add_science_category.sql
│   ├── patch_grants.sql                 # Patch يدوي مستقل (Grants لـ anon/authenticated)
│   └── patch_public_courses_and_teachers.sql  # Patch يدوي مستقل (الدليل العام وصور المدرسين)
├── verification/
│   ├── verify_pre_multitenant.sql    # Read-only preflight قبل ترحيل multi-tenant
│   └── verify_post_multitenant.sql   # Read-only postflight (يفشل بصوت عالٍ عند أي خلل)
├── diagnostics/
│   ├── 01_paymob_db_only_checks.sql          # فحوصات Paymob للقراءة فقط
│   └── 02_paymob_reconcile_with_export.sql   # مطابقة قاعدة البيانات مع تصدير Paymob
├── maintenance/
│   └── activate_teacher.sql          # تفعيل حساب مدرّس يدويًا
├── templates/
│   └── email_template_confirm_signup.html  # قالب بريد تأكيد التسجيل (Supabase Auth)
└── README.md
```

### أين توجد RLS وFunctions وTriggers؟

لأسباب تتعلق بسلامة الترحيل، كل patch ملف SQL واحد مكتفٍ بذاته (`idempotent` وغير مدمّر) يحتوي معًا الجداول/الأعمدة والسياسات والدوال والـ Triggers الخاصة بميزته، بدل تفريقها إلى مجلدات منفصلة:

- **المخطط الأساسي** (`schema.sql`): الجداول، الـ Enums، دوال مساعدة مثل `set_updated_at` و`handle_new_user`، الـ RLS policies الأساسية، الـ RPCs، والـ Views.
- **الترحيلات** (`migrations/`): تضيف/تعدّل الجداول والسياسات والدوال وTriggers لكل ميزة (مثلًا `patch_multitenant.sql` يضيف `tenant_id` وسياسات RLS متعددة المستأجرين، و`patch_security_audit.sql` يشدّد دوال `SECURITY DEFINER` وOTP).
- **Storage policies**: في `storage.sql` وملفات patches المرتبطة بها (مثل `quiz-answers` في `patch_quiz_review.sql`).

### Seed Data

لا يوجد ملف SQL لبذور بيانات الإنتاج. البيانات التجريبية للعرض المحلي موجودة في الكود ضمن `web/src/lib/demo/demo-data.ts` وتُستخدم في Demo Mode فقط.

## ترتيب التطبيق

الترتيب المرجعي موجود في `scripts/staging-migrate.ps1` (المصفوفتان `$freshOrder` و`$upgradeOrder`)، ويغطيه اختبار `tests/staging-artifacts.test.mjs`.

### مشروع Supabase جديد (Fresh)

طبّق بالترتيب:

1. `schema.sql`
2. `storage.sql`
3. `migrations/patch_exams_payments.sql`
4. `migrations/patch_quiz_review.sql`
5. `migrations/patch_platform_updates.sql`
6. `migrations/patch_settings.sql`
7. `migrations/patch_visits.sql`
8. `migrations/patch_assignments.sql`
9. `migrations/patch_live_sessions.sql`
10. `migrations/patch_audit_fixes.sql`
11. `migrations/patch_full_platform.sql`
12. `migrations/patch_multitenant.sql`
13. `migrations/patch_tenant_enforcement.sql`
14. `migrations/patch_security_audit.sql`
15. `migrations/patch_paymob_refund_void.sql`
16. `migrations/patch_add_science_category.sql`

### ترقية قاعدة بيانات Staging قديمة (Upgrade)

ابدأ من `verification/verify_pre_multitenant.sql` ثم:

1. `migrations/patch_multitenant.sql`
2. `migrations/patch_tenant_enforcement.sql`
3. `migrations/patch_security_audit.sql`
4. `migrations/patch_paymob_refund_void.sql`
5. `migrations/patch_add_science_category.sql`

ثم `verification/verify_post_multitenant.sql`.

### Patch يدوي مستقل

- `migrations/patch_grants.sql` — منح صلاحيات `anon`/`authenticated` (يُستخدم عند الحاجة بعد `schema.sql`).
- `migrations/patch_public_courses_and_teachers.sql` — دليل الكورسات/المدرسين العام وصورة المدرّس.

كلاهما idempotent ولا يدخل ضمن تسلسل `staging-migrate.ps1` الافتراضي.

## طرق التطبيق

### 1) يدويًا عبر Supabase SQL Editor (للتشغيل الحقيقي/مشروع جديد)

اتبع [../docs/SETUP.md](../docs/SETUP.md) خطوة بخطوة: انسخ محتوى كل ملف والصقه في **SQL Editor** واضغط **Run**.

### 2) سكربت Staging المحمي (موصى به لـ Staging/CI)

```powershell
$env:STAGING_DB_URL = "postgresql://postgres:<PASSWORD>@db.<staging-ref>.supabase.co:5432/postgres?sslmode=require"

# قاعدة Staging جديدة/فارغة:
powershell -ExecutionPolicy Bypass -File .\scripts\staging-migrate.ps1 `
  -DatabaseUrl $env:STAGING_DB_URL -Mode fresh -ConfirmStaging

# قاعدة Staging قديمة عليها patches سابقة:
powershell -ExecutionPolicy Bypass -File .\scripts\staging-migrate.ps1 `
  -DatabaseUrl $env:STAGING_DB_URL -Mode upgrade -ConfirmStaging
```

ضمانات السكربت:
- يرفض العمل بدون `-ConfirmStaging` (exit code 2).
- يتحقق من صيغة الرابط ولا يطبع كلمة المرور.
- يأخذ نسخة احتياطية `pg_dump` في `backups/` (متجاهَل في Git) قبل أي تعديل.
- يشغّل preflight في وضع upgrade، ثم ملفات SQL بالترتيب، ثم postflight ويفشل عند أي خطأ.
- يستخدم `psql`/`pg_dump` المحليين أو حاوية `postgres:16-alpine` عبر Docker.

### 3) Docker محلي

`docker-compose.yml` يهيّئ حاوية PostgreSQL المحلية (`ufuq-pg`) بتركيب الملفات مباشرة من `supabase/` كمصدر وحيد للحقيقة:

1. `docker/postgres-init/00_supabase_compat.sql` (أدوار + مخططا `auth` و`storage` المبسّطان للاختبار المحلي فقط).
2. `supabase/schema.sql` ثم `supabase/storage.sql`.
3. كل ملفات `supabase/migrations/` بالترتيب الموثق أعلاه (Fresh order) حتى `patch_add_science_category.sql`.

لا توجد نسخ SQL مكررة داخل `docker/postgres-init/` بعد الآن؛ أي patch جديد يُضاف إلى `supabase/migrations/` ويُضاف سطره المقابل في `docker-compose.yml` مع تحديث `scripts/staging-migrate.ps1`. هذه التهيئة **للتشغيل والاختبار المحلي فقط**.

لتشغيل اختبارات PostgreSQL الحيّة بعد التهيئة:

```powershell
docker compose up -d db
$env:PG_CONTAINER = "ufuq-pg"
npm test
```

> أول تهيئة تأخذ ~15 ثانية؛ انتظر حتى تصبح الحاوية `healthy` (`docker inspect --format '{{.State.Health.Status}}' ufuq-pg`) قبل تشغيل الاختبارات — الـ healthcheck يفحص TCP فلا يُعلن الجاهزية أثناء تطبيق ملفات SQL.
> لو غيّرت ملفات SQL بعد أول تهيئة، أعد إنشاء الحجم المحلي: `docker compose down -v` ثم `docker compose up -d db` (بيانات محلية قابلة للحذف فقط).

## Diagnostics والصيانة

- `diagnostics/01_paymob_db_only_checks.sql` و`02_paymob_reconcile_with_export.sql`: فحوصات قراءة فقط (تستخدم معاملات Rollback) لمراجعة طلبات Paymob ومطابقتها مع تصدير Paymob.
- `maintenance/activate_teacher.sql`: تفعيل/اعتماد حساب مدرّس يدويًا.
- `templates/email_template_confirm_signup.html`: قالب بريد تأكيد التسجيل في Supabase Auth.

## قواعد المساهمة في SQL

1. أي patch جديد يجب أن يكون **idempotent** (`create ... if not exists`, `drop policy if exists`, `create or replace`) وغير مدمّر للبيانات.
2. أضف الملف في `migrations/` وأضفه إلى `$freshOrder` و`$upgradeOrder` في `scripts/staging-migrate.ps1`، وحدّث `tests/staging-artifacts.test.mjs` والاختبارات ذات الصلة.
3. أي جدول جديد يجب أن يحتوي `tenant_id` وسياسات RLS متوافقة مع باقي الجداول، مع تحديث `verification/verify_post_multitenant.sql` إذا لزم.
4. لا تشغّل SQL على الإنتاج من داخل التطوير؛ استخدم Staging فقط.
