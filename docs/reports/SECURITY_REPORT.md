# تقرير مراجعة أمان منصة أُفُق (Ufuq)

- **التاريخ:** 2026-12-30
- **الفرع:** `security-audit` (متفرّع من `main` عند `50e12e2`)
- **نطاق العمل:** كود المنصة (Next.js App Router + Server Actions + API Routes + Supabase SQL/RLS/Storage) في المستودع المحلي فقط
- **طبيعة المراجعة:** مراجعة كود وتهيئات + اختبارات محلية (لم يتم أي اختبار على الإنتاج أو أي خدمة خارجية)

> ⚠️ **تنبيه:** وجود إصلاحات في هذا التقرير لا يعني أن المنصة "آمنة". النتائج المفتوحة والخطوات اليدوية في الأقسام 5 و6 و9 لازم تتنفّذ وتُختبر على Staging قبل أي اعتماد نهائي.

---

## 1) ملخص تنفيذي

تم تنفيذ المراجعة على 4 مراحل: رسم خريطة للمنصة والملفات الحسّاسة → مراجعة كل المسارات والـ Server Actions والـ API Routes وسياسات RLS وStorage → إصلاح كل ثغرة مؤكدة يمكن إصلاحها بأمان مع اختبار لكل إصلاح وcommit منفصل → كتابة هذا التقرير.

**النتيجة:** تم تأكيد وإصلاح **ثغرة حرجة واحدة (Critical)** في الدفع الإلكتروني (Paymob)، و**ثغرة عالية (High)** في ترويسات الطلب/الروابط، و**3 ثغرات متوسطة (Medium)**، و**ثغرة منخفضة (Low)** في تبعية تطوير. باقي **ثغرة عالية واحدة مفتوحة** (`xlsx@0.18.5`) تحتاج موافقة المالك قبل ترقيتها لأن الإصدار المُصلَح غير منشور على npm.

كل الإصلاحات البرمجية اتعملت على الفرع `security-audit` في 6 commits، والـ SQL اتسلّم كملف patch جديد **لازم المالك يشغّله يدويًا** على قاعدة البيانات:

```
supabase/migrations/patch_security_audit.sql
```

**مهم جدًا:** ثغرة الدفع الحرجة لا تُعتبر مُغلقة على قاعدة البيانات الحقيقية إلا بعد تشغيل `patch_security_audit.sql`؛ لأن الدالة القديمة `set_online_order_reference` ما زالت موجودة وصلاحيتها لـ `authenticated` قائمة لحد ما يتشغّل الـ patch (تفاصيل القسم 9).

---

## 2) نطاق المراجعة والمنهجية

- **الكود:** 182 ملف TypeScript/TSX (حوالي 33.8 ألف سطر) تحت `web/src`، كل الـ API Routes (7 مسارات)، كل ملفات الـ Server Actions، `proxy.ts`، `next.config.ts`، ومكتبات `lib/*`.
- **قاعدة البيانات:** `supabase/schema.sql` وكل ملفات `patch_*.sql` وسياسات RLS وStorage وTriggers ودوال `SECURITY DEFINER` وصلاحياتها.
- **الاعتماديات:** `npm audit` وتحليل شجرة الاعتماديات.
- **التعرّض للأسرار:** فحص الملفات المتتبعة وتاريخ Git بحثًا عن مفاتيح/ملفات `.env` (بدون طباعة أي قيم).
- **الاختبارات:** تشغيل مجموعة الاختبارات الموجودة + اختبارات جديدة على قاعدة PostgreSQL المحلية (`ufuq-db-1`) بعد تطبيق الـ patch، و`tsc --noEmit`، و`npm run build`.
- **قيود:** لا يوجد اختبار اختراق (Pentest) أسود على بيئة حقيقية، ولا اختبار تحميل/DoS، ولا فحص لوحات تحكم الخدمات الخارجية (Supabase / Paymob / Resend / UltraMsg).

---

## 3) جدول النتائج

### 3.1 نتائج مُصلحة في الكود

