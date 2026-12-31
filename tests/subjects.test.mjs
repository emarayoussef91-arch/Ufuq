import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildSubjectEntries,
  filterSubjects,
  getSubjectAccent,
  getSubjectGroupOptions,
  groupSubjects,
  isSubjectGroupFilter,
  normalizeSubjectSearch,
  resolveSubjectGroup,
  subjectMatchesQuery,
} from "../web/src/lib/utils/subjects.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.join(here, rel), "utf8");
const readRepo = (rel) => fs.readFileSync(path.join(here, "..", rel), "utf8");

function category(overrides) {
  return {
    id: overrides.id ?? 1,
    name: overrides.name ?? "Math",
    slug: overrides.slug ?? "math",
    icon: overrides.icon ?? "calculator",
    sort_order: overrides.sort_order ?? 1,
  };
}

function course(overrides) {
  return {
    id: overrides.id ?? "c1",
    teacher_id: "t1",
    category_id: overrides.category_id ?? 1,
    title: overrides.title ?? "Course",
    slug: overrides.slug ?? "course",
    description: null,
    thumbnail_url: null,
    price: 0,
    status: "published",
    rejection_reason: null,
    commission_rate: null,
    created_at: "2026-01-01",
    published_at: "2026-01-01",
    teacher: null,
    category: null,
    lessons_count: overrides.lessons_count ?? 0,
    total_minutes: 0,
  };
}

const categories = [
  category({ id: 1, name: "رياضيات", slug: "math", sort_order: 1 }),
  category({ id: 2, name: "فيزياء", slug: "physics", icon: "atom", sort_order: 2 }),
  category({ id: 3, name: "كيمياء", slug: "chemistry", icon: "flask", sort_order: 3 }),
  category({ id: 4, name: "أحياء", slug: "biology", icon: "dna", sort_order: 4 }),
  category({ id: 12, name: "العلوم", slug: "science", icon: "microscope", sort_order: 5 }),
  category({ id: 5, name: "لغة عربية", slug: "arabic", icon: "book", sort_order: 6 }),
  category({ id: 6, name: "لغة إنجليزية", slug: "english", icon: "language", sort_order: 7 }),
  category({ id: 7, name: "لغة فرنسية", slug: "french", icon: "language", sort_order: 8 }),
  category({ id: 8, name: "برمجة", slug: "programming", icon: "code", sort_order: 12 }),
  category({ id: 9, name: "تاريخ", slug: "history", icon: "landmark", sort_order: 9 }),
  category({ id: 10, name: "جغرافيا", slug: "geography", icon: "globe", sort_order: 10 }),
  category({ id: 11, name: "فلسفة ومنطق", slug: "philosophy", icon: "brain", sort_order: 11 }),
  category({ id: 99, name: "مادة مستحدثة", slug: "custom-new", icon: null, sort_order: 99 }),
];

const courses = [
  course({ id: "a", category_id: 1, lessons_count: 4 }),
  course({ id: "b", category_id: 1, lessons_count: 6 }),
  course({ id: "c", category_id: 12, lessons_count: 3 }),
  course({ id: "d", category_id: 99, lessons_count: 2 }),
];

test("Science is classified with the scientific group and gives real counts", () => {
  assert.equal(resolveSubjectGroup("science"), "scientific");
  assert.equal(resolveSubjectGroup("SCIENCE"), "scientific");
  assert.equal(resolveSubjectGroup("unknown"), "other");
  assert.equal(isSubjectGroupFilter("scientific"), true);
  assert.equal(isSubjectGroupFilter("all"), true);
  assert.equal(isSubjectGroupFilter("bogus"), false);
  assert.notEqual(getSubjectAccent("science").color, getSubjectAccent("math").color);
  assert.ok(getSubjectAccent("science").color);

  const entries = buildSubjectEntries(categories, courses);
  assert.equal(entries.length, categories.length);
  assert.equal(entries[0].slug, "math");

  const science = entries.find((entry) => entry.slug === "science");
  assert.ok(science);
  assert.equal(science.nameEn, "Science");
  assert.equal(science.group, "scientific");
  assert.equal(science.coursesCount, 1);
  assert.equal(science.lessonsCount, 3);
  assert.equal(science.available, true);

  const math = entries.find((entry) => entry.slug === "math");
  assert.equal(math.coursesCount, 2);
  assert.equal(math.lessonsCount, 10);

  const biology = entries.find((entry) => entry.slug === "biology");
  assert.equal(biology.coursesCount, 0);
  assert.equal(biology.lessonsCount, 0);
  assert.equal(biology.available, false);

  // Custom/unknown categories are preserved and surfaced under "other".
  const custom = entries.find((entry) => entry.slug === "custom-new");
  assert.equal(custom.group, "other");
  assert.equal(custom.nameEn, null);
  assert.equal(custom.coursesCount, 1);
});

