import type { Metadata } from "next";
import Link from "next/link";
import CourseCard from "@/components/courses/CourseCard";
import CategoryIcon from "@/components/shared/CategoryIcon";
import JsonLd from "@/components/shared/JsonLd";
import Reveal from "@/components/shared/Reveal";
import TeacherAvatar from "@/components/shared/TeacherAvatar";
import Icon, { type IconName } from "@/components/ui/Icon";
import {
  getPublicCategories,
  getPublicPublishedCourses,
  getPublicTeachers,
} from "@/lib/services/public-queries";
import {
  formatCoursesCount,
  formatInstructorName,
  formatLessonsCount,
  formatNumber,
  formatYearsCount,
} from "@/lib/utils/format";
import {
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TAGLINE,
  absoluteUrl,
  getSiteUrl,
} from "@/lib/utils/site-url";

export const revalidate = 60;

export const metadata: Metadata = {
  title: `${SITE_NAME} | ${SITE_TAGLINE}`,
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

const CATEGORY_TONES = [
  "bg-uf-brand-soft text-uf-brand-ink",
  "bg-uf-teal-soft text-uf-teal-ink",
  "bg-uf-gold-soft text-uf-gold-ink",
];

const STEP_TONES = [
  "bg-uf-brand-soft text-uf-brand-ink",
  "bg-uf-teal-soft text-uf-teal-ink",
  "bg-uf-gold-soft text-uf-gold-ink",
];

const PLATFORM_BENEFITS: Array<{
  icon: IconName;
  title: string;
  description: string;
  tone: string;
}> = [
  {
    icon: "bookOpen",
    title: "محتوى منظّم خطوة بخطوة",
    description:
      "فيديوهات وملفات PDF ودروس نصية مرتبة في أقسام واضحة، تقدر تتتبعها من أول درس لآخره.",
    tone: "bg-uf-brand-soft text-uf-brand-ink",
  },
  {
    icon: "clipboard",
    title: "امتحانات وواجبات تفاعلية",
    description:
      "تدريبات واختبارات دورية بتصحيح ومتابعة لمستواك، وتقدر تراجع إجاباتك بعد الاعتماد.",
    tone: "bg-uf-teal-soft text-uf-teal-ink",
  },
  {
    icon: "live",
    title: "حصص وبث مباشر",
    description: "جلسات مباشرة مع مدرسك للأسئلة والمراجعات، مع مواعيد واضحة وروابط حضور آمنة.",
    tone: "bg-uf-gold-soft text-uf-gold-ink",
  },
  {
    icon: "graduation",
    title: "شهادة إتمام موثّقة",
    description: "بعد إكمال متطلبات الكورس تستحق شهادة إتمام برقم تحقق إلكتروني تقدر تشاركه بثقة.",
    tone: "bg-uf-teal-soft text-uf-teal-ink",
  },
  {
    icon: "chart",
    title: "تقدمك ودرجاتك أمامك",
    description: "نسبة إنجازك، دروسك المكتملة، ونتائج امتحاناتك كلها في لوحة واحدة تساعدك تكمل.",
    tone: "bg-uf-brand-soft text-uf-brand-ink",
  },
  {
    icon: "shield",
    title: "دفع وتفعيل بطريقة آمنة",
    description: "طرق دفع متعددة وإيصال واضح، وفريق أُفُق بيراجع الطلب ويفعّل الكورس بعد التأكيد.",
    tone: "bg-uf-gold-soft text-uf-gold-ink",
  },
];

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

function SparkIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M12 3l1.9 5.4L19 10.3l-5.1 1.9L12 17.6l-1.9-5.4L5 10.3l5.1-1.9L12 3Z" />
    </svg>
  );
}

function CheckIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      className="h-[18px] w-[18px]"
    >
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  );
}

