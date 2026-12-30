-- ============================================================
--  أُفُق · Ufuq — فحص استغلال ثغرة Paymob (بيانات قاعدة البيانات فقط)
--  READ-ONLY بالكامل: SELECT فقط داخل معاملة READ ONLY. مفيش أي تعديل
--  على الجداول أو الإعدادات، والـ ROLLBACK في الآخر احتياطي.
--
--  الاستخدام:
--    psql "$PROD_DB_URL" -v ON_ERROR_STOP=1 -f 01_paymob_db_only_checks.sql
--    أو الصق المحتوى في Supabase SQL Editor (يُنفَّذ بصلاحية postgres).
--
--  مهم:
--  - ده يكشف الآثار المتاحة داخل قاعدة البيانات فقط: مراجع مكررة/مفقودة/
--    غير صالحة، تأكيد تلقائي لطلبات بأكثر من سعر، طلبات مدفوعة بدون enrollment.
--  - الحكم النهائي على «هل المبلغ المدفوع فعلاً في Paymob يطابق الطلب؟»
--    يحتاج كشف معاملات Paymob الحقيقي — استخدم الملف 02.
--  - افتراض: confirm_online_order (التأكيد التلقائي) لا يضبط reviewed_by،
--    بينما admin_review_order (تأكيد الإدارة اليدوي) يضبط reviewed_by.
--    فـ (status='paid' and reviewed_by is null) = تأكيد تلقائي عبر Paymob
--    (إلا لو حد عدّل جدول orders يدويًا خارج التطبيق).
-- ============================================================

begin transaction read only;

-- ------------------------------------------------------------
-- 0) نظرة عامة + حالة الباتش الأمني على قاعدة البيانات الحالية
-- ------------------------------------------------------------
select
  count(*)                                                                        as total_paymob_orders,
  count(*) filter (where status = 'paid')                                         as paid_paymob_orders,
  count(*) filter (where status = 'pending')                                      as pending_paymob_orders,
  count(*) filter (where status = 'rejected')                                     as rejected_paymob_orders,
  count(*) filter (where status = 'refunded')                                     as refunded_paymob_orders,
  count(*) filter (where status = 'paid' and reviewed_by is null)                 as auto_confirmed_paid,
  count(*) filter (where status = 'paid' and reviewed_by is not null)             as admin_confirmed_paid,
  count(*) filter (where status in ('paid','refunded') and payment_reference is null)             as paid_refunded_null_reference,
  count(*) filter (where status in ('paid','refunded') and payment_reference is not null
                     and payment_reference !~ '^paymob:[0-9A-Za-z_-]{1,64}$')     as paid_refunded_malformed_reference,
  min(created_at)                                                                 as earliest_paymob_order_created_at,
  max(created_at)                                                                 as latest_paymob_order_created_at,
  to_regprocedure('public.confirm_online_order(text,text,integer)') is not null  as amount_checking_confirm_function_present,
  to_regprocedure('public.confirm_online_order(text,text)') is not null          as legacy_two_arg_confirm_function_present,
  to_regclass('public.orders_paymob_reference_uidx') is not null                 as unique_paymob_reference_index_present
from public.orders
where payment_method = 'paymob';

