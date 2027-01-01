# أُفُق (Ufuq) — منصة تعليمية متعددة المستأجرين

منصة marketplace تعليمية عربية (RTL) تربط المدرسين بالطلاب: المدرّس ينشئ كورساته وامتحاناته وواجباته، الطالب يشتري ويتعلّم ويتابع تقدّمه، والأدمن يدير المنصة والمدفوعات والعمولات. المشروع مبني على **Next.js 16 (App Router)** و**Supabase (PostgreSQL + Auth + Storage + RLS)** ومهيأ لاستضافة أكثر من جهة تعليمية على نفس قاعدة البيانات عبر عزل متعدد المستأجرين (`tenant_id`).

> **الوضع التجريبي:** التطبيق يعمل بدون Supabase من خلال Demo Mode (بيانات تجريبية محلية) — افتح `/login` واختر دورًا للتجربة. للتشغيل الحقيقي اتبع [docs/SETUP.md](docs/SETUP.md).

---

## الميزات

- **أدوار المستخدمين:** طالب، مدرّس، أدمن، مع حماية الصلاحيات على مستوى الصفحات و Server Actions و RLS.
- **Multi-Tenancy:** عزل بيانات كل جهة عبر `tenant_id` وسياسات RLS و RPCs آمنة (`SECURITY DEFINER` + تحقق من المستأجر).
- **صفحات عامة:** الرئيسية، المواد الدراسية `/subjects` (بحث وتصنيفات ومجموعات)، الكورسات، دليل المدرسين، صفحة الكورس، التحقق من الشهادات، السياسات.
- **التسجيل والدخول:** Supabase Auth (تأكيد البريد، استعادة كلمة المرور، OTP مُخزّن كـ hash).
- **لوحة المدرّس:** إدارة الكورسات والأقسام والدروس، الامتحانات (كويزات) مع استيراد Excel/PDF/Word، الواجبات وتسليمها، الجلسات المباشرة (Zoom)، التقارير.
- **تجربة الطالب:** لوحة تحكم، مشغّل الكورس وتتبّع التقدّم، حل الامتحانات والواجبات، الشهادات، الإشعارات، الطلبات.
- **لوحة الأدمن:** إدارة المستخدمين والكورسات والتصنيفات والكوبونات والإعلانات والإعدادات والعمولات والتقارير.
- **المدفوعات:** دفع يدوي (فودافون كاش / إنستاباي / تحويل بنكي) مع مراجعة الإيصالات، ودفع إلكتروني عبر **Paymob** (iframe + callback + webhook + معالجة refund/void وتأكيد idempotent).
- **الإشعارات:** بريد إلكتروني عبر Resend، إشعارات داخلية، ودعم اختياري لـ WhatsApp OTP (UltraMsg أو Meta Cloud API).
- **التقارير:** تقارير كورسات/امتحانات/واجبات مع تصدير CSV.
- **Docker:** `Dockerfile` متعدد المراحل (Next.js standalone + `docker/cluster.js`) و`docker-compose.yml` لتشغيل محلي مع PostgreSQL.

---

## التقنيات

| الطبقة | التقنيات |
|--------|----------|
| الواجهة | Next.js 16.5.3 (App Router) · React 19 · TypeScript 5 · Tailwind CSS 4 |
| الخلفية | Next.js Server Actions & Route Handlers · Supabase (`@supabase/ssr`, `supabase-js`) |
| قاعدة البيانات | PostgreSQL · Supabase Auth · Storage · Row Level Security · PL/pgSQL RPCs/Triggers |
| التكاملات | Paymob · Resend · WhatsApp (UltraMsg / Meta Cloud API) |
| ملفات ومستندات | `xlsx` · `mammoth` · `unpdf` · `qrcode` |
| الاختبارات | Node.js `node:test` (اختبارات وحدات واختبارات SQL/أمنية) · Playwright (E2E في Demo Mode) · k6 (اختبار تحميل) |
| البنية والتشغيل | Docker · Docker Compose · PowerShell migration runner |

