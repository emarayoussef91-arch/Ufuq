# ملخص المنصة — أُفُق (Ufuq) كاملًا

## أهم الميزات المضافة في آخر التحديثات

1. **متابعة تقدم الطالب لكل كورس**
   - صفحة `/learn/[courseId]/progress`:
     - نسبة إنجاز الكورس + عدد الدروس المكتملة من الإجمالي
     - قائمة الدروس: ✅ خلصتها / 👁️ فتحتها ولسه مكملتش / ⬜
     - نتائج الامتحانات: ناجح (الدرجة والنسبة) / مستني مراجعة / لسا محلوش
2. **زر «تم إكمال الدرس»** في مشغل الكورس (`/learn/[courseId]`)، وتسجيل الفتح تلقائي لكل درس مفتوح.
3. **رقم موبايل ولي الأمر**: إجباري في التسجيل للطالب، وقابل للتعديل في `/profile`.
4. **الوضع الليلي/النهاري**: زر 🌙/☀️ في الهيدر، محفوظ في المتصفح، بيتطبق على كل الصفحات.
5. **التسجيل بالإيميل أو الموبايل**، واختيار قناة كود التفعيل:
   - على الإيميل → كود Supabase من 6 أرقام (شغال دلوقتي)
   - على واتساب → كود 6 أرقام عبر UltraMsg أو Meta (محتاج مفاتيح)
6. **متابعة الطلبة من المدرس** — `/teacher/courses/[id]/students`:
   - كل طالب اشترى الكورس: شريط تقدمه، دروس خلصها/فتتحها، نتائج الامتحانات، روابط واتساب للطالب وولي الأمر.
7. **البث المباشر (Zoom) داخل الكورس**:
   - المدرس من صفحة تعديل الكورس (`/teacher/courses/[id]`) → قسم «🔴 البث المباشر (Zoom)»:
     - يضيف/يعدل/يحذف جلسة: عنوان + رابط الزوم + كلمة سر (اختياري) + وقت البداية والنهاية (بتوقيت القاهرة).
   - الطالب المشترك في الكورس (`/learn/[courseId]`):
     - يشوف الجلسات القادمة مع عدّاد تنازلي — **من غير رابط الزوم**.
     - أول ما البث يبدأ: بانر «🔴 بث مباشر الآن» + زر «🎥 انضم للبث على Zoom» + كلمة السر لو موجودة.
     - بعد ما البث يخلص: اللينك يختفي.
   - **الأمان**: رابط الزوم متخزن في جدول منفصل `live_session_links` ممنوع على الطلبة قراءته (RLS)، والرابط بيرجع بس من RPC `get_live_join_link` للطالب المشترك وأثناء وقت البث فقط. المدرس/الإدارة ليهم وصول في أي وقت (معاينة).
8. **تعديل الكورس بعد النشر + الواجبات والتاسكات**:
   - المدرس يقدر يعدّل بيانات الكورس ويضيف/يحذف أقسام ودروس حتى بعد النشر، والتعديلات تظهر للطلبة المشتركين على طول (مع الحفاظ على حماية حالة النشر/الرفض/الأرشفة).
   - قسم «📋 الواجبات والتاسكات» في `/teacher/courses/[id]`:
     - إنشاء واجب: عنوان + تعليمات + موعد تسليم اختياري (بتوقيت القاهرة) + درجة عظمى + مرفق اختياري (PDF/صورة أو رابط خارجي) + نشر للطلبة أو مسودة.
     - حذف الواجب، والدخول على صفحة الإدارة `/teacher/assignments/[id]` لتعديل بيانات الواجب ومرفقه.
   - صفحة `/teacher/assignments/[id]`: كل تسليمات الطلبة (الإجابة المكتوبة و/أو ملف PDF/صورة) مع زر فتح الملف، وكتابة **الدرجة + التقييم** لكل طالب — والطالب يشوفهم فورًا، مع إمكانية تحديث الدرجة/التقييم في أي وقت.
   - الطالب من `/learn/[courseId]`: يشوف الواجبات المنشورة وحالة كل واجب (جديد / مستني التصحيح / متصحح ودرجته)، ويسلّم في صفحة `/learn/[courseId]/assignments/[assignmentId]` بإجابة مكتوبة و/أو ملف PDF/صورة (أقصى حجم 10 ميجا)، ويقدر يعدّل تسليمه قبل ما المدرس يصحح.
   - **الأمان**: ملفات تسليمات الطلبة في bucket خاص `assignment-files` بمسار `<assignment_id>/<student_id>/<timestamp>.<ext>` مع RLS وسياسات Storage، والتسليم نفسه بيتم عبر RPC `submit_assignment`.

## الملفات اللي لازم تشغيلها في Supabase (SQL Editor)

شغّلها كلها على حدة (آمن لو تكرر):

```powershell
Set-Clipboard -Value (Get-Content -Raw "C:\Users\dell\Desktop\Ufuq\supabase\patch_quiz_review.sql")
Set-Clipboard -Value (Get-Content -Raw "C:\Users\dell\Desktop\Ufuq\supabase\patch_platform_updates.sql")
Set-Clipboard -Value (Get-Content -Raw "C:\Users\dell\Desktop\Ufuq\supabase\patch_live_sessions.sql")
Set-Clipboard -Value (Get-Content -Raw "C:\Users\dell\Desktop\Ufuq\supabase\patch_settings.sql")
Set-Clipboard -Value (Get-Content -Raw "C:\Users\dell\Desktop\Ufuq\supabase\patch_assignments.sql")
```

## متطلبات إضافية لو تبي واتساب (اختياري)

في `web/.env.local` حط:
```
SUPABASE_SERVICE_ROLE_KEY=...
ULTRAMSG_INSTANCE_ID=...
ULTRAMSG_TOKEN=...
```
- `SUPABASE_SERVICE_ROLE_KEY` من Supabase → Project Settings → API Keys
- UltraMsg من [ultramsg.com](https://ultramsg.com) (Instance ID + Token)
- بعد ما تحطهم، أعد تشغيل السيرفر.

## تشغيل المنصة

```bash
cd C:\Users\dell\Desktop\Ufuq\web
npm run dev
```
ثم افتح `http://localhost:3000/login`.
