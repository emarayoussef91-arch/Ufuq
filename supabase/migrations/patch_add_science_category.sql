-- ============================================================
--  أُفُق · Ufuq — Add Science (العلوم) subject/category
--  Non-destructive & idempotent. Preserves every existing category,
--  course and their relationships; only makes room in sort_order.
--  Run after patch_multitenant.sql (categories.tenant_id must exist).
-- ============================================================

do $$
begin
  if not exists (
    select 1
    from public.categories
    where lower(slug) = 'science' or name = 'العلوم'
  ) then
    -- Place Science right after Biology (sort_order 4) so it sits with the
    -- scientific subjects and appears before Languages.
    update public.categories
       set sort_order = sort_order + 1
     where sort_order >= 5;

    insert into public.categories (name, slug, icon, sort_order)
    values ('العلوم', 'science', 'microscope', 5);
  end if;
end $$;