---

## بنية المشروع

```
Ufuq/
├── web/                        # تطبيق Next.js 16 (App Router)
│   ├── src/
│   │   ├── app/                # الصفحات، Server Actions، API Routes (admin, teacher, learn, courses, subjects, ...)
│   │   ├── components/         # مكونات الواجهة
│   │   │   ├── account/        # نماذج الحساب
│   │   │   ├── courses/        # الكورسات، الدفع، الجلسات المباشرة، الطلبات
│   │   │   ├── layout/         # الهيدر، الفوتر، القوائم، الثيم
│   │   │   ├── learning/       # الامتحانات، الواجبات، الشهادات، مسار الدراسة
│   │   │   ├── reports/        # عرض التقارير
│   │   │   ├── shared/         # عناصر مشتركة (أيقونات التصنيفات، الصور، Reveal، ...)
│   │   │   ├── subjects/       # مستكشف المواد
│   │   │   └── ui/             # مكونات التصميم الأساسية (Button, Card, Modal, ...)
│   │   ├── lib/
│   │   │   ├── services/       # الوصول للبيانات والتكاملات (auth, paymob, reports, queries, ...)
│   │   │   ├── utils/          # منطق نقي قابل للاختبار (format, tenant, subjects, quiz-import, ...)
│   │   │   ├── supabase/       # عملاء Supabase (client/server/admin/config)
│   │   │   ├── types/          # أنواع TypeScript المشتركة
│   │   │   └── demo/           # بيانات ووضع Demo
│   │   └── proxy.ts            # Next.js proxy (تحديث جلسة Supabase)
│   ├── public/                 # الأصول العامة (og.png, ...)
│   └── package.json            # أوامر التطوير/البناء/الاختبارات
├── supabase/                   # قاعدة البيانات (SQL)
│   ├── schema.sql              # المخطط الأساسي + Triggers + RLS + RPCs + Views
│   ├── storage.sql             # Buckets وسياسات Storage
│   ├── migrations/             # Patch SQL بترتيب التطبيق
│   ├── verification/           # Pre/Post-flight read-only checks
│   ├── diagnostics/            # فحوصات ومطابقة Paymob
│   ├── maintenance/            # سكربتات صيانة (activate_teacher.sql)
│   ├── templates/              # قالب بريد تأكيد التسجيل
│   └── README.md               # دليل قاعدة البيانات
├── tests/                      # اختبارات node:test + load/load.js (k6)
├── scripts/                    # staging-migrate.ps1
├── docker/                     # cluster.js + postgres-init (تشغيل محلي)
├── docs/                       # التوثيق (Setup, Schema, Multi-tenant, Runbook, ...)
│   └── reports/                # تقارير أمنية/جاهزية تاريخية
├── business-proposal/          # عرض الأعمال (HTML/PDF/PPTX)
├── .vscode/                    # إعدادات VS Code مشتركة
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── README.md
```

شرح تفصيلي لقاعدة البيانات وترتيب التطبيق في [supabase/README.md](supabase/README.md)، وفهرس التوثيق في [docs/README.md](docs/README.md).

---

## التثبيت

### المتطلبات

- **Node.js 22+** (تم التطوير والاختبار على Node 26) و npm.
- حساب **Supabase** (للتشغيل الحقيقي) — اختياري للتجربة في Demo Mode.
- **Docker** (اختياري): للتشغيل المحلي بقاعدة بيانات أو لاختبارات PostgreSQL الحيّة.
- **PowerShell 5.1+** مع `psql`/`pg_dump` أو Docker: لتشغيل `scripts/staging-migrate.ps1`.

### خطوات التشغيل

```powershell
git clone https://github.com/emarayoussef91-arch/Ufuq.git
cd Ufuq
cd web
npm install
Copy-Item .env.local.example .env.local
npm run dev
```

ثم افتح `http://localhost:3000`. إذا تركت متغيرات Supabase فارغة سيعمل الموقع في **Demo Mode** (اختر الدور من `/login`).

---

## التطوير المحلي

