-- ============================================================
--  أُفُق · Ufuq — مطابقة طلبات Paymob في قاعدة البيانات مع كشف Paymob الحقيقي
--
--  الهدف: كشف أي طلب اتأكد تلقائيًا (أو اتسجل paid) بمبلغ مختلف عن المبلغ
--  اللي اتدفع فعلاً في Paymob، أو بعملة غير EGP، أو بمعاملة مستردة/ملغاة،
--  أو بمرجع Paymob مش موجود في الكشف — وده المؤشر الأقوى على استغلال
--  ثغرة تثبيت مرجع Paymob القديمة.
--
--  READ-ONLY تجاه بيانات الإنتاج:
--  - كل الأوامر على جداول public هي SELECT فقط.
--  - الجدول/الفيوهات المؤقتة (paymob_tx_import / paymob_tx_recon /
--    paymob_recon) عايشين في pg_temp فقط وبيتمسحوا بالـ ROLLBACK.
--  - مفيش أي INSERT/UPDATE/DELETE على public.
--
--  المطلوب قبل التشغيل:
--  1) صدّر معاملات Paymob من لوحة Paymob (Transactions export) أو من الـ API.
--     مهم: لازم يكون فيه Paymob Order ID (مش Transaction ID بس)، والمبلغ
--     بالقرش (amount_cents)، والعملة، وحالة النجاح/الانتظار/الخطأ/الاسترجاع/الإلغاء.
--  2) جهّز CSV بالأعمدة دي بنفس الأسماء والترتيب (أو عدّل قائمة الأعمدة في
--     أمر \copy تحت):
--       paymob_order_id, transaction_id, amount_cents, currency,
--       success, pending, error_occured, is_refunded, is_voided, created_at
--     - paymob_order_id = رقم الـ order عند Paymob (نفس الرقم في payment_reference
--       بعد بادئة paymob:)
--     - transaction_id = رقم المعاملة عند Paymob
--     - amount_cents = integer (مثلاً 25000 = 250.00 EGP)
--     - success/pending/error_occured/is_refunded/is_voided = true/false
--     - created_at = ISO 8601 (أو سيبه فاضي لو مش متاح)
--  3) غيّر مسار الملف في أمر \copy تحت، وشغّل من psql:
--       psql "$PROD_DB_URL" -v ON_ERROR_STOP=1 -f 02_paymob_reconcile_with_export.sql
--
--  لو هتشغّل من Supabase SQL Editor (مفيش \copy):
--  اعمل الجدول المؤقت paymob_tx_import بنفس الأعمدة، دخّل فيه صفوف الكشف
--  (INSERT في جدول مؤقت فقط)، وبعدها شغّل أوامر CREATE TEMP VIEW والـ SELECT
--  من غير أوامر psql (\set / \copy) ومن غير الـ BEGIN/ROLLBACK أو مع ROLLBACK.
-- ============================================================

\set ON_ERROR_STOP on

begin;

create temp table paymob_tx_import (
  paymob_order_id text,
  transaction_id  text,
  amount_cents    bigint,
  currency        text,
  success         boolean,
  pending         boolean,
  error_occured   boolean,
  is_refunded     boolean,
  is_voided       boolean,
  created_at      timestamptz
) on commit drop;

-- عدّل مسار الـ CSV هنا حسب مكانه على جهازك.
\copy paymob_tx_import (paymob_order_id, transaction_id, amount_cents, currency, success, pending, error_occured, is_refunded, is_voided, created_at) from 'paymob_transactions.csv' with (format csv, header true)