function StepIcon({ step }: { step: number }) {
  const common = {
    "aria-hidden": true,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "h-[22px] w-[22px]",
  };
  if (step === 1) {
    return (
      <svg {...common}>
        <circle cx="9.5" cy="8" r="3.5" />
        <path d="M4 19v-1.5A3.5 3.5 0 0 1 7.5 14h4a3.5 3.5 0 0 1 3.5 3.5V19" />
        <path d="M18.5 8v6M15.5 11h6" />
      </svg>
    );
  }
  if (step === 2) {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="8.5" />
        <path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m10 8.5 5 3.5-5 3.5v-7Z" />
    </svg>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
  href,
  linkLabel,
}: {
  eyebrow: string;
  title: string;
  description: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <span className="inline-flex items-center gap-2 text-xs font-extrabold text-uf-brand-ink">
          <span aria-hidden="true" className="h-1.5 w-6 rounded-full bg-uf-brand" />
          {eyebrow}
        </span>
        <h2 className="mt-2.5 text-[clamp(1.5rem,3vw,2rem)] font-extrabold leading-[1.35] tracking-[-.01em] text-uf-ink">
          {title}
        </h2>
        <p className="mt-2 text-sm font-medium leading-[1.85] text-uf-ink-2">{description}</p>
      </div>
      {href && linkLabel && (
        <Link
          href={href}
          className="group inline-flex items-center gap-2 rounded-full border border-uf-border-strong bg-uf-surface px-4 py-2 text-[12.5px] font-bold text-uf-ink-2 shadow-uf-xs transition-[border-color,background-color,color] duration-200 hover:border-uf-brand hover:bg-uf-brand-soft hover:text-uf-brand-ink"
        >
          {linkLabel}
          <ArrowIcon className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

export default async function Home() {
  const [categories, courses, teachers] = await Promise.all([
    getPublicCategories(),
    getPublicPublishedCourses(),
    getPublicTeachers(),
  ]);
  const featured = courses.slice(0, 6);

  const steps = [
    {
      n: 1,
      title: "اعمل حسابك",
      desc: "سجّل كطالب أو كمدرس في دقيقة واحدة، واختار مجالك.",
    },
    {
      n: 2,
      title: "اختار كورسك",
      desc: "تصفّح الكورسات، شوف المحتوى، واختار اللي يناسبك.",
    },
    {
      n: 3,
      title: "ابدأ التعلم",
      desc: "ادفع وارفع إيصال التحويل، وبعد مراجعة الفريق الكورس بيتفعّل في حسابك.",
    },
  ];

  const organizationLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    alternateName: "Ufuq",
    url: getSiteUrl(),
    logo: absoluteUrl("/og.png"),
    description: SITE_DESCRIPTION,
  };

  return (
    <div className="bg-uf-canvas">
      <JsonLd data={organizationLd} />

      {/* ============ Hero (Hybrid Premium navy band) ============ */}
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <span
          aria-hidden="true"
          className="uf-orb-drift absolute -top-24 start-[12%] h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(36,106,253,0.44),transparent_70%)] blur-3xl"
        />
        <span
          aria-hidden="true"
          className="uf-orb-drift absolute -bottom-24 end-[8%] h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(94,221,210,0.32),transparent_70%)] blur-3xl"
          style={{ animationDelay: "-3.5s" }}
        />
        <span
          aria-hidden="true"
          className="uf-orb absolute top-[38%] end-[42%] h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(242,184,75,0.14),transparent_72%)] blur-2xl"
          style={{ animationDelay: "-2s" }}
        />
        <div className="relative">
          {/* Sunrise backdrop: half sun + curved turquoise horizon (behind content) */}
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox="0 0 1440 300"
            preserveAspectRatio="xMidYMax slice"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[84px] w-full md:h-[104px] lg:h-[250px]"
          >
            <defs>
              <linearGradient id="uf-sun-gradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#FFC247" />
                <stop offset="1" stopColor="#FF8A3D" />
              </linearGradient>
              <radialGradient id="uf-sun-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0" stopColor="#FFB347" stopOpacity="0.42" />
                <stop offset="0.55" stopColor="#FF8A3D" stopOpacity="0.16" />
                <stop offset="1" stopColor="#FF8A3D" stopOpacity="0" />
              </radialGradient>
              <linearGradient
                id="uf-horizon-gradient"
                x1="0"
                y1="0"
                x2="1440"
                y2="0"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0" stopColor="#5eddd2" stopOpacity="0" />
                <stop offset="0.18" stopColor="#5eddd2" stopOpacity="0.85" />
                <stop offset="0.5" stopColor="#8df2e3" />
                <stop offset="0.82" stopColor="#5eddd2" stopOpacity="0.85" />
                <stop offset="1" stopColor="#5eddd2" stopOpacity="0" />
              </linearGradient>
              <clipPath id="uf-sunrise-clip">
                <path d="M0 246 C 320 190 520 190 720 228 C 920 266 1120 266 1440 210 L1440 0 L0 0 Z" />
              </clipPath>
            </defs>
            <g clipPath="url(#uf-sunrise-clip)">
              <g className="uf-sunrise-sun">
                <circle cx="720" cy="228" r="190" fill="url(#uf-sun-glow)" />
                <circle cx="720" cy="228" r="118" fill="url(#uf-sun-gradient)" />
              </g>
            </g>
            <g className="uf-horizon-line">
              <path
                d="M0 246 C 320 190 520 190 720 228 C 920 266 1120 266 1440 210"
                fill="none"
                stroke="#5eddd2"
                strokeOpacity="0.22"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <path
                d="M0 246 C 320 190 520 190 720 228 C 920 266 1120 266 1440 210"
                fill="none"
                stroke="url(#uf-horizon-gradient)"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </g>
          </svg>

          <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-4 pb-12 pt-12 sm:px-6 md:pt-16 lg:grid-cols-[1.05fr_.95fr] lg:gap-10 lg:pb-16 lg:pt-20">
            <div className="min-w-0">
              <span className="uf-enter inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] py-1.5 pe-4 ps-1.5 text-xs font-semibold text-[#cbd8ef] backdrop-blur sm:text-[12.5px]">
                <span
                  aria-hidden="true"
                  className="grid h-6 w-6 place-items-center rounded-full bg-uf-gold/20 text-uf-gold"
                >
                  <SparkIcon />
                </span>
                منصة تعليمية — اتعلم من أفضل المدرسين
              </span>

              <h1 className="uf-enter uf-enter-delay-1 mt-5 text-[clamp(2.15rem,5vw,3.7rem)] font-extrabold leading-[1.22] tracking-[-.01em] text-[#f7f9ff]">
                وسّع أُفُق معرفتك
                <br />
                <span className="uf-gradient-text">واتعلم من الأفضل</span>
              </h1>

              <p className="uf-enter uf-enter-delay-2 mt-4 max-w-[540px] text-[15.5px] font-medium leading-[1.95] text-[#a9b8d0] sm:text-base">
                كورسات فيديو وملفات وتدريبات في كل المواد، بأسلوب مبسّط ومتابعة مستمرة. اختار كورسك
                وابدأ رحلتك في أي وقت ومن أي مكان.
              </p>

              <form
                action="/courses"
                role="search"
                aria-label="البحث عن الكورسات"
                className="uf-enter uf-enter-delay-3 mt-7 flex max-w-[560px] items-center gap-2 rounded-uf-lg border border-white/15 bg-white/[0.07] p-2 backdrop-blur transition-[border-color,background-color,box-shadow] duration-200 focus-within:border-[#5eddd2]/60 focus-within:bg-white/10 focus-within:ring-4 focus-within:ring-[#5eddd2]/15"
              >
                <label htmlFor="home-search" className="sr-only">
                  ابحث عن كورس أو مادة أو مدرس
                </label>
                <span aria-hidden="true" className="ps-2 text-[#8fa4c4]">
                  <SearchIcon />
                </span>
                <input
                  id="home-search"
                  name="q"
                  type="search"
                  placeholder="ابحث عن كورس أو مادة أو مدرس..."
                  className="min-w-0 w-full bg-transparent px-1.5 py-2.5 text-sm font-medium text-white outline-none placeholder:text-[#9db0cc]"
                />
                <button
                  type="submit"
                  className="inline-flex h-11 shrink-0 items-center gap-2 rounded-[12px] bg-uf-brand px-5 text-sm font-bold text-white shadow-[0_10px_24px_-12px_rgba(36,107,253,.8)] transition-[transform,background-color,box-shadow] duration-200 hover:-translate-y-px hover:bg-uf-brand-hover"
                >
                  ابحث
                </button>
              </form>

              <div className="uf-enter uf-enter-delay-4 mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href="/courses"
                  className="inline-flex h-[50px] items-center gap-2 rounded-[14px] bg-white px-6 text-[15px] font-extrabold text-[#0f1b31] shadow-[0_14px_30px_-12px_rgba(0,0,0,.55)] transition-[transform,background-color,box-shadow] duration-200 hover:-translate-y-px hover:bg-[#edf2ff] hover:shadow-[0_16px_34px_-12px_rgba(94,221,210,.35)]"
                >
                  تصفّح الكورسات
                  <ArrowIcon className="h-4 w-4" />
                </Link>
                <Link
                  href="/register?role=teacher"
                  className="inline-flex h-[50px] items-center rounded-[14px] border border-white/25 bg-white/5 px-6 text-[15px] font-bold text-[#f3f6fc] transition-[border-color,background-color] duration-200 hover:border-white/45 hover:bg-white/10"
                >
                  سجّل كمدرس
                </Link>
              </div>

              <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-[#b6c5db]">
                {[
                  { color: "bg-[#8ab4ff]", label: "فيديوهات وملفات وتدريبات" },
                  { color: "bg-[#5be0cf]", label: "متابعة مستمرة" },
                  { color: "bg-[#f6c667]", label: "ابدأ في أي وقت" },
                ].map((chip) => (
                  <li key={chip.label} className="inline-flex items-center gap-2">
                    <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${chip.color}`} />
                    {chip.label}
                  </li>
                ))}
              </ul>
            </div>

            {/* Hero visual: live featured courses card */}
            <div className="uf-enter uf-enter-delay-2 relative mx-auto hidden w-full max-w-[430px] md:block">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 h-[360px] w-[360px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(36,107,253,.55),transparent_65%)] blur-lg"
              />
              <div className="uf-float-soft relative rounded-uf-2xl border border-white/15 bg-white/[0.07] p-6 text-[#f3f6fc] shadow-[0_40px_90px_-30px_rgba(0,0,0,.7)] backdrop-blur-xl">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11.5px] font-bold text-[#8ab4ff]">مختارات أُفُق</p>
                    <h2 className="mt-0.5 text-lg font-extrabold text-white">أحدث الكورسات</h2>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#5be0cf]/30 bg-uf-teal/15 px-3 py-1 text-[11px] font-bold text-[#8df2e3]">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#5be0cf]"
                    />
                    جديد
                  </span>
                </div>

                <div className="mt-5 space-y-2.5">
                  {featured.slice(0, 3).map((c, i) => (
                    <Link
                      key={c.id}
                      href={`/courses/${c.slug}`}
                      className="group flex items-center gap-3 rounded-uf-lg border border-white/10 bg-white/[0.06] p-3 transition-[border-color,background-color] duration-200 hover:border-white/25 hover:bg-white/[0.11]"
                    >
                      <span
                        aria-hidden="true"
                        className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-[linear-gradient(135deg,#246bfd,#17a99a)] text-base font-extrabold text-white shadow-[0_10px_20px_-10px_rgba(36,107,253,.8)]"
                      >
                        {formatNumber(i + 1)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-bold text-white">
                          <bdi>{c.title}</bdi>
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] font-semibold text-[#a9b8d0]">
                          <span>
                            {c.lessons_count > 0 ? formatLessonsCount(c.lessons_count) : "قريبًا"}
                          </span>
                          <span aria-hidden="true">•</span>
                          <bdi className="truncate">
                            {formatInstructorName(c.teacher?.full_name)}
                          </bdi>
                        </span>
                      </span>
                      <ArrowIcon className="h-4 w-4 text-[#8ab4ff] opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                    </Link>
                  ))}
                  {featured.length === 0 && (
                    <p className="rounded-uf-lg border border-white/10 bg-white/[0.06] p-4 text-sm font-medium leading-relaxed text-[#c5d2e8]">
                      لسه مفيش كورسات منشورة — أول ما تنشر كورس هيظهر هنا.
                    </p>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <span className="inline-flex items-center gap-2 text-[11.5px] font-semibold text-[#a9b8d0]">
                    <span
                      aria-hidden="true"
                      className="grid h-5 w-5 place-items-center rounded-full bg-uf-teal/20 text-[#8df2e3]"
                    >
                      <CheckIcon className="h-3 w-3" />
                    </span>
                    محتوى محدث باستمرار
                  </span>
                  <Link
                    href="/courses"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8ab4ff] transition-colors hover:text-white"
                  >
                    عرض الكل
                    <ArrowIcon className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              <div className="uf-float absolute -top-4 start-0 inline-flex items-center gap-2 rounded-[14px] bg-white px-3 py-2 text-[11.5px] font-bold text-[#0f1b31] shadow-[0_20px_40px_-18px_rgba(0,0,0,.55)]">
                <span
                  aria-hidden="true"
                  className="grid h-5 w-5 place-items-center rounded-[7px] bg-uf-teal-soft text-uf-teal-ink"
                >
                  <CheckIcon className="h-3 w-3" />
                </span>
                شهادة إتمام معتمدة
              </div>
              <div className="uf-float-delayed absolute -bottom-5 end-0 inline-flex items-center gap-2 rounded-[14px] bg-white px-3 py-2 text-[11.5px] font-bold text-[#0f1b31] shadow-[0_20px_40px_-18px_rgba(0,0,0,.55)]">
                <span aria-hidden="true" className="inline-flex gap-1">
                  <span className="h-2 w-2 rounded-full bg-uf-brand" />
                  <span className="h-2 w-2 rounded-full bg-uf-teal" />
                  <span className="h-2 w-2 rounded-full bg-uf-gold" />
                </span>
                80% أرباح للمدرس
              </div>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="relative border-t border-white/10 bg-[#081325]/60 backdrop-blur-sm">
          <div className="uf-stagger mx-auto grid max-w-6xl grid-cols-3 gap-3 px-4 py-6 sm:gap-4 sm:px-6">
            {[
              { value: courses.length, label: "كورس منشور" },
              { value: teachers.length, label: "مدرس معتمد" },
              { value: categories.length, label: "تصنيف تعليمي" },
            ].map((stat, idx) => (
              <div
                key={stat.label}
                className={`flex flex-col items-center justify-center gap-1 text-center sm:flex-row sm:items-baseline sm:gap-2.5 ${
                  idx > 0 ? "border-s border-white/10" : ""
                }`}
              >
                <span className="text-[22px] font-extrabold leading-none text-white sm:text-[28px]">
                  {formatNumber(stat.value)}
                </span>
                <span className="text-[11.5px] font-semibold text-[#a9b8d0] sm:text-[12.5px]">
                  {stat.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============ Categories ============ */}
      <section className="bg-uf-canvas py-14 sm:py-16 lg:py-20">
        <Reveal className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            eyebrow="تصفّح حسب المادة"
            title="اختار المادة اللي عايز تتقنها"
            description="ابدأ من مكانك — كل مادة فيها كورسات عملية وملفات تدريب ومتابعة لمستواك."
            href="/courses"
            linkLabel="عرض الكل"
          />
          {categories.length === 0 ? (
            <p className="rounded-uf-xl border border-dashed border-uf-border-strong bg-uf-surface p-8 text-center text-sm font-medium text-uf-ink-2">
              التصنيفات هتظهر هنا أول ما تتم إضافتها.
            </p>
          ) : (
            <div className="uf-stagger grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 lg:gap-4">
              {categories.map((cat, i) => {
                const count = courses.filter((c) => c.category_id === cat.id).length;
                return (
                  <Link
                    key={cat.id}
                    href={`/courses?category=${cat.slug}`}
                    className="uf-card-glow group relative flex min-h-[136px] flex-col items-center justify-center gap-2.5 overflow-hidden rounded-uf-xl border border-uf-border bg-uf-surface px-3 py-5 text-center shadow-uf-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-uf-brand"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-8 start-1/2 h-20 w-20 -translate-x-1/2 rounded-full bg-uf-brand-soft opacity-0 blur-2xl transition-opacity duration-300 group-hover:opacity-100 rtl:translate-x-1/2"
                    />
                    <span
                      className={`relative grid h-12 w-12 place-items-center rounded-[15px] transition-transform duration-200 ease-uf group-hover:scale-105 ${
                        CATEGORY_TONES[i % CATEGORY_TONES.length]
                      }`}
                    >
                      <CategoryIcon icon={cat.icon} slug={cat.slug} className="h-6 w-6" />
                    </span>
                    <span className="relative text-sm font-extrabold leading-snug text-uf-ink">
                      {cat.name}
                    </span>
                    <span className="relative text-[11px] font-semibold text-uf-ink-3">
                      {count > 0 ? formatCoursesCount(count) : "قريبًا"}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </Reveal>
      </section>

      {/* ============ Why Ufuq (real platform capabilities) ============ */}
      <section className="bg-uf-canvas pb-14 pt-2 sm:pb-16 lg:pb-20">
        <Reveal className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            eyebrow="ليه أُفُق؟"
            title="كل اللي تحتاجه للتفوق في مكان واحد"
            description="أدوات تعليمية حقيقية مصممة تساعدك تتعلم بانتظام، تتابع مستواك، وتوصل لهدفك."
          />
          <div className="uf-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PLATFORM_BENEFITS.map((benefit) => (
              <article
                key={benefit.title}
                className="uf-card-glow group rounded-uf-xl border border-uf-border bg-uf-surface p-5 shadow-uf-xs"
              >
                <span
                  aria-hidden="true"
                  className={`grid h-12 w-12 place-items-center rounded-[15px] transition-transform duration-200 ease-uf group-hover:scale-105 ${benefit.tone}`}
                >
                  <Icon name={benefit.icon} className="h-[22px] w-[22px]" />
                </span>
                <h3 className="mt-4 text-[16px] font-extrabold leading-snug text-uf-ink">
                  {benefit.title}
                </h3>
                <p className="mt-2 text-[13.5px] font-medium leading-[1.85] text-uf-ink-2">
                  {benefit.description}
                </p>
              </article>
            ))}
          </div>
        </Reveal>
      </section>

      {/* ============ Featured courses ============ */}
      <section className="border-y border-uf-border bg-uf-surface py-14 sm:py-16 lg:py-20">
        <Reveal className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            eyebrow="أحدث الكورسات"
            title="اكتشف أحدث ما تم نشره على أُفُق"
            description="كورسات مختارة بعناية من مدرسين معتمدين — فيديوهات، ملفات، وتدريبات في مكان واحد."
            href="/courses"
            linkLabel="عرض الكل"
          />
          {featured.length === 0 ? (
            <div className="rounded-uf-xl border border-dashed border-uf-border-strong bg-uf-canvas p-12 text-center">
              <div
                aria-hidden="true"
                className="mx-auto grid h-14 w-14 place-items-center rounded-uf-lg bg-uf-brand-soft text-uf-brand-ink"
              >
                <SparkIcon className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-lg font-extrabold text-uf-ink">لسه مفيش كورسات منشورة</h3>
              <p className="mt-1 text-sm font-medium text-uf-ink-2">
                المدرسون هيضيفوا كورساتهم قريبًا.
              </p>
            </div>
          ) : (
            <div className="uf-home-courses uf-stagger grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          )}
        </Reveal>
      </section>

      {/* ============ How it works ============ */}
      <section id="how-it-works" className="scroll-mt-24 bg-uf-canvas py-14 sm:py-16 lg:py-20">
        <Reveal className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid gap-8 lg:grid-cols-[.82fr_1.18fr] lg:items-center lg:gap-12">
            <div>
              <span className="inline-flex items-center gap-2 text-xs font-extrabold text-uf-brand-ink">
                <span aria-hidden="true" className="h-1.5 w-6 rounded-full bg-uf-brand" />
                خطوات بسيطة
              </span>
              <h2 className="mt-2.5 text-[clamp(1.5rem,3vw,2rem)] font-extrabold leading-[1.35] tracking-[-.01em] text-uf-ink">
                إزاي تبدأ في أُفُق؟
              </h2>
              <p className="mt-2 max-w-md text-sm font-medium leading-[1.9] text-uf-ink-2">
                3 خطوات بس وتكون جاهز تبدأ أول درس. من غير تعقيد، ومن أي جهاز.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href="/register?role=student"
                  className="inline-flex h-12 items-center gap-2 rounded-[14px] bg-uf-brand px-5 text-sm font-bold text-white shadow-[0_12px_26px_-14px_rgba(36,107,253,.75)] transition-[transform,background-color] duration-200 hover:-translate-y-px hover:bg-uf-brand-hover"
                >
                  ابدأ الآن مجانًا
                  <ArrowIcon className="h-4 w-4" />
                </Link>
                <Link
                  href="/courses"
                  className="inline-flex h-12 items-center rounded-[14px] border border-uf-border-strong bg-uf-surface px-5 text-sm font-bold text-uf-ink shadow-uf-xs transition-colors hover:border-uf-brand hover:text-uf-brand-ink"
                >
                  شوف الكورسات
                </Link>
              </div>
            </div>

            <ol className="uf-stagger relative space-y-3.5">
              {steps.map((step) => (
                <li
                  key={step.n}
                  className="uf-card-glow group relative flex items-start gap-4 rounded-uf-xl border border-uf-border bg-uf-surface p-5 shadow-uf-xs"
                >
                  <span
                    className={`relative grid h-12 w-12 shrink-0 place-items-center rounded-[15px] transition-transform duration-200 ease-uf group-hover:scale-105 ${
                      STEP_TONES[(step.n - 1) % STEP_TONES.length]
                    }`}
                  >
                    <StepIcon step={step.n} />
                    <span className="absolute -end-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-uf-ink text-[10px] font-extrabold text-uf-surface">
                      {formatNumber(step.n)}
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[16.5px] font-extrabold leading-snug text-uf-ink">
                      {step.title}
                    </span>
                    <span className="mt-1 block text-[13.5px] font-medium leading-[1.85] text-uf-ink-2">
                      {step.desc}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </Reveal>
      </section>

      {/* ============ Teachers ============ */}
      <section
        id="teachers"
        className="scroll-mt-24 border-y border-uf-border bg-uf-surface py-14 sm:py-16 lg:py-20"
      >
        <Reveal className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            eyebrow="نخبة المدرسين"
            title="اتعلم من مدرسين شاطرين"
            description="تعرّف على مدرسي أُفُق وكورساتهم المنشورة، واختار اللي يناسب أسلوبك."
            href="/teachers"
            linkLabel="عرض كل المدرسين"
          />
          {teachers.length === 0 ? (
            <div className="rounded-uf-xl border border-dashed border-uf-border-strong bg-uf-canvas p-10 text-center">
              <p className="text-sm font-medium text-uf-ink-2">
                لسه مفيش مدرسين — كن أول مدرس على أُفُق.
              </p>
              <Link
                href="/register?role=teacher"
                className="mt-4 inline-flex h-11 items-center rounded-[14px] bg-uf-brand px-5 text-sm font-bold text-white transition-colors hover:bg-uf-brand-hover"
              >
                سجّل كمدرس
              </Link>
            </div>
          ) : (
            <div className="uf-stagger grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {teachers.slice(0, 4).map((t) => {
                const name = formatInstructorName(t.full_name);
                const photo =
                  t.avatar_url ||
                  courses.find((c) => c.teacher_id === t.id && c.teacher_avatar_url)
                    ?.teacher_avatar_url ||
                  null;
                return (
                  <Link
                    key={t.id}
                    href={`/teachers/${t.id}`}
                    className="uf-card-glow group flex flex-col items-center rounded-uf-xl border border-uf-border bg-uf-canvas p-6 text-center shadow-uf-xs hover:bg-uf-surface"
                  >
                    <span className="rounded-[20px] bg-[linear-gradient(135deg,#246afd,#5eddd2)] p-[2px] shadow-[0_12px_24px_-14px_rgba(36,106,253,.7)] transition-transform duration-200 ease-uf group-hover:scale-105">
                      <TeacherAvatar
                        src={photo}
                        name={name}
                        sizeClass="h-16 w-16"
                        textClass="text-2xl"
                        roundedClass="rounded-[18px]"
                      />
                    </span>
                    <h3 className="mt-4 break-words text-[16px] font-extrabold text-uf-ink transition-colors group-hover:text-uf-brand-ink">
                      <bdi>{name}</bdi>
                    </h3>
                    <span className="mt-2 inline-flex items-center rounded-full bg-uf-teal-soft px-2.5 py-0.5 text-[11px] font-bold text-uf-teal-ink">
                      {t.subject ?? "مدرس معتمد"}
                    </span>
                    {t.bio && (
                      <p className="mt-3 line-clamp-2 text-xs font-medium leading-[1.8] text-uf-ink-2">
                        {t.bio}
                      </p>
                    )}
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11.5px] font-semibold text-uf-ink-3">
                      {t.experience_years ? (
                        <>
                          <span>{formatYearsCount(t.experience_years)}</span>
                          <span aria-hidden="true">•</span>
                        </>
                      ) : null}
                      <span>{formatCoursesCount(t.courses_count)}</span>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-uf-brand-ink">
                      عرض الملف
                      <ArrowIcon className="h-3.5 w-3.5" />
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </Reveal>
      </section>

      {/* ============ CTA (dark band card) ============ */}
      <section className="bg-uf-canvas pb-2 pt-14 sm:pt-16 lg:pt-20">
        <Reveal className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="uf-band uf-grid-overlay relative overflow-hidden rounded-uf-2xl px-6 py-10 shadow-uf-lg sm:px-10 sm:py-12">
            <span
              aria-hidden="true"
              className="uf-orb absolute -bottom-20 start-[10%] h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(94,221,210,0.3),transparent_70%)] blur-2xl"
            />
            <div className="relative flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-xl">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11.5px] font-bold text-[#f6c667]">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-uf-gold" />
                  للمدرسين
                </span>
                <h2 className="mt-3.5 text-[clamp(1.5rem,3vw,2.15rem)] font-extrabold leading-[1.4] text-white">
                  عندك خبرة وعايز تشاركها؟
                </h2>
                <p className="mt-2.5 text-sm font-medium leading-[1.9] text-[#a9b8d0] sm:text-[15px]">
                  انضم لمدرسي أُفُق، ارفع كورسك، واحصل على 80% من كل عملية بيع — وأُفُق تدير الباقي.
                </p>
                <ul className="mt-5 flex flex-wrap gap-2.5 text-[11.5px] font-semibold text-[#c5d2e8]">
                  <li className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3 py-1.5">
                    <CheckIcon className="h-3 w-3 text-[#f6c667]" />
                    80% من كل عملية بيع
                  </li>
                  <li className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3 py-1.5">
                    <CheckIcon className="h-3 w-3 text-[#5eddd2]" />
                    رفع الكورسات بسهولة
                  </li>
                  <li className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3 py-1.5">
                    <CheckIcon className="h-3 w-3 text-[#8ab4ff]" />
                    متابعة الطلبة والأرباح
                  </li>
                </ul>
              </div>
              <div className="flex shrink-0 flex-wrap gap-3">
                <Link
                  href="/register?role=teacher"
                  className="inline-flex h-[50px] items-center gap-2 rounded-[14px] bg-white px-6 text-[15px] font-extrabold text-[#0f1b31] shadow-[0_14px_30px_-12px_rgba(0,0,0,.55)] transition-[transform,background-color] duration-200 hover:-translate-y-px hover:bg-[#edf2ff]"
                >
                  سجّل كمدرس
                  <ArrowIcon className="h-4 w-4" />
                </Link>
                <Link
                  href="/teachers"
                  className="inline-flex h-[50px] items-center rounded-[14px] border border-white/25 bg-white/5 px-6 text-[15px] font-bold text-[#f3f6fc] transition-colors hover:border-[#5eddd2]/50 hover:bg-white/10"
                >
                  شوف المدرسين
                </Link>
              </div>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
