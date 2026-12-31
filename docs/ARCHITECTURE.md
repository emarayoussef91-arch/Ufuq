# معمارية أُفُق (Architecture Overview)

هذا المستند يشرح كيف تتكوّن المنصة طبقةً بطبقة، وتدفّق الطلبات والمصادقة والدفع، ونموذج تعدد المستأجرين، وكيفية تنظيم الاختبارات. للتفاصيل التشغيلية راجع [SETUP.md](SETUP.md) و[../supabase/README.md](../supabase/README.md) و[DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

---

## 1) الصورة الكبيرة

```mermaid
flowchart LR
    B["المتصفح (RTL / React 19)"] --> P["Next.js Proxy<br/>web/src/proxy.ts"]
    P --> A["App Router<br/>src/app (صفحات + Server Actions)"]
    A --> S["طبقة الخدمات<br/>src/lib/services"]
    A --> R["API Routes<br/>api/health · api/visits · paymob/webhook · paymob/callback"]
    S --> DB["Supabase<br/>PostgreSQL + RLS + RPCs"]
    R --> DB
    S --> AUTH["Supabase Auth"]
    S --> ST["Supabase Storage<br/>receipts · thumbnails · course-files · quiz-answers"]
    S --> PAY["Paymob<br/>iframe + webhook"]
    S --> MAIL["Resend"]
    S --> WA["WhatsApp OTP<br/>UltraMsg / Meta Cloud API"]
    S -. "بدون Supabase" .-> DEMO["Demo Mode<br/>src/lib/demo"]
```

- **الواجهة:** Next.js 16 App Router (Server Components افتراضيًا) + مكوّنات عميلة (`"use client"`) عند الحاجة للتفاعل.
- **الطلبات المحمية:** `web/src/proxy.ts` يحدّد المسارات المحمية حسب الدور (`student` / `teacher` / `admin`)، يحدّث جلسة Supabase، ويدعم الدخول التجريبي عبر `ufuq_demo_role`.
- **الوصول للبيانات:** صفحات الخدمة (Server Components) وServer Actions وRoute Handlers تستدعي `src/lib/services/*`، والتي تستخدم عملاء Supabase أو ترجع لبيانات Demo عند عدم تهيئة Supabase.

---

## 2) طبقات `web/src`

| الطبقة | المسار | المسؤولية |
|--------|--------|-----------|
| الصفحات والمسارات | `app/` | صفحات RSC، layouts، loading skeletons، `sitemap.xml`/`robots.txt` |
| Server Actions | `app/actions/` | عمليات الكتابة (`auth`, `orders`, `payments`, `quizzes`, `assignments`, `progress`, `live`, `certificates`, `notifications`, `profile`) |
| API Routes | `app/api/` | `health` (فحص صحي)، `visits` (تتبّع الزيارات)، `payments/paymob/webhook` و`callback` |
| المكوّنات | `components/` | `layout`, `shared`, `courses`, `learning`, `account`, `subjects`, `reports`, `ui` |
| الخدمات | `lib/services/` | استعلامات Supabase، المدفوعات، التقارير، الإشعارات، البريد، التخزين |
| المنطق النقي | `lib/utils/` | دوال قابلة للاختبار بلا I/O: تنسيق، صلاحيات، تحقق OTP، أسعار Paymob، استيراد الكويزات، مسارات آمنة |
| عملاء Supabase | `lib/supabase/` | `client.ts` (متصفح)، `server.ts` (سيرفر + cookies)، `admin.ts` (service_role)، `config.ts` |
| الأنواع | `lib/types/` | أنواع TypeScript المشتركة (`index.ts`, `report-types.ts`) |
| وضع العرض | `lib/demo/` | `demo-auth.ts` (كوكي الدور) و`demo-data.ts` (بيانات محلية) |

### مبادئ التصميم

1. **المنطق القابل للاختبار منفصل عن I/O:** `lib/utils/*` لا تستورد عملاء Supabase، لذلك تستطيع اختبارات Node استيرادها مباشرة (مع `import type` واستيرادات نسبية بامتداد `.ts`).
2. **التحقق من الصلاحيات في 3 مستويات:** Proxy (توجيه الصفحات) + Server Actions/Route Handlers (فحص الجلسة والدور) + قاعدة البيانات (RLS + RPCs).
3. **`SUPABASE_SERVICE_ROLE_KEY` سيرفري فقط:** يُستخدم في `lib/supabase/admin.ts` لعمليات محدودة (تأكيد الطلبات، الإشعارات، OTP)، ولا يُستورد في مكوّنات عميلة.
4. **مصدر أصل واحد موثوق:** الروابط في البريد والدفع تُبنى من `NEXT_PUBLIC_SITE_URL` عبر `lib/utils/site-url.ts` وليس من ترويسات الطلب.
5. **الترجمة/العربية أولًا:** RTL، تنسيق تواريخ القاهرة والأسعار في `lib/utils/format.ts`.

---

## 3) تدفّق المصادقة

```mermaid
sequenceDiagram
    participant U as المستخدم
    participant N as Next.js (Action/Route)
    participant A as Supabase Auth
    participant D as PostgreSQL
    U->>N: تسجيل / دخول / استعادة كلمة المرور
    N->>A: signUp / signIn / reset
    A-->>U: بريد تأكيد / OTP (Resend أو WhatsApp)
    U->>N: إدخال الكود
    N->>D: RPC verify_verification_code (كود مُجزّأ + محاولات محدودة)
    D-->>N: نتيجة التحقق
    N-->>U: إعادة توجيه آمنة (safe-redirect)
```

- `handle_new_user` trigger ينشئ صف `profiles` تلقائيًا.
- تأكيد البريد يستخدم قالب `supabase/templates/email_template_confirm_signup.html`.
- `verify_verification_code` (في `patch_security_audit.sql`) يخزّن الكود كـ hash ويعتمد على RPC ذرّية مع حد للمحاولات.
- إعادة التوجيه بعد الدخول تمر عبر `sanitizeNextPath` / `resolvePostAuthDestination` (منع Open Redirect).

---

## 4) تدفّق الدفع (يدوي + Paymob)

```mermaid
sequenceDiagram
    participant S as الطالب
    participant APP as Next.js
    participant PM as Paymob
    participant DB as PostgreSQL (RPCs)
    S->>APP: إنشاء طلب
    APP->>DB: create_order (tenant_id + سعر من قاعدة البيانات)
    alt دفع يدوي
        S->>APP: رفع إيصال (bucket: receipts خاص)
        APP->>DB: admin_review_order (اعتماد/رفض)
    else دفع إلكتروني
        APP->>DB: set_online_order_reference (ربط المرجع من السيرفر)
        APP-->>S: تحويل إلى Paymob iframe
        PM->>APP: callback / webhook (HMAC)
        APP->>APP: تحقق HMAC + المبلغ (paymob-amount / paymob-event)
        APP->>DB: confirm_online_order (idempotent + يفعّل التسجيل)
        PM->>APP: حدث refund / void
        APP->>DB: mark_online_order_refunded (يعلّم الطلب دون إلغاء التسجيل)
    end
```

- تأكيد الطلب يعتمد على RPCs في قاعدة البيانات وليس كتابة مباشرة من العميل.
- **Paymob:** التحقق من المرجع والمبلغ وHMAC في `security-audit`؛ أحداث refund/void في `patch_paymob_refund_void.sql`.
- **العمولة:** تُحفظ snapshot على الطلب (`orders.commission_rate`) وتُحسب مستحقات المدرّس في `lib/utils/earnings.ts`.

---

## 5) نموذج تعدد المستأجرين (Multi-Tenant)

- كل جدول بيانات مرتبط بجهة يحتوي `tenant_id uuid not null`.
- **RLS:** السياسات تقارن `tenant_id` بمستأجر المستخدم/الجلسة (دوال مساعدة في SQL).
- **RPCs:** `patch_tenant_enforcement.sql` يضيف تحقق المستأجر داخل دوال `SECURITY DEFINER`.
- **الواجهة/الخدمات:** `lib/utils/tenant.ts` يوفّر `DEFAULT_TENANT_ID` و`resolvePublicTenantId` و`resolveSessionTenantId` و`assertSameTenant` (تفشل مغلقة عند القيم غير الصالحة).
- **التحقق:** `supabase/verification/verify_pre_multitenant.sql` و`verify_post_multitenant.sql` (read-only) واختبارات `tests/tenant-isolation.test.mjs` و`tests/phase1-security.test.mjs`.
- خطة الترحيل والـ Rollback في [MULTITENANT_MIGRATION.md](MULTITENANT_MIGRATION.md) ودليل Staging في [STAGING_DEPLOY_RUNBOOK.md](STAGING_DEPLOY_RUNBOOK.md).

---

## 6) قاعدة البيانات (Supabase)

| المجال | الملفات |
|--------|---------|
| المخطط الأساسي | `supabase/schema.sql` (جداول + Enums + Triggers + RLS + RPCs + Views) |
| التخزين | `supabase/storage.sql` + سياسات `quiz-answers` في `patch_quiz_review.sql` |
| الترحيلات | `supabase/migrations/patch_*.sql` (16 ملفًا) |
| التحقق | `supabase/verification/*.sql` |
| التشخيص | `supabase/diagnostics/*.sql` (Paymob) |
| الصيانة والقوالب | `supabase/maintenance/activate_teacher.sql` · `supabase/templates/email_template_confirm_signup.html` |

ترتيب التطبيق الكامل وطرق التطبيق (SQL Editor / سكربت Staging / Docker) في [../supabase/README.md](../supabase/README.md).

---

## 7) الاختبارات والجودة

```mermaid
flowchart LR
    T["tests/*.test.mjs (node:test)"] --> U["lib/utils (منطق نقي)"]
    T --> F["قراءة ملفات المصدر وSQL<br/>لاختبارات العقد والأمان"]
    T --> P["PostgreSQL حيّ (اختياري)<br/>PG_CONTAINER"]
    CI[".github/workflows/ci.yml"] --> TC["typecheck"]
    CI --> L["lint"]
    CI --> N["npm test"]
    CI --> B["npm run build"]
```

- اختبارات Node تغطي منطق المواد، التقارير، الامتحانات، الواجبات، الأمان، العزل، وترتيب ملفات الترحيل.
- 9 اختبارات PostgreSQL حيّة تُتخطّى تلقائيًا بدون `PG_CONTAINER`، وتُشغَّل كاملة على حاوية `ufuq-pg` المحلية (`docker compose up -d db`).
- التنسيق موحّد عبر **Prettier** (`web/.prettierrc.json` + `web/.prettierignore`) مع `eslint-config-prettier` لمنع التعارض، وفحص `format:check` ضمن CI.
- CI على GitHub Actions يشغّل `format:check` + `typecheck` + `lint` + `test` + `build` على Node 22 لكل push/PR (بدون أي خطوة نشر).
- تفاصيل الاختبارات في [../tests/README.md](../tests/README.md).

---

## 8) البناء والنشر

- `Dockerfile` متعدد المراحل: `npm ci` → `next build` (مخرجات standalone) → صورة `node:22-alpine` تعمل عبر `docker/cluster.js` مع فحص صحي على `/api/health`.
- `docker-compose.yml` يشغّل PostgreSQL محليًا (`ufuq-pg`: `00_supabase_compat.sql` ثم `schema.sql` و`storage.sql` وكل `migrations/` مباشرةً من `supabase/`) + التطبيق.
- النشر الإنتاجي يدوي ولا يوجد أي نشر تلقائي داخل المستودع.