-- ------------------------------------------------------------
-- 0) تجهيز ملخص المعاملات لكل Paymob order (في pg_temp فقط)
-- ------------------------------------------------------------
create temp view paymob_tx_recon as
with tx as (
  select
    btrim(paymob_order_id)                                as paymob_order_id,
    nullif(btrim(transaction_id), '')                     as transaction_id,
    amount_cents,
    upper(btrim(coalesce(currency, '')))                  as currency,
    coalesce(success, false)                              as success,
    coalesce(pending, false)                              as pending,
    coalesce(error_occured, false)                        as error_occured,
    coalesce(is_refunded, false)                          as is_refunded,
    coalesce(is_voided, false)                            as is_voided,
    created_at
  from paymob_tx_import
  where nullif(btrim(paymob_order_id), '') is not null
)
select
  paymob_order_id,
  count(*)                                                                                   as all_tx_count,
  count(*) filter (where success and not pending and not error_occured)                      as successful_tx_count,
  count(*) filter (where success and not pending and not error_occured
                     and not is_refunded and not is_voided)                                  as active_success_tx_count,
  sum(amount_cents) filter (where success and not pending and not error_occured
                              and not is_refunded and not is_voided)                         as active_success_total_cents,
  count(*) filter (where success and not pending and not error_occured
                     and not is_refunded and not is_voided
                     and currency is distinct from 'EGP')                                    as active_non_egp_count,
  array_agg(distinct currency) filter (where success and not pending and not error_occured
                                         and not is_refunded and not is_voided
                                         and currency <> '')                                 as active_currencies,
  array_agg(distinct transaction_id) filter (where success and not pending and not error_occured
                                               and not is_refunded and not is_voided)        as active_tx_ids,
  count(*) filter (where is_refunded)                                                        as refunded_tx_count,
  count(*) filter (where is_voided)                                                          as voided_tx_count,
  min(created_at)                                                                            as first_tx_at,
  max(created_at)                                                                            as last_tx_at
from tx
group by paymob_order_id;

-- ------------------------------------------------------------
-- 1) تجهيز مقارنة كل طلب Paymob مدفوع/مسترد في قاعدة البيانات مع كشف Paymob
-- ------------------------------------------------------------
create temp view paymob_recon as
with db_orders as (
  select
    o.id                                                                as order_id,
    o.tenant_id,
    o.student_id,
    o.course_id,
    o.amount,
    round(o.amount * 100)::bigint                                      as expected_amount_cents,
    o.status,
    o.payment_reference,
    substring(o.payment_reference from '^paymob:(.*)$')                 as paymob_order_id,
    o.created_at,
    o.reviewed_at,
    o.reviewed_by,
    (o.reviewed_by is null)                                             as auto_confirmed,
    o.notes,
    exists (
      select 1 from public.enrollments e
      where e.student_id = o.student_id
        and e.course_id = o.course_id
        and e.tenant_id = o.tenant_id
    )                                                                   as has_enrollment
  from public.orders o
  where o.payment_method = 'paymob'
    and o.status in ('paid', 'refunded')
),
ref_stats as (
  select
    o.payment_reference,
    count(*)                                         as orders_sharing_ref,
    count(distinct o.student_id)                     as students_sharing_ref,
    count(distinct o.tenant_id)                      as tenants_sharing_ref,
    min(o.amount)                                    as min_amount_sharing_ref,
    array_agg(o.id order by o.created_at)            as order_ids_sharing_ref
  from public.orders o
  where o.payment_method = 'paymob'
    and o.payment_reference is not null
  group by o.payment_reference
),
joined as (
  select
    d.*,
    rs.orders_sharing_ref,
    rs.students_sharing_ref,
    rs.tenants_sharing_ref,
    rs.min_amount_sharing_ref,
    rs.order_ids_sharing_ref,
    t.all_tx_count,
    coalesce(t.successful_tx_count, 0)                  as successful_tx_count,
    coalesce(t.active_success_tx_count, 0)              as active_success_tx_count,
    t.active_success_total_cents,
    (t.active_success_total_cents - d.expected_amount_cents) as amount_difference_cents,
    coalesce(t.active_non_egp_count, 0)                 as active_non_egp_count,
    t.active_currencies,
    t.active_tx_ids,
    coalesce(t.refunded_tx_count, 0)                    as refunded_tx_count,
    coalesce(t.voided_tx_count, 0)                      as voided_tx_count,
    t.first_tx_at,
    t.last_tx_at
  from db_orders d
  left join ref_stats rs on rs.payment_reference = d.payment_reference
  left join paymob_tx_recon t on t.paymob_order_id = d.paymob_order_id
)
select
  j.*,
  array_remove(array[
    case when j.paymob_order_id is null or j.paymob_order_id = ''
           then 'missing_or_malformed_paymob_reference' end,
    case when j.paymob_order_id is not null and j.paymob_order_id <> ''
              and j.all_tx_count is null
           then 'paid_order_not_in_paymob_export' end,
    case when j.all_tx_count is not null and j.successful_tx_count = 0
           then 'no_successful_transaction_in_export' end,
    case when j.successful_tx_count > 0 and j.active_success_tx_count = 0
           then 'paid_in_db_but_paymob_tx_refunded_or_voided' end,
    case when j.active_success_tx_count > 0 and j.active_success_total_cents is null
           then 'active_success_tx_amount_missing' end,
    case when j.active_success_tx_count > 0 and j.active_success_total_cents < j.expected_amount_cents
           then 'underpaid_vs_paymob_tx' end,
    case when j.active_success_tx_count > 0 and j.active_success_total_cents > j.expected_amount_cents
           then 'overpaid_vs_paymob_tx' end,
    case when j.active_non_egp_count > 0
           then 'wrong_currency_vs_egp' end,
    case when j.orders_sharing_ref > 1
           then 'reused_reference' end,
    case when j.students_sharing_ref > 1
           then 'reused_reference_across_students' end,
    case when j.tenants_sharing_ref > 1
           then 'reused_reference_across_tenants' end,
    case when j.orders_sharing_ref > 1 and j.amount > j.min_amount_sharing_ref
           then 'confirmed_above_reference_min_amount' end,
    case when j.status = 'paid' and not j.has_enrollment
           then 'paid_without_enrollment' end,
    case when j.status = 'refunded' and j.active_success_tx_count > 0
           then 'db_refunded_but_paymob_tx_active' end
  ], null) as flags
