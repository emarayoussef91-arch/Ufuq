# خطة ترحيل Multi-Tenant — أُفُق (Ufuq)

> **تنبيه:** الخطوات دي للتشغيل اليدوي على **Staging أولًا**، وبعد Backup مؤكد. ممنوع تشغيل أي حاجة على قاعدة الإنتاج من غير Backup/PITR متأكد منه.

الملفات الجديدة المطلوبة للترحيل:

| الملف | الغرض | لازم يتشغّل فين؟ |
|-------|-------|------------------|
| `supabase/migrations/patch_multitenant.sql` | إضافة `tenant_id` + RLS للجداول الأساسية + تأمين الـ RPCs الأساسية | بعد كل الـ patches القديمة |
| `supabase/migrations/patch_tenant_enforcement.sql` | تأمين باقي جداول ودوال `SECURITY DEFINER` (امتحانات، شهادات، إشعارات، واجبات، لايف، زيارات، Paymob، `verification_codes`) | **آخر ملف** بعد كل حاجة |
| `supabase/verification/verify_pre_multitenant.sql` | فحص Read-only قبل الترقية على قاعدة شغالة | قبل `patch_multitenant.sql` |
| `supabase/verification/verify_post_multitenant.sql` | فحص Read-only بعد الترحيل (142 فحص) | بعد `patch_tenant_enforcement.sql` |
| `scripts/staging-migrate.ps1` | سكريبت تنفيذ Staging (Backup + Preflight + تطبيق + Postflight) | على Staging فقط |
| `docs/STAGING_DEPLOY_RUNBOOK.md` | خطوات التنفيذ والـ Smoke Test والنشر للإنتاج | مرجع التشغيل |

> **للتنفيذ الجاهز خطوة بخطوة:** استخدم [`STAGING_DEPLOY_RUNBOOK.md`](./STAGING_DEPLOY_RUNBOOK.md) مع `scripts/staging-migrate.ps1`.

---

## 1) ترتيب التشغيل الكامل (Fresh / New Database)

الترتيب ده هو نفسه المرجع اللي في رأس `patch_full_platform.sql` + الملفات الجديدة:

1. `supabase/schema.sql`
2. `supabase/storage.sql` (Buckets + Storage policies)
3. `supabase/migrations/patch_exams_payments.sql`
4. `supabase/migrations/patch_quiz_review.sql`
5. `supabase/migrations/patch_platform_updates.sql`
6. `supabase/migrations/patch_settings.sql`
7. `supabase/migrations/patch_visits.sql`
8. `supabase/migrations/patch_assignments.sql`
9. `supabase/migrations/patch_live_sessions.sql`
10. `supabase/migrations/patch_audit_fixes.sql`
11. `supabase/migrations/patch_full_platform.sql`
12. `supabase/migrations/patch_multitenant.sql`
13. `supabase/migrations/patch_tenant_enforcement.sql` ← **آخر ملف لازمًا**

### ليه الترتيب ده مهم؟

- `patch_exams_payments.sql` بينشئ `quizzes / quiz_questions / quiz_attempts` وأعمدة الدفع، فلازم يسبق `patch_quiz_review.sql` و`patch_platform_updates.sql` و`patch_full_platform.sql`.
- `patch_quiz_review.sql` بيعيد تعريف `get_quiz_for_student` و`submit_quiz_attempt` و`get_my_quiz_attempt` و`get_course_quizzes_for_student`.
- `patch_platform_updates.sql` فيه `verification_codes` و`handle_new_user`، ومكتوب في رأسه إنه محتاج `schema.sql` و`patch_quiz_review.sql` قبله.
- `patch_settings.sql` بينشئ `site_settings` قبل `patch_visits.sql` اللي بيضيف عليها `total_visits`.
- `patch_assignments.sql` قبل `patch_full_platform.sql` (Triggers الإشعارات بتاعت الواجبات بتتعمل على جداول `assignments`).
- `patch_live_sessions.sql` و`patch_audit_fixes.sql` قبل `patch_full_platform.sql`.
- `patch_full_platform.sql` آخر patch قديم (بيسيب `submit_quiz_attempt` بالنسخة النهائية 4 معاملات).
- `patch_multitenant.sql` بعدهم عشان النسخ القديمة من `create_order` و`admin_review_order` و`submit_course_for_review` في `patch_audit_fixes.sql` متغطّيش النسخ الآمنة.
- `patch_tenant_enforcement.sql` لازم يجي **بعد الكل** لأنه بيعيد تعريف كل دوال `SECURITY DEFINER` بالنسخة اللي بتفلتر `tenant_id`، وبيضيف `tenant_id` لباقي الجداول.

### ملاحظات على ملفات مش ضمن الترتيب