| ID | الخطورة | الموقع (قبل الإصلاح) | الوصف | الأثر الفعلي | الحالة | التحقق |
|---|---|---|---|---|---|---|
| SEC-01 | **Critical** | `supabase/migrations/patch_exams_payments.sql:337-414` و`patch_tenant_enforcement.sql:444-529`، `web/src/app/actions/payments.ts` | خطأ منطقي/تحكم صلاحيات: دالة `set_online_order_reference` كانت `SECURITY DEFINER` وممنوح لها `EXECUTE` لدور `authenticated`، وأي طالب يقدر يربط أي طلب معلّق بأي مرجع Paymob. ودالة `confirm_online_order` كانت تأكّد الطلب بدون التحقق من المبلغ المدفوع وبمرجع غير فريد. | **دفع أقل من السعر:** طالب ينشئ طلب لكورس غالي، يربطه بمرجع طلب رخيص مدفوع، ثم يؤكّد النظام الطلب الغالي ويفعّل الكورس تلقائيًا. خسارة مالية مباشرة للمنصة. | ✅ مُصلحة (كود + SQL) | اختبارات حية على PostgreSQL تؤكد: منع `authenticated` من الدالة، رفض المبلغ غير المطابق، قبول المبلغ المطابق وتفعيل الكورس. |
| SEC-02 | **High** | `web/src/lib/services/email.ts` (`getSiteOrigin`)، `web/src/app/actions/auth.ts` (`siteOrigin`)، `web/src/app/auth/callback/route.ts` (`url.origin`) | الاعتماد على ترويسات قابلة للتزوير (`Origin` / `Host` / `X-Forwarded-Host` / `X-Forwarded-Proto`) في بناء الروابط. | تسميم روابط استعادة كلمة المرور/التأكيد/إعادة الإرسال وإعادة توجيه المستخدم بعد الدخول إلى دومين المهاجم (سرقة الجلسة/كود الاستعادة)، وتوجيه `redirection_url` الخاص بـ Paymob لدومين خارجي. | ✅ مُصلحة | اختبارات ثابتة تتأكد أن المصدر يأتي فقط من `getSiteUrl()` (إعدادات السيرفر) ولا يوجد أي قراءة لترويسات الطلب. |
| SEC-03 | **Medium** | `web/src/app/actions/orders.ts` (152,162)، `web/src/lib/services/paymob.ts` (270,280)، `web/src/app/admin/actions.ts` (211,217,223,277-278,284,385-386,392) | حقن HTML في قوالب الإيميلات: إدخال `full_name`، عنوان الكورس، سبب الرفض، وطريقة/مرجع التحويل بدون escaping. | ترويسات/وسوم HTML مزوّرة داخل إيميلات رسمية للمنصة (للمشرف أو الطالب أو المدرس) — تصيّد/تضليل، واحتمال كسر بنية رسالة الإيميل. | ✅ مُصلحة | دالة `escapeHtml` + اختبارات وحدة واختبارات ثابتة على كل مواضع الإدخال. |
| SEC-04 | **Medium** | `web/next.config.ts` (لم تكن هناك ترويسات أمان) | غياب ترويسات HTTP الأمنية (CSP, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy, HSTS). | تضييق نطاق هجمات XSS/MIME sniffing/Clickjacking وتسريب الـ Referrer، والسماح بتحميل أي iframe/سكربت خارجي. | ✅ مُصلحة | اختبار يقرأ إعداد `next.config.ts` الفعلي في وضع الإنتاج ويتحقق من كل الترويسات وبنود CSP + نجاح `next build`. |
| SEC-05 | **Medium** | `web/src/app/actions/auth.ts:393-440` (قبل الإصلاح) | سباق زمني (Race) في التحقق من كود واتساب: قراءة الصف ثم زيادة `attempts` في أمر منفصل، مع تخزين الكود كنص صريح. | إرسال عدة طلبات متوازية تقرأ كلها `attempts = 0` → تجاوز حد 5 محاولات → تخمين كود 6 أرقام بالقوة الغاشمة وتفعيل/اختطاف حساب. | ✅ مُصلحة (كود + SQL) | دالة `verify_verification_code` بقفل `FOR UPDATE` وزيادة ذرية، وتخزين SHA-256، واختبارات حية على PostgreSQL (خطأ ×5 → قفل، صحيح → مرة واحدة، ترحيل النص القديم). |
| SEC-06 | **Low** | `web/package-lock.json` (تبعية `minimatch@11.0.22` عبر eslint) | ReDoS في `minimatch` (تأثير تطوير فقط، غير موجود في runtime). | تعطّل أداة التطوير/Lint فقط عند مدخلات خبيثة؛ لا أثر على المستخدمين. | ✅ مُصلحة (`npm audit fix` → `11.0.31`) | `npm audit` لم يعُد يُظهرها + 100/100 اختبار ناجح. |

### 3.2 نتائج مفتوحة

