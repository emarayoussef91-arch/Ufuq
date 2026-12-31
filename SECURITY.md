# السياسة الأمنية (Security Policy)

نأخذ أمان منصة أُفُق وبيانات المستخدمين على محمل الجد — خصوصًا المصادقة، المدفوعات (Paymob)، عزل المستأجرين (Multi-Tenancy / RLS)، وصلاحيات `SECURITY DEFINER`.

## الإبلاغ عن ثغرة أمنية

- **لا تفتح Issue عامًا** يحتوي تفاصيل ثغرة أو بيانات حساسة.
- استخدم **GitHub Security Advisories** الخاصة بالمستودع (تبويب Security → Report a vulnerability) للإبلاغ بشكل خاص.
- شمل البلاغ إن أمكن: وصف الثغرة، خطوات إعادة الإنتاج، التأثير المتوقع، والملفات/المسارات المعنية.
- لا تُرفق مفاتيح أو كلمات مرور أو بيانات مستخدمين حقيقية في البلاغ.

نهدف للرد خلال أيام قليلة من استلام البلاغ ونتعاون على إعداد إصلاح واختبار مناسب قبل أي إفصاح.

## نطاق الاهتمام

- تجاوز الصلاحيات بين الأدوار (`student` / `teacher` / `admin`).
- تجاوز عزل المستأجرين عبر RLS أو RPCs (`tenant_id`) أو الوصول المباشر لـ Supabase REST/RPC.
- ثغرات الدفع: تلاعب بالمرجع/المبلغ/HMAC، إعادة استخدام callback/webhook، تأكيد طلب دون دفع، أو استرجاع/إلغاء غير مصرّح به.
- تسريب `SUPABASE_SERVICE_ROLE_KEY` أو أي مفاتيح سيرفرية، أو XSS/Open Redirect/CSRF في Server Actions وRoute Handlers.
- ثغرات رفع الملفات في Storage buckets (`receipts`, `course-files`, `quiz-answers`).

## ممارسات المستودع

- لا تُرفع أسرار أو ملفات `.env` إلى Git؛ القوالب فقط (`.env.example` و`web/.env.local.example`).
- `NEXT_PUBLIC_*` تظهر للمتصفح — لا تحتوي أسرارًا.
- الخدمة تستخدم `SUPABASE_SERVICE_ROLE_KEY` في السيرفر فقط، وCSP/رؤوس أمان مفروضة من `web/next.config.ts`.
- الاختبارات الأمنية موجودة في `tests/security-audit.test.mjs` و`tests/phase1-security.test.mjs` و`tests/tenant-isolation.test.mjs`.
- أي تعديل على SQL يجب أن يحافظ على RLS وتحقّق المستأجر في دوال `SECURITY DEFINER` (راجع `docs/MULTITENANT_MIGRATION.md` و`supabase/README.md`).
- تقرير المراجعة الأمنية التاريخي متاح في [docs/reports/SECURITY_REPORT.md](docs/reports/SECURITY_REPORT.md).

## الإصدارات المدعومة

الإصدار المدعوم أمنيًا هو أحدث حالة على فرع `main` (وفرع التطوير `multitenant` قبل الدمج). لم تُنشر بعد إصدارات موسومة (tags).