-- ------------------------------------------------------------
-- 1) المراجع المكررة: أكثر من طلب Paymob بنفس payment_reference
--    الثغرة القديمة كانت تسمح للطالب بربط مرجعه بمرجع عملية دفع تانية،
--    فغالبًا يظهر نفس reference على طلب رخيص وطلب أغلى (أو طالبين).
-- ------------------------------------------------------------
with paymob_orders as (
  select
    o.id, o.tenant_id, o.student_id, o.course_id, o.amount, o.status,
    o.payment_reference, o.created_at, o.reviewed_at, o.reviewed_by,
    substring(o.payment_reference from '^paymob:(.*)$') as paymob_order_id
  from public.orders o
  where o.payment_method = 'paymob'
    and o.payment_reference is not null
),
ref_stats as (
  select
    payment_reference,
    count(*)                                                             as orders_sharing_ref,
    count(*) filter (where status = 'paid')                              as paid_orders_sharing_ref,
    count(*) filter (where status = 'paid' and reviewed_by is null)      as auto_confirmed_paid_sharing_ref,
    count(distinct student_id)                                           as students_sharing_ref,
    count(distinct tenant_id)                                            as tenants_sharing_ref,
    min(amount)                                                          as min_amount_sharing_ref,
    max(amount)                                                          as max_amount_sharing_ref,
    array_agg(id order by created_at)                                    as order_ids_sharing_ref
  from paymob_orders
  group by payment_reference
),
ordered as (
  select
    p.*,
    rs.orders_sharing_ref,
    rs.paid_orders_sharing_ref,
    rs.auto_confirmed_paid_sharing_ref,
    rs.students_sharing_ref,
    rs.tenants_sharing_ref,
    rs.min_amount_sharing_ref,
    rs.max_amount_sharing_ref,
    rs.order_ids_sharing_ref
  from paymob_orders p
  join ref_stats rs using (payment_reference)
  where rs.orders_sharing_ref > 1
)
select
  payment_reference,
  paymob_order_id,
  orders_sharing_ref,
  paid_orders_sharing_ref,
  auto_confirmed_paid_sharing_ref,
  students_sharing_ref,
  tenants_sharing_ref,
  min_amount_sharing_ref,
  max_amount_sharing_ref,
  (max_amount_sharing_ref - min_amount_sharing_ref) as amount_spread,
  case
    when tenants_sharing_ref > 1 then 'HIGH: reference shared across tenants'
    when students_sharing_ref > 1 then 'HIGH: reference shared across different students'
    when paid_orders_sharing_ref > 1 and max_amount_sharing_ref > min_amount_sharing_ref
      then 'HIGH: one payment reference confirmed orders with different prices'
    else 'REVIEW: reference shared by more than one order'
  end as severity_hint,
  order_ids_sharing_ref,
  jsonb_agg(
    jsonb_build_object(
      'order_id', id,
      'tenant_id', tenant_id,
      'student_id', student_id,
      'course_id', course_id,
      'amount', amount,
      'status', status,
      'created_at', created_at,
      'reviewed_at', reviewed_at,
      'reviewed_by', reviewed_by,
      'auto_confirmed', reviewed_by is null and status = 'paid'
    ) order by created_at
  ) as orders
from ordered
group by
  payment_reference, paymob_order_id, orders_sharing_ref, paid_orders_sharing_ref,
  auto_confirmed_paid_sharing_ref, students_sharing_ref, tenants_sharing_ref,
  min_amount_sharing_ref, max_amount_sharing_ref, order_ids_sharing_ref
order by
  tenants_sharing_ref desc,
  students_sharing_ref desc,
  amount_spread desc,
  orders_sharing_ref desc;

-- ------------------------------------------------------------
-- 2) الطلبات المدفوعة/المستردة (Paymob) اللي عليها مؤشرات شبهة
--    من بيانات قاعدة البيانات وحدها.
--    ملاحظة: auto_confirmed لوحدها مش دليل — دي صفة طبيعية لكل الدفع
--    الإلكتروني. المؤشرات الحقيقية هي المكرر/المفقود/فرق السعر/عدم الـ enrollment.
-- ------------------------------------------------------------
with paymob_orders as (
  select
    o.id, o.tenant_id, o.student_id, o.course_id, o.amount, o.status,
    o.payment_reference, o.created_at, o.reviewed_at, o.reviewed_by, o.notes,
    substring(o.payment_reference from '^paymob:(.*)$') as paymob_order_id
  from public.orders o
  where o.payment_method = 'paymob'
),
ref_stats as (
  select
    payment_reference,
    count(*)                                                        as orders_sharing_ref,
    count(*) filter (where status = 'paid')                         as paid_sharing_ref,
    count(*) filter (where status = 'paid' and reviewed_by is null) as auto_confirmed_paid_sharing_ref,
    count(distinct student_id)                                      as students_sharing_ref,
    count(distinct tenant_id)                                       as tenants_sharing_ref,
    min(amount)                                                     as min_amount_sharing_ref,
    max(amount)                                                     as max_amount_sharing_ref,
    array_agg(id order by created_at)                               as order_ids_sharing_ref
  from paymob_orders
  where payment_reference is not null
  group by payment_reference
),
flagged_input as (
  select
    p.*,
    rs.orders_sharing_ref,
    rs.paid_sharing_ref,
    rs.auto_confirmed_paid_sharing_ref,
    rs.students_sharing_ref,
    rs.tenants_sharing_ref,
    rs.min_amount_sharing_ref,
    rs.max_amount_sharing_ref,
    rs.order_ids_sharing_ref,
    exists (
      select 1 from public.enrollments e
      where e.student_id = p.student_id
        and e.course_id = p.course_id
        and e.tenant_id = p.tenant_id
    ) as has_enrollment
  from paymob_orders p
  left join ref_stats rs on rs.payment_reference = p.payment_reference
  where p.status in ('paid', 'refunded')
),
flagged as (
  select
    p.*,
    array_remove(array[
      case when p.amount <= 0 then 'non_positive_amount' end,
      case when p.payment_reference is null then 'paid_or_refunded_with_null_reference' end,
      case when p.payment_reference is not null
             and p.payment_reference !~ '^paymob:[0-9A-Za-z_-]{1,64}$' then 'malformed_reference' end,
      case when p.orders_sharing_ref > 1 then 'reused_reference' end,
      case when p.students_sharing_ref > 1 then 'reused_reference_across_students' end,
      case when p.tenants_sharing_ref > 1 then 'reused_reference_across_tenants' end,
      case when p.orders_sharing_ref > 1 and p.amount > p.min_amount_sharing_ref
             then 'confirmed_above_reference_min_amount' end,
      case when p.status = 'paid' and not p.has_enrollment then 'paid_without_enrollment' end
    ], null) as flags
  from flagged_input p
)
select
  id as order_id,
  tenant_id,
  student_id,
  course_id,
  amount,
  status,
  payment_reference,
  paymob_order_id,
  created_at,
  reviewed_at,
  reviewed_by,
  (reviewed_by is null) as auto_confirmed,
  notes,
  has_enrollment,
  orders_sharing_ref,
  paid_sharing_ref,
  auto_confirmed_paid_sharing_ref,
  students_sharing_ref,
  tenants_sharing_ref,
  min_amount_sharing_ref,
  max_amount_sharing_ref,
  order_ids_sharing_ref,
  flags
