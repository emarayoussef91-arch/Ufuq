# اختبارات أُفُق

تستخدم الاختبارات عدّاء Node.js المدمج (`node:test`) بدون أطر خارجية، وتتعامل مباشرة مع ملفات TypeScript في `web/src` (خاصية type stripping في Node 22+/26). **تعتمد المسارات على وجود الاختبارات في جذر المستودع** (`tests/` بجوار `web/` و`supabase/`).

## التشغيل

```powershell
# من جذر المستودع
node --test tests/*.test.mjs

# أو من داخل web/
npm test
```

## تغطية الاختبارات

| الملف | التغطية |
|-------|---------|
| `subjects.test.mjs` | منطق المواد الدراسية، البحث، التجميع، وأيقونة العلوم. |
| `audit-regression.test.mjs` | تنسيق التواريخ/الأسعار/الروابط، إعادة التوجيه الآمن، إخفاء الأسعار. |
| `full-platform.test.mjs` | الامتحانات، الأرباح، الشهادات، الإشعارات، قواعد الواجبات. |
| `quiz-import.test.mjs` | استيراد الكويزات من Excel/CSV/نص والتحقق منها. |
| `reports.test.mjs` | تقارير الكورسات/الامتحانات/الواجبات وتصدير CSV. |
| `security-audit.test.mjs` | أمان الروابط/الـ webhook، OTP، Paymob، رؤوس الأمان وCSP، وفحص ملفات SQL الأمنية. |
| `tenant-isolation.test.mjs` | منطق عزل المستأجرين وترتيب multi-tenant. |
| `admin-tenant.test.mjs` | عملاء Supabase (admin/service role) وعدم تسريب بيانات المستأجر. |
| `public-cache.test.mjs` | الكاش العام والاستعلامات العامة وحدود `tenant_id`. |
| `staging-artifacts.test.mjs` | ترتيب ملفات sql في `scripts/staging-migrate.ps1` وملفات التحقق. |
| `load-script.test.mjs` | فحص محتوى سكربت التحميل في `load/load.js`. |
| `phase1-security.test.mjs` | اختبارات RLS وRPCs على PostgreSQL حيّ (تُتخطّى بدون قاعدة بيانات). |

## اختبارات PostgreSQL الحيّة

عدد من الاختبارات في `phase1-security.test.mjs` و`security-audit.test.mjs` و`tenant-isolation.test.mjs` تُتخطّى تلقائيًا إلا إذا ضُبط متغير البيئة `PG_CONTAINER` (اسم حاوية PostgreSQL تعمل عليها ملفات `docker/postgres-init/`).

```powershell
# مثال: تشغيل حاوية postgres محلية مهيأة بالسكربتات
docker run -d --name ufuq-pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 `
  -v "${PWD}/docker/postgres-init:/docker-entrypoint-initdb.d:ro" postgres:16-alpine

$env:PG_CONTAINER = "ufuq-pg"
node --test tests/*.test.mjs
```

> بدون `PG_CONTAINER` تُتخطّى هذه الاختبارات (skipped) ولا تُعدّ فاشلة.

## اختبارات التحميل

`load/load.js` سكربت k6 لاختبار الصفحات العامة وLogin Gate والجلسات في **Demo Mode** فقط:

```powershell
k6 run -e BASE_URL=http://127.0.0.1:3100 tests/load/load.js
```

لا تشغّله على نسخة Staging متصلة بـ Supabase حقيقية. راجع [../docs/STAGING_DEPLOY_RUNBOOK.md](../docs/STAGING_DEPLOY_RUNBOOK.md).

## ملاحظات

- الاختبارات تستورد `xlsx` من `../web/node_modules/xlsx/xlsx.mjs` لأن الاعتماديات مثبتة داخل `web/`؛ شغّل `npm install` داخل `web/` أولًا.
- لا تشغّل الاختبارات على قاعدة بيانات الإنتاج؛ اختبارات PostgreSQL الحيّة تستهدف حاوية محلية فقط.
