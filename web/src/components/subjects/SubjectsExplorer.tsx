"use client";

import { useDeferredValue, useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import CategoryIcon from "@/components/shared/CategoryIcon";
import { subjectAccentStyle } from "@/components/subjects/subject-accent-style";
import {
  filterSubjects,
  getSubjectGroupOptions,
  groupSubjects,
  type SubjectEntry,
  type SubjectGroupFilter,
  type SubjectGroupInfo,
} from "@/lib/utils/subjects";
import {
  formatCoursesCount,
  formatLessonsCount,
  formatNumber,
  formatSubjectsCount,
} from "@/lib/utils/format";

type SubjectsExplorerProps = {
  subjects: SubjectEntry[];
  initialQuery: string;
  initialGroup: SubjectGroupFilter;
};

function SearchIcon({ className = "h-[18px] w-[18px]" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      className={className}
    >
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  );
}

function CloseIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      className={className}
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

function BookIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
    </svg>
  );
}

function PlayIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="8.5" />
      <path d="m10 8.5 5 3.5-5 3.5v-7Z" />
    </svg>
  );
}

function ArrowIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`${className} shrink-0 rtl:-scale-x-100`}
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function SpinnerIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={`${className} animate-spin`}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function groupIconStyle(group: SubjectGroupInfo): CSSProperties {
  return {
    "--g-soft": group.soft,
    "--g-ink": group.ink,
    "--g-soft-dark": group.softDark,
    "--g-ink-dark": group.inkDark,
  } as CSSProperties;
}

