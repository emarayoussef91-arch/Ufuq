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

عدد من الاختبارات في `phase1-security.test.mjs` و`security-audit.test.mjs` و`tenant-isolation.test.mjs` و`staging-artifacts.test.mjs` تُتخطّى تلقائيًا إلا إذا ضُبط متغير البيئة `PG_CONTAINER` (اسم حاوية PostgreSQL المحلية المهيأة بملفات `supabase/` بالترتيب الكامل — `ufuq-pg` في `docker-compose.yml`).

```powershell
# من جذر المستودع: يهيّئ قاعدة محلية بكل schema/storage/migrations بالترتيب
docker compose up -d db
$env:PG_CONTAINER = "ufuq-pg"
npm test
```

> - الاختبارات تنفّذ SQL داخل الحاوية عبر `docker exec ... psql -U ufuq -d ufuq`، فلا تحتاج `psql` مثبتًا على الجهاز.
> - أول تشغيل يأخذ ~15 ثانية لحد ما كل ملفات SQL تُطبَّق وتصبح الحاوية `healthy` (الـ healthcheck يفحص TCP عشان ما يعلنش جاهزية قبل انتهاء التهيئة)؛ انتظر `healthy` قبل تشغيل الاختبارات.
> - لو عدّلت ملفات SQL بعد أول تهيئة: `docker compose down -v` ثم `docker compose up -d db` (بيانات محلية فقط).
> - بدون `PG_CONTAINER` تُتخطّى هذه الاختبارات (skipped) ولا تُعدّ فاشلة.
> - آخر تشغيل موثّق: 113 اختبارًا — 104 ناجح، 0 فاشل، 9 متخطاة بدون `PG_CONTAINER`؛ ومع `ufuq-pg` كل الاختبارات الحيّة تعمل.

## اختبارات E2E (Playwright)

اختبارات الرحلات الحرجة موجودة في `web/e2e/` وتعمل في **Demo Mode فقط** ببيانات وحسابات وهمية:

| الملف | التغطية |
|-------|---------|
| `web/e2e/auth.spec.ts` | صفحة الدخول/التسجيل في Demo Mode، دخول الأدوار، حماية المسارات وإعادة التوجيه بـ `next`، تسجيل الخروج. |
| `web/e2e/courses.spec.ts` | تصفح الكورسات والبحث، صفحة الكورس، 404، لوحة الطالب، مشغل الكورس. |
| `web/e2e/purchase.spec.ts` | إتمام طلب شراء يدوي ببيانات وهمية، تحقق الحقول، ورفض نقاط Paymob الآمنة بدون مفاتيح (بدون أي دفع حقيقي). |
| `web/e2e/certificates.spec.ts` | صفحة الشهادات وتفاصيلها في Demo Mode، صفحة التحقق، حماية المسار. |

```powershell
# من جذر المستودع (يبني ويشغّل التطبيق على المنفذ 3100 تلقائيًا)
npm run e2e

# أول مرة فقط لتثبيت متصفح Chromium
cd web
npx playwright install chromium
```

- الإعداد في `web/playwright.config.ts` ويمرّر `NEXT_PUBLIC_UFUQ_DEMO_MODE=1` ويمنع أي مفاتيح Paymob/Supabase حقيقية من البيئة.
- التقارير والمخرجات (`playwright-report/`, `test-results/`) مستثناة من Git.
- في CI يعمل job مستقل `e2e` على GitHub Actions.

## اختبارات التحميل

`load/load.js` سكربت k6 لاختبار الصفحات العامة وLogin Gate والجلسات في **Demo Mode** فقط:

```powershell
k6 run -e BASE_URL=http://127.0.0.1:3100 tests/load/load.js
```

لا تشغّله على نسخة Staging متصلة بـ Supabase حقيقية. راجع [../docs/STAGING_DEPLOY_RUNBOOK.md](../docs/STAGING_DEPLOY_RUNBOOK.md).

## ملاحظات

- الاختبارات تستورد `xlsx` من `../web/node_modules/xlsx/xlsx.mjs` لأن الاعتماديات مثبتة داخل `web/`؛ شغّل `npm install` داخل `web/` أولًا.
- لا تشغّل الاختبارات على قاعدة بيانات الإنتاج؛ اختبارات PostgreSQL الحيّة تستهدف حاوية محلية فقط.
