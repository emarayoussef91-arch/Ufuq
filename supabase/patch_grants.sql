-- ============================================================
--  أُفُق · Ufuq — Patch: Grants for anon / authenticated
--  شغّل الملف ده مرة واحدة في SQL Editor بعد schema.sql
--  (لو شغّلت schema.sql من النسخة الجديدة، مش محتاج تشغّله)
-- ============================================================

grant usage on schema public to anon, authenticated;

-- قراءة عامة للزوار (RLS هي اللي بتحدد الصفوف المسموحة)
grant select on
  public.categories,
  public.courses,
  public.sections,
  public.lessons,
  public.teacher_profiles,
  public.profiles
to anon;

grant select on public.lesson_outline to anon;

-- المستخدمون المسجلون (RLS هي اللي بتحمي كل جدول)
grant select, insert, update, delete on
  public.profiles,
  public.teacher_profiles,
  public.categories,
  public.courses,
  public.sections,
  public.lessons,
  public.coupons,
  public.orders,
  public.enrollments,
  public.payouts
to authenticated;

grant usage, select on all sequences in schema public to authenticated;

grant select on public.lesson_outline, public.teacher_earnings to authenticated;

-- دوال مساعدة تُستخدم جوه RLS policies
grant execute on function public.current_role_name() to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_enrolled(uuid) to anon, authenticated;
grant execute on function public.owns_course(uuid) to anon, authenticated;

-- تأكيد صلاحيات RPCs
grant execute on function public.create_order(uuid, public.payment_method, text, text, text) to authenticated;
grant execute on function public.admin_review_order(uuid, public.order_status) to authenticated;
grant execute on function public.submit_course_for_review(uuid) to authenticated;
