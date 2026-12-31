import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_TENANT_ID, resolvePublicTenantId } from "../web/src/lib/utils/tenant.ts";
import { filterPublicCourses } from "../web/src/lib/utils/public-filter.ts";

const OTHER_TENANT = "22222222-2222-4222-8222-222222222222";
const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.join(here, rel), "utf8");

test("resolvePublicTenantId uses only trusted server config and falls back to default tenant", () => {
  assert.equal(resolvePublicTenantId(` ${OTHER_TENANT.toUpperCase()} `), OTHER_TENANT);
  assert.equal(resolvePublicTenantId(undefined), DEFAULT_TENANT_ID);
  assert.equal(resolvePublicTenantId(""), DEFAULT_TENANT_ID);
  assert.equal(resolvePublicTenantId("not-a-uuid"), DEFAULT_TENANT_ID);
  assert.equal(resolvePublicTenantId("<script>"), DEFAULT_TENANT_ID);

  // Default-argument behavior reads the server env var only.
  const previous = process.env.UFUQ_PUBLIC_TENANT_ID;
  try {
    delete process.env.UFUQ_PUBLIC_TENANT_ID;
    assert.equal(resolvePublicTenantId(), DEFAULT_TENANT_ID);
    process.env.UFUQ_PUBLIC_TENANT_ID = OTHER_TENANT;
    assert.equal(resolvePublicTenantId(), OTHER_TENANT);
  } finally {
    if (previous === undefined) delete process.env.UFUQ_PUBLIC_TENANT_ID;
    else process.env.UFUQ_PUBLIC_TENANT_ID = previous;
  }
});

function course(overrides) {
  return {
    id: overrides.id ?? "c1",
    category_id: overrides.category_id ?? 1,
    title: overrides.title ?? "Math",
    description: overrides.description ?? null,
    status: "published",
    teacher_id: "t1",
    slug: overrides.id ?? "c1",
    price: 0,
    rejection_reason: null,
    commission_rate: null,
    created_at: "2026-01-01",
    published_at: "2026-01-01",
    thumbnail_url: null,
    teacher: null,
    category: null,
    lessons_count: 0,
    total_minutes: 0,
    ...overrides,
  };
}

const categories = [
  { id: 1, name: "Math", slug: "math", icon: null, sort_order: 1 },
  { id: 2, name: "Physics", slug: "physics", icon: null, sort_order: 2 },
];

test("filterPublicCourses filters cached catalog by category and query preserving order", () => {
  const courses = [
    course({ id: "a", category_id: 1, title: "Algebra Basics", description: "Intro" }),
    course({ id: "b", category_id: 2, title: "Physics 101", description: "Motion & Forces" }),
    course({ id: "c", category_id: 1, title: "Calculus", description: null }),
  ];

  assert.deepEqual(filterPublicCourses(courses, categories).map((c) => c.id), ["a", "b", "c"]);
  assert.deepEqual(
    filterPublicCourses(courses, categories, { categorySlug: "math" }).map((c) => c.id),
    ["a", "c"],
  );
  assert.deepEqual(
    filterPublicCourses(courses, categories, { categorySlug: "unknown" }).map((c) => c.id),
    [],
  );
  assert.deepEqual(
    filterPublicCourses(courses, categories, { q: "  MOTION " }).map((c) => c.id),
    ["b"],
  );
  assert.deepEqual(
    filterPublicCourses(courses, categories, { categorySlug: "math", q: "calc" }).map((c) => c.id),
    ["c"],
  );
});

test("public cache is per-tenant, revalidates every 60s and uses stateless anon reads only", () => {
  const src = read("../web/src/lib/services/public-queries.ts");

  assert.match(src, /PUBLIC_CACHE_REVALIDATE_SECONDS = 60/);
  assert.match(src, /unstable_cache\(/);
  assert.match(src, /\[`public:\$\{name\}`, `tenant:\$\{tenantId\}`\]/);
  assert.match(src, /revalidate: PUBLIC_CACHE_REVALIDATE_SECONDS/);
  assert.match(src, /resolvePublicTenantId\(\)/);

  // Stateless anon client: no cookies/headers, no service-role bypass.
  assert.doesNotMatch(src, /supabase\/server/);
  assert.doesNotMatch(src, /supabase\/admin/);
  assert.doesNotMatch(src, /next\/headers/);
  assert.doesNotMatch(src, /cookies\(/);
  assert.match(src, /persistSession: false/);

  // Every public table read is explicitly tenant-scoped.
  assert.equal((src.match(/\.eq\("tenant_id", tenantId\)/g) ?? []).length, 4);
});

test("public pages opt into 60s revalidation and use cached tenant-scoped loaders", () => {
  const home = read("../web/src/app/page.tsx");
  const courses = read("../web/src/app/courses/page.tsx");
  const teachers = read("../web/src/app/teachers/page.tsx");

  for (const page of [home, courses, teachers]) {
    assert.match(page, /export const revalidate = 60;/);
    assert.doesNotMatch(page, /await connection\(\)/);
    assert.doesNotMatch(page, /from "next\/server"/);
  }

  assert.match(home, /getPublicCategories\(\)/);
  assert.match(home, /getPublicPublishedCourses\(\)/);
  assert.match(home, /getPublicTeachers\(\)/);
  assert.match(courses, /getPublicCategories\(\)/);
  assert.match(courses, /getPublicPublishedCourses\(\)/);
  assert.match(courses, /filterPublicCourses\(/);
  assert.match(teachers, /getPublicTeachers\(\)/);
});
