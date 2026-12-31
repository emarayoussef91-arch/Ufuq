import type { Category, CourseCardData } from "../types/index.ts";

export type SubjectGroupId = "scientific" | "languages" | "technology" | "humanities" | "other";
export type SubjectGroupFilter = SubjectGroupId | "all";

export type SubjectAccent = {
  /** Accent color used for rails, icons and hover hints */
  color: string;
  soft: string;
  ink: string;
  border: string;
  softDark: string;
  inkDark: string;
  borderDark: string;
};

export type SubjectGroupInfo = {
  id: SubjectGroupId;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  /** Icon identifier + slug understood by CategoryIcon */
  icon: string;
  iconSlug: string;
  color: string;
  soft: string;
  ink: string;
  softDark: string;
  inkDark: string;
};

export type SubjectEntry = {
  id: number;
  name: string;
  nameEn: string | null;
  slug: string;
  icon: string | null;
  group: SubjectGroupId;
  accent: SubjectAccent;
  coursesCount: number;
  lessonsCount: number;
  available: boolean;
};

type SubjectDefinition = {
  nameEn: string;
  group: SubjectGroupId;
};

/**
 * Curated subject metadata keyed by the category slug stored in the database.
 * Unknown/custom categories added later still render (under "other") without
 * needing any code change; they just have no English label.
 */
export const SUBJECT_DEFINITIONS: Record<string, SubjectDefinition> = {
  math: { nameEn: "Mathematics", group: "scientific" },
  physics: { nameEn: "Physics", group: "scientific" },
  chemistry: { nameEn: "Chemistry", group: "scientific" },
  biology: { nameEn: "Biology", group: "scientific" },
  science: { nameEn: "Science", group: "scientific" },
  arabic: { nameEn: "Arabic", group: "languages" },
  english: { nameEn: "English", group: "languages" },
  french: { nameEn: "French", group: "languages" },
  programming: { nameEn: "Programming", group: "technology" },
  history: { nameEn: "History", group: "humanities" },
  geography: { nameEn: "Geography", group: "humanities" },
  philosophy: { nameEn: "Philosophy & Logic", group: "humanities" },
};

/** Logical subject groups, in the order they should appear on the page. */
export const SUBJECT_GROUPS: SubjectGroupInfo[] = [
  {
    id: "scientific",
    titleAr: "المواد العلمية",
    titleEn: "Scientific Subjects",
    descriptionAr: "رياضيات، فيزياء، كيمياء، أحياء والعلوم",
    icon: "science",
    iconSlug: "science",
    color: "#246bfd",
    soft: "#e8f0ff",
    ink: "#1b4fd6",
    softDark: "rgba(36,107,253,0.2)",
    inkDark: "#9dc0ff",
  },
  {
    id: "languages",
    titleAr: "اللغات",
    titleEn: "Languages",
    descriptionAr: "عربي، إنجليزي وفرنسي",
    icon: "language",
    iconSlug: "language",
    color: "#c95d92",
    soft: "#fbeaf3",
    ink: "#9c3469",
    softDark: "rgba(201,93,146,0.2)",
    inkDark: "#f2a7cd",
  },
  {
    id: "technology",
    titleAr: "التكنولوجيا",
    titleEn: "Technology",
    descriptionAr: "البرمجة وعلوم الحاسب",
    icon: "code",
    iconSlug: "programming",
    color: "#17a99a",
    soft: "#e6f7f5",
    ink: "#0c7166",
    softDark: "rgba(23,169,154,0.2)",
    inkDark: "#6ee7dc",
  },
  {
    id: "humanities",
    titleAr: "العلوم الإنسانية",
    titleEn: "Humanities",
    descriptionAr: "تاريخ، جغرافيا، فلسفة ومنطق",
    icon: "landmark",
    iconSlug: "history",
    color: "#c9942c",
    soft: "#fbf3df",
    ink: "#866013",
    softDark: "rgba(201,148,44,0.2)",
    inkDark: "#f6c667",
  },
  {
    id: "other",
    titleAr: "مواد أخرى",
    titleEn: "Other Subjects",
    descriptionAr: "مواد إضافية متاحة على المنصة",
    icon: "book",
    iconSlug: "book",
    color: "#64748b",
    soft: "#eef2f7",
    ink: "#475569",
    softDark: "rgba(100,116,139,0.26)",
    inkDark: "#cbd5e1",
  },
];

