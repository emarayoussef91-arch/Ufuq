-- ============================================================
--  إعدادات الدفع اليدوي (رقم المحفظة / إنستاباي / الحساب البنكي)
--  الأدمن بيعدّلها من /admin/settings
--  آمن لو شغّلته أكتر من مرة
-- ============================================================

create table if not exists public.site_settings (
  id                  smallint primary key default 1 check (id = 1),
  wallet_number       text,
  wallet_name         text,
  instapay_address    text,
  instapay_name       text,
  bank_name           text,
  bank_account_name   text,
  bank_account_number text,
  bank_iban           text,
  updated_at          timestamptz not null default now()
);

alter table public.site_settings enable row level security;

grant select on public.site_settings to anon, authenticated;
grant insert, update on public.site_settings to authenticated;

drop policy if exists "site_settings_read_all" on public.site_settings;
create policy "site_settings_read_all"
  on public.site_settings for select
  using (true);

drop policy if exists "site_settings_admin_write" on public.site_settings;
create policy "site_settings_admin_write"
  on public.site_settings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop trigger if exists site_settings_set_updated_at on public.site_settings;
create trigger site_settings_set_updated_at
  before update on public.site_settings
  for each row execute function public.set_updated_at();

-- صف واحد جاهز + رقم المحفظة الحالي
insert into public.site_settings (id, wallet_number)
values (1, '01027254902')
on conflict (id) do update set
  wallet_number = coalesce(nullif(public.site_settings.wallet_number, ''), excluded.wallet_number);