from joined j;

-- ------------------------------------------------------------
-- 1.0) ملخص سريع: كام طلب متطابق وكام عليه مؤشرات
-- ------------------------------------------------------------
select
  count(*)                                                                                  as db_paid_or_refunded_paymob_orders,
  count(*) filter (where cardinality(flags) = 0)                                            as reconciled_ok,
  count(*) filter (where flags && array[
    'missing_or_malformed_paymob_reference',
    'paid_order_not_in_paymob_export',
    'no_successful_transaction_in_export',
    'paid_in_db_but_paymob_tx_refunded_or_voided',
    'active_success_tx_amount_missing',
    'underpaid_vs_paymob_tx',
    'wrong_currency_vs_egp',
    'reused_reference_across_students',
    'reused_reference_across_tenants',
    'confirmed_above_reference_min_amount'
  ]::text[])                                                                                as high_risk_orders,
  count(*) filter (where cardinality(flags) > 0)                                            as orders_needing_review,
  count(*) filter (where auto_confirmed and cardinality(flags) > 0)                         as auto_confirmed_flagged,
  count(*) filter (where auto_confirmed and flags && array[
    'underpaid_vs_paymob_tx',
    'reused_reference_across_students',
    'confirmed_above_reference_min_amount',
    'paid_order_not_in_paymob_export',
    'no_successful_transaction_in_export',
    'paid_in_db_but_paymob_tx_refunded_or_voided',
    'wrong_currency_vs_egp'
  ]::text[])                                                                                as auto_confirmed_high_risk
from paymob_recon;