/** Distinct accent per subject, all within the Ufuq blue / teal / gold family. */
const SUBJECT_ACCENTS: Record<string, SubjectAccent> = {
  math: {
    color: "#246bfd",
    soft: "#e8f0ff",
    ink: "#1b4fd6",
    border: "rgba(36,107,253,0.45)",
    softDark: "rgba(36,107,253,0.2)",
    inkDark: "#9dc0ff",
    borderDark: "rgba(110,160,255,0.5)",
  },
  physics: {
    color: "#6d5ef5",
    soft: "#eeecff",
    ink: "#4f3fc4",
    border: "rgba(109,94,245,0.45)",
    softDark: "rgba(109,94,245,0.22)",
    inkDark: "#b9b1ff",
    borderDark: "rgba(143,131,255,0.5)",
  },
  chemistry: {
    color: "#d9822b",
    soft: "#fdf1e3",
    ink: "#9a5512",
    border: "rgba(217,130,43,0.45)",
    softDark: "rgba(217,130,43,0.2)",
    inkDark: "#f6b26b",
    borderDark: "rgba(246,178,107,0.48)",
  },
  biology: {
    color: "#17a99a",
    soft: "#e6f7f5",
    ink: "#0c7166",
    border: "rgba(23,169,154,0.45)",
    softDark: "rgba(23,169,154,0.2)",
    inkDark: "#6ee7dc",
    borderDark: "rgba(94,221,210,0.48)",
  },
  science: {
    color: "#0ea5c6",
    soft: "#e3f5fb",
    ink: "#0b6e86",
    border: "rgba(14,165,198,0.45)",
    softDark: "rgba(14,165,198,0.22)",
    inkDark: "#7adcf3",
    borderDark: "rgba(103,216,240,0.5)",
  },
  arabic: {
    color: "#c9942c",
    soft: "#fbf3df",
    ink: "#866013",
    border: "rgba(201,148,44,0.45)",
    softDark: "rgba(201,148,44,0.2)",
    inkDark: "#f6c667",
    borderDark: "rgba(246,198,103,0.48)",
  },
  english: {
    color: "#c95d92",
    soft: "#fbeaf3",
    ink: "#9c3469",
    border: "rgba(201,93,146,0.45)",
    softDark: "rgba(201,93,146,0.2)",
    inkDark: "#f2a7cd",
    borderDark: "rgba(242,167,205,0.48)",
  },
  french: {
    color: "#d1585c",
    soft: "#fceceb",
    ink: "#a23337",
    border: "rgba(209,88,92,0.45)",
    softDark: "rgba(209,88,92,0.2)",
    inkDark: "#f8a4a7",
    borderDark: "rgba(248,164,167,0.48)",
  },
  history: {
    color: "#a0714b",
    soft: "#f6efe8",
    ink: "#744a2a",
    border: "rgba(160,113,75,0.45)",
    softDark: "rgba(160,113,75,0.24)",
    inkDark: "#d9b18f",
    borderDark: "rgba(217,177,143,0.48)",
  },
  geography: {
    color: "#2f8f5b",
    soft: "#e7f5ec",
    ink: "#1d6740",
    border: "rgba(47,143,91,0.45)",
    softDark: "rgba(47,143,91,0.22)",
    inkDark: "#86d9a9",
    borderDark: "rgba(134,217,169,0.48)",
  },
  philosophy: {
    color: "#8b5cc7",
    soft: "#f1eafb",
    ink: "#623a98",
    border: "rgba(139,92,199,0.45)",
    softDark: "rgba(139,92,199,0.22)",
    inkDark: "#c9a8f0",
    borderDark: "rgba(201,168,240,0.48)",
  },
  programming: {
    color: "#3b6ea5",
    soft: "#e8f1fa",
    ink: "#244f7f",
    border: "rgba(59,110,165,0.45)",
    softDark: "rgba(59,110,165,0.24)",
    inkDark: "#9cc3ea",
    borderDark: "rgba(156,195,234,0.48)",
  },
};

const FALLBACK_ACCENTS: SubjectAccent[] = [
  SUBJECT_ACCENTS.math,
  SUBJECT_ACCENTS.biology,
  SUBJECT_ACCENTS.arabic,
  SUBJECT_ACCENTS.philosophy,
];