- `patch_grants.sql`: قديم/اختياري، معناه إنك لو شغّلت `schema.sql` من نسخة قديمة مفيهاش grants. **متشغّلوش** على تثبيت جديد لأن `schema.sql` الجديد فيه الـ grants، ولو شغّلته بعد `patch_multitenant.sql` ممكن يفشل/يرجّع grants قديمة.
- `activate_teacher.sql`: أداة يدوية لترقية مدرس معيّن، مش migration.
- `docker-compose.yml` المحلي بيهيّئ حاوية `ufuq-pg` بكل ملفات `supabase/` بالترتيب الكامل (schema → storage → migrations) عن طريق التركيب المباشر من `supabase/`، فأي patch جديد لازم يتسجّل كمان في `docker-compose.yml` بجانب `scripts/staging-migrate.ps1`. للاختبارات الحيّة: `docker compose up -d db` ثم `$env:PG_CONTAINER = "ufuq-pg"; npm test`.
- `patch_visits.sql` فيه سطر ترقية يدوي لإيميل مالك معيّن لـ admin — راجعه قبل الإنتاج ومتسيبوش لو مش عايز تغييرات بيانات غير متعلقة بالـ tenant.

---

## 2) Backup قبل أي حاجة

### أ) Backup قاعدة البيانات (إلزامي)

من Supabase Dashboard: **Database → Backups**، اتأكد إن فيه Backup يدوي/PITR حديث، أو خد dump:

```bash
# استبدل <DB_PASSWORD> و<project-ref> بقيم Staging/Production الحقيقية (متكتبهمش في git)
pg_dump "postgresql://postgres:<DB_PASSWORD>@db.<project-ref>.supabase.co:5432/postgres?sslmode=require" \
  --format=custom --no-owner --no-privileges \
  --file=ufuq-pre-multitenant-$(date +%Y%m%d%H%M).dump
```

- لو `pg_dump` بيسمح بصلاحيات `postgres` هيدخل معاها schemas زِي `auth` و`storage` (metadata). القاعدة نفسها أهم حاجة.
- ملفات Storage الفعلية (صور الإيصالات/الفيديوهات إن وجدت) بتاخد Backup/Export من **Storage → Backups** أو نسخة من الـ buckets قبل الترحيل؛ الـ dump لوحده مش بياخد ملفات الباينري.
- اختبر الـ Restore على مشروع Supabase تجريبي قبل ما تلمس الإنتاج.

### ب) التحقق قبل التشغيل (Read-only)

شغّل في SQL Editor وتأكد إنك شايف الجداول والدوال القديمة المطلوبة (لو فيه حاجة ناقصة شغّل الـ patch القديم بتاعها قبله):

```sql
select 'tenants' as name, to_regclass('public.tenants') is not null as present
union all select 'quizzes', to_regclass('public.quizzes') is not null
union all select 'quiz_attempts', to_regclass('public.quiz_attempts') is not null
union all select 'certificates', to_regclass('public.certificates') is not null
union all select 'notifications', to_regclass('public.notifications') is not null
union all select 'lesson_progress', to_regclass('public.lesson_progress') is not null
union all select 'assignments', to_regclass('public.assignments') is not null
union all select 'assignment_submissions', to_regclass('public.assignment_submissions') is not null
union all select 'live_sessions', to_regclass('public.live_sessions') is not null
union all select 'live_session_links', to_regclass('public.live_session_links') is not null
union all select 'site_settings', to_regclass('public.site_settings') is not null
union all select 'daily_visits', to_regclass('public.daily_visits') is not null
union all select 'verification_codes', to_regclass('public.verification_codes') is not null;

select id, slug, name from public.tenants order by id;
-- لازم يكون موجود tenant افتراضي:
-- 00000000-0000-0000-0000-000000000001
```

### ج) التشغيل نفسه

- شغّل كل ملف في **SQL Editor** لوحده، ولو فيه خطأ **قف** ومتكمّلش (الملفوفين الجديدين `patch_multitenant.sql` و`patch_tenant_enforcement.sql` ملفوفين في `begin; ... commit;` فلو حصل خطأ داخلهم بيتعمل Rollback تلقائيًا).
- بعد كل ملف: `Success` قبل اللي بعده.
- لو الترقية على قاعدة شغالة بالفعل وفيها كل الـ patches القديمة ما عدا الجديدين: شغّل `patch_multitenant.sql` بعدها `patch_tenant_enforcement.sql`. لو ناقص أي patch قديم شغّل الناقص بالترتيب أولًا.

---

## 3) التوافق أثناء الـ Rollout: Live Code ↔ New DB

القاعدة: **SQL أولًا، بعدها كود الـ Web**. الـ SQL الجديد مصمّم يكون Backward-Compatible مع الكود القديم:

