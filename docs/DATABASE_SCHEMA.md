# Database Schema & Setup — أفق (Ufuq) على Supabase

الملف التنفيذي: [`supabase/schema.sql`](../supabase/schema.sql) — يتشغل مرة واحدة من **Supabase → SQL Editor**.

## الجداول

| الجدول | الغرض | ملاحظات مهمة |
|--------|--------|---------------|
| `profiles` | بيانات المستخدم + الدور | مرتبط بـ `auth.users`، ومتزن تلقائيًا بـ trigger عند التسجيل |
| `teacher_profiles` | بيانات المدرس | `commission_rate` (افتراضي 20%)، `is_approved` |
| `categories` | التصنيفات | فيها بيانات مبدئية |
| `courses` | الكورسات | `price`, `status` (draft → pending_review → published/rejected) |
| `sections` | أقسام الكورس | مرتبة بـ `position` |
| `lessons` | الدروس | نوعها `video/pdf/text` + `is_free_preview` |
| `coupons` | كوبونات الخصم | `code` بحروف كبيرة، `max_uses`, `expires_at` |
| `orders` | الطلبات والدفع | `amount`, `commission_rate`, `platform_fee`, `teacher_share` |
| `enrollments` | اشتراك الطالب في الكورس | بيتضاف تلقائيًا لما الأوردر يبقى `paid` |
| `payouts` | تحويلات الأدمن للمدرسين | بتقلل رصيد المدرس |

## العلاقات (مبسطة)

```
auth.users 1──1 profiles 1──1 teacher_profiles
profiles(teacher) 1──* courses 1──* sections 1──* lessons
profiles(student) 1──* orders *──1 courses
orders 1──0..1 enrollments *──1 courses
profiles(teacher) 1──* payouts
```

## حسابات الأوردر (تلقائي في trigger `orders_before_insert`)
```
amount        = price * (1 - discount/100)      (بعد الكوبون)
platform_fee  = amount * commission_rate / 100
teacher_share = amount - platform_fee
```
- `commission_rate` بتتاخد Snapshot من `teacher_profiles` وقت إنشاء الأوردر.
- الكوبون: لو مش موجود/منتهي/تعدى الحد → الاستثناء بيوقف العملية.
- `orders_after_update`: أول ما `status` تتحول لـ `paid` → `INSERT INTO enrollments` (on conflict do nothing).

## دوال RPC
| الدالة | المتاح لـ | الوظيفة |
|--------|-----------|---------|
| `create_order(course_id, payment_method, ref, receipt_url, coupon)` | الطالب | ينشئ أوردر بحالة pending ويحسب السعر والحصص |
| `admin_review_order(order_id, 'paid' \| 'rejected')` | الأدمن | يؤكد أو يرفض أوردر معلق |
| `submit_course_for_review(course_id)` | المدرس صاحب الكورس | يحوّل الكورس من draft/rejected إلى pending_review |

## Views
- `lesson_outline`: عناوين الدروس فقط للزوار (بدون روابط الفيديو/الملفات).
- `teacher_earnings`: `total_earned`, `paid_orders`, `total_paid_out`, `balance` لكل مدرس.

## الحماية (RLS + Triggers)
- **الدروس:** روابط الفيديو/الملفات تظهر فقط للمدرس صاحب الكورس، الأدمن، الطالب المشترك، أو درس `is_free_preview` في كورس منشور.
- **الطلبات:** الطالب يشوف طلباته فقط، والمدرس يشوف طلبات كورساته، والأدمن الكل. الإنشاء عبر RPC فقط (مفيش insert policy للطالب) عشان السعر يتحدد على السيرفر.
- **الكورسات:** المدرس ما يقدرش ينشر بنفسه (trigger)، والتسجيل يحتاج موافقة الأدمن.
- **الحسابات:** غير الأدمن ما يقدرش يغيّر `role` أو `is_approved` أو `commission_rate`.
- **الاشتراكات:** مفيش insert policy — بتتضاف من trigger تأكيد الدفع فقط.

## خطوات الإعداد

### 1) إنشاء مشروع Supabase
1. اعمل حساب على [supabase.com](https://supabase.com) ومشروع جديد (Region: أقرب سيرفر، مثلاً Frankfurt).
2. من **Project Settings → API** هات: `Project URL`, `anon public key`, `service_role key` (السرية دي للسيرفر فقط).

### 2) تشغيل الـ Schema
1. افتح **SQL Editor → New query**.
2. الصق محتوى `supabase/schema.sql` كله واضغط **Run**.
3. المفروض تشوف `Success`. لو ظهر خطأ تأكد إنك شغّلته مرة واحدة على مشروع جديد.

### 3) إعداد Authentication
- **Authentication → Providers → Email**: فعّل Email.
- **Authentication → URL Configuration**: حط `Site URL` = رابط الموقع (مبدئيًا `http://localhost:3000`).
- لو عايز تسجيل سريع بدون تأكيد إيميل أثناء التطوير: **Authentication → Sign In / Providers → Email → Confirm email = OFF** (للإنتاج رجّعه ON).

### 4) إنشاء أول Admin
1. سجّل حساب عادي من الموقع (أو من Authentication → Users → Add user).
2. شغّل في SQL Editor:
   ```sql
   update public.profiles set role = 'admin' where email = 'your-email@example.com';
   ```

### 5) Storage Buckets (من Dashboard → Storage)
| Bucket | Public؟ | الاستخدام | السياسات المقترحة |
|--------|----------|-----------|-------------------|
| `receipts` | Private | صور إيصالات الدفع | الطالب يرفع في `receipts/{auth.uid()}/...`، والقراءة للأدمن فقط |
| `thumbnails` | Public | صور كورسات | القراءة للجميع، والرفع للمدرس صاحب الكورس/الأدمن |
| `course-files` | Private | ملفات PDF | القراءة للأدمن ومدرس الكورس (أو روابط موقعة) |

> الفيديوهات تُرفع على **Bunny Stream / Vimeo / YouTube Unlisted** وبيتخزن الرابط في `lessons.video_url` — مش على Supabase Storage.

### 6) تفعيل الـ RPC والـ grants
الـ `grant` والـ `revoke` موجودين جوه `schema.sql`. لو أضفت migration جديدة شغّلها بنفس الطريقة.

## اختبار سريع بعد الإعداد
```sql
-- جدول التصنيفات فيه بيانات
select * from public.categories;

-- تأكد إن RLS شغال
select relname, relrowsecurity
from pg_class
where relname in ('profiles','courses','orders','lessons','enrollments');
```

## ترقية Multi-Tenant وترتيب الـ Patches

لو بتحدّث قاعدة شغالة بالفعل أو بتعمل تثبيت كامل بكل الـ patches (الامتحانات، الدفع، الواجبات، الجلسات المباشرة، الـ Multi-Tenant)، اتبع الترتيب المكتوب بالتفصيل في
[`MULTITENANT_MIGRATION.md`](./MULTITENANT_MIGRATION.md): Backup أولًا، بعدها كل الـ patches القديمة بالترتيب، وبعدها `patch_multitenant.sql` ثم `patch_tenant_enforcement.sql` آخر ملف.
