-- ============================================================
--  تفعيل حساب المدرس التجريبي (شغّله في Supabase SQL Editor)
--  الإيميل: emarayoussef91+teacher@gmail.com
-- ============================================================

-- 1) تأكيد الإيميل (لو الحساب اتعمل ومش مفعّل)
update auth.users
set email_confirmed_at = coalesce(email_confirmed_at, now())
where email = 'emarayoussef91+teacher@gmail.com';

-- 2) خلي الحساب "مدرس"
update public.profiles
set role = 'teacher'
where email = 'emarayoussef91+teacher@gmail.com';

-- 3) اعمل ملف المدرس واعتمده (موافَق عليه)
insert into public.teacher_profiles (id, is_approved)
select id, true
from public.profiles
where email = 'emarayoussef91+teacher@gmail.com'
on conflict (id) do update set is_approved = true;

-- للتأكد:
select p.email, p.role, tp.is_approved
from public.profiles p
left join public.teacher_profiles tp on tp.id = p.id
where p.email = 'emarayoussef91+teacher@gmail.com';
