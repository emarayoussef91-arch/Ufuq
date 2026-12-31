# تقرير إصلاحات الجاهزية للإنتاج — أُفُق (Ufuq)

تاريخ المراجعة والتنفيذ: 2026-12-25  
المستودع: `C:\Users\dell\Desktop\Ufuq`  
الموقع المستهدف: `https://ufuq-delta.vercel.app`

---

## 1. نتائج الفحص الأولي والأسباب الجذرية (Audit Findings & Root Causes)

1. **الكورسات المدفوعة الفارغة وعدد الدروس = 0 (`oop-d33p`)**:
   - **السبب الجذري 1 (قاعدة البيانات)**: الـ View `public.lesson_outline` كان معرّفًا بـ `with (security_invoker = true)` في `supabase/schema.sql`، مما جعل PostgreSQL يطبّق سياسة RLS الصارمة الخاصة بجدول `public.lessons` (`lessons_select_allowed`) على الزوار غير المشتركين، فيُخفي جميع الدروس غير المجانية ويظهر الكورس بـ `0` دروس وأقسام فارغة.
   - **السبب الجذري 2 (عدم وجود قيود أهلية)**: لم يكن هناك فحص يمنع شراء كورس فارغ في `create_order` أو `submitOrderAction` أو `startPaymobPaymentAction` أو صفحة `/checkout/[slug]`، ولم يكن هناك قيد يمنع إرسال/نشر كورس بدون دروس.
   - **ملاحظة البيانات الفعلية**: الفحص المباشر (قراءة فقط) على Supabase أظهر أن كورس `oop-d33p` يحتوي فعليًا على قسمين فارغين (`اول محاضره`، `التفاضل`) و`0` صفوف في `lesson_outline`.

2. **مسار تسجيل المدرس (`/register`)**:
   - روابط «سجّل كمدرس» في `Header.tsx` و`Footer.tsx` و`app/page.tsx` و`app/teachers/page.tsx` كانت تشير إلى `/register` بدون `?role=teacher`.
   - صفحة `/register` كانت تتجاهل معامل `?role=` ولا تزامنه مع الرابط، وتفرض حقل رقم ولي الأمر على الطالب دائمًا دون التمييز عبر الرابط.

3. **مسار الدفع والمصادقة (`Course → Checkout → Login → Register → Verify → Checkout`)**:
   - في `web/src/app/login/page.tsx` كان الشرط `next && next.startsWith("/") && home !== "/dashboard"` يمنع توجيه الطلبة (`home === "/dashboard"`) إلى `next` بعد تسجيل الدخول!
   - رابط «اعمل حساب جديد» في `/login` كان يسقط معامل `next`.
   - صفحات `/register` و`/verify-email` و`/forgot-password` و`/auth/callback` لم تكن تحافظ على `next` أو تتحقق من أمان المسار ضد ثغرات Open Redirect.

4. **تحسين محركات البحث والمشاركة الاجتماعية (SEO & Social Sharing)**:
   - `web/src/app/layout.tsx` كان يعتمد على `NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"`، وفي `.env.local` كانت القيمة `http://localhost:3000` فكانت وسوم `og:url` و`og:image` و`twitter:image` تشير إلى `localhost:3000` على الموقع الحي.
   - غياب `canonical` والبيانات الوصفية الديناميكية لصفحات الكورسات والمدرسين.
   - غياب `robots.ts` و`sitemap.ts` (كانا يعيدان `404`).
   - غياب البيانات المهيكلة (`Organization`, `Course`, `BreadcrumbList`).

5. **أيقونات التصنيفات المكسورة (`calculator`, `atom`, `code`, ...)**:
   - قاعدة البيانات تخزّن معرفات نصية إنجليزية في `categories.icon` (`calculator`, `atom`, `flask`, `dna`, `code`, `landmark`, `globe`, ...).
   - الواجهة كانت تطبع `{cat.icon}` كنص خام في `Home` و`CoursesPage` و`CourseCard` و`CoursePage`.

