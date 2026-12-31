import type { Metadata } from "next";
import Link from "next/link";
import CategoryIcon from "@/components/shared/CategoryIcon";
import SubjectsExplorer from "@/components/subjects/SubjectsExplorer";
import { getPublicCategories, getPublicPublishedCourses } from "@/lib/services/public-queries";
import { buildSubjectEntries, getSubjectAccent, isSubjectGroupFilter } from "@/lib/utils/subjects";
import { formatNumber } from "@/lib/utils/format";
import { SITE_NAME } from "@/lib/utils/site-url";

export const revalidate = 60;

export const metadata: Metadata = {
  title: `المواد الدراسية | ${SITE_NAME}`,
  description:
    "اكتشف عالم المعرفة على أُفُق — استعرض المواد الدراسية، ابحث بالعربية أو الإنجليزية، واختر المادة اللي تناسبك لتبدأ رحلتك التعليمية.",
  alternates: { canonical: "/subjects" },
};

type SearchParams = Promise<{ q?: string; group?: string }>;

const HERO_TILES: Array<{
  slug: string;
  icon: string;
  label: string;
  position: string;
  motion: string;
  delay?: string;
}> = [
  {
    slug: "science",
    icon: "microscope",
    label: "العلوم",
    position: "end-0 top-1",
    motion: "uf-float",
  },
  {
    slug: "math",
    icon: "calculator",
    label: "الرياضيات",
    position: "start-0 top-10",
    motion: "uf-float-delayed",
  },
  {
    slug: "physics",
    icon: "atom",
    label: "الفيزياء",
    position: "bottom-8 start-2",
    motion: "uf-float",
    delay: "-1.6s",
  },
  {
    slug: "programming",
    icon: "code",
    label: "البرمجة",
    position: "bottom-0 end-4",
    motion: "uf-float-delayed",
  },
];

