import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourseBySlug } from "@/lib/services/queries";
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
} from "@/lib/utils/format";
import CategoryIcon from "@/components/shared/CategoryIcon";
import CourseThumbnail from "@/components/courses/CourseThumbnail";
import JsonLd from "@/components/shared/JsonLd";
import TeacherAvatar from "@/components/shared/TeacherAvatar";
import { buttonClasses } from "@/components/ui/Button";
import { SITE_NAME, absoluteUrl, resolveOgImageUrl } from "@/lib/utils/site-url";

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
    className: "h-4 w-4 shrink-0 text-uf-ink-3",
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
    <div className="bg-uf-canvas">
      <JsonLd data={courseLd} />
      <JsonLd data={breadcrumbLd} />

      {/* Navy hero band */}
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto grid max-w-6xl items-start gap-8 px-4 py-9 sm:px-6 lg:grid-cols-12 lg:gap-9 lg:py-12">
          <div className="min-w-0 lg:col-span-7 xl:col-span-8">
            {/* Breadcrumbs */}
            <nav
              aria-label="مسار التنقل"
              className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#a9b8d0]"
            >
              <Link href="/" className="rounded transition-colors hover:text-white">
                الرئيسية
              </Link>
              <span aria-hidden="true" className="text-[#66799a]">
                /
              </span>
              <Link href="/courses" className="rounded transition-colors hover:text-white">
                الكورسات
              </Link>
              {category && (
                <>
                  <span aria-hidden="true" className="text-[#66799a]">
                    /
                  </span>
                  <Link
                    href={`/courses?category=${category.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-3 py-1 text-[#dbe6fa] backdrop-blur transition-colors hover:border-white/30 hover:bg-white/[0.14] hover:text-white"
                  >
                    <CategoryIcon
                      icon={category.icon}
                      slug={category.slug}
                      className="h-3.5 w-3.5"
                    />
                    <span>{category.name}</span>
                  </Link>
                </>
              )}
            </nav>

            <h1 className="mt-5 break-words text-[clamp(1.75rem,3.8vw,2.7rem)] font-extrabold leading-[1.3] tracking-[-.01em] text-white">
              <bdi>{course.title}</bdi>
            </h1>

            {course.description?.trim() ? (
              <p className="mt-4 max-w-2xl whitespace-pre-line break-words text-[15px] font-medium leading-[1.95] text-[#b6c5db]">
                <bdi>{course.description.trim()}</bdi>
              </p>
            ) : (
              <p className="mt-4 max-w-2xl text-[15px] leading-[1.95] text-[#8fa4c4]">
                لم يُضَف وصف تفصيلي لهذا الكورس بعد.
              </p>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-2.5 text-xs font-bold text-[#dbe6fa] sm:text-[13px]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.07] px-3.5 py-1.5 backdrop-blur">
                {eligibility.lessonsCount > 0
                  ? formatLessonsCount(eligibility.lessonsCount)
                  : "لا توجد دروس متاحة"}
              </span>
              {publicSections.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.07] px-3.5 py-1.5 backdrop-blur">
                  {formatSectionsCount(publicSections.length)}
                </span>
              )}
              {hasKnownDuration && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.07] px-3.5 py-1.5 backdrop-blur">
                  {formatMinutes(total_minutes)}
                </span>
              )}
              {!eligibility.eligible && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-uf-gold px-3.5 py-1.5 font-extrabold text-[#1a1300] shadow-[0_10px_22px_-12px_rgba(246,198,103,.7)]">
                  {eligibility.shortLabel}
                </span>
              )}
            </div>

            {teacher && teacherName && (
              <Link
                href={`/teachers/${teacher.id}`}
                className="mt-6 inline-flex max-w-full items-center gap-3 rounded-uf-xl border border-white/12 bg-white/[0.07] p-3 pe-5 backdrop-blur transition-[border-color,background-color] duration-200 hover:border-white/30 hover:bg-white/[0.13]"
              >
                <TeacherAvatar
                  src={teacherPhoto}
                  name={teacherName}
                  sizeClass="h-10 w-10"
                  textClass="text-sm"
                  roundedClass="rounded-xl"
                />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-extrabold text-white">
                    <bdi>{teacherName}</bdi>
                  </span>
                  <span className="block truncate text-xs font-semibold text-[#a9b8d0]">
                    {teacher.subject ?? "مدرس معتمد"}
                    {teacher.experience_years
                      ? ` • ${formatYearsCount(teacher.experience_years)}`
                      : ""}
                  </span>
                </span>
              </Link>
            )}
          </div>

          {/* Purchase Card */}
          <aside className="lg:col-span-5 xl:col-span-4">
            <div className="overflow-hidden rounded-uf-2xl border border-uf-border bg-uf-surface text-uf-ink shadow-[0_40px_90px_-30px_rgba(0,0,0,.65)]">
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
                  <div>
                    <span className="block text-[11px] font-bold text-uf-ink-3">سعر الكورس</span>
                    <span className="block text-[28px] font-extrabold leading-tight text-uf-ink">
                      {formatPrice(Number(course.price))}
                    </span>
                  </div>
                  {!eligibility.eligible && (
                    <span className="rounded-full border border-uf-gold/35 bg-uf-gold-soft px-2.5 py-1 text-[11px] font-extrabold text-uf-gold-ink">
                      {eligibility.shortLabel}
                    </span>
                  )}
                </div>

                {eligibility.eligible ? (
                  <>
                    <Link
                      href={`/checkout/${course.slug}`}
                      className={buttonClasses({
                        size: "lg",
                        fullWidth: true,
                        className: "mt-4 min-h-[48px]",
                      })}
                    >
                      {Number(course.price) > 0 ? "اشترِ الكورس الآن" : "اشترك في الكورس مجانًا"}
                    </Link>

                    <p className="mt-3 rounded-uf-lg border border-uf-border bg-uf-surface-muted px-3.5 py-2.5 text-center text-xs font-semibold leading-[1.8] text-uf-ink-2">
                      بعد تحويل المبلغ ورفع الإيصال، فريق أُفُق هيراجع طلبك ويفعّل الكورس بعد تأكيد
                      الدفع.
                    </p>
                  </>
                ) : (
                  <div className="mt-4 space-y-3">
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="flex min-h-[48px] w-full cursor-not-allowed items-center justify-center rounded-[14px] border border-uf-border bg-uf-surface-muted px-6 py-3 text-sm font-extrabold text-uf-ink-3"
                    >
                      قريبًا — غير متاح للشراء حاليًا
                    </button>
                    <p className="rounded-uf-lg border border-uf-warning/25 bg-uf-warning-soft px-3.5 py-2.5 text-xs font-semibold leading-[1.8] text-uf-warning">
                      {eligibility.message}
                    </p>
                  </div>
                )}

                <div className="mt-4 border-t border-uf-border pt-3.5 text-center text-xs font-semibold text-uf-ink-2">
                  <Link href="/refund-policy" className="text-uf-brand-ink hover:underline">
                    اطّلع على سياسة الاسترجاع
                  </Link>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </section>

      {/* Main Content */}
      <div className="mx-auto grid max-w-6xl gap-7 px-4 py-9 sm:px-6 lg:grid-cols-12 lg:py-11">
        <div className="min-w-0 space-y-6 lg:col-span-8">
          {/* Curriculum */}
          <section className="rounded-uf-2xl border border-uf-border bg-uf-surface p-5 shadow-uf-sm sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xl font-extrabold text-uf-ink">محتوى الكورس</h2>
              <p className="text-xs font-bold text-uf-ink-3">
                {publicSections.length > 0
                  ? `${formatSectionsCount(publicSections.length)} • ${formatLessonsCount(eligibility.lessonsCount)}`
                  : "لا توجد دروس متاحة"}
                {hasKnownDuration ? ` • ${formatMinutes(total_minutes)}` : ""}
              </p>
            </div>

            {publicSections.length === 0 ? (
              <div className="mt-5 rounded-uf-xl border border-dashed border-uf-border-strong bg-uf-canvas p-6 text-center">
                <p className="text-sm font-extrabold text-uf-ink">الدروس قيد الإضافة حاليًا</p>
                <p className="mt-1 text-xs leading-[1.8] text-uf-ink-2">
                  سيظهر المنهج الكامل هنا فور نشر الدروس من قِبل المدرس. لا يمكنك شراء الكورس قبل
                  توفر محتوى فعلي.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                {publicSections.map((section, index) => {
                  const sectionSeconds = section.lessons.reduce(
                    (sum, l) => sum + (l.duration_seconds ?? 0),
                    0,
                  );
                  const sectionMinutes = Math.round(sectionSeconds / 60);
                  return (
                    <details
                      key={section.id}
                      open={index === 0}
                      className="group overflow-hidden rounded-uf-xl border border-uf-border bg-uf-surface"
                    >
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bg-uf-surface-muted px-4 py-3.5 transition-colors hover:bg-uf-canvas">
                        <h3 className="flex min-w-0 items-center gap-2 text-sm font-extrabold text-uf-ink">
                          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[9px] bg-uf-brand-soft text-[11px] font-extrabold text-uf-brand-ink">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span className="break-words">
                            <bdi>{section.title}</bdi>
                          </span>
                        </h3>
                        <span className="flex shrink-0 items-center gap-2 text-xs font-semibold text-uf-ink-3">
                          <span>{formatLessonsCount(section.lessons.length)}</span>
                          {sectionMinutes > 0 && (
                            <span className="hidden sm:inline">
                              • {formatMinutes(sectionMinutes)}
                            </span>
                          )}
                          <svg
                            className="h-4 w-4 text-uf-ink-3 transition-transform group-open:rotate-180"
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
                      <ul className="divide-y divide-uf-border">
                        {section.lessons.map((lesson) => (
                          <li
                            key={lesson.id}
                            className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <LessonTypeIcon type={lesson.type} />
                              <span className="break-words font-semibold text-uf-ink">
                                <bdi>{lesson.title}</bdi>
                              </span>
                              {lesson.is_free_preview && (
                                <span className="shrink-0 rounded-full bg-uf-teal-soft px-2 py-0.5 text-[11px] font-extrabold text-uf-teal-ink">
                                  معاينة مجانية
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 text-xs font-semibold text-uf-ink-3">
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
            <section className="rounded-uf-2xl border border-uf-border bg-uf-surface p-5 shadow-uf-sm sm:p-6">
              <h2 className="text-xl font-extrabold text-uf-ink">عن المدرس</h2>
              <div className="mt-4 flex flex-wrap items-start gap-4">
                <span className="rounded-[22px] bg-[linear-gradient(135deg,#246bfd,#17a99a)] p-[2px] shadow-[0_12px_24px_-14px_rgba(36,107,253,.7)]">
                  <TeacherAvatar
                    src={teacherPhoto}
                    name={teacherName}
                    sizeClass="h-16 w-16"
                    textClass="text-2xl"
                    roundedClass="rounded-[20px]"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="break-words text-lg font-extrabold text-uf-ink">
                    <bdi>{teacherName}</bdi>
                  </h3>
                  <p className="mt-0.5 text-xs font-bold text-uf-brand-ink">
                    {teacher.subject ?? "مدرس معتمد"}
                    {teacher.experience_years
                      ? ` • ${formatYearsCount(teacher.experience_years)}`
                      : ""}
                  </p>
                  <p className="mt-2 text-sm leading-[1.9] text-uf-ink-2">
                    {teacher.bio?.trim() || "مدرس معتمد على منصة أُفُق — لم تُضَف نبذة تعريفية بعد."}
                  </p>
                  <Link
                    href={`/teachers/${teacher.id}`}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-uf-brand-soft px-3.5 py-1.5 text-xs font-bold text-uf-brand-ink transition-colors hover:bg-uf-surface-muted"
                  >
                    شوف كل كورسات المدرس
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-3.5 w-3.5 shrink-0 rtl:-scale-x-100"
                    >
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </Link>
                </div>
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-6 lg:col-span-4">
          {/* Dynamic Course Benefits — only rendered from actual course data */}
          {benefits.length > 0 && (
            <div className="rounded-uf-2xl border border-uf-border bg-uf-surface p-5 shadow-uf-sm sm:p-6">
              <h2 className="text-base font-extrabold text-uf-ink">يشمل هذا الكورس</h2>
              <ul className="mt-4 space-y-3 text-sm font-semibold text-uf-ink-2">
                {benefits.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-uf-teal-soft text-uf-teal-ink"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-3 w-3"
                      >
                        <path d="m5 12.5 4.5 4.5L19 7.5" />
                      </svg>
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              {freePreviewCount > 0 && (
                <p className="mt-4 rounded-uf-lg bg-uf-teal-soft px-3.5 py-2.5 text-xs font-bold text-uf-teal-ink">
                  متاح {formatNumber(freePreviewCount)} {freePreviewCount === 1 ? "درس" : "دروس"}{" "}
                  للمعاينة المجانية داخل المنهج.
                </p>
              )}
            </div>
          )}

          {/* Transparent payment notice */}
          <div className="rounded-uf-2xl border border-uf-warning/25 bg-uf-warning-soft p-5 sm:p-6">
            <h2 className="text-sm font-extrabold text-uf-warning">
              💡 كيف يتم الشراء وتفعيل الكورس؟
            </h2>
            <p className="mt-2 text-xs font-medium leading-[1.9] text-uf-ink-2">
              يمكنك التحويل عبر فودافون كاش أو إنستاباي أو التحويل البنكي (حسب الطرق المفعّلة في صفحة
              الدفع). بعد رفع صورة الإيصال، فريق أُفُق بيراجع الطلب يدويًا ويفعّل الكورس في حسابك بعد
              تأكيد الدفع.
            </p>
            <Link
              href="/refund-policy"
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-extrabold text-uf-warning underline underline-offset-4 hover:opacity-80"
            >
              قراءة سياسة الاسترجاع
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-3.5 w-3.5 shrink-0 rtl:-scale-x-100"
              >
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