6. **تجربة صفحة الكورس والثقة (UX & Trust)**:
   - استخدام صورة غير مناسبة للبرمجة (`1798015919602-dfs4.jpg`) ووصف قصير جدًا (`كل ما يخص ال oop`) واسم مدرس مشتق من البريد (`emarayoussef91+teacher`) وقسم باسم غير مرتبط (`التفاضل`).
   - عرض أقسام فارغة، تكرار الإحصائيات، عرض «—» غير موضح للمدة، وبنود مميزات ثابتة لا تعكس محتوى الكورس الفعلي.
   - حقل إضافة قسم في لوحة المدرس كان يحتوي على placeholder `"مثال: التفاضل"`.

7. **تجربة الدفع وشفافية المراجعة اليدوية**:
   - بطاقة الشراء كانت تذكر «الكورس يفتح فور تأكيد الدفع» بدون توضيح آلية المراجعة اليدوية للإيصالات، وبدون رابط واضح لسياسة الاسترجاع في بطاقة الكورس وملخص الشراء، وبدون حفظ سبب رفض الطلب في جدول `orders`.

8. **التوافق مع الجوال (Mobile Responsiveness)**:
   - قائمة التنقل في `Header.tsx` كانت مخفية على الجوال (`hidden md:flex`) بدون أي قائمة بديلة (Hamburger / Drawer).

9. **إمكانية الوصول (WCAG 2.2 AA)**:
   - نصوص `text-slate-400` و`text-amber-*` و`text-rose-*` على خلفيات فاتحة وداكنة كانت تعاني من ضعف تباين، مع غياب رابط «تخطّى إلى المحتوى الرئيسي»، وغياب `aria-hidden` على الأيقونات التزيينية، وغياب `role="alert"`/`aria-live` في رسائل النماذج.

10. **التعريب وصياغة اللغة العربية**:
    - صياغات غير صحيحة نحويًا مثل `"2 أقسام"` و`"0 درس"` و`"1 كورس"`.

---

## 2. التغييرات المنفّذة (Changes Implemented)

### أ) قاعدة البيانات والهجرة (SQL)
- إنشاء [`supabase/migrations/patch_audit_fixes.sql`](supabase/migrations/patch_audit_fixes.sql) وتحديث [`supabase/schema.sql`](supabase/schema.sql):
  - إعادة إنشاء `public.lesson_outline` بدون `security_invoker = true` لإظهار بيانات المنهج العامة الآمنة فقط (العناوين، النوع، المدة، المعاينة المجانية) مع بقاء `video_url` و`content_url` و`text_content` محمية بسياسات RLS على `public.lessons`.
  - تحديث `public.create_order` لمنع إنشاء طلب لأي كورس غير منشور أو يحتوي على `0` دروس.
  - تحديث `public.submit_course_for_review` لمنع إرسال كورس فارغ (بدون دروس) للمراجعة.
  - إضافة عمود `rejection_reason` اختياري لجدول `orders` وتحديث `public.admin_review_order` لدعم تمرير سبب الرفض مع توافق رجعي.

### ب) الأهلية ومنع شراء الكورسات الفارغة
- إضافة `getCoursePurchaseEligibility()` و`getCourseQualityIssues()` و`getCourseBenefitItems()` في [`web/src/lib/utils/format.ts`](web/src/lib/utils/format.ts).
- تطبيق التحقق من الأهلية على السيرفر في [`web/src/app/actions/orders.ts`](web/src/app/actions/orders.ts) و[`web/src/app/actions/payments.ts`](web/src/app/actions/payments.ts) (رفض الكورس الفارغ أو غير المنشور، منع التكرار، ومنع شراء كورس مملوك مسبقًا).
- تحديث [`web/src/app/checkout/[slug]/page.tsx`](web/src/app/checkout/%5Bslug%5D/page.tsx) لعرض حالات واضحة للكورس المملوك بالفعل، الطلب المعلق، الكورس الفارغ (`قريبًا`)، وسبب الرفض السابق.
- تحديث [`web/src/app/teacher/actions.ts`](web/src/app/teacher/actions.ts)، [`web/src/app/teacher/courses/[id]/page.tsx`](web/src/app/teacher/courses/%5Bid%5D/page.tsx)، [`web/src/app/admin/actions.ts`](web/src/app/admin/actions.ts)، و[`web/src/app/admin/courses/page.tsx`](web/src/app/admin/courses/page.tsx) لمنع إرسال أو نشر الكورسات الفارغة وإبراز تنبيهات الجودة (الوصف القصير، غياب الغلاف، الأقسام الفارغة، الفيديوهات بدون مدة، اسم المدرس المشابه للبريد).