| الأمر (من داخل `web/`) | الوصف |
|------------------------|-------|
| `npm run dev` | تشغيل سيرفر التطوير (Turbopack) على `http://localhost:3000` |
| `npm run build` | بناء إنتاجي |
| `npm run start` | تشغيل النسخة المبنية |
| `npm run lint` | ESLint (مع `eslint-config-prettier`) |
| `npm run typecheck` | فحص أنواع TypeScript |
| `npm run format` | تنسيق الكود بـ Prettier |
| `npm run format:check` | التحقق من التنسيق دون تعديل |
| `npm test` | تشغيل كل اختبارات `node:test` من `tests/` |
| `npm run e2e` | تشغيل اختبارات Playwright E2E في Demo Mode (يبني ويشغّل التطبيق على منفذ 3100) |

- **VS Code:** افتح جذر المستودع؛ الإعدادات الموصى بها والإضافات وتكوينات التشغيل موجودة في `.vscode/` (التنسيق التلقائي عند الحفظ عبر Prettier وإصلاح ESLint).
- **إعادة توليد عميل Supabase:** `web/src/lib/supabase/*` و`web/src/proxy.ts` تعتمد على متغيرات البيئة العامة فقط في المتصفح؛ `SUPABASE_SERVICE_ROLE_KEY` يُستخدم في السيرفر فقط.
- **Docker محلي:**

  ```powershell
  Copy-Item .env.example .env
  docker compose up --build
  ```

  يبدأ خدمة PostgreSQL (تهيئة أولية من `docker/postgres-init/00_supabase_compat.sql` ثم `supabase/schema.sql` و`supabase/storage.sql` وكل ملفات `supabase/migrations/` بالترتيب الموثق في [supabase/README.md](supabase/README.md)) وتطبيق Next.js على `http://127.0.0.1:3000`. الفحص الصحي: `/api/health`.
- **اختبارات التحميل (k6):** موجودة في `tests/load/load.js` وتعمل في Demo Mode فقط؛ راجع [docs/STAGING_DEPLOY_RUNBOOK.md](docs/STAGING_DEPLOY_RUNBOOK.md).

### أوامر سريعة من جذر المستودع

| الأمر | الوصف |
|-------|-------|
| `npm run dev` | تشغيل سيرفر التطوير |
| `npm run typecheck` | فحص أنواع TypeScript |
| `npm run lint` | ESLint |
| `npm run format` · `npm run format:check` | تنسيق Prettier / التحقق منه |
| `npm test` | اختبارات `node:test` من `tests/` |
| `npm run e2e` | اختبارات Playwright E2E في Demo Mode |
| `npm run build` | بناء إنتاجي |
| `npm run verify` | format:check + typecheck + lint + test + build معًا |

> CI على GitHub Actions (`.github/workflows/ci.yml`) يشغّل على كل push/PR بدون أي خطوة نشر:
> - **`verify`:** تنسيق + typecheck + lint + **كل اختبارات `node:test` بما فيها اختبارات PostgreSQL الحيّة** (يهيّئ PostgreSQL من `docker-compose.yml` وملفات `supabase/` ثم يمرّر `PG_CONTAINER=ufuq-pg`) + build.
> - **`e2e`:** اختبارات Playwright للرحلات الحرجة في Demo Mode فقط (Chromium).

> لتجاهل commits التنسيق في `git blame`: `git config blame.ignoreRevsFile .git-blame-ignore-revs`.

---

## متغيرات البيئة

انسخ `web/.env.local.example` إلى `web/.env.local` (لا تُرفع ملفات `.env*` الحقيقية للمستودع أبدًا). القيم الفعلية تُجلب من لوحة Supabase/Tinkad.