| الموقف | النتيجة |
|--------|---------|
| الكود القديم (اللي على Vercel) + قاعدة جديدة عليها كل الـ patches | ✅ شغّال: أعمدة `tenant_id` كلها ليها default = الـ tenant الافتراضي، والـ triggers بتضبط الـ tenant من الجلسة للمستخدمين المسجلين، والدوال بنفس أسماء وsignatures القديمة. |
| الكود الجديد + قاعدة **لسه** مفيهاش `patch_multitenant.sql` أو `patch_tenant_enforcement.sql` | ❌ **ممنوع**: كود الدفع/التسجيل بيستعلم/يكتب `tenant_id` على `orders` و`verification_codes`، فلازم الـ SQL يتشغّل قبل نشر كود الـ Web. |
| الكود الجديد + قاعدة عليها كل الـ patches | ✅ هو ده الهدف. |
| Rollback لكود الـ Web القديم بعد ما الـ SQL اتشغّل | ✅ آمن: سيب الـ SQL مكانه (مش محتاج Down Migration) وارجّع نشر Vercel القديم. |
| مشروع جديد فاضي (New DB) | شغّل الترتيب الكامل من القسم (1) قبل أول نشر، أو استخدم الوضع التجريبي (Demo Mode) لو مفيش Supabase env. |

### تفاصيل توافق مهمة

- **الدوال:** `patch_tenant_enforcement.sql` حافظ على أسماء وsignatures كل الدوال المعرّفة في الـ patches القديمة (`get_quiz_for_student`, `start_quiz_attempt`, `save_quiz_progress`, `submit_quiz_attempt(uuid,jsonb,jsonb,uuid)`, `get_my_quiz_attempt`, `get_my_active_attempt`, `get_my_quiz_history`, `get_course_quizzes_for_student`, `get_my_course_results`, `certificate_eligibility`, `issue_certificate_if_eligible`, `claim_certificate`, `get_my_certificates`, `get_certificate_detail`, `verify_certificate`, `revoke_certificate`, `mark_notification_read`, `mark_all_notifications_read`, `send_admin_announcement`, `request_payout`, `submit_assignment`, `set_online_order_reference`, `confirm_online_order`, `delete_course`, `increment_site_visit`, ...). النسخ القديمة الثلاثية من `submit_quiz_attempt` obsolete ومش مستخدمة في الكود الحالي (الكود بينادي بـ `p_quiz_id`, `p_answers`, `p_answer_files`, `p_attempt_id`).
- **`site_settings`:** صف عالمي واحد (`id = 1`) بيفضل مقروء لكل الـ tenants (بيانات الدفع اليدوي)، والكتابة مقصورة على صاحب الـ tenant بتاع الصف.
- **`daily_visits`:** الـ primary key بقى `(tenant_id, visit_date)` بدل `(visit_date)`، والقيمة الافتراضية لأي صف قديم = الـ tenant الافتراضي. الدالة `increment_site_visit()` بتزود عداد الـ tenant الحالي.
- **`verification_codes`:** اتضاف ليها `tenant_id` default = الـ tenant الافتراضي. أي صفوف قديمة بتتربط بالـ tenant من `profiles.user_id`. الكود الجديد بيكتب `tenant_id` صراحةً، فـ `patch_tenant_enforcement.sql` لازم يتشغّل قبل نشر كود الـ Web الجديد.
- **`createAdminClient` (service_role):** بقى لازم ياخد `tenantId` موثوق من السيرفر (مش من أي input من العميل)، وكود `auth.ts` و`paymob.ts` بيفلتر كل استعلامات الجداول بـ `tenant_id`. في Paymob: الـ bootstrap بيقرأ صف الطلب بالـ reference الموقّع من Paymob عشان يستنتج `tenant_id` من الصف نفسه، وبعدها كل العمليات بتتعمل بعميل مربوط بالـ tenant ده.
- **البيانات القديمة:** كل الصفوف الحالية بتاخد `tenant_id = 00000000-0000-0000-0000-000000000001` افتراضيًا، والصفر التابعة (أسئلة، محاولات، شهادات، إشعارات، تسليمات، لينكات) بتتحدّث تلقائيًا من الجدول الأب (`courses`, `quizzes`, `assignments`, `live_sessions`, `profiles`) في `patch_tenant_enforcement.sql`.

---

## 4) التحقق بعد الترحيل

```sql
-- كل الجداول المطلوب تأمينها عليها tenant_id و RLS restrictive باسم *_tenant_isolation
select c.relname as table_name,
       a.attname is not null as has_tenant_id,
       c.relrowsecurity as rls_enabled,
       exists (
         select 1 from pg_policies p
         where p.schemaname = 'public' and p.tablename = c.relname
           and p.policyname = c.relname || '_tenant_isolation'
           and p.permissive = 'RESTRICTIVE'
       ) as has_restrictive_policy
from pg_class c
join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
left join pg_attribute a on a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped
where c.relkind = 'r' and c.relname in (
  'profiles','teacher_profiles','categories','courses','sections','lessons','coupons',
  'orders','enrollments','payouts','quizzes','quiz_questions','quiz_attempts',
  'certificates','notifications','lesson_progress','assignments','assignment_submissions',
  'live_sessions','live_session_links','daily_visits','site_settings','verification_codes'
)
order by c.relname;
```

