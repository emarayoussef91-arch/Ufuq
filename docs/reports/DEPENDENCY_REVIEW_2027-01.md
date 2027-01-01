# مراجعة الاعتماديات والثغرات — يناير 2027

> النطاق: `web/package.json` + `web/package-lock.json` (Next.js 16 + React 19 + Supabase + Paymob).
> الفرع: `multitenant` — بدون أي تغيير على `main` أو الإنتاج.

## 1) فحص الثغرات (`npm audit`)

| الخطورة | العدد |
|---------|------|
| critical | 0 |
| high | 0 |
| moderate | 0 |
| low | 0 |
| info | 0 |
| **الإجمالي** | **0** |

- عدد الحزم المفحوصة: 514 (prod: 89، dev: 376، optional: 100).
- لا توجد ثغرات معروفة مسجّلة في npm advisories وقت المراجعة.
- **تنبيه:** تنبيهات Dependabot / Dependabot security updates على GitHub لم يتم قراءتها في هذه المراجعة لعدم توفر مصادقة GitHub محليًا (لا `gh` ولا `GH_TOKEN`). قراءتها تحتاج موافقة المستخدم ومصادقة، وهي خطوة منفصلة قبل اعتماد الإعدادات على GitHub.

## 2) الحزم المتأخرة عن الأحدث (`npm outdated`)

| الحزمة | الحالي | المطلوب (range) | الأحدث | نوع القفزة | القرار |
|--------|--------|-----------------|--------|------------|--------|
| `tailwindcss` | 4.3.3 | 4.3.5 | 4.3.5 | patch | ✅ تم التحديث إلى `4.3.5` (مثبّت exact زي الأصل) |
| `@tailwindcss/turbopack` | 4.3.3 | 4.3.5 | 4.3.5 | patch | ✅ تم التحديث إلى `4.3.5` (مثبّت exact) |
| `unpdf` | 3.1.0 | 3.1.1 | 3.1.1 | patch | ✅ تم التحديث إلى `^3.1.1` |
| `@types/node` | 20.19.43 | 20.19.43 | 26.6.12 | major | ⏸️ لم يُرقَّ — يُفضّل تثبيت `@types/node@^22` لتطابق Node 22 المستخدم في CI/Docker بدل القفز لـ 26 |
| `typescript` | 5.9.3 | 5.9.3 | 7.1.2 | major | ⏸️ لم يُرقَّ — TypeScript 7 (المحوّل الجديد) يحتاج PR مستقل + التحقق من توافق `eslint-config-next` و`tsc --noEmit` |

- بعد التحديثات: `npm outdated` لا يُرجع أي حزم (فارغ)، و`npm audit` = 0 ثغرات.
- `@playwright/test` أُضيف كـ devDependency (`^1.66.1`) لاختبارات E2E.

## 3) الترقيات المؤجلة (تحتاج تقرير/PR مستقل)

1. **TypeScript 5.9.3 → 7.1.2 (major):** ترقية كبيرة (المحوّل الأصلي الجديد). تحتاج فرعًا مستقلًا، تشغيل `typecheck` + `lint` + `build` + `e2e`، ومراجعة توافق `eslint-config-next@16.5.3`. **غير موصى بها حاليًا.**
2. **@types/node 20 → 26 (major):** الأنسب تثبيت `@types/node@^22` (يطابق Node 22 في CI وDockerfile) بدل 26. تغيير آمن نسبيًا لكنه خارج نطاق هذه المرحلة.
3. **`xlsx` من CDN خارجي:** مثبّت على `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` (لا يُفحص عبر npm audit). يُنصح بمراجعة ثابتة الإصدار عند ترقية قادمة.

## 4) سياسة Dependabot المقترحة

- تفعيل Dependabot alerts + security updates على GitHub (يحتاج صلاحيات وموافقة).
- `dependabot.yml` مقترح: تحديثات أسبوعية لـ `npm` في `/web` و`github-actions` في `/` مع `open-pull-requests-limit: 5` وتجميع patch/minor.
- تجاهل major تلقائيًا للـ: `typescript`، `@types/node`، `next`، `react`، `react-dom`، `eslint` لحين PR مخصص مع اختبارات كاملة.