### ج) التسجيل والمصادقة وإعادة التوجيه الآمنة
- إنشاء [`web/src/lib/utils/safe-redirect.ts`](web/src/lib/utils/safe-redirect.ts) للتحقق من مسارات `next` الداخلية ومنع Open Redirects وحلقات المصادقة، وتطبيع معامل `role` (`student` | `teacher` فقط).
- تحويل صفحات `/login` و`/register` و`/verify-email` و`/forgot-password` إلى Server Components تقرأ `searchParams` وتمررها لمكونات Client (`LoginClient.tsx`, `RegisterClient.tsx`, `VerifyEmailClient.tsx`, `ForgotPasswordClient.tsx`) لمنع وميض الحالة الخاطئة والحفاظ على الدور و`next` عبر التحديث وإعادة التوجيه.
- تحديث [`web/src/proxy.ts`](web/src/proxy.ts)، [`web/src/app/auth/callback/route.ts`](web/src/app/auth/callback/route.ts)، و[`web/src/app/actions/auth.ts`](web/src/app/actions/auth.ts) للحفاظ على `next` عبر التحقق بالبريد أو واتساب.
- تحديث جميع روابط التسجيل في `Header.tsx` و`Footer.tsx` و`app/page.tsx` و`app/teachers/page.tsx` لاستخدام `/register?role=teacher` أو `/register?role=student`.

### د) الأيقونات وتجربة الكورس والدفع والجوال وإمكانية الوصول
- إنشاء [`web/src/components/shared/CategoryIcon.tsx`](web/src/components/shared/CategoryIcon.tsx) لترجمة جميع معرفات التصنيفات (`calculator`, `atom`, `flask`, `dna`, `book`, `language`, `landmark`, `globe`, `brain`, `code`) إلى أيقونات SVG متسقة مع `aria-hidden="true"`.
- إنشاء [`web/src/components/courses/CourseThumbnail.tsx`](web/src/components/courses/CourseThumbnail.tsx) بنسبة `aspect-video` ثابتة لمنع CLS مع غلاف بديل احترافي عند غياب أو فشل الصورة.
- إنشاء [`web/src/components/layout/MobileNav.tsx`](web/src/components/layout/MobileNav.tsx) وإضافته في [`web/src/components/layout/Header.tsx`](web/src/components/layout/Header.tsx) مع دعم كامل للـ RTL، و`Escape`، وحصر التركيز (Focus Trap)، وإعادة التركيز، وإغلاق القائمة عند التنقل، ومنع تمرير الخلفية.
- تحديث [`web/src/app/courses/[slug]/page.tsx`](web/src/app/courses/%5Bslug%5D/page.tsx) لتحسين الهرمية البصرية، وإخفاء الأقسام الفارغة، واستخدام `<details>` قابل للطي، وإظهار المميزات من البيانات الفعلية فقط، وإخفاء الأسماء المشتقة من البريد (`emarayoussef91+teacher`) عبر `formatInstructorName()`, وإضافة نص المراجعة اليدوية ورابط `/refund-policy`.
- تحديث [`web/src/components/courses/CheckoutForm.tsx`](web/src/components/courses/CheckoutForm.tsx)، [`web/src/components/courses/OrdersList.tsx`](web/src/components/courses/OrdersList.tsx)، [`web/src/app/orders/[id]/page.tsx`](web/src/app/orders/%5Bid%5D/page.tsx)، و[`web/src/app/admin/orders/page.tsx`](web/src/app/admin/orders/page.tsx) لعرض طرق الدفع المفعّلة، ومنع الإرسال المكرر أثناء التحميل، ودعم سبب الرفض وإعادة رفع الإيصال.
- تحديث [`web/src/app/globals.css`](web/src/app/globals.css) لتحسين التباين في الوضعين النهاري والليلي، وإضافة `:focus-visible` و`prefers-reduced-motion` ورابط التخطي للمحتوى الرئيسي في [`web/src/app/layout.tsx`](web/src/app/layout.tsx).
- تحديث [`web/src/lib/utils/format.ts`](web/src/lib/utils/format.ts) بقواعد الجمع العربية عبر `Intl.PluralRules("ar-EG")` و`Intl.NumberFormat("ar-EG")`.