| المتغير | مطلوب | الوصف |
|---------|-------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | نعم (Supabase) | رابط مشروع Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | نعم (Supabase) | المفتاح العام (anon) |
| `NEXT_PUBLIC_SITE_URL` | موصى به | الأصل القانوني للتطبيق (روابط Auth/الدفع)، مثل `https://ufuq.example` |
| `SUPABASE_SERVICE_ROLE_KEY` | سيرفر فقط | مفتاح service_role — لا يُستخدم في المتصفح ولا يُرفع للمستودع |
| `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_EMAIL` | اختياري | إرسال البريد عبر Resend |
| `PAYMOB_API_KEY`, `PAYMOB_INTEGRATION_ID`, `PAYMOB_IFRAME_ID`, `PAYMOB_HMAC_SECRET` | اختياري | الدفع الإلكتروني Paymob |
| `ULTRAMSG_INSTANCE_ID`, `ULTRAMSG_TOKEN` | اختياري | WhatsApp OTP عبر UltraMsg |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME`, `WHATSAPP_TEMPLATE_LANG` | اختياري | WhatsApp Cloud API |
| `APP_PORT`, `NEXT_PUBLIC_SITE_URL`, `POSTGRES_*` | اختياري | إعدادات Docker Compose المحلية (انظر `.env.example`) |
| `NEXT_PUBLIC_UFUQ_DEMO_MODE` | للاختبارات فقط | القيمة `1` تجبر التطبيق على Demo Mode حتى لو كانت متغيرات Supabase مضبوطة في `.env.local` — تستخدمها Playwright E2E؛ **لا تستخدمها في الإنتاج** |

> ⚠️ أي مفتاح يُضاف إلى متغيرات `NEXT_PUBLIC_*` يظهر في المتصفح؛ لا تضع فيه أسرارًا.

---

## إعداد Supabase

1. أنشئ مشروعًا جديدًا على [supabase.com](https://supabase.com).
2. شغّل ملفات SQL بالترتيب الموضّح في [supabase/README.md](supabase/README.md) — للبدء السريع اتبع [docs/SETUP.md](docs/SETUP.md):
   - `supabase/schema.sql`
   - `supabase/storage.sql`
   - ملفات `supabase/migrations/patch_*.sql` بالترتيب المذكور في `scripts/staging-migrate.ps1`.
3. أضف `NEXT_PUBLIC_SUPABASE_URL` و`NEXT_PUBLIC_SUPABASE_ANON_KEY` إلى `web/.env.local`، واضبط `NEXT_PUBLIC_SITE_URL`.
4. فعّل البريد/Storage من لوحة Supabase، ويمكن استخدام `supabase/templates/email_template_confirm_signup.html` كقالب تأكيد التسجيل.
5. للبيئات الجديدة/Staging استخدم سكربت الترحيل المحمي:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\staging-migrate.ps1 `
     -DatabaseUrl $env:STAGING_DB_URL -Mode fresh -ConfirmStaging
   ```

   السكربت يرفض العمل بدون `-ConfirmStaging`، يأخذ نسخة احتياطية `pg_dump` أولًا، ويشغّل فحوصات pre/post-flight. **لا تشغّله على قاعدة الإنتاج** — راجع [docs/STAGING_DEPLOY_RUNBOOK.md](docs/STAGING_DEPLOY_RUNBOOK.md) و[docs/MULTITENANT_MIGRATION.md](docs/MULTITENANT_MIGRATION.md).

---

## الاختبارات

```powershell
# من جذر المستودع
node --test tests/*.test.mjs

# أو من داخل web/
npm test
```

- الاختبارات تغطي: منطق المواد والتصنيفات، تنسيق التواريخ/الأسعار، صلاحيات Multi-Tenant، تحقق OTP، حماية Paymob وrefund/void، تقارير CSV، استيراد الكويزات (بما فيها Excel)، عزل RLS في SQL، وترتيب ملفات الترحيل.
- **9 اختبارات PostgreSQL حيّة** يتم تخطيها تلقائيًا بدون قاعدة بيانات؛ لتشغيلها:

  ```powershell
  docker compose up -d db              # يهيّئ القاعدة بكل ملفات supabase/ بالترتيب
  $env:PG_CONTAINER = "ufuq-pg"        # اسم حاوية db في docker-compose.yml
  npm test
  ```

  راجع [tests/README.md](tests/README.md) للتفاصيل.
- **التحقق الكامل قبل الدمج (من جذر المستودع):**

  ```powershell
  npm run verify
  npm run e2e       # Playwright E2E في Demo Mode (اختياري محليًا، إلزامي في CI)
  ```

---

## البناء والنشر

- **بناء محلي:**

  ```powershell
  cd web
  npm run build
  npm run start
  ```

- **Docker:** `docker compose up --build` (انظر أعلاه)، أو بناء الصورة `docker build -t ufuq .` وتشغيلها مع متغيرات البيئة المطلوبة.
- **النشر:** لا يوجد نشر تلقائي مرتبط بالمستودع. النشر الإنتاجي يتم يدويًا بعد اجتياز الاختبارات والبناء، مع ضبط متغيرات البيئة على منصة الاستضافة (Vercel أو Docker) وعدم استخدام مفاتيح الإنتاج محليًا. راجع [docs/STAGING_DEPLOY_RUNBOOK.md](docs/STAGING_DEPLOY_RUNBOOK.md) لخطوات بيئة Staging.

---

## المساهمة

1. اعمل على فرع ميزة/إصلاح متفرّع من فرع التطوير (`multitenant`) ولا تدفع مباشرة إلى `main` — التفاصيل في [CONTRIBUTING.md](CONTRIBUTING.md) وسياسة الأمان في [SECURITY.md](SECURITY.md).
2. اتبع [Conventional Commits](https://www.conventionalcommits.org/) في رسائل الالتزام، مثل `feat(subjects): ...` أو `fix(payments): ...`.
3. قبل فتح Pull Request شغّل من جذر المستودع: `npm run verify` (تنسيق + typecheck + lint + test + build).
4. أي تعديل على قاعدة البيانات يجب أن يكون **idempotent وغير مدمّر**، ويُضاف إلى `supabase/migrations/` مع تحديث ترتيب `scripts/staging-migrate.ps1` واختبارات `tests/staging-artifacts.test.mjs` عند الحاجة، وتوثيق الخطوة في [supabase/README.md](supabase/README.md).
5. لا ترفع أسرارًا أو ملفات `.env` أو مخرجات بناء (`node_modules/`, `.next/`, ...) ولا تعِد كتابة تاريخ Git.
6. حافظ على دعم RTL والعربية وتحديث التوثيق مع أي تغيير في الواجهة/السلوك.

---

## التوثيق

- [docs/README.md](docs/README.md) — فهرس التوثيق.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — المعمارية والتدفقات وMulti-Tenancy.
- [docs/SETUP.md](docs/SETUP.md) — تشغيل Supabase خطوة بخطوة.
- [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) — شرح الجداول والـ RLS.
- [docs/MULTITENANT_MIGRATION.md](docs/MULTITENANT_MIGRATION.md) — خطة الترحيل متعدد المستأجرين.
- [docs/STAGING_DEPLOY_RUNBOOK.md](docs/STAGING_DEPLOY_RUNBOOK.md) — دليل بيئة Staging.
- [docs/MVP_SPEC.md](docs/MVP_SPEC.md) · [docs/BUSINESS_MODEL.md](docs/BUSINESS_MODEL.md) · [docs/UI_DESIGN_SYSTEM.md](docs/UI_DESIGN_SYSTEM.md)
- [supabase/README.md](supabase/README.md) — قاعدة البيانات وترتيب الترحيل.
- [tests/README.md](tests/README.md) — دليل الاختبارات.
- [CONTRIBUTING.md](CONTRIBUTING.md) — دليل المساهمة · [SECURITY.md](SECURITY.md) — السياسة الأمنية.
- [docs/reports/](docs/reports/) — تقارير المراجعة الأمنية والجاهزية (مرجع تاريخي).
- [business-proposal/](business-proposal/) — عرض الأعمال.

---

## الترخيص

هذا المستودع مرخّص تحت **MIT** — راجع [LICENSE](LICENSE).