function normalizeSlug(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

export function resolveSubjectGroup(slug: string | null | undefined): SubjectGroupId {
  return SUBJECT_DEFINITIONS[normalizeSlug(slug)]?.group ?? "other";
}

export function getSubjectAccent(slug: string | null | undefined, index = 0): SubjectAccent {
  const key = normalizeSlug(slug);
  if (SUBJECT_ACCENTS[key]) return SUBJECT_ACCENTS[key];
  const safeIndex = Math.abs(Math.trunc(index)) % FALLBACK_ACCENTS.length;
  return FALLBACK_ACCENTS[safeIndex];
}

export function isSubjectGroupFilter(
  value: string | null | undefined,
): value is SubjectGroupFilter {
  if (!value) return false;
  if (value === "all") return true;
  return SUBJECT_GROUPS.some((group) => group.id === value);
}

/**
 * Builds subject cards from the real categories + published courses data.
 * Course and lesson counts are derived only from published courses, never hardcoded.
 */
export function buildSubjectEntries(
  categories: Category[],
  courses: CourseCardData[],
): SubjectEntry[] {
  const stats = new Map<number, { courses: number; lessons: number }>();

  for (const course of courses) {
    if (course.category_id == null) continue;
    const current = stats.get(course.category_id) ?? { courses: 0, lessons: 0 };
    current.courses += 1;
    current.lessons += Math.max(0, Math.floor(Number(course.lessons_count) || 0));
    stats.set(course.category_id, current);
  }

  const sorted = [...categories].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id,
  );

  return sorted.map((category, index) => {
    const slug = normalizeSlug(category.slug);
    const definition = SUBJECT_DEFINITIONS[slug];
    const stat = stats.get(category.id) ?? { courses: 0, lessons: 0 };
    return {
      id: category.id,
      name: category.name,
      slug,
      icon: category.icon,
      nameEn: definition?.nameEn ?? null,
      group: definition?.group ?? "other",
      accent: getSubjectAccent(slug, index),
      coursesCount: stat.courses,
      lessonsCount: stat.lessons,
      available: stat.courses > 0,
    };
  });
}

/** Arabic-aware, case-insensitive normalization for subject search. */
export function normalizeSubjectSearch(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ");
}

export function subjectMatchesQuery(
  subject: Pick<SubjectEntry, "name" | "nameEn" | "slug">,
  query: string,
): boolean {
  const normalized = normalizeSubjectSearch(query);
  if (!normalized) return true;
  const withoutAl =
    normalized.startsWith("ال") && normalized.length > 3 ? normalized.slice(2) : normalized;
  const haystacks = [subject.name, subject.nameEn ?? "", subject.slug].map(normalizeSubjectSearch);
  return haystacks.some(
    (haystack) =>
      haystack.includes(normalized) || (withoutAl !== normalized && haystack.includes(withoutAl)),
  );
}

export function filterSubjects(
  subjects: SubjectEntry[],
  options: { q?: string; group?: SubjectGroupFilter } = {},
): SubjectEntry[] {
  const group = options.group && options.group !== "all" ? options.group : "all";
  const query = options.q ?? "";
  return subjects.filter(
    (subject) =>
      (group === "all" || subject.group === group) && subjectMatchesQuery(subject, query),
  );
}

export type SubjectGroupSection = {
  group: SubjectGroupInfo;
  subjects: SubjectEntry[];
};

/** Groups filtered subjects in the canonical order, skipping empty groups. */
export function groupSubjects(subjects: SubjectEntry[]): SubjectGroupSection[] {
  return SUBJECT_GROUPS.map((group) => ({
    group,
    subjects: subjects.filter((subject) => subject.group === group.id),
  })).filter((section) => section.subjects.length > 0);
}

export function getSubjectGroupOptions(
  subjects: SubjectEntry[],
): Array<SubjectGroupInfo & { count: number }> {
  const counts = new Map<SubjectGroupId, number>();
  for (const subject of subjects) {
    counts.set(subject.group, (counts.get(subject.group) ?? 0) + 1);
  }
  return SUBJECT_GROUPS.filter((group) => (counts.get(group.id) ?? 0) > 0).map((group) => ({
    ...group,
    count: counts.get(group.id) ?? 0,
  }));
}