### هـ) تحسين محركات البحث (SEO)
- إنشاء [`web/src/lib/utils/site-url.ts`](web/src/lib/utils/site-url.ts) لمنع تسرب `http://localhost:3000` في بيئة الإنتاج نهائيًا.
- إنشاء [`web/src/app/robots.ts`](web/src/app/robots.ts) و[`web/src/app/sitemap.ts`](web/src/app/sitemap.ts) مع استبعاد الصفحات الخاصة ولوحات التحكم والمصادقة.
- إنشاء [`web/src/components/shared/JsonLd.tsx`](web/src/components/shared/JsonLd.tsx) وإضافة بيانات مهيكلة (`Organization`, `Course`, `BreadcrumbList`) في الصفحات العامة، مع `metadata` و`canonical` ديناميكي لصفحات الكورسات والمدرسين.

---

## 3. الملفات المضافة والمعدّلة

- **SQL**:
  - `supabase/migrations/patch_audit_fixes.sql` (جديد)
  - `supabase/schema.sql` (معدّل)
- **مكتبات مساعدة**:
  - `web/src/lib/utils/site-url.ts` (جديد)
  - `web/src/lib/utils/safe-redirect.ts` (جديد)
  - `web/src/lib/utils/format.ts` (معدّل)
  - `web/src/lib/types/index.ts` (معدّل)
  - `web/src/lib/services/email.ts` (معدّل)
  - `web/src/lib/services/dashboard-queries.ts` (معدّل)
- **مكونات الواجهة**:
  - `web/src/components/shared/CategoryIcon.tsx` (جديد)
  - `web/src/components/courses/CourseThumbnail.tsx` (جديد)
  - `web/src/components/layout/MobileNav.tsx` (جديد)
  - `web/src/components/shared/JsonLd.tsx` (جديد)
  - `web/src/components/layout/Header.tsx` (معدّل)
  - `web/src/components/layout/Footer.tsx` (معدّل)
  - `web/src/components/courses/CourseCard.tsx` (معدّل)
  - `web/src/components/courses/CheckoutForm.tsx` (معدّل)
  - `web/src/components/courses/OrdersList.tsx` (معدّل)
  - `web/src/components/layout/ThemeToggle.tsx` (معدّل)
- **الصفحات والـ Actions والـ Routes**:
  - `web/src/app/layout.tsx`, `web/src/app/globals.css`, `web/src/app/page.tsx`
  - `web/src/app/robots.ts` (جديد), `web/src/app/sitemap.ts` (جديد)
  - `web/src/app/courses/page.tsx`, `web/src/app/courses/[slug]/page.tsx`
  - `web/src/app/teachers/page.tsx`, `web/src/app/teachers/[id]/page.tsx`
  - `web/src/app/checkout/[slug]/page.tsx`, `web/src/app/orders/[id]/page.tsx`, `web/src/app/dashboard/page.tsx`
  - `web/src/app/login/{page.tsx,LoginClient.tsx,layout.tsx}`
  - `web/src/app/register/{page.tsx,RegisterClient.tsx,layout.tsx}`
  - `web/src/app/verify-email/{page.tsx,VerifyEmailClient.tsx,layout.tsx}`
  - `web/src/app/forgot-password/{page.tsx,ForgotPasswordClient.tsx,layout.tsx}`
  - `web/src/app/terms/page.tsx`, `web/src/app/privacy/page.tsx`, `web/src/app/refund-policy/page.tsx`
  - `web/src/app/auth/callback/route.ts`, `web/src/proxy.ts`
  - `web/src/app/actions/{auth.ts,orders.ts,payments.ts}`
  - `web/src/app/teacher/{actions.ts,courses/[id]/page.tsx}`
  - `web/src/app/admin/{actions.ts,courses/page.tsx,orders/page.tsx}`