from flagged
where cardinality(flags) > 0
order by
  case
    when flags && array['reused_reference_across_tenants','reused_reference_across_students','confirmed_above_reference_min_amount'] then 1
    when flags && array['reused_reference'] then 2
    when flags && array['paid_or_refunded_with_null_reference','malformed_reference'] then 3
    else 4
  end,
  amount desc,
  created_at;

-- 2.2) ملخص المؤشرات (عدد الطلبات لكل مؤشر)
with paymob_orders as (
  select
    o.id, o.tenant_id, o.student_id, o.course_id, o.amount, o.status,
    o.payment_reference, o.created_at, o.reviewed_by,
    substring(o.payment_reference from '^paymob:(.*)$') as paymob_order_id
  from public.orders o
  where o.payment_method = 'paymob'
),
ref_stats as (
  select
    payment_reference,
    count(*)              as orders_sharing_ref,
    count(distinct student_id) as students_sharing_ref,
    count(distinct tenant_id)  as tenants_sharing_ref,
    min(amount)           as min_amount_sharing_ref
  from paymob_orders
  where payment_reference is not null
  group by payment_reference
),
flagged as (
  select
    array_remove(array[
      case when p.amount <= 0 then 'non_positive_amount' end,
      case when p.payment_reference is null then 'paid_or_refunded_with_null_reference' end,
      case when p.payment_reference is not null
             and p.payment_reference !~ '^paymob:[0-9A-Za-z_-]{1,64}$' then 'malformed_reference' end,
      case when rs.orders_sharing_ref > 1 then 'reused_reference' end,
      case when rs.students_sharing_ref > 1 then 'reused_reference_across_students' end,
      case when rs.tenants_sharing_ref > 1 then 'reused_reference_across_tenants' end,
      case when rs.orders_sharing_ref > 1 and p.amount > rs.min_amount_sharing_ref
             then 'confirmed_above_reference_min_amount' end,
      case when p.status = 'paid' and not exists (
        select 1 from public.enrollments e
        where e.student_id = p.student_id
          and e.course_id = p.course_id
          and e.tenant_id = p.tenant_id
      ) then 'paid_without_enrollment' end
    ], null) as flags
  from paymob_orders p
  left join ref_stats rs on rs.payment_reference = p.payment_reference
  where p.status in ('paid', 'refunded')
)
select flag, count(*) as orders_count
from flagged, unnest(flags) as flag
group by flag
order by orders_count desc, flag;

-- ------------------------------------------------------------
-- 3) قائمة الطلبات المؤكدة تلقائيًا عبر Paymob (للمطابقة مع كشف Paymob)
--    مفيدة قبل/مع تشغيل الملف 02. أي طلب هنا لازم يكون له معاملة
--    Paymob ناجحة بنفس المبلغ بالقرش وبعملة EGP.
-- ------------------------------------------------------------
select
  o.id as order_id,
  o.tenant_id,
  o.student_id,
  o.course_id,
  o.amount,
  round(o.amount * 100)::bigint as expected_amount_cents,
  o.status,
  o.payment_reference,
  substring(o.payment_reference from '^paymob:(.*)$') as paymob_order_id,
  o.created_at,
  o.reviewed_at,
  o.notes
from public.orders o
where o.payment_method = 'paymob'
  and o.status in ('paid', 'refunded')
  and o.reviewed_by is null
order by o.created_at desc;

rollback;