export default async function SubjectsPage({ searchParams }: { searchParams: SearchParams }) {
  const { q = "", group = "" } = await searchParams;
  const [categories, courses] = await Promise.all([
    getPublicCategories(),
    getPublicPublishedCourses(),
  ]);

  const subjects = buildSubjectEntries(categories, courses);
  const totalLessons = courses.reduce(
    (sum, course) => sum + Math.max(0, Math.floor(Number(course.lessons_count) || 0)),
    0,
  );
  const initialQuery = q.trim().slice(0, 80);
  const initialGroup = isSubjectGroupFilter(group) ? group : "all";

  const stats = [
    { value: subjects.length, label: "مادة دراسية" },
    { value: courses.length, label: "كورس منشور" },
    { value: totalLessons, label: "درس متاح" },
  ];

  return (
    <div className="bg-uf-canvas">
      {/* ============ Hero ============ */}
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <span
          aria-hidden="true"
          className="uf-orb-drift absolute -top-24 start-[10%] h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(36,106,253,0.42),transparent_70%)] blur-3xl"
        />
        <span
          aria-hidden="true"
          className="uf-orb-drift absolute -bottom-28 end-[6%] h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(94,221,210,0.28),transparent_70%)] blur-3xl"
          style={{ animationDelay: "-3s" }}
        />

        <div className="relative mx-auto max-w-6xl px-4 pb-10 pt-7 sm:px-6 sm:pb-12 sm:pt-9 lg:pb-16 lg:pt-11">
          <nav
            aria-label="مسار التصفح"
            className="flex items-center gap-2 text-xs font-semibold text-[#a9b8d0]"
          >
            <Link href="/" className="rounded transition-colors hover:text-white">
              الرئيسية
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-white">المواد الدراسية</span>
          </nav>

          <div className="mt-6 grid items-center gap-8 lg:mt-8 lg:grid-cols-[1.08fr_.92fr] lg:gap-10">
            <div className="min-w-0">
              <span className="uf-enter inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-[11.5px] font-bold text-[#cbd8ef] backdrop-blur sm:text-xs">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-uf-teal" />
                دليلك لاكتشاف المواد على أُفُق
              </span>

              <h1 className="uf-enter uf-enter-delay-1 mt-4 text-[clamp(2rem,4.6vw,3.3rem)] font-extrabold leading-[1.25] tracking-[-.01em] text-[#f7f9ff]">
                اكتشف <span className="uf-gradient-text">عالم المعرفة</span>
              </h1>

              <p className="uf-enter uf-enter-delay-2 mt-4 max-w-[560px] text-[15px] font-medium leading-[1.95] text-[#a9b8d0] sm:text-base">
                استعرض المواد الدراسية المتاحة على أُفُق، وابحث بالعربي أو الإنجليزي، واختر المجال
                اللي يناسبك وابدأ رحلتك في التعلم.
              </p>

              <dl className="uf-enter uf-enter-delay-3 mt-7 grid max-w-lg grid-cols-3 gap-2.5 sm:gap-3">
                {stats.map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl border border-white/12 bg-white/[0.06] px-3 py-3 backdrop-blur-sm sm:px-4 sm:py-3.5"
                  >
                    <dd className="text-[21px] font-extrabold leading-none text-white sm:text-[25px]">
                      {formatNumber(stat.value)}
                    </dd>
                    <dt className="mt-1.5 text-[11px] font-semibold text-[#a9b8d0] sm:text-xs">
                      {stat.label}
                    </dt>
                  </div>
                ))}
              </dl>

              <div className="uf-enter uf-enter-delay-4 mt-7 flex flex-wrap items-center gap-3">
                <a
                  href="#subjects-explorer"
                  className="inline-flex h-12 items-center gap-2 rounded-[14px] bg-white px-5 text-sm font-extrabold text-[#0f1b31] shadow-[0_14px_30px_-12px_rgba(0,0,0,.55)] transition-[transform,background-color,box-shadow] duration-200 hover:-translate-y-px hover:bg-[#edf2ff] hover:shadow-[0_16px_34px_-12px_rgba(94,221,210,.35)]"
                >
                  استكشف المواد
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4 shrink-0"
                  >
                    <path d="M12 5v14M6 13l6 6 6-6" />
                  </svg>
                </a>
                <Link
                  href="/courses"
                  className="inline-flex h-12 items-center rounded-[14px] border border-white/25 bg-white/5 px-5 text-sm font-bold text-[#f3f6fc] transition-[border-color,background-color] duration-200 hover:border-white/45 hover:bg-white/10"
                >
                  تصفّح الكورسات
                </Link>
              </div>
            </div>

            {/* Educational orbit illustration (desktop) */}
            <div aria-hidden="true" className="relative hidden h-[290px] select-none lg:block">
              <span className="absolute left-1/2 top-1/2 h-60 w-60 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(94,221,210,0.22),transparent_68%)] blur-2xl" />
              <span className="absolute left-1/2 top-1/2 h-[300px] w-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-white/12" />
              <span className="absolute left-1/2 top-1/2 h-[192px] w-[192px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10" />

              <span className="absolute left-1/2 top-1/2 grid h-24 w-24 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[28px] border border-white/15 bg-white/[0.08] text-[#8df2e3] shadow-[0_30px_70px_-30px_rgba(0,0,0,.8)] backdrop-blur-xl">
                <CategoryIcon icon="science" slug="science" className="h-11 w-11" />
              </span>

              {HERO_TILES.map((tile) => {
                const accent = getSubjectAccent(tile.slug);
                return (
                  <div
                    key={tile.slug}
                    style={tile.delay ? { animationDelay: tile.delay } : undefined}
                    className={`${tile.motion} ${tile.position} absolute flex items-center gap-2.5 rounded-2xl border border-white/15 bg-[#0c1c37]/75 py-2 pe-3.5 ps-2.5 shadow-[0_18px_40px_-20px_rgba(0,0,0,.75)] backdrop-blur-md`}
                  >
                    <span
                      className="grid h-9 w-9 place-items-center rounded-xl"
                      style={{
                        background: accent.soft,
                        color: accent.ink,
                        boxShadow: `inset 0 0 0 1px ${accent.border}`,
                      }}
                    >
                      <CategoryIcon icon={tile.icon} slug={tile.slug} className="h-5 w-5" />
                    </span>
                    <span className="text-xs font-bold text-[#f3f6fc]">{tile.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ============ Explorer ============ */}
      <section id="subjects-explorer" className="scroll-mt-24 py-8 sm:py-10 lg:py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-6 max-w-2xl">
            <span className="inline-flex items-center gap-2 text-xs font-extrabold text-uf-brand-ink">
              <span aria-hidden="true" className="h-1.5 w-6 rounded-full bg-uf-brand" />
              استكشف المواد
            </span>
            <h2 className="mt-2.5 text-[clamp(1.5rem,3vw,2rem)] font-extrabold leading-[1.35] tracking-[-.01em] text-uf-ink">
              اختار مجالك وابدأ التعلم
            </h2>
            <p className="mt-2 text-sm font-medium leading-[1.85] text-uf-ink-2">
              ابحث عن المادة بالعربي أو الإنجليزي، أو صفّي المواد حسب الفئة. اضغط على أي مادة لتشوف
              الكورسات المتاحة فيها.
            </p>
          </div>

          <SubjectsExplorer
            subjects={subjects}
            initialQuery={initialQuery}
            initialGroup={initialGroup}
          />
        </div>
      </section>
    </div>
  );
}