- **الاختبارات**:
  - `tests/audit-regression.test.mjs` (جديد — 10 اختبارات وحدة)

---

## 4. نتائج الاختبارات والبناء (Verification Results)

| الفحص | الأمر | النتيجة |
|-------|-------|---------|
| TypeScript | `npx.cmd tsc --noEmit` | ✅ 0 أخطاء |
| ESLint | `npm.cmd run lint` | ✅ 0 أخطاء (10 تحذيرات مسبقة في ملفات غير معدّلة جوهريًا) |
| Unit Tests | `node --experimental-strip-types --test tests/audit-regression.test.mjs` | ✅ 10 / 10 نجح |
| Production Build | `npm.cmd run build` | ✅ نجح (`robots.txt` و`sitemap.xml` و40 مسارًا) |
| Local SSR Smoke Check | `next start` (تحت `NODE_ENV=production`) | ✅ `/robots.txt`، `/sitemap.xml`، `/register?role=teacher`، `/register?role=student`، `/login?next=%2Fcheckout%2Foop-d33p`، `/` بدون أي `localhost:3000` |

### القيود والمتبقي للتحقق اليدوي / البيئي
- **فحص المتصفح الآلي (Playwright + axe-core) وLighthouse**: حزمة Playwright/axe غير مثبتة محليًا، كما أن بيئة التشغيل المحلية هنا تفتقر إلى شهادة الجذر للاتصال المباشر بـ Supabase من Node.js بدون `--use-system-ca`. يُنصح بتشغيل فحص Playwright/axe-core وLighthouse بعد النشر على Vercel أو في بيئة Staging.
- **البيانات الفعلية على Supabase**:
  1. تشغيل [`supabase/migrations/patch_audit_fixes.sql`](supabase/migrations/patch_audit_fixes.sql) في Supabase SQL Editor.
  2. تصحيح بيانات كورس `oop-d33p` يدويًا في قاعدة البيانات/لوحة المدرس:
     - استبدال صورة الغلاف الحالية (`1798015919602-dfs4.jpg`).
     - تحديث اسم المدرس من `emarayoussef91+teacher` إلى الاسم الحقيقي.
     - توسيع وصف الكورس (`كل ما يخص ال oop`).
     - إزالة قسم «التفاضل» الفارغ وإضافة الدروس الحقيقية أو إخفاء الكورس لحين تجهيزه.

---

## 5. متغيرات البيئة وقائمة النشر (Deployment Checklist)

### متغيرات البيئة المطلوبة في Vercel (Production):
```env
NEXT_PUBLIC_SITE_URL=https://ufuq-delta.vercel.app
NEXT_PUBLIC_SUPABASE_URL=https://vaviegneplmtriapjdny.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
```
*(اختياري لتفعيل البريد الإلكتروني والدفع الإلكتروني وواتساب: `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_EMAIL`, `SUPABASE_SERVICE_ROLE_KEY`, `PAYMOB_*`)*

### خطوات الإطلاق:
1. تنفيذ [`supabase/migrations/patch_audit_fixes.sql`](supabase/migrations/patch_audit_fixes.sql) في Supabase Dashboard → SQL Editor.
2. ضبط `NEXT_PUBLIC_SITE_URL=https://ufuq-delta.vercel.app` في إعدادات مشروع Vercel (وإعادة النشر).
3. التأكد من إعدادات Supabase Auth → URL Configuration (`Site URL` و`Redirect URLs` تشمل `https://ufuq-delta.vercel.app/auth/callback` و`https://ufuq-delta.vercel.app/reset-password`).
4. مراجعة وتصحيح بيانات كورس `oop-d33p` وحساب المدرس الخاص به يدويًا.
5. التحقق من `/robots.txt` و`/sitemap.xml` ووسوم `og:*` وصفحة `/courses/oop-d33p` بعد النشر.