| ID | الخطورة | الموقع | الوصف | الأثر الفعلي | الحالة | التوصية |
|---|---|---|---|---|---|---|
| SEC-07 | **High** | `web/package.json:21` → `xlsx@0.18.5` | ثغرتان معروفتان في SheetJS: Prototype Pollution (GHSA-4r6h-8v6p-xvw6) وReDoS (GHSA-5pgg-2g8v-p4x9). لا يوجد إصلاح على npm. | الاستخدام الوحيد `parseImportFileAction` داخل `app/teacher/actions.ts` (رفع ملف Excel لاستيراد أسئلة اختبار). الاستغلال يحتاج حساب مدرس + ملف مصمم خصيصًا؛ الأثر المحتمل تعطّل الطلب/السيرفر أو تلوث prototype على السيرفر. الحد الأقصى لحجم الملف مطبّق. | ⏳ مفتوحة — تحتاج موافقة المالك | ترقية إلى إصدار SheetJS الرسمي المُصلَح من CDN الخاص بهم (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`) أو استبدال المكتبة. لا تقم بترقية من npm لأن أحدث إصدار هناك ما زال 0.18.5. |
| SEC-08 | **Medium** | إعدادات Supabase / الاستضافة (خارج الكود) | ضبط إعدادات Supabase Auth (Site URL، Redirect URLs، سياسة كلمات المرور، حماية كلمات المرور المسروقة، حدود المعدل) وترويسات CSP على الاستضافة الفعلية. | لو تركت مفتوحة، تبقى مخاطر إعادة التوجيه/تخمين كلمات المرور/إساءة استخدام نقاط النهاية قائمة رغم إصلاحات الكود. | ⏳ يدوي | اتبع قائمة القسم 9. |
| SEC-09 | **Low** | `web/src/app/actions/auth.ts` (`resendCustomCodeAction`) | إعادة إرسال كود واتساب لها مهلة 60 ثانية لنفس الهدف فقط، بدون حد يومي. | إزعاج المستخدم برسائل واتساب وتكلفة إرسال لو تم استغلالها بشكل متكرر (لا يتيح تجاوز التحقق). | ⏳ مفتوحة (مقترح مستقبلي) | إضافة حد يومي لكل هدف + rate limit على مستوى الحافة/الـ WAF. |

---

## 4) تفاصيل الإصلاحات (ما تم عمله بالضبط)

### SEC-01 — ثغرة تجاوز الدفع عبر Paymob (Critical) — commit `a8ab06d`

**السبب الجذري:**
1. `set_online_order_reference(p_order_id, p_reference)` كانت `SECURITY DEFINER` وممنوح لها `EXECUTE` للدور `authenticated`؛ أي طالب مسجّل يقدر يستدعيها عبر PostgREST على أي طلب يملكه ويضع فيه مرجع `paymob:<id>` لأي عملية دفع أخرى (رخيصة).
2. `confirm_online_order(p_paymob_order_id, p_transaction_id)` كانت تحدّد الطلب الأحدث بحالة `pending` الذي يطابق المرجع وتعلّمه `paid` بدون التحقق من أن المبلغ المدفوع يساوي مبلغ الطلب. Trigger `orders_after_update` بعدها بيسجّل الطالب في الكورس.
3. `create_order` كانت تسمح بتمرير `payment_reference` من العميل حتى مع `paymob`.
4. لا يوجد قيد فريد على `orders(payment_reference)` لطلبات Paymob.

**الإصلاح:**
- `web/src/app/actions/payments.ts:134-166`: ربط المرجع أصبح عبر `createAdminClient(session.tenantId)` (service_role) بعد التحقق من ملكية الطلب (`student_id = session.userId`) ونفس الـ tenant وحالة `pending` وطريقة `paymob` — مع إبقاء فحص الفريق في الكود.
- `web/src/lib/utils/paymob-amount.ts`: دالة `parsePaymobAmountCents` تقبل فقط عدد صحيح موجب (بالبياستر).
- `web/src/lib/services/paymob.ts:297-352`: `confirmPaymobOrder` تتحقق من وجود مبلغ صالح وتمرّره `p_amount_cents` إلى RPC. الحقل `amount_cents` مُغطّى بتوقيع HMAC في Paymob (أول حقل في `PAYMOB_HMAC_FIELDS`) والتحقق من HMAC يتم قبل الاستدعاء في الـ webhook والـ callback.
- `web/src/app/api/payments/paymob/webhook/route.ts` و`callback/route.ts`: استخراج `amount_cents` وتمريره للتحقق.
- `supabase/migrations/patch_security_audit.sql`:
  - `set_online_order_reference` (سطر 40): `REVOKE` من `public, anon, authenticated` و`GRANT` لـ `service_role` فقط + التحقق من صيغة المرجع.
  - حذف التوقيع القديم `confirm_online_order(text, text)` وإنشاء `confirm_online_order(p_paymob_order_id text, p_transaction_id text default null, p_amount_cents integer default null)` (سطر 87): يقفل الصف `FOR UPDATE`، يرفض إذا كان المبلغ المدفوع ≠ `round(order.amount * 100)` برسالة `Paid amount does not match order amount`، ويظل `service_role` فقط.
  - `create_order` (سطر 152): يتجاهل أي `payment_reference` مُرسل من العميل عند `paymob`.
  - فهرس فريد جزئي `orders_paymob_reference_uidx` (سطر 31). لو وُجدت بيانات قديمة مكررة، الـ patch يطبع `WARNING` ويكمل بدون الفهرس — لازم المالك يراجع المخرجات ويصلح التكرار ويعيد التشغيل (القسم 9).

**اختبارات:** `tests/security-audit.test.mjs` — اختبارات `parsePaymobAmountCents`، اختبارات ثابتة على ربط الكود والـ SQL، واختبار PostgreSQL حي (Rollback) يثبت:
- `authenticated` يفشل في استدعاء `set_online_order_reference`.
- `create_order('...', 'paymob', 'paymob:cheap-paid-order', ...)` لا يخزّن المرجع.
- `confirm_online_order` يرفض مبلغًا غير مطابق (100 بدل 25000) ويقبل المطابق (25000) مع إنشاء enrollment.
- `service_role` يقدر يربط مرجعًا لطلب `pending` فقط.

### SEC-02 — تزوير أصل الموقع عبر الترويسات (High) — commit `d18c36e`

- `web/src/lib/services/email.ts:15`: `getSiteOrigin()` ترجع `getSiteUrl()` فقط (من `NEXT_PUBLIC_SITE_URL` / إعدادات السيرفر) ولا تقرأ أي ترويسة.
- `web/src/app/actions/auth.ts:578`: `siteOrigin()` ترجع `getSiteUrl()` فقط؛ وتمت إزالة استيراد `headers`.
- `web/src/app/auth/callback/route.ts:11`: كل إعادة التوجيه تعتمد على `origin = getSiteUrl()` بدلاً من `url.origin`.

**ملاحظة إعداد:** تأكد أن `NEXT_PUBLIC_SITE_URL` مضبوط على الدومين الرسمي في بيئة الإنتاج (بدون شرطة في الآخر)، لأن كل روابط الإيميل وPaymob تعتمد عليه الآن.

### SEC-03 — حقن HTML في قوالب الإيميل (Medium) — commit `994a9fa`

- ملف جديد `web/src/lib/utils/html-escape.ts`: `escapeHtml()` تهرب `& < > " '`.
- `web/src/lib/services/email.ts:19`: إعادة تصدير `escapeHtml` للاستخدام في كل مكان.
- تطبيق الهروب على: اسم الطالب/المدرس، عنوان الكورس، سبب الرفض، طريقة التحويل، والمرجع في:
  - `web/src/app/actions/orders.ts:142-143` وما بعدها.
  - `web/src/lib/services/paymob.ts` داخل `notifyOrderPaid`.
  - `web/src/app/admin/actions.ts` (إشعارات تأكيد/رفض الطلب وإشعارات التحويل).

### SEC-04 — ترويسات HTTP الأمنية (Medium) — commit `12ad5f3`

في `web/next.config.ts` تمت إضافة `headers()` تطبّق على كل المسارات `/(.*)`:

| الترويسة | القيمة |
|---|---|
| `Content-Security-Policy` | `default-src 'self'`؛ `script-src 'self' 'unsafe-inline'` (و`'unsafe-eval'` في التطوير فقط)؛ `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`؛ `font-src 'self' https://fonts.gstatic.com data:`؛ `img-src/media-src` للمحتوى المحلي و`*.supabase.co`؛ `connect-src 'self' https://*.supabase.co wss://*.supabase.co`؛ `frame-src 'self' https:`؛ `frame-ancestors 'self'`؛ `base-uri 'self'`؛ `form-action 'self'`؛ `object-src 'none'`؛ `worker-src 'self' blob:`؛ `upgrade-insecure-requests` في الإنتاج |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `SAMEORIGIN` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()` |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` (في الإنتاج فقط) |

**ملاحظات مهمة:**
- `script-src` يحتاج `'unsafe-inline'` لأن Next.js App Router يحقن سكربتات hydration inline وسكربت الثيم في `layout.tsx`. هذا يقلل فاعلية CSP ضد XSS؛ كتحسين مستقبلي يمكن الانتقال إلى CSP بـ nonce (يتطلب تحويل مسار المصادقة إلى middleware). لا يوجد حاليًا أي `dangerouslySetInnerHTML` بمدخلات مستخدم (فقط `JsonLd` مع تهريب `<` وسكربت الثيم الثابت).
- `frame-src 'self' https:` مقصود ومؤقت: صفحة Paymob iframe قد تنتقل لصفحات 3-D Secure البنكية على دومينات متعددة. **لازم اختبار عملية دفع كاملة ببطاقة اختبار Paymob على Staging** بعد النشر؛ لو اتأكدت الدومينات المطلوبة يمكن تضييق `frame-src` لاحقًا.
- `img-src` يسمح فقط بالمحتوى المحلي و`*.supabase.co`؛ لو كانت هناك صور بكورسات قديمة على دومينات خارجية لن تظهر — راجع بيانات الإنتاج.
- **لو الاستضافة (Vercel/غيره) تضيف ترويسات CSP خاصة بها، لازم تتأكد من عدم تعارضها.**

### SEC-05 — التحقق الذرّي من كود واتساب + تخزين مُهشّر (Medium) — commit `70055e6`

- `supabase/migrations/patch_security_audit.sql` (سطر 239): دالة `verify_verification_code(p_tenant_id uuid, p_target text, p_code text)` ترجع `jsonb` بالحالة (`ok | wrong | consumed | expired | locked | missing`):
  - `SELECT ... FROM verification_codes WHERE tenant_id = ... AND target = ... ORDER BY created_at DESC, id DESC LIMIT 1 FOR UPDATE` — قفل الصف يمنع الطلبات المتوازية من القراءة المتزامنة.
  - تتحقق من `consumed_at`، `expires_at`، `attempts >= 5`، ثم:
    - كود غلط: `UPDATE ... SET attempts = attempts + 1` ذرّيًا.
    - كود صحيح: `consumed_at = now()` وتُرجع `user_id` و`login_email`.
  - تقبل الكود المُهشّر `encode(sha256(convert_to(code,'UTF8')),'hex')` أو النص الصريح القديم (للصفوف التي أُنشئت قبل النشر).
  - `REVOKE` من `public, anon, authenticated` و`GRANT` لـ `service_role` فقط.
  - فهرس `verification_codes_tenant_target_idx`.
- `web/src/lib/utils/otp.ts`: `hashCode()` = SHA-256 hex (مطابق لتعبير SQL).
- `web/src/app/actions/auth.ts`: الكود يُخزَّن مُهشّرًا في مساري التسجيل والإعادة (سطر 262 و563)؛ `verifyCustomCodeAction` تستدعي الـ RPC (سطر 420) وتتعامل مع كل الحالات؛ وفي حال عدم تطبيق الـ patch بعد (`PGRST202` / `could not find the function`) تعمل بمنطق قديم احتياطي يقبل الهاش والنص القديم (مع بقاء سباق الـ race مؤقتًا لحد تطبيق الـ patch على قاعدة البيانات).

**باقٍ للعلم:** الصفوف القديمة غير المنتهية في `verification_codes` تظل نصًا صريحًا حتى تنتهي صلاحيتها (15 دقيقة) أو تُستهلك؛ يمكن حذفها بعد النشر. الصفوف الجديدة كلها مُهشّرة.

### SEC-06 — ترقية `minimatch` (Low) — commit `e1d2f12`

- `web/package-lock.json`: `minimatch` من `11.0.22` إلى `11.0.31` و`@isaacs/nonrecursive-glob-match` إلى `1.1.14`. التبعية تطويرية فقط (eslint) وغير موجودة في runtime. `web/package.json` لم يتغير.

---

## 5) تحليل النتيجة المفتوحة SEC-07 (`xlsx@0.18.5`)

- **الدليل:** `npm audit` → `1 high severity vulnerability` في `node_modules/xlsx`، لا يوجد إصلاح على السجل العام npm.
- **الاستخدام في الكود:** البحث عن `xlsx` يُظهر استخدامًا فقط في `web/src/app/teacher/actions.ts` داخل `parseImportFileAction` (استيراد أسئلة اختبار من ملف Excel من لوحة المدرس). لا يُستخدم في أي مسار عام أو للطلاب.
- **تقييم الأثر:** الوصول يحتاج حساب مدرس معتمد + القدرة على إرسال ملف Excel خبيث. الملف يُقرأ على السيرفر، لذلك الأثر الأكبر هو تعطيل/بطء معالجة السيرفر (ReDoS) বা تلوث prototype داخل عملية المعالجة (Node). حجم الملف محدود في الكود (`MAX_IMPORT_FILE_BYTES`).
- **لماذا لم يتم الإصلاح:** الإصدارات المُصلَحة (0.19.3+/0.20.x) غير منشورة على npm؛ الترقية الآمنة تكون عبر تثبيت حزمة SheetJS من CDN الرسمي، وهذا تغيير في مصدر حزمة يحتاج موافقة المالك.
- **التوصية (بعد الموافقة):**
  ```
  cd web
  npm install --save https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
  ```
  ثم تشغيل الاختبارات والبناء. البديل: استبدال المكتبة بـ `exceljs` أو `read-excel-file` إن رغبت.
- **تخفيف مؤقت (اختياري):** تعطيل استيراد Excel مؤقتًا أو قصره على المشرف إن لم تُرقَّ المكتبة قريبًا.

---

## 6) مخاطر إعداد وتشغيل (ليست ثغرات كود، لكنها تحتاج انتباه)

1. **وضع الديمو (Demo Mode):** عندما تكون متغيرات Supabase غير مضبوطة، الكوكي `ufuq_demo_role` (بقيمة `admin`) يمنح صلاحيات مدير بدون تسجيل دخول حقيقي — هذا سلوك مقصود للعرض، لكن **يجب التأكد أن بيئة الإنتاج مضبوطة بالكامل** (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) وأنه لا يمكن الوصول لبيئة الإنتاج بدونها.
2. **ملف الـ patch لم يُطبَّق بعد على قاعدة البيانات الحقيقية:** لحد تطبيقه:
   - ثغرة SEC-01 (الدفع) تظل قابلة للاستغلال عبر الدالة القديمة الموجودة في قاعدة البيانات.
   - SEC-05 يعمل بالمنطق الاحتياطي غير الذرّي (الهاش الجديد يعمل، لكن القفل الذرّي لا).
   - `confirmPaymobOrder` الجديد سيفشل (لأن الدالة القديمة لا تقبل `p_amount_cents`) → الدفع الإلكتروني لن يؤكّد الطلبات. **لذلك طبّق الـ patch والكود معًا في نفس نافذة النشر.**
3. **إعدادات Supabase Auth (لوحة تحكم Supabase):**
   - Site URL = الدومين الرسمي.
   - Redirect URLs = قائمة صريحة بالدومين الرسمي فقط (`https://<domain>/auth/callback`, `/reset-password`...) بدون wildcards واسعة.
   - تفعيل "Leaked password protection" (HaveIBeenPwned) وسياسة كلمة مرور مناسبة (طول/تعقيد).
   - مراجعة حدود المعدل (rate limits) على تسجيل الدخول/التسجيل/إعادة الإرسال.
   - التأكد من تفعيل تأكيد البريد الإلكتروني (Email confirmation) في الإنتاج.
4. **Paymob:** تدوير المفاتيح إن كانت قد شاركت في أي مكان غير آمن سابقًا؛ ضبط الـ webhook URL الرسمي؛ اختبار دفع كامل (ناجح/مرفوض/3DS) على Staging مع الـ CSP الجديدة.
5. **CSP:** `'unsafe-inline'` في `script-src` و`frame-src 'self' https:` هما تقييد جزئي مقصود (تفاصيل SEC-04). لا توجد حاليًا ثغرة XSS معروفة في الكود (لا يوجد إدخال مستخدم في `dangerouslySetInnerHTML`).
6. **لا يوجد rate limiting على مستوى التطبيق** لعمليات تسجيل الدخول/إعادة تعيين كلمة المرور/التحقق؛ نعتمد على حدود Supabase + قفل 5 محاولات للكود. يُفضّل إضافة حماية على مستوى الحافة (WAF/Upstash) لاحقًا.
7. **ملفات البيئة والأسرار:** `.env*` غير متتبعة ومستثناة في `.gitignore` و`web/.gitignore`، والملفات المتتبعة فقط `.env.example` و`web/.env.local.example`. لم يُعثر على أي مفتاح/توكن حقيقي في الملفات المتتبعة ولا في تاريخ Git. (لم تُطبع أي قيم.)

---

## 7) ملاحظات Informational / دفاع بالعمق (لم تُعدّل)

1. `web/src/lib/utils/tenant.ts:58-72` (`assertSameTenant` / `isSameTenant`): تعتبر `tenant_id = null` كأنه الـ tenant الافتراضي. غير مستخدمتين في كود التطبيق الحالي (فقط اختبارات)، والسكيما تجعل `tenant_id` إلزاميًا. يُنصح بإزالة/تشديد الدوال لو استُخدمت مستقبلًا.
2. `web/src/app/actions/orders.ts:57-61` و`payments.ts:49-53`: فحص `(courseTenantId && courseTenantId !== session.tenantId)` يمرر حالة `null` نظريًا، لكن `courses.tenant_id` في السكيما `NOT NULL` مع RLS وdefault، فالحالة غير قابلة للوصول عمليًا. يمكن تشديدها إلى `courseTenantId !== session.tenantId` كتحصين إضافي.
3. سياسات Storage لـ `assignment-files` و`quiz-answers` (في `patch_assignments.sql:287-324` و`patch_quiz_review.sql:456-493`) سليمة: الرفع للطالب في مجلده `<id>/<uid>/...` فقط وبشرط التسجيل/ملكية الكورس، والقراءة لصاحب المجلد/المدرس/المشرف، والحذف للمشرف فقط.
4. `orders/[id]` تستعلم بـ `student_id = session.userId`، و`certificates/[id]` تعتمد على RPC `get_certificate_detail` المقيّد بـ `auth.uid()`/المشرف/مدرس الكورس ومقيّد بالـ tenant، و`checkout/[slug]` تقيد الطلبات والـ enrollments بالطالب الحالي. لا يوجد IDOR ظاهر في هذه الصفحات.
5. `get_certificate_detail` و`confirm_online_order` وباقي دوال `SECURITY DEFINER` المفحوصة كانت/أصبحت مقيّدة بالـ tenant أو بالصلاحيات بشكل سليم. لم تُوجد تجاوزات لسياسات RLS على الجداول الأساسية (orders, enrollments, payouts, lesson_progress, quiz_attempts, quizzes, quiz_questions, assignments, assignment_submissions, live_sessions, live_session_links, certificates, notifications, site_settings).
6. `verify/[code]` صفحة تحقق عامة من الشهادات بالكود — بالتصميم، ولا تُظهر بريد الطالب.

---

## 8) مؤكد مقابل مشتبه فيه

- **مؤكد ومُصلح:** SEC-01 (Critical)، SEC-02 (High)، SEC-03/04/05 (Medium)، SEC-06 (Low).
- **مؤكد ومفتوح:** SEC-07 (`xlsx@0.18.5` — High)، SEC-09 (إعادة إرسال واتساب بدون حد يومي — Low)، SEC-08 (إعدادات يدوية — Medium).
- **مشتبه فيه يحتاج تحقق على Staging:** عدم تعارض CSP مع تدفق Paymob الكامل (بما فيه 3-D Secure) وعدم كسر أي صور/خطوط/فيديو مضمّن؛ لا يمكن الجزم بذلك بدون تشغيل حقيقي بمفاتيح Paymob التجريبية.
- **غير موجود / مُتحقَّق من عدمه:** لم يُعثر على XSS في الكود (لا استخدام لمدخلات مستخدم في `dangerouslySetInnerHTML`)، ولا أسرار متتبعة، ولا IDOR ظاهر في الصفحات المفحوصة، ولا تجاوز RLS معروف.

---

## 9) خطوات يدوية مطلوبة من المالك (بالترتيب)

1. **نسخة احتياطية (Backup)** لقاعدة بيانات Staging ثم Production قبل التطبيق.
2. **تطبيق الـ patch على Staging أولًا** (بعد التأكد من وجود كل الـ patches القديمة بما فيها `patch_tenant_enforcement.sql`):
   - إما عبر: `powershell -ExecutionPolicy Bypass -File .\scripts\staging-migrate.ps1 -DatabaseUrl $env:STAGING_DB_URL -Mode upgrade -ConfirmStaging` (تم تحديث السكربت ليشمل `patch_security_audit.sql` والتحقق بعده)،
   - أو يدويًا: `psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/patch_security_audit.sql` ثم `psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/verification/verify_post_multitenant.sql` والتأكد من ظهور `POSTFLIGHT OK: 144 checks passed`.
   - **راقب مخرجات الـ patch:** لو ظهر `WARNING ... duplicate paymob payment_reference rows`، لازم تفحص الطلبات المكررة وتصلحها (مع الحفاظ على بيانات حقيقية — راجع مع صاحب البيانات) ثم أعد تشغيل الـ patch لإنشاء `orders_paymob_reference_uidx`.
3. **تطبيق نفس الـ patch على Production** بنفس الخطوات والتحقق من `POSTFLIGHT OK: 144 checks passed`.
4. **نشر كود الفرع** (دمج `security-audit` في `main` أو نشر مباشر) في نفس نافذة تطبيق الـ patch؛ وتأكد من ضبط `NEXT_PUBLIC_SITE_URL` على الدومين الرسمي.
5. **إعدادات Supabase:** Site URL / Redirect URLs الصريحة، Leaked password protection، سياسة كلمة المرور، حدود المعدل، تأكيد البريد.
6. **اختبار قبول على Staging:**
   - دفع Paymob تجريبي ناجح + مرفوض + 3DS، والتأكد من ظهور الكورس، وصحة الإيميلات، وعدم كسر CSP للـ iframe.
   - تسجيل حساب بكود واتساب/إيميل، خطأ في الكود 5 مرات → القفل، إعادة إرسال بعد دقيقة، محاولة استدعاء `set_online_order_reference` كمستخدم عادي من PostgREST → يجب أن يفشل.
   - فتح صفحات: الرئيسية، الكورسات، صفحة الكورس، Checkout، لوحة الطالب/المدرس/المشرف، الشهادات — والتأكد من عدم وجود أخطاء CSP في الـ Console.
7. **قرار `xlsx`:** الموافقة على الترقية من CDN SheetJS أو استبدال المكتبة (SEC-07).
8. **اختياري لكن مُوصى به:** تنظيف صفوف `verification_codes` القديمة غير المنتهية بعد النشر؛ إضافة rate limiting على الحافة؛ إضافة حد يومي لإعادة إرسال الكود؛ تدوير أي مفاتيح تعتقد أنها تسربت سابقًا.

---

## 10) ما تم فحصه

- `proxy.ts`، `next.config.ts`، `layout.tsx`، إعدادات Supabase (`lib/supabase/*`)، `lib/auth.ts`، `lib/tenant.ts`، `lib/demo-auth.ts`، `lib/safe-redirect.ts`، `lib/site-url.ts`.
- كل الـ API Routes: `/api/health`، `/api/payments/paymob/webhook`، `/api/payments/paymob/callback`، `/api/visits`، `/auth/callback`، `/api/teacher/quizzes/template`، `/api/teacher/reports/export`، `/api/admin/reports/export`.
- كل ملفات الإجراءات: `app/actions/*` (auth, orders, payments, quizzes, assignments, progress, live, certificates, notifications, profile)، و`app/teacher/actions.ts`، و`app/admin/actions.ts` (مع التركيز على الـ service role، الإيميلات، المدفوعات، الصلاحيات، الاستيراد).
- مكتبات: `lib/email.ts`، `lib/paymob.ts`، `lib/whatsapp.ts`، `lib/certificates.ts`، `lib/course-delete.ts`، `lib/assignment-storage.ts`، `lib/settings.ts`، `lib/html-escape.ts`، `lib/otp.ts`، `lib/paymob-amount.ts`.
- SQL: `schema.sql`، `storage.sql`، وpatches المتعددة (`patch_exams_payments`, `patch_platform_updates`, `patch_settings`, `patch_assignments`, `patch_quiz_review`, `patch_live_sessions`, `patch_visits`, `patch_grants`, `patch_multitenant`, `patch_tenant_enforcement`، `patch_audit_fixes`، `patch_full_platform`) و`verify_post_multitenant.sql`.
- الصفحات الحساسة (فحص كود + عيّنة): `orders/[id]`، `certificates/[id]`، `learn/[courseId]`، `verify/[code]`، `checkout/[slug]`، `dashboard`.
- الاعتماديات (`npm audit`، شجرة `minimatch`/`xlsx`)، ملفات Docker الأساسية (`Dockerfile`، `docker-compose.yml`)، سكربت `scripts/staging-migrate.ps1`، `load.js` (لم يُشغَّل — اختبارات تحميل ممنوعة في هذه المراجعة).
- الأسرار: `.gitignore`، الملفات المتتبعة، تاريخ Git (أسماء الملفات والبحث عن أنماط مفاتيح — بدون طباعة قيم).

---

## 11) ما لم يتم فحصه / حدود المراجعة

- لم يتم إجراء اختبار اختراق حقيقي (Black-box/DAST) على بيئة منشورة، ولا فحص ZAP/Burp آلي.
- لم يتم اختبار أداء أو تحميل أو DoS (بما في ذلك `load.js`) — ممنوع في هذه المراجعة.
- لم يتم الوصول إلى لوحات تحكم Supabase أو Paymob أو Resend أو UltraMsg أو الاستضافة للتحقق من إعداداتها الفعلية؛ تمت التوصية بها فقط.
- لم يتم التحقق من حالة قاعدة بيانات الإنتاج الفعلية (هل الـ patches القديمة مطبقة؟ هل توجد مراجع Paymob مكررة؟ هل توجد صور بكورسات على دومينات خارجية؟).
- لم تُراجع كل صفحة من ~180 ملف TSX سطرًا بسطر؛ تمت مراجعة كل المسارات الحساسة والـ actions والـ API، مع فحص عيّنات للصفحات المعتمدة على المعرّفات.
- لم يتم فحص إعدادات البريد (SPF/DKIM/DMARC) ولا تسليم الإيميل/واتساب الفعلي.
- لم يتم فحص أمان الاستضافة/السيرفر (Docker host، الشبكة، الشهادات، النسخ الاحتياطي واستعادة البيانات).
- فحص الاعتماديات اقتصر على `npm audit` وقد تفوته ثغرات غير منشورة في قواعد البيانات العامة أو ثغرات منطقية في مكتبات الطرف الثالث.
- الصفحة الافتراضية للـ CSP (`frame-src 'self' https:`) لم تُختبر بعد مع تدفق Paymob الحقيقي (مذكور كمشتبه فيه).

---

## 12) الاختبارات المنفذة والنتائج

| الأمر | النتيجة |
|---|---|
| `npx tsc --noEmit` (داخل `web`) | ✅ 0 أخطاء |
| `npm run build` (داخل `web`) | ✅ ناجح |
| `npm test` بدون قاعدة بيانات | ✅ 93 ناجح / 7 متخطّى (اختبارات PostgreSQL فقط) / 0 فاشل — منها 14 اختبار جديد في `tests/security-audit.test.mjs` (اختباران يُتخطيان بدون `PG_CONTAINER`) |
| `$env:PG_CONTAINER='ufuq-db-1'; npm test` | ✅ **100 / 100** اختبار ناجح (يشمل اختبارات PostgreSQL الحية للـ RLS وtenant isolation وإصلاحات الدفع والـ OTP) |
| `verify_post_multitenant.sql` على الحاوية المحلية بعد الـ patch | ✅ `POSTFLIGHT OK: 144 checks passed` |
| `npm audit` بعد الإصلاح | ⚠️ ثغرة واحدة متبقية: `xlsx@0.18.5` (High، بدون إصلاح على npm) |

### الاختبارات الجديدة (`tests/security-audit.test.mjs`)

1. `email.ts` / `auth.ts` / `auth/callback` لا تعتمد على ترويسات الطلب وتبني الروابط من `getSiteUrl()`.
2. `escapeHtml` يهرّب الوسوم والاقتباسات والـ `&`، وكل القيم المستخدمة في الإيميلات مهرّبة.
3. `parsePaymobAmountCents` يقبل فقط أعدادًا صحيحة موجبة صالحة، وربط الكود: المرجع يُربط من السيرفر بـ admin client، والتأكيد يمرر المبلغ.
4. اختبار PostgreSQL حي لـ Paymob: منع `authenticated`، تجاهل المرجع من `create_order`، رفض المبلغ الخاطئ، قبول الصحيح مع enrollment، وربط `service_role` لمرجع جديد.
5. `next.config.ts` يرسل كل الترويسات الأمنية وCSP المطلوبة في وضع الإنتاج (بدون `unsafe-eval`).
6. `hashCode` يطابق SHA-256 المتوقع، و`auth.ts` يخزّن الهاش ويستخدم `verify_verification_code` مع الاحتياطي.
7. اختبار PostgreSQL حي للـ OTP: منع `authenticated`، زيادة `attempts` ذريًا، القفل بعد 5 محاولات، قبول الكود الصحيح مرة واحدة فقط، قبول النص القديم، وحالة `missing`.

---

## 13) الملفات المعدلة والـ Commits

| Commit | الرسالة | أهم الملفات |
|---|---|---|
| `d18c36e` | `fix(auth): derive email and auth redirect origins from trusted config only` | `web/src/lib/services/email.ts`، `web/src/app/actions/auth.ts`، `web/src/app/auth/callback/route.ts`، `tests/security-audit.test.mjs` (جديد) |
| `994a9fa` | `fix(email): escape user-controlled values interpolated into HTML emails` | `web/src/lib/utils/html-escape.ts` (جديد)، `web/src/lib/services/email.ts`، `orders.ts`، `paymob.ts`، `admin/actions.ts`، الاختبارات |
| `a8ab06d` | `fix(payments): block Paymob reference hijacking and verify paid amount (critical)` | `supabase/migrations/patch_security_audit.sql` (جديد)، `supabase/verification/verify_post_multitenant.sql`، `scripts/staging-migrate.ps1`، `web/src/lib/utils/paymob-amount.ts` (جديد)، `paymob.ts`، `payments.ts`، webhook/callback routes، الاختبارات |
| `12ad5f3` | `fix(web): add baseline HTTP security headers and CSP` | `web/next.config.ts`، الاختبارات |
| `70055e6` | `fix(auth): make OTP verification atomic and store hashed codes` | `supabase/migrations/patch_security_audit.sql`، `supabase/verification/verify_post_multitenant.sql`، `web/src/lib/utils/otp.ts` (جديد)، `auth.ts`، الاختبارات |
| `e1d2f12` | `chore(deps): bump dev-only minimatch to 11.0.31 (npm audit fix)` | `web/package-lock.json` |

**ملاحظة:** توجد تعديلات سابقة غير متعلقة بالأمان في مجلد `business-proposal/` (PDF/HTML/PPTX) لم يتم لمسها أو تضمينها في أي commit أمني، وما زالت في working tree.

---

*نهاية التقرير — أي بند حالته "⏳" أو قسم 6 و9 يحتاج تنفيذًا واختبارًا على Staging قبل اعتبار الإصلاح مكتملًا في الإنتاج.*
