-- ============================================================
--  أُفُق · Ufuq — Storage Buckets + Policies
--  شغّل الملف ده بعد schema.sql من: Supabase Dashboard > SQL Editor
-- ============================================================

-- 1) Buckets
insert into storage.buckets (id, name, public) values
  ('receipts',     'receipts',     false),   -- صور إيصالات الدفع (خاصة)
  ('thumbnails',   'thumbnails',   true),    -- صور غلاف الكورسات (عامة)
  ('course-files', 'course-files', false)    -- ملفات الكورسات (PDF / فيديوهات قصيرة) (خاصة)
on conflict (id) do nothing;

-- ============================================================
-- 2) receipts  —  المسار: <student_id>/<file>
-- ============================================================
create policy "receipts_insert_own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "receipts_select_own_or_admin"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'receipts'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

create policy "receipts_delete_admin"
  on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and public.is_admin());

-- ============================================================
-- 3) thumbnails  —  المسار: <teacher_id>/<file>
--    القراءة عامة، والرفع للمدرس صاحب المجلد أو الأدمن
-- ============================================================
create policy "thumbnails_public_read"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'thumbnails');

create policy "thumbnails_insert_own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'thumbnails'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

create policy "thumbnails_update_own"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'thumbnails'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

create policy "thumbnails_delete_own"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'thumbnails'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

-- ============================================================
-- 4) course-files  —  المسار: <course_id>/<file>
--    المدرس صاحب الكورس والأدمن: رفع/تعديل/حذف
--    الطالب المشترك في الكورس: قراءة فقط
-- ============================================================
create policy "course_files_select"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'course-files'
    and (
      public.is_admin()
      or public.owns_course(((storage.foldername(name))[1])::uuid)
      or public.is_enrolled(((storage.foldername(name))[1])::uuid)
    )
  );

create policy "course_files_insert"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'course-files'
    and (
      public.is_admin()
      or public.owns_course(((storage.foldername(name))[1])::uuid)
    )
  );

create policy "course_files_update"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'course-files'
    and (
      public.is_admin()
      or public.owns_course(((storage.foldername(name))[1])::uuid)
    )
  );

create policy "course_files_delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'course-files'
    and (
      public.is_admin()
      or public.owns_course(((storage.foldername(name))[1])::uuid)
    )
  );