-- ------------------------------------------------------------
-- 1.1) تفاصيل الطلبات اللي عليها مؤشرات (الأخطر أولًا)
--      HIGH = احتمال استغلال قوي / فرق مبلغ أو مرجع مشترك أو غياب عن الكشف.
-- ------------------------------------------------------------
select
  case
    when flags && array[
      'missing_or_malformed_paymob_reference',
      'paid_order_not_in_paymob_export',
      'no_successful_transaction_in_export',
      'paid_in_db_but_paymob_tx_refunded_or_voided',
      'active_success_tx_amount_missing',
      'underpaid_vs_paymob_tx',
      'wrong_currency_vs_egp',
      'reused_reference_across_students',
      'reused_reference_across_tenants',
      'confirmed_above_reference_min_amount'
    ]::text[] then 'HIGH'
    else 'REVIEW'
  end as risk,
  order_id,
  tenant_id,
  student_id,
  course_id,
  status as db_status,
  amount as order_amount_egp,
  expected_amount_cents,
  payment_reference,
  paymob_order_id,
  auto_confirmed,
  reviewed_at,
  reviewed_by,
  has_enrollment,
  orders_sharing_ref,
  students_sharing_ref,
  tenants_sharing_ref,
  min_amount_sharing_ref,
  order_ids_sharing_ref,
  all_tx_count,
  successful_tx_count,
  active_success_tx_count,
  active_success_total_cents,
  amount_difference_cents,
  active_currencies,
  active_non_egp_count,
  active_tx_ids,
  refunded_tx_count,
  voided_tx_count,
  first_tx_at,
  last_tx_at,
  flags,
  created_at,
  notes
from paymob_recon
where cardinality(flags) > 0
order by
  case
    when flags && array[
      'underpaid_vs_paymob_tx',
      'reused_reference_across_students',
      'reused_reference_across_tenants',
      'confirmed_above_reference_min_amount'
    ]::text[] then 1
    when flags && array[
      'paid_order_not_in_paymob_export',
      'no_successful_transaction_in_export',
      'paid_in_db_but_paymob_tx_refunded_or_voided',
      'active_success_tx_amount_missing',
      'wrong_currency_vs_egp',
      'missing_or_malformed_paymob_reference'
    ]::text[] then 2
    else 3
  end,
  (auto_confirmed) desc,
  amount_difference_cents nulls last,
  order_amount_egp desc,
  created_at;

-- 1.2) ملخص عدد الطلبات لكل مؤشر
select flag, count(*) as orders_count
from paymob_recon, unnest(flags) as flag
group by flag
order by orders_count desc, flag;

-- ------------------------------------------------------------
-- 2) معاملات Paymob اللي مالهاش أي طلب مطابق في قاعدة البيانات
--    (ممكن تكون طلب اتغيّر مرجعه أو اتمسح، أو محاولات قديمة — للمراجعة)
-- ------------------------------------------------------------
select
  t.paymob_order_id,
  t.all_tx_count,
  t.successful_tx_count,
  t.active_success_tx_count,
  t.active_success_total_cents,
  t.active_currencies,
  t.active_non_egp_count,
  t.active_tx_ids,
  t.refunded_tx_count,
  t.voided_tx_count,
  t.first_tx_at,
  t.last_tx_at
from paymob_tx_recon t
where not exists (
  select 1
  from public.orders o
  where o.payment_method = 'paymob'
    and substring(o.payment_reference from '^paymob:(.*)$') = t.paymob_order_id
)
order by t.active_success_tx_count desc, t.first_tx_at desc nulls last;

-- ------------------------------------------------------------
-- 3) ملاحظة إضافية: طلب لسه pending/rejected في قاعدة البيانات لكن
--    في Paymob معاملة ناجحة نشطة (ممكن تكون مشكلة webhook مش استغلال)
-- ------------------------------------------------------------
select
  o.id as order_id,
  o.tenant_id,
  o.student_id,
  o.course_id,
  o.amount,
  round(o.amount * 100)::bigint as expected_amount_cents,
  o.status as db_status,
  o.payment_reference,
  substring(o.payment_reference from '^paymob:(.*)$') as paymob_order_id,
  o.created_at,
  t.active_success_tx_count,
  t.active_success_total_cents,
  t.active_currencies,
  t.active_tx_ids,
  t.first_tx_at,
  t.last_tx_at
from public.orders o
join paymob_tx_recon t
  on t.paymob_order_id = substring(o.payment_reference from '^paymob:(.*)$')
where o.payment_method = 'paymob'
  and o.status in ('pending', 'rejected')
  and t.active_success_tx_count > 0
order by o.created_at desc;

rollback;