- كل الصفوف لازم تكون `has_tenant_id = true` و`rls_enabled = true` و`has_restrictive_policy = true`.
- `submit_quiz_attempt` لازم تكون نسخة واحدة بس بمعاملات `(uuid, jsonb, jsonb, uuid)`:

```sql
select p.proname, pg_get_function_identity_arguments(p.oid)
from pg_proc p
where p.pronamespace = 'public'::regnamespace and p.proname = 'submit_quiz_attempt';
```

- اختبار RLS/RPCs محليًا (محتاج Docker DB شغال وعليها الـ patches):

```bash
cd web
# Windows PowerShell:
$env:PG_CONTAINER='ufuq-db-1'; npm.cmd test
# أو على Linux/macOS:
PG_CONTAINER=ufuq-db-1 npm test
```

- Smoke test على Staging بعد نشر الكود: `/api/health`، تسجيل/دخول، شراء كورس (يدوي + Paymob تجريبي)، حل امتحان، تسليم واجب، شهادة، إشعارات، صفحة إعدادات الدفع، `/courses`، `/teachers`.

---

## 5) Rollback

### أ) لو الترحيل فشل أثناء التشغيل

- `patch_multitenant.sql` و`patch_tenant_enforcement.sql` ملفوفين في transaction واحدة (`begin; ... commit;`)؛ أي خطأ = Rollback تلقائي ومفيش تغييرات جزئية.
- لو الـ transaction خلصت بنجاح بس اكتشفت مشكلة بعدها: **متشغّلش أي "Down SQL" عشوائي**؛ كمل بالخطة اللي تحت.

### ب) Rollback كود الـ Web فقط (المشكلة في الكود مش في البيانات)

1. ارجع نشر Vercel للإصدار السابق (Deployment → Promote/Rollback) أو `git revert` للكوميتات الجديدة واعمل Deploy.
2. سيب الـ SQL الجديد زي ما هو (Backward-Compatible مع الكود القديم).
3. راقب `/api/health` والـ logs.

### ج) Rollback قاعدة البيانات (لازم ترجع لنسخة ما قبل الترحيل)

1. اقفل الكتابة/النشر مؤقتًا (Maintenance) عشان متضيعش بيانات جديدة.
2. الأفضل: اعمل **Restore في مشروع Supabase جديد** من الـ Backup/PITR (أو PITR لأقرب نقطة قبل الترحيل)، وبعدها بدّل `NEXT_PUBLIC_SUPABASE_URL` و`NEXT_PUBLIC_SUPABASE_ANON_KEY` و`SUPABASE_SERVICE_ROLE_KEY` في Vercel لمشروع الاسترجاع واعمل Redeploy.
3. أو استرجاع على نفس المشروع (Supabase PITR → Restore) لو لوحة التحكم بتسمح، مع العلم إنه بيستبدل البيانات الحالية:
   ```bash
   # استرجاع الـ custom dump في مشروع الاسترجاع
   pg_restore --clean --if-exists --no-owner --no-privileges \
     --dbname "postgresql://postgres:<DB_PASSWORD>@db.<restore-project-ref>.supabase.co:5432/postgres?sslmode=require" \
     ufuq-pre-multitenant-YYYYMMDDHHMM.dump
   ```
4. راجع إن `tenants` والجداول والـ policies القديمة رجعت، واعمل Smoke test، وبعدها افتح الكتابة.
5. أي بيانات اتكتبت بين وقت الـ Backup ووقت الـ Restore هتضيع — عشان كده Backup/PITR لازم يكون أحدث حاجة قبل الترحيل، والأفضل Maintenance Window قصير.

---

## 6) أوامر مرجعية سريعة (Staging)

```bash
# 1) Backup
pg_dump "$STAGING_DB_URL" --format=custom --no-owner --no-privileges --file=ufuq-pre-multitenant.dump

# 2) تشغيل الملفات بالترتيب في SQL Editor (أو psql)
# schema.sql → storage.sql → patch_exams_payments.sql → patch_quiz_review.sql
# → patch_platform_updates.sql → patch_settings.sql → patch_visits.sql
# → patch_assignments.sql → patch_live_sessions.sql → patch_audit_fixes.sql
# → patch_full_platform.sql → patch_multitenant.sql → patch_tenant_enforcement.sql

# 3) تحقق
cd web && PG_CONTAINER=ufuq-db-1 npm test

# 4) انشر كود الـ Web الجديد بعد نجاح التحقق
```