test("subject search matches Arabic and English names and ignores diacritics/alef variants", () => {
  const entries = buildSubjectEntries(categories, courses);

  assert.equal(normalizeSubjectSearch("  العُلُوم "), "العلوم");

  assert.deepEqual(filterSubjects(entries, { q: "علوم" }).map((s) => s.slug), ["science"]);
  assert.deepEqual(filterSubjects(entries, { q: "العلوم" }).map((s) => s.slug), ["science"]);
  assert.deepEqual(filterSubjects(entries, { q: "SCI" }).map((s) => s.slug), ["science"]);
  assert.deepEqual(filterSubjects(entries, { q: "mathematics" }).map((s) => s.slug), ["math"]);
  assert.deepEqual(filterSubjects(entries, { q: "english" }).map((s) => s.slug), ["english"]);
  assert.deepEqual(filterSubjects(entries, { q: "فيزياء" }).map((s) => s.slug), ["physics"]);
  assert.deepEqual(filterSubjects(entries, { q: "رياضه" }).map((s) => s.slug), []);
  assert.deepEqual(filterSubjects(entries, { q: "رياضيات" }).map((s) => s.slug), ["math"]);

  assert.equal(subjectMatchesQuery(entries[0], "  "), true);
  assert.equal(subjectMatchesQuery(entries[0], "zzz"), false);
});

test("group filters, grouping order and group options cover every category", () => {
  const entries = buildSubjectEntries(categories, courses);

  assert.deepEqual(
    filterSubjects(entries, { group: "scientific" }).map((s) => s.slug),
    ["math", "physics", "chemistry", "biology", "science"],
  );
  assert.deepEqual(
    filterSubjects(entries, { group: "languages" }).map((s) => s.slug),
    ["arabic", "english", "french"],
  );
  assert.deepEqual(
    filterSubjects(entries, { group: "technology" }).map((s) => s.slug),
    ["programming"],
  );
  assert.deepEqual(
    filterSubjects(entries, { group: "humanities" }).map((s) => s.slug),
    ["history", "geography", "philosophy"],
  );
  assert.deepEqual(
    filterSubjects(entries, { group: "other" }).map((s) => s.slug),
    ["custom-new"],
  );
  assert.deepEqual(
    filterSubjects(entries, { group: "all", q: "لغ" }).map((s) => s.slug),
    ["arabic", "english", "french"],
  );

  const sections = groupSubjects(entries);
  assert.deepEqual(
    sections.map((section) => section.group.id),
    ["scientific", "languages", "technology", "humanities", "other"],
  );
  assert.equal(sections.reduce((sum, section) => sum + section.subjects.length, 0), entries.length);

  const options = getSubjectGroupOptions(entries);
  assert.deepEqual(
    options.map((option) => [option.id, option.count]),
    [
      ["scientific", 5],
      ["languages", 3],
      ["technology", 1],
      ["humanities", 3],
      ["other", 1],
    ],
  );
});

test("Science integration ships in schema, idempotent SQL patch and UI icon", () => {
  const schema = readRepo("supabase/schema.sql");
  assert.match(schema, /\('العلوم',\s*'science',\s*'microscope',\s*5\)/);

  const patch = readRepo("supabase/migrations/patch_add_science_category.sql");
  assert.match(patch, /if not exists/i);
  assert.match(patch, /where lower\(slug\) = 'science' or name = 'العلوم'/);
  assert.match(patch, /insert into public\.categories \(name, slug, icon, sort_order\)/);
  assert.match(patch, /values \('العلوم', 'science', 'microscope', 5\)/);
  assert.doesNotMatch(patch, /delete\s+from/i);

  const staging = readRepo("scripts/staging-migrate.ps1");
  assert.ok(
    staging.indexOf('"migrations/patch_add_science_category.sql"') >
      staging.indexOf('"migrations/patch_paymob_refund_void.sql"'),
    "Science patch should be applied after the existing migration patches",
  );

  const icon = read("../web/src/components/shared/CategoryIcon.tsx");
  assert.match(icon, /science:\s*"microscope"/);
  assert.match(icon, /case "microscope":/);

  const page = read("../web/src/app/subjects/page.tsx");
  assert.match(page, /export const revalidate = 60;/);
  assert.match(page, /getPublicCategories\(\)/);
  assert.match(page, /getPublicPublishedCourses\(\)/);
  assert.match(page, /اكتشف/);
  assert.match(page, /عالم المعرفة/);
});