function SubjectCard({ subject }: { subject: SubjectEntry }) {
  return (
    <Link
      href={`/courses?category=${encodeURIComponent(subject.slug)}`}
      style={subjectAccentStyle(subject.accent)}
      className="uf-subject-card group relative flex min-h-[178px] touch-manipulation flex-col overflow-hidden rounded-uf-xl border border-uf-border bg-uf-surface p-4 text-start shadow-uf-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-uf-brand sm:min-h-[198px] sm:p-5"
    >
      <span aria-hidden="true" className="uf-subject-rail" />
      <span aria-hidden="true" className="uf-subject-glow" />

      <div className="relative flex items-start justify-between gap-2">
        <span className="uf-subject-icon grid h-12 w-12 shrink-0 place-items-center rounded-[15px] transition-transform duration-300 ease-uf group-hover:scale-105 sm:h-14 sm:w-14">
          <CategoryIcon icon={subject.icon} slug={subject.slug} className="h-6 w-6 sm:h-7 sm:w-7" />
        </span>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-extrabold leading-none ${
            subject.available
              ? "bg-uf-success-soft text-uf-success"
              : "bg-uf-surface-muted text-uf-ink-3"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${subject.available ? "bg-uf-success" : "bg-uf-ink-3/60"}`}
          />
          {subject.available ? "متاح الآن" : "قريبًا"}
        </span>
      </div>

      <div className="relative mt-4 min-w-0 flex-1">
        <h3 className="break-words text-[15px] font-extrabold leading-snug text-uf-ink sm:text-[17px]">
          {subject.name}
        </h3>
        {subject.nameEn && (
          <p
            dir="ltr"
            className="mt-1 text-start text-[11.5px] font-semibold tracking-wide text-uf-ink-3 sm:text-xs"
          >
            {subject.nameEn}
          </p>
        )}
      </div>

      <div className="relative mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-uf-border/80 pt-3 text-[11px] font-bold text-uf-ink-2 sm:text-xs">
        {subject.coursesCount > 0 ? (
          <span className="inline-flex items-center gap-1.5">
            <BookIcon className="h-3.5 w-3.5 text-uf-ink-3" />
            {formatCoursesCount(subject.coursesCount)}
          </span>
        ) : (
          <span className="text-uf-ink-3">لسه مفيش كورسات</span>
        )}
        {subject.lessonsCount > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <PlayIcon className="h-3.5 w-3.5 text-uf-ink-3" />
            {formatLessonsCount(subject.lessonsCount)}
          </span>
        )}
        <ArrowIcon className="uf-subject-arrow ms-auto h-4 w-4" />
      </div>
    </Link>
  );
}

export default function SubjectsExplorer({
  subjects,
  initialQuery,
  initialGroup,
}: SubjectsExplorerProps) {
  const [query, setQuery] = useState(initialQuery);
  const [group, setGroup] = useState<SubjectGroupFilter>(initialGroup);
  const deferredQuery = useDeferredValue(query);
  const isFiltering = query !== deferredQuery;

  const groupOptions = useMemo(() => getSubjectGroupOptions(subjects), [subjects]);
  const filtered = useMemo(
    () => filterSubjects(subjects, { q: deferredQuery, group }),
    [subjects, deferredQuery, group],
  );
  const sections = useMemo(() => groupSubjects(filtered), [filtered]);

  // Keep the current search/filter shareable through the URL without a reload.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      const trimmed = query.trim();
      if (trimmed) params.set("q", trimmed);
      if (group !== "all") params.set("group", group);
      const qs = params.toString();
      const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
      window.history.replaceState(window.history.state, "", nextUrl);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, group]);

  const trimmedQuery = query.trim();
  const hasActiveFilters = trimmedQuery.length > 0 || group !== "all";
  const activeGroupTitle =
    group === "all" ? null : (groupOptions.find((option) => option.id === group)?.titleAr ?? null);

  let summary = `${formatSubjectsCount(subjects.length)} متاحة للاستكشاف`;
  if (filtered.length === 0) {
    summary = "لا توجد مواد مطابقة";
  } else if (hasActiveFilters) {
    summary = formatSubjectsCount(filtered.length);
    if (trimmedQuery) summary += " مطابقة لبحثك";
    else if (activeGroupTitle) summary += ` في ${activeGroupTitle}`;
  }

  function resetAll() {
    setQuery("");
    setGroup("all");
  }

  return (
    <div>
      {/* Search + category filters toolbar */}
      <div className="rounded-uf-2xl border border-uf-border bg-uf-surface p-4 shadow-uf-md sm:p-5">
        <form
          role="search"
          aria-label="البحث في المواد الدراسية"
          onSubmit={(event) => event.preventDefault()}
          className="relative"
        >
          <label htmlFor="subjects-search" className="sr-only">
            ابحث عن مادة بالعربية أو الإنجليزية
          </label>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 start-3.5 grid place-items-center text-uf-ink-3"
          >
            <SearchIcon />
          </span>
          <input
            id="subjects-search"
            name="q"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ابحث عن مادة… مثال: رياضيات أو Math"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
            className="h-12 w-full rounded-xl border border-uf-border-strong bg-uf-canvas/70 pe-12 ps-11 text-sm font-medium text-uf-ink outline-none transition-[border-color,background-color,box-shadow] duration-200 placeholder:text-uf-ink-3 focus:border-uf-brand focus:bg-uf-surface focus:ring-4 focus:ring-uf-brand/15 sm:h-[46px] [&::-webkit-search-cancel-button]:hidden"
          />
          {query.length > 0 && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="مسح البحث"
              className="absolute inset-y-0 end-2 my-auto grid h-9 w-9 touch-manipulation place-items-center rounded-lg text-uf-ink-3 transition-colors hover:bg-uf-surface-muted hover:text-uf-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-uf-brand"
            >
              <CloseIcon />
            </button>
          )}
        </form>

        <nav
          aria-label="تصفية المواد حسب الفئة"
          className="mt-3.5 flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            onClick={() => setGroup("all")}
            aria-pressed={group === "all"}
            className={`inline-flex min-h-[42px] touch-manipulation items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-bold transition-[border-color,background-color,color,box-shadow] duration-200 sm:min-h-[40px] ${
              group === "all"
                ? "border border-transparent bg-uf-brand text-white shadow-[0_8px_18px_-10px_rgba(36,107,253,.7)]"
                : "border border-uf-border bg-uf-surface text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
            }`}
          >
            كل المواد
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-extrabold leading-none ${
                group === "all" ? "bg-white/20 text-white" : "bg-uf-surface-muted text-uf-ink-3"
              }`}
            >
              {formatNumber(subjects.length)}
            </span>
          </button>

          {groupOptions.map((option) => {
            const active = group === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setGroup(option.id)}
                aria-pressed={active}
                className={`inline-flex min-h-[42px] touch-manipulation items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12.5px] font-bold transition-[border-color,background-color,color,box-shadow] duration-200 sm:min-h-[40px] ${
                  active
                    ? "border-transparent bg-uf-brand text-white shadow-[0_8px_18px_-10px_rgba(36,107,253,.7)]"
                    : "border-uf-border bg-uf-surface text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${active ? "ring-2 ring-white/70" : ""}`}
                  style={{ backgroundColor: option.color }}
                />
                {option.titleAr}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-extrabold leading-none ${
                    active ? "bg-white/20 text-white" : "bg-uf-surface-muted text-uf-ink-3"
                  }`}
                >
                  {formatNumber(option.count)}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-uf-border pt-3">
          <p
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-2 text-xs font-bold text-uf-ink-2"
          >
            {isFiltering && <SpinnerIcon className="h-3.5 w-3.5 text-uf-brand" />}
            {summary}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex min-h-[36px] touch-manipulation items-center gap-1.5 rounded-full px-2.5 text-xs font-bold text-uf-brand-ink transition-colors hover:bg-uf-brand-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-uf-brand"
            >
              <CloseIcon className="h-3.5 w-3.5" />
              مسح الفلاتر
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="uf-enter mx-auto mt-10 max-w-lg rounded-uf-2xl border border-dashed border-uf-border-strong bg-uf-surface p-8 text-center shadow-uf-xs sm:p-10">
          <div
            aria-hidden="true"
            className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-uf-brand-soft text-uf-brand-ink"
          >
            <SearchIcon className="h-7 w-7" />
          </div>
          <h2 className="mt-5 text-lg font-extrabold text-uf-ink sm:text-xl">مفيش مواد مطابقة</h2>
          <p className="mt-2 text-sm font-medium leading-[1.85] text-uf-ink-2">
            {trimmedQuery ? (
              <>
                مفيش نتائج لـ «<bdi>{trimmedQuery}</bdi>». جرّب كلمة تانية أو استعرض كل المواد.
              </>
            ) : (
              "مفيش مواد في الفئة دي حاليًا. استعرض كل المواد أو جرّب بحث تاني."
            )}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {trimmedQuery && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="inline-flex min-h-[44px] touch-manipulation items-center rounded-xl border border-uf-border-strong bg-uf-surface px-5 text-sm font-bold text-uf-ink transition-colors hover:border-uf-brand hover:text-uf-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-uf-brand"
              >
                امسح البحث
              </button>
            )}
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex min-h-[44px] touch-manipulation items-center rounded-xl bg-uf-brand px-5 text-sm font-bold text-white shadow-[0_12px_26px_-14px_rgba(36,107,253,.75)] transition-colors hover:bg-uf-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-uf-brand"
            >
              اعرض كل المواد
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-8 space-y-10 sm:mt-10 sm:space-y-12">
          {sections.map(({ group: sectionGroup, subjects: sectionSubjects }) => (
            <section key={sectionGroup.id} aria-labelledby={`subjects-group-${sectionGroup.id}`}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    style={groupIconStyle(sectionGroup)}
                    className="uf-group-icon grid h-11 w-11 shrink-0 place-items-center rounded-[14px]"
                  >
                    <CategoryIcon
                      icon={sectionGroup.icon}
                      slug={sectionGroup.iconSlug}
                      className="h-5 w-5"
                    />
                  </span>
                  <div className="min-w-0">
                    <h2
                      id={`subjects-group-${sectionGroup.id}`}
                      className="text-[17px] font-extrabold leading-snug text-uf-ink sm:text-xl"
                    >
                      {sectionGroup.titleAr}
                    </h2>
                    <p className="mt-0.5 text-[11.5px] font-medium text-uf-ink-3 sm:text-xs">
                      {sectionGroup.descriptionAr}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center rounded-full border border-uf-border bg-uf-surface px-3 py-1 text-[11px] font-bold text-uf-ink-2 shadow-uf-xs">
                  {formatSubjectsCount(sectionSubjects.length)}
                </span>
              </div>

              <div
                key={`${sectionGroup.id}:${deferredQuery}:${group}`}
                className="uf-subject-grid grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5"
              >
                {sectionSubjects.map((subject) => (
                  <SubjectCard key={subject.id} subject={subject} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
