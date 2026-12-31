# فهرس التوثيق

| الملف | المحتوى |
|-------|---------|
| [SETUP.md](SETUP.md) | تشغيل أُفُق على Supabase خطوة بخطوة (SQL Editor، Storage، القوالب، الدفع). |
| [ARCHITECTURE.md](ARCHITECTURE.md) | نظرة معمارية: الطبقات، تدفّق المصادقة والدفع، Multi-Tenancy، الاختبارات، البناء والنشر. |
| [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | شرح جداول قاعدة البيانات والعلاقات و RLS. |
| [MULTITENANT_MIGRATION.md](MULTITENANT_MIGRATION.md) | خطة الترحيل متعدد المستأجرين، ملفات patch، والتحقق والـ Rollback. |
| [STAGING_DEPLOY_RUNBOOK.md](STAGING_DEPLOY_RUNBOOK.md) | دليل تشغيل واختبار بيئة Staging (بما فيه `staging-migrate.ps1` واختبار k6). |
| [MVP_SPEC.md](MVP_SPEC.md) | الأدوار والصفحات ورحلات المستخدم في المرحلة الأولى. |
| [BUSINESS_MODEL.md](BUSINESS_MODEL.md) | نموذج العمل والعمولة ودورة الدفع. |
| [UI_DESIGN_SYSTEM.md](UI_DESIGN_SYSTEM.md) | نظام التصميم (ألوان، توكنز، مكونات UI، RTL). |
| [SUMMARY.md](SUMMARY.md) | ملخص التحسينات والميزات المنجزة. |

## أدلة المستودع

| الملف | المحتوى |
|-------|---------|
| [../README.md](../README.md) | نظرة عامة، التثبيت، الأوامر، متغيرات البيئة، النشر، المساهمة. |
| [../supabase/README.md](../supabase/README.md) | بنية قاعدة البيانات وترتيب الترحيل وطرق التطبيق. |
| [../tests/README.md](../tests/README.md) | دليل الاختبارات واختبارات PostgreSQL الحيّة وk6. |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | سير العمل، اصطلاحات الالتزام، قواعد SQL والكود. |
| [../SECURITY.md](../SECURITY.md) | سياسة الإبلاغ عن الثغرات ونطاق الأمان. |

## تقارير تاريخية

| الملف | المحتوى |
|-------|---------|
| [reports/SECURITY_REPORT.md](reports/SECURITY_REPORT.md) | تقرير المراجعة الأمنية وإصلاحاتها. |
| [reports/AUDIT_FIXES.md](reports/AUDIT_FIXES.md) | إصلاحات التدقيق. |
| [reports/FINAL_READINESS_REPORT.md](reports/FINAL_READINESS_REPORT.md) | تقرير الجاهزية النهائي. |

> التوثيق الأساسي لقاعدة البيانات وترتيب الترحيل موجود في [../supabase/README.md](../supabase/README.md)، والأوامر الرئيسية في [../README.md](../README.md).
