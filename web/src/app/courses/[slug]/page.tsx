import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourseBySlug } from "@/lib/queries";
import {
  formatDuration,
  formatInstructorName,
  formatLessonsCount,
  formatMinutes,
  formatNumber,
  formatPrice,
  formatSectionsCount,
  formatYearsCount,
  getCourseBenefitItems,
  getCoursePurchaseEligibility,
} from "@/lib/format";
import CategoryIcon from "@/components/CategoryIcon";
import CourseThumbnail from "@/components/CourseThumbnail";
import JsonLd from "@/components/JsonLd";
import TeacherAvatar from "@/components/TeacherAvatar";
import { SITE_NAME, absoluteUrl, resolveOgImageUrl } from "@/lib/site-url";

type Params = Promise<{ slug: string }>;

function buildCourseMetaTitle(title: string): string {
  const cleaned = title.trim();
  if (/^كورس\b/.test(cleaned)) return `${cleaned} | ${SITE_NAME}`;
  return `كورس ${cleaned} | ${SITE_NAME}`;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const course = await getCourseBySlug(slug);
  if (!course) {
    return {
      title: `الكورس غير موجود | ${SITE_NAME}`,
      robots: { index: false, follow: false },
    };
  }

  const title = buildCourseMetaTitle(course.title);
  const rawDesc = course.description?.trim() ?? "";
  const description =
    rawDesc.length >= 25
      ? rawDesc.slice(0, 160)
      : `تعلّم ${course.title} على منصة أُفُق${course.category ? ` ضمن تصنيف ${course.category.name}` : ""}. اطّلع على محتوى الكورس وتفاصيل الاشتراك.`;
  const ogImage = resolveOgImageUrl(course.thumbnail_url);
  const canonicalPath = `/courses/${encodeURIComponent(course.slug)}`;

  return {
    title,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: "website",
      locale: "ar_EG",
      siteName: SITE_NAME,
      title,
      description,
      url: absoluteUrl(canonicalPath),
      images: [{ url: ogImage, alt: course.title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

function LessonTypeIcon({ type }: { type: "video" | "pdf" | "text" }) {
  const shared = {
    className: "h-4 w-4 shrink-0 text-slate-600",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    focusable: false,
  };

  if (type === "video") {
    return (
      <svg {...shared}>
        <circle cx="12" cy="12" r="9" />
        <path d="m10 8.5 5 3.5-5 3.5v-7Z" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (type === "pdf") {
    return (
      <svg {...shared}>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6M8 13h8M8 17h5" />
      </svg>
    );
  }
  return (
    <svg {...shared}>
      <path d="M4 6h16M4 12h16M4 18h10" />
    </svg>
  );
}

export default async function CoursePage({ params }: { params: Params }) {
  await connection();
  const { slug } = await params;
  const course = await getCourseBySlug(slug);
  if (!course) notFound();

  const { teacher, category, sections, total_minutes } = course;
  // Public curriculum excludes empty sections so visitors never see hollow placeholders
  const publicSections = sections.filter((section) => section.lessons.length > 0);
  const eligibility = getCoursePurchaseEligibility(course);
  const benefits = getCourseBenefitItems({ sections: publicSections, total_minutes });
  const teacherName = teacher ? formatInstructorName(teacher.full_name) : null;
  const teacherPhoto = course.teacher_avatar_url || teacher?.avatar_url || null;
  const canonicalUrl = absoluteUrl(`/courses/${encodeURIComponent(course.slug)}`);
  const hasKnownDuration = total_minutes > 0;
  const freePreviewCount = publicSections.reduce(
    (sum, s) => sum + s.lessons.filter((l) => l.is_free_preview).length,
    0,
  );

  // Valid structured data grounded strictly in real course fields
  const courseLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: course.title,
    description: course.description?.trim() || course.title,
    url: canonicalUrl,
    inLanguage: "ar",
    provider: {
      "@type": "Organization",
      name: SITE_NAME,
      sameAs: absoluteUrl("/"),
    },
    ...(course.thumbnail_url ? { image: resolveOgImageUrl(course.thumbnail_url) } : {}),
    ...(teacherName
      ? {
          instructor: {
            "@type": "Person",
            name: teacherName,
          },
        }
      : {}),
    ...(eligibility.eligible
      ? {
          offers: {
            "@type": "Offer",
            price: Number(course.price),
            priceCurrency: "EGP",
            availability: "https://schema.org/InStock",
            url: canonicalUrl,
          },
        }
      : {}),
  };

  const breadcrumbItems: Array<Record<string, unknown>> = [
    { "@type": "ListItem", position: 1, name: "الرئيسية", item: absoluteUrl("/") },
    { "@type": "ListItem", position: 2, name: "الكورسات", item: absoluteUrl("/courses") },
  ];
  if (category) {
    breadcrumbItems.push({
      "@type": "ListItem",
      position: 3,
      name: category.name,
      item: absoluteUrl(`/courses?category=${encodeURIComponent(category.slug)}`),
    });
  }
  breadcrumbItems.push({
    "@type": "ListItem",
    position: breadcrumbItems.length + 1,
    name: course.title,
    item: canonicalUrl,
  });

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbItems,
  };

  return (
    <div>
      <JsonLd data={courseLd} />
      <JsonLd data={breadcrumbLd} />

      {/* Compact, high-contrast Hero */}
      <section className="bg-slate-900 text-white">
        <div className="mx-auto grid max-w-6xl items-start gap-6 px-4 py-8 lg:grid-cols-12 lg:gap-8 lg:py-10">
          <div className="min-w-0 lg:col-span-7 xl:col-span-8">
            {/* Breadcrumbs */}
            <nav aria-label="مسار التنقل" className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-200">
              <Link href="/" className="hover:text-white hover:underline">
                الرئيسية
              </Link>
              <span aria-hidden="true" className="text-slate-400">/</span>
              <Link href="/courses" className="hover:text-white hover:underline">
                الكورسات
              </Link>
              {category && (
                <>
                  <span aria-hidden="true" className="text-slate-400">/</span>
                  <Link
                    href={`/courses?category=${category.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-indigo-100 transition hover:bg-white/20"
                  >
                    <CategoryIcon icon={category.icon} slug={category.slug} className="h-3.5 w-3.5" />
                    <span>{category.name}</span>
                  </Link>
                </>
              )}
            </nav>

            <h1 className="mt-4 break-words text-2xl font-black leading-[1.35] sm:text-3xl md:text-4xl">
              <bdi>{course.title}</bdi>
            </h1>

            {course.description?.trim() ? (
              <p className="mt-3 max-w-2xl whitespace-pre-line break-words text-sm leading-7 text-slate-200 sm:text-base sm:leading-8">
                <bdi>{course.description.trim()}</bdi>
              </p>
            ) : (
              <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-300">
                لم يُضَف وصف تفصيلي لهذا الكورس بعد.
              </p>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-2.5 text-xs font-bold text-slate-100 sm:text-sm">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5">
                {eligibility.lessonsCount > 0 ? formatLessonsCount(eligibility.lessonsCount) : "لا توجد دروس متاحة"}
              </span>
              {publicSections.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5">
                  {formatSectionsCount(publicSections.length)}
                </span>
              )}
              {hasKnownDuration && (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5">
                  {formatMinutes(total_minutes)}
                </span>
              )}
              {!eligibility.eligible && (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 font-extrabold text-amber-950">
                  {eligibility.shortLabel}
                </span>
              )}
            </div>

            {teacher && teacherName && (
              <Link
                href={`/teachers/${teacher.id}`}
                className="mt-5 inline-flex max-w-full items-center gap-3 rounded-2xl bg-white/10 p-3 ring-1 ring-white/15 transition hover:bg-white/15"
              >
                <TeacherAvatar
                  src={teacherPhoto}
                  name={teacherName}
                  sizeClass="h-10 w-10"
                  textClass="text-sm"
                  roundedClass="rounded-xl"
                />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-extrabold text-white"><bdi>{teacherName}</bdi></span>
                  <span className="block truncate text-xs text-slate-200">
                    {teacher.subject ?? "مدرس معتمد"}
                    {teacher.experience_years ? ` • ${formatYearsCount(teacher.experience_years)}` : ""}
                  </span>
                </span>
              </Link>
            )}
          </div>

          {/* Purchase Card */}
          <aside className="lg:col-span-5 xl:col-span-4">
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl">
              <CourseThumbnail
                src={course.thumbnail_url}
                alt={`غلاف كورس ${course.title}`}
                seed={course.id + course.title}
                categoryIcon={category?.icon}
                categorySlug={category?.slug}
                priority
              />
              <div className="p-5 sm:p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-2xl font-black text-slate-900 sm:text-3xl">
                    {formatPrice(Number(course.price))}
                  </span>
                  {!eligibility.eligible && (
                    <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-900">
                      {eligibility.shortLabel}
                    </span>
                  )}
                </div>

                {eligibility.eligible ? (
                  <>
                    <Link
                      href={`/checkout/${course.slug}`}
                      className="mt-4 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-brand px-6 py-3 text-center text-sm font-extrabold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                    >
                      {Number(course.price) > 0 ? "اشترِ الكورس الآن" : "اشترك في الكورس مجانًا"}
                    </Link>

                    <p className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-center text-xs font-semibold leading-6 text-slate-700">
                      بعد تحويل المبلغ ورفع الإيصال، فريق أُفُق هيراجع طلبك ويفعّل الكورس بعد تأكيد الدفع.
                    </p>
                  </>
                ) : (
                  <div className="mt-4 space-y-3">
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="flex min-h-[48px] w-full cursor-not-allowed items-center justify-center rounded-xl bg-slate-200 px-6 py-3 text-sm font-extrabold text-slate-700"
                    >
                      قريبًا — غير متاح للشراء حاليًا
                    </button>
                    <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold leading-6 text-amber-900">
                      {eligibility.message}
                    </p>
                  </div>
                )}

                <div className="mt-4 border-t border-slate-100 pt-3 text-center text-xs font-semibold text-slate-600">
                  <Link href="/refund-policy" className="text-brand hover:underline">
                    اطّلع على سياسة الاسترجاع
                  </Link>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </section>

      {/* Main Content */}
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-12 lg:py-10">
        <div className="min-w-0 space-y-6 lg:col-span-8">
          {/* Curriculum */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xl font-black text-slate-900">محتوى الكورس</h2>
              <p className="text-xs font-bold text-slate-600">
                {publicSections.length > 0
                  ? `${formatSectionsCount(publicSections.length)} • ${formatLessonsCount(eligibility.lessonsCount)}`
                  : "لا توجد دروس متاحة"}
                {hasKnownDuration ? ` • ${formatMinutes(total_minutes)}` : ""}
              </p>
            </div>

            {publicSections.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                <p className="text-sm font-bold text-slate-800">الدروس قيد الإضافة حاليًا</p>
                <p className="mt-1 text-xs leading-6 text-slate-600">
                  سيظهر المنهج الكامل هنا فور نشر الدروس من قِبل المدرس. لا يمكنك شراء الكورس قبل توفر محتوى فعلي.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                {publicSections.map((section, index) => {
                  const sectionSeconds = section.lessons.reduce((sum, l) => sum + (l.duration_seconds ?? 0), 0);
                  const sectionMinutes = Math.round(sectionSeconds / 60);
                  return (
                    <details
                      key={section.id}
                      open={index === 0}
                      className="group overflow-hidden rounded-2xl border border-slate-200 bg-white"
                    >
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bg-slate-50 px-4 py-3.5 transition hover:bg-slate-100">
                        <h3 className="flex min-w-0 items-center gap-2 text-sm font-extrabold text-slate-900">
                          <span className="shrink-0 text-brand">{String(index + 1).padStart(2, "0")}</span>
                          <span className="break-words"><bdi>{section.title}</bdi></span>
                        </h3>
                        <span className="flex shrink-0 items-center gap-2 text-xs font-semibold text-slate-600">
                          <span>{formatLessonsCount(section.lessons.length)}</span>
                          {sectionMinutes > 0 && (
                            <span className="hidden sm:inline">• {formatMinutes(sectionMinutes)}</span>
                          )}
                          <svg
                            className="h-4 w-4 text-slate-600 transition-transform group-open:rotate-180"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2}
                            aria-hidden="true"
                          >
                            <path d="m6 9 6 6 6-6" />
                          </svg>
                        </span>
                      </summary>
                      <ul className="divide-y divide-slate-100">
                        {section.lessons.map((lesson) => (
                          <li key={lesson.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                            <span className="flex min-w-0 items-center gap-2.5">
                              <LessonTypeIcon type={lesson.type} />
                              <span className="break-words font-semibold text-slate-800"><bdi>{lesson.title}</bdi></span>
                              {lesson.is_free_preview && (
                                <span className="shrink-0 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800">
                                  معاينة مجانية
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 text-xs font-semibold text-slate-600">
                              {lesson.duration_seconds && lesson.duration_seconds > 0
                                ? formatDuration(lesson.duration_seconds)
                                : lesson.type === "pdf"
                                  ? "ملف PDF"
                                  : lesson.type === "text"
                                    ? "درس نصي"
                                    : "غير محددة"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  );
                })}
              </div>
            )}
          </section>

          {/* Instructor */}
          {teacher && teacherName && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <h2 className="text-xl font-black text-slate-900">عن المدرس</h2>
              <div className="mt-4 flex flex-wrap items-start gap-4">
                <TeacherAvatar
                  src={teacherPhoto}
                  name={teacherName}
                  sizeClass="h-16 w-16"
                  textClass="text-2xl"
                  roundedClass="rounded-2xl"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="break-words text-lg font-extrabold text-slate-900"><bdi>{teacherName}</bdi></h3>
                  <p className="text-xs font-bold text-brand">
                    {teacher.subject ?? "مدرس معتمد"}
                    {teacher.experience_years ? ` • ${formatYearsCount(teacher.experience_years)}` : ""}
                  </p>
                  <p className="mt-2 text-sm leading-7 text-slate-600">
                    {teacher.bio?.trim() || "مدرس معتمد على منصة أُفُق — لم تُضَف نبذة تعريفية بعد."}
                  </p>
                  <Link href={`/teachers/${teacher.id}`} className="mt-3 inline-block text-sm font-bold text-brand hover:underline">
                    شوف كل كورسات المدرس ←
                  </Link>
                </div>
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-6 lg:col-span-4">
          {/* Dynamic Course Benefits — only rendered from actual course data */}
          {benefits.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <h2 className="text-base font-extrabold text-slate-900">يشمل هذا الكورس</h2>
              <ul className="mt-4 space-y-3 text-sm font-semibold text-slate-700">
                {benefits.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span aria-hidden="true" className="mt-0.5 text-emerald-700">✓</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              {freePreviewCount > 0 && (
                <p className="mt-4 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
                  متاح {formatNumber(freePreviewCount)} {freePreviewCount === 1 ? "درس" : "دروس"} للمعاينة المجانية داخل المنهج.
                </p>
              )}
            </div>
          )}

          {/* Transparent payment notice */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
            <h2 className="text-sm font-extrabold text-amber-950">💡 كيف يتم الشراء وتفعيل الكورس؟</h2>
            <p className="mt-2 text-xs leading-6 text-amber-900">
              يمكنك التحويل عبر فودافون كاش أو إنستاباي أو التحويل البنكي (حسب الطرق المفعّلة في صفحة الدفع). بعد رفع صورة الإيصال، فريق أُفُق بيراجع الطلب يدويًا ويفعّل الكورس في حسابك بعد تأكيد الدفع.
            </p>
            <Link href="/refund-policy" className="mt-3 inline-block text-xs font-extrabold text-amber-950 underline hover:opacity-80">
              قراءة سياسة الاسترجاع ←
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
