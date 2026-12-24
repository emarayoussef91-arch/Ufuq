# تشغيل أُفُق على Supabase — خطوة بخطوة

الموقع شغال دلوقتي في **الوضع التجريبي** (من غير Supabase). الخطوات دي تربطه بـ Supabase الحقيقي وتشغّل التسجيل والدفع والحفظ الفعلي.

> الوقت المتوقع: 10–15 دقيقة. محتاج حساب على [supabase.com](https://supabase.com) (مجاني).

---

## 1) إنشاء مشروع Supabase

1. ادخل [supabase.com](https://supabase.com) واضغط **Start your project / Sign in**.
2. اضغط **New project**.
3. املأ البيانات:
   - **Name**: `ufuq`
   - **Database Password**: كلمة سر قوية (احفظها في مكان آمن — مش هنحتاجها في الكود بس مهمة للوحة).
   - **Region**: اختار الأقرب لمصر (مثلاً `Europe (Frankfurt)` أو `Middle East (Bahrain)` — أي حاجة قريبة).
   - **Plan**: `Free`.
4. اضغط **Create new project** واستنى دقيقتين لحد ما المشروع يجهز.

---

## 2) تشغيل ملفات قاعدة البيانات

من القائمة الجانبية على الشمال: **SQL Editor** → **New query**.

### أ) ملف الجداول

1. افتح ملف `Ufuq/supabase/schema.sql` من جهازك واعمل **Select All + Copy**.
2. الصقه في **SQL Editor** واضغط **Run** (أو `Ctrl + Enter`).
3. المفروض تشوف `Success. No rows returned` (أو رسالة نجاح).

> لو ظهر خطأ، ابعتهولي زي ما هو وأنا أصلحه.

### ب) ملف التخزين (Buckets)

1. اضغط **New query** تاني.
2. افتح `Ufuq/supabase/storage.sql` واعمله Copy والصقه واضغط **Run**.

ده بيعمل 3 مساحات تخزين:
- `receipts` — خاصة (صور إيصالات الدفع)
- `thumbnails` — عامة (صور الكورسات)
- `course-files` — خاصة (ملفات/فيديوهات الكورسات)

### ج) ملف الامتحانات والدفع الإلكتروني

1. اضغط **New query** تاني.
2. افتح `Ufuq/supabase/patch_exams_payments.sql` واعمله Copy والصقه واضغط **Run**.

ده بيعمل جداول الامتحانات/الكويزات (`quizzes` / `quiz_questions` / `quiz_attempts`) وفانكشنز التصحيح التلقائي وتأكيد الدفع الإلكتروني.
> لو كنت شغّلت `schema.sql` قبل كده، الملف ده هو اللي ناقص. وآمن لو شغلته أكتر من مرة.

### د) ملف إعدادات الدفع اليدوي

1. اضغط **New query** تاني.
2. افتح `Ufuq/supabase/patch_settings.sql` واعمله Copy والصقه واضغط **Run**.

ده بيعمل جدول `site_settings` اللي بيحفظ رقم المحفظة وإنستاباي والحساب البنكي، وتعدّله من `/admin/settings`.

### هـ) ملف مراجعة الامتحانات (محاولة واحدة + إخفاء النتيجة + الأسئلة المقالية)

1. اضغط **New query** تاني.
2. افتح `Ufuq/supabase/patch_quiz_review.sql` واعمله Copy والصقه واضغط **Run**.

ده بيعمل:
- منع تكرار محاولة الامتحان لكل طالب (محاولة واحدة فقط).
- إخفاء النتيجة عن الطالب لحد ما المدرس يراجعها ويضغط «إظهار النتيجة للطالب».
- دعم الأسئلة المقالية (إجابة مكتوبة و/أو ملف PDF/صورة) + مساحة تخزين خاصة `quiz-answers`.

> لازم يكون `patch_exams_payments.sql` متشغّل قبله. وآمن لو شغلته أكتر من مرة.

### و) ملف تحديثات المنصة (تقدم الطالب + رقم ولي الأمر + أكواد واتساب)

1. اضغط **New query** تاني.
2. افتح `Ufuq/supabase/patch_platform_updates.sql` واعمله Copy والصقه واضغط **Run**.

ده بيعمل:
- عمود `guardian_phone` في البروفايل (رقم ولي الأمر).
- جدول `lesson_progress` لتتبع الدروس المفتوحة/المكتملة.
- دالة `get_my_course_results` لنتائج الطالب في امتحانات الكورس.
- جدول `verification_codes` لأكواد التفعيل عبر واتساب/الإيميل.

### ز) ملف جلسات البث المباشر (Zoom)

1. اضغط **New query** تاني.
2. افتح `Ufuq/supabase/patch_live_sessions.sql` واعمله Copy والصقه واضغط **Run**.

ده بيعمل:
- جدول `live_sessions` لمواعيد جلسات البث (عنوان + بداية + نهاية).
- جدول `live_session_links` لرابط الزوم وكلمة السر (ممنوع على الطلبة قراءته مباشرة).
- دالة `get_live_join_link` اللي بترجّع الرابط للطالب المشترك وقت البث بس.

---

## 3) إعدادات تسجيل الدخول (مهمة)

### تفعيل الدخول بالبريد
1. من القائمة: **Authentication** → **Sign In / Providers** (أو **Providers**).
2. تأكد إن **Email** مفعّل.
3. للاختبار السريع: اقفل خيار **Confirm email** (يعني الحساب يشتغل فورًا من غير لينك تفعيل في الإيميل).
   - لو سيبتها شغالة: عادي، بس بعد التسجيل هتلاقي رسالة تقولك افتح الإيميل واضغط لينك التفعيل.

### عنوان الموقع
**Authentication** → **URL Configuration**:
- **Site URL**: `http://localhost:3000`
- **Redirect URLs** (اضغط Add URL وضيف الاتنين دول):
  - `http://localhost:3000/auth/callback`
  - `http://localhost:3000/reset-password`

> الاتنين دول مهمين عشان خاصية «نسيت كلمة المرور». ولو نشرت الموقع على دومين حقيقي، ضيف نفس الروابط بالدومين الجديد.

---

## 4) جيب الـ URL والـ Key

**Project Settings** (الترس ⚙️ تحت) → **API** (أو **API Keys** + **Data API**):

- انسخ **Project URL** — شكله كده: `https://xxxxx.supabase.co`
- انسخ المفتاح العام:
  - إما **anon public** (تحت **Legacy API keys** لو مش ظاهر)،
  - أو **Publishable key** (`sb_publishable_...`) لو ده اللي ظاهر عندك — الاتنين شغالين.

> ⚠️ متنسخش **service_role** ولا **Secret key** — دول سريين ومش محتاجينهم.

### حطهم في ملف `.env.local`

داخل فولدر `Ufuq/web` اعمل ملف اسمه `.env.local` بالداتا دي:

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...أو sb_publishable_...
```

> تقدر كمان تبعتهولي هنا وأنا أكتب الملف بنفسي وأشغّل السيرفر.

---

## 5) إعادة تشغيل الموقع

1. في التيرمينال اللي شغّال عليه الموقع اضغط `Ctrl + C` عشان يوقف.
2. من فولدر `Ufuq/web` شغّل:

```bash
npm run dev
```

3. افتح `http://localhost:3000/login` — لو ظهرت فورم الإيميل والباسورد (مش أزرار الحسابات التجريبية) يبقى الاتصال نجح ✅

---

## 6) الإشعارات بالإيميل (اختياري — Resend)

المنصة بتبعت إيميلات تلقائية (طلب جديد، تأكيد الدفع، رفض الطلب، تحويل أرباح) أول ما تضيف مفتاح Resend:

1. اعمل حساب مجاني على [resend.com](https://resend.com)
2. من **API Keys** اعمل مفتاح وانسخه (`re_...`)
3. ضيف في `web/.env.local`:
   ```env
   RESEND_API_KEY=re_xxxxxxxxx
   EMAIL_FROM=Ufuq <onboarding@resend.dev>
   ADMIN_EMAIL=your-email@example.com
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   ```
4. اعمل إعادة تشغيل للسيرفر.
   - من غير دومين متفعّل على Resend، الإيميلات بتتبعت بس لإيميل صاحب حساب Resend (كافي للتجربة).
   - للطلبة الحقيقيين: فعّل دومينك على Resend وغيّر `EMAIL_FROM` لإيميل على الدومين (مثلاً `أُفُق <no-reply@ufuq.com>`).

> من غير ما تضيف المفتاح، كل حاجة شغالة عادي — الإيميلات بس بتتجاهل بهدوء.

---

## 6.5) كود تفعيل الحساب (6 أرقام في الإيميل)

الموقع بيفعّل الحساب بكود من 6 أرقام بيتكتب في صفحة `/verify-email` (مش لازم تضغط لينك). عشان الإيميل اللي بيوصل يبقى فيه الكود مش لينك:

1. من Supabase: **Authentication → Email Templates → Confirm signup**.
2. **Subject**: `كود تفعيل حسابك في أُفُق`
3. في خانة الـ **Body / Message body**: امسح الموجود والصق محتوى الملف `supabase/email_template_confirm_signup.html`.
4. اضغط **Save**.

> - لو عايز الكود يبقى صلاحيته أقصر: **Authentication → Providers → Email → Email OTP Expiration** (الافتراضي 3600 ثانية = ساعة، خليها مثلًا 600 = 10 دقايق).
> - **مهم:** الإيميلات الافتراضية من Supabase محدودة (تقريبًا إيميلين في الساعة) وكثير بتروح Spam. للإنتاج فعّل SMTP خاص من **Authentication → SMTP Settings**: Host `smtp.resend.com`، Port `465`، Username `resend`، Password = `RESEND_API_KEY`، Sender = إيميل على دومين متفعّل في Resend.
> - **SMS**: Supabase مش بيبعت SMS من نفسه — محتاج حساب مزوّد SMS مدفوع (زي Twilio أو مزوّد مصري) وبيتضاف بعد كده لما يكون الحساب جاهز.

---

## 6.6) التسجيل برقم الموبايل وكود التفعيل على واتساب

لو عايز المستخدم يسجل بالموبايل وتكود التفعيل يوصله في واتساب (بدل الإيميل):

1. **متغيرات سيرفر** — ضيف في `web/.env.local`:
   - `SUPABASE_SERVICE_ROLE_KEY=...` (من Supabase → Project Settings → API Keys)
   - واحدة من الطريقتين:
     - **UltraMsg** (أسهل — امسح QR بس):
       - `ULTRAMSG_INSTANCE_ID=...` و `ULTRAMSG_TOKEN=...` من [ultramsg.com](https://ultramsg.com)
     - أو **Meta WhatsApp Cloud API** (رسمي): `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`، و`WHATSAPP_TEMPLATE_NAME` لو كان القالب جاهز.
2. أوقف/أعد تشغيل السيرفر (`npm run dev`) عشان يشتغل التغييرات.

> ⚠️ لو المفاتيح لسه مفاتوظش، اللي صفحة التسجيل هيظهر رسالة توضح إن الإيميل هو الخيار المتاح دلوقتي.

---

## 7) الدفع الإلكتروني التلقائي (اختياري — Paymob)

الطلبة يقدروا يدفعوا بالبطاقة/المحفظة ويتفعّل الكورس تلقائيًا بدل انتظار مراجعة الإيصال. محتاج حساب [Paymob](https://paymob.com) (متاح في مصر).

1. من لوحة Paymob: **Developers → Payment Integrations** اعمل Integration (Card / Wallet) وخد:
   - `Integration ID`
   - `Iframe ID`
2. خد `API Key` من إعدادات الحساب (**Settings → Account → API Keys**) و `HMAC Secret` من **Developers → Webhooks / HMAC**.
3. من Supabase: **Project Settings → API** انسخ مفتاح **service_role** (سري جدًا — للسيرفر فقط وميتحطش في أي مكان تاني).
4. ضيف في `web/.env.local`:
   ```env
   PAYMOB_API_KEY=...
   PAYMOB_INTEGRATION_ID=...
   PAYMOB_IFRAME_ID=...
   PAYMOB_HMAC_SECRET=...
   SUPABASE_SERVICE_ROLE_KEY=...
   ```
5. في Paymob: حط **Webhook URL**: `https://your-domain.com/api/payments/paymob/webhook` (ومحليًا استخدم رابط ngrok مؤقت). رابط الرجوع بيتحدد تلقائيًا في الكود على `/api/payments/paymob/callback`.
6. اعمل إعادة تشغيل للسيرفر — هيظهر خيار «دفع إلكتروني» في صفحة الشراء، والتأكيد بيحصل تلقائيًا بعد نجاح الدفع.

> من غير المفاتيح دي، الخيار مش هيظهر والدفع اليدوي بالإيصال شغال عادي.

---

## 8) إنشاء حساب الإدارة (Admin)

1. افتح `http://localhost:3000/register` وسجّل حساب عادي (طالب أو مدرس — مش فارقة).
2. ارجع لـ **SQL Editor** في Supabase واعمل **New query** وشغّل:

```sql
update public.profiles set role = 'admin' where email = 'الإيميل_اللي_سجلت_بيه';
```

3. اعمل خروج ودخول تاني — هتلاقي نفسك دخلت على `/admin`.

---

## 9) ترتيب التشغيل بعد كده

1. **المدرس**: يسجّل من `/register` كـ «مدرس» → يدخل عليها رسالة «حسابك مستني اعتماد».
2. **الإدارة**: من `/admin/teachers` تضغط «اعتماد المدرس» وتحدد نسبة العمولة (الافتراضي 20%).
3. **المدرس**: يخش `/teacher` → ينشئ كورس → يضيف أقسام ودروس → «إرسال للمراجعة».
4. **الإدارة**: من `/admin/courses` تنشر الكورس (أو ترفضه بسبب).
5. **الطالب**: يشتري الكورس من صفحة الكورس → يرفع الإيصال → الطلب يظهر في `/admin/orders`.
6. **الإدارة**: تراجع الإيصال وتضغط «تأكيد الدفع» → الكورس يفتح للطالب في `/dashboard` تلقائيًا.
7. **التحويلات**: `/admin/payouts` تشوف رصيد كل مدرس وتسجل التحويل.
8. **الامتحانات**: المدرس يخش `/teacher` → يفتح الكورس → «الامتحانات والكويزات» → يعمل امتحان ويضيف الأسئلة (اختيار من متعدد بتصحيح تلقائي، أو مقالي الطالب يكتب إجابته أو يرفع صورة/PDF للحل) وينشره. الطالب هيشوفه جوه صفحة الكورس في `/learn/...` ويحلّه **مرة واحدة بس**. النتيجة مش بتظهر للطالب غير لما المدرس يفتح `/teacher/quizzes/...` → «نتائج الطلبة» → يراجع إجابات الطالب (ويصحح المقالي لو فيه) → «إظهار النتيجة للطالب».
9. **بيانات الدفع**: الأدمن يخش `/admin/settings` → يكتب رقم المحفظة وعنوان إنستاباي والحساب البنكي → «حفظ» → تظهر للطالب فورًا في صفحة الشراء قبل ما يحوّل.

---

## لو حصلت مشكلة

| المشكلة | الحل |
|---------|------|
| لسه بتظهر الأزرار التجريبية في `/login` | اتأكد إن ملف `.env.local` جوه `Ufuq/web` مش بره، وإنك عملت إعادة تشغيل للسيرفر |
| `Invalid API key` | راجع إنك نسخت المفتاح كامل بدون مسافات |
| التسجيل بيقول «لازم تفعّل حسابك» | يا إما تفعّل الإيميل من اللينك، يا إما تقفل **Confirm email** من Authentication |
| المدرس مش قادر ينشئ كورس | لازم حساب المدرس يتعتمد الأول من `/admin/teachers` |
| رفع الإيصال بيفشل | اتأكد إنك شغّلت `storage.sql` في SQL Editor |
| إنشاء امتحان بيقول «جداول الامتحانات لسه مش متفعّلة» | شغّل `supabase/patch_exams_payments.sql` في SQL Editor |
| إضافة سؤال مقالي أو رفع ملف إجابة أو مراجعة نتيجة بيقول «patch_quiz_review.sql» | شغّل `supabase/patch_quiz_review.sql` في SQL Editor |
| الطالب بيقول النتيجة مش ظاهرة بعد الامتحان | ده الطبيعي — المدرس يخش `/teacher/quizzes/...` → «نتائج الطلبة» → «إظهار النتيجة للطالب» |
| الطالب مش شايف رقم المحفظة في صفحة الشراء | الأدمن يدخل `/admin/settings` ويكتب رقم المحفظة ويضغط حفظ (وشغّل `supabase/patch_settings.sql` الأول لو لسه مش متشغّل) |
| حفظ بيانات الدفع بيقول «جدول إعدادات الدفع لسه مش متفعّل» | شغّل `supabase/patch_settings.sql` في SQL Editor |
| خيار «دفع إلكتروني» مش ظاهر | اتأكد إن مفاتيح Paymob و `SUPABASE_SERVICE_ROLE_KEY` متظبطين في `.env.local` وعملت إعادة تشغيل للسيرفر |
| رسالة في التسجيل: "محتاج مفاتيح واتساب" | ضيف `ULTRAMSG_INSTANCE_ID` و `ULTRAMSG_TOKEN` في `.env.local` (أو مفاتيح Meta) و `SUPABASE_SERVICE_ROLE_KEY` في `.env.local`، ثم أعد تشغيل السيرفر |
| كود واتساب واقت يفضل ما يوصل | اتأكد إن رقم المستخدم في واتساب، وأن الموبايل عندو واتساب مفتوح، وأن مفاتيح UltraMsg/Meta صحيحة |
| الدفع الإلكتروني نجح بس الطلب لسه معلّق | اتأكد إن `patch_exams_payments.sql` متشغّل وإن Webhook URL في Paymob صح |
| حفظ جلسة بث مباشر بيقول «patch_live_sessions.sql» | شغّل `supabase/patch_live_sessions.sql` في SQL Editor |
| الطالب مش شايف زر «انضم للبث» | ده طبيعي قبل ميعاد الجلسة أو بعد نهايتها — اللينك يظهر وقت البث فقط، ولازم الطالب يكون مشترك في الكورس |
