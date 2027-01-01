import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import CheckoutForm from "@/components/courses/CheckoutForm";
import { getCourseBySlug } from "@/lib/services/queries";
import { getSession } from "@/lib/services/auth";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatPrice, getCoursePurchaseEligibility } from "@/lib/utils/format";
import { isPaymobConfigured } from "@/lib/services/paymob";
import { getPaymentSettings } from "@/lib/services/settings";
import { buttonClasses } from "@/components/ui/Button";
import { SITE_NAME } from "@/lib/utils/site-url";

type Params = Promise<{ slug: string }>;

export const metadata: Metadata = {
  title: `إتمام الشراء | ${SITE_NAME}`,
  robots: { index: false, follow: false },
};

export default async function CheckoutPage({ params }: { params: Params }) {
  await connection();
  const { slug } = await params;
  const session = await getSession();
  if (!session) {
    redirect(`/login?next=${encodeURIComponent(`/checkout/${slug}`)}`);
  }

  const [course, payment] = await Promise.all([getCourseBySlug(slug), getPaymentSettings()]);
  if (!course) notFound();

  const eligibility = getCoursePurchaseEligibility(course);

  // Check if student already owns the course or has an active pending order
  let alreadyEnrolled = false;
  let pendingOrderId: string | null = null;
  let rejectedOrderReason: string | null = null;

  if (isSupabaseConfigured() && !session.isDemo) {
    const supabase = await createClient();
    const [{ data: enrollment }, { data: activeOrder }, { data: latestRejected }] =
      await Promise.all([
        supabase
          .from("enrollments")
          .select("id")
          .eq("student_id", session.userId)
          .eq("course_id", course.id)
          .maybeSingle(),
        supabase
          .from("orders")
          .select("id, status")
          .eq("student_id", session.userId)
          .eq("course_id", course.id)
          .in("status", ["pending", "paid"])
          .maybeSingle(),
        supabase
          .from("orders")
          .select("id, rejection_reason, notes")
          .eq("student_id", session.userId)
          .eq("course_id", course.id)
          .eq("status", "rejected")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

    alreadyEnrolled = Boolean(enrollment) || activeOrder?.status === "paid";
    pendingOrderId = activeOrder?.status === "pending" ? String(activeOrder.id) : null;
    if (latestRejected) {
      rejectedOrderReason =
        (
          latestRejected as { rejection_reason?: string | null; notes?: string | null }
        ).rejection_reason?.trim() ||
        (latestRejected as { notes?: string | null }).notes?.trim() ||
        null;
    }
  }

  return (
    <div className="bg-uf-canvas">
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-5xl px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-10">
          <nav
            aria-label="مسار التصفح"
            className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#a9b8d0]"
          >
            <Link href="/" className="rounded transition-colors hover:text-white">
              الرئيسية
            </Link>
            <span aria-hidden="true">/</span>
            <Link
              href={`/courses/${course.slug}`}
              className="rounded transition-colors hover:text-white"
            >
              {course.title}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-white">إتمام الشراء</span>
          </nav>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-[clamp(1.7rem,3.6vw,2.4rem)] font-extrabold leading-[1.3] tracking-[-.01em] text-white">
                إتمام الشراء
              </h1>
              <p className="mt-2 truncate text-sm font-medium text-[#b6c5db]">
                <bdi>{course.title}</bdi>
              </p>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-4 py-2 text-sm font-extrabold text-white backdrop-blur">
              {formatPrice(Number(course.price))}
            </span>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        {alreadyEnrolled ? (
          <div className="rounded-uf-2xl border border-uf-teal/35 bg-uf-surface p-8 text-center shadow-uf-sm">
            <div
              aria-hidden="true"
              className="mx-auto grid h-14 w-14 place-items-center rounded-uf-lg bg-uf-teal-soft text-uf-teal-ink"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-7 w-7"
              >
                <path d="M2.5 9.5 12 5l9.5 4.5L12 14 2.5 9.5Z" />
                <path d="M6.5 11.6v4.6c1.4 1.6 3.3 2.4 5.5 2.4s4.1-.8 5.5-2.4v-4.6" />
              </svg>
            </div>
            <h2 className="mt-4 text-xl font-extrabold text-uf-ink">
              انت مشترك في الكورس ده بالفعل
            </h2>
            <p className="mt-2 text-sm font-medium text-uf-ink-2">
              تقدر تدخل وتشاهد كل الدروس المتاحة فورًا من حسابك.
            </p>
            <Link
              href={`/learn/${course.id}`}
              className={buttonClasses({ size: "lg", className: "mt-5" })}
            >
              افتح الكورس الآن
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4 shrink-0 rtl:-scale-x-100"
              >
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </Link>
          </div>
        ) : pendingOrderId ? (
          <div className="rounded-uf-2xl border border-uf-warning/30 bg-uf-surface p-8 text-center shadow-uf-sm">
            <div
              aria-hidden="true"
              className="mx-auto grid h-14 w-14 place-items-center rounded-uf-lg bg-uf-warning-soft text-uf-warning"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-7 w-7"
              >
                <circle cx="12" cy="12" r="8.5" />
                <path d="M12 7.5V12l3 2" />
              </svg>
            </div>
            <h2 className="mt-4 text-xl font-extrabold text-uf-ink">
              عندك طلب قيد المراجعة على الكورس ده
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm font-medium leading-[1.9] text-uf-ink-2">
              استلمنا طلبك وإيصال الدفع بالفعل. فريق أُفُق بيراجع الطلب حاليًا وهيفعّل الكورس في حسابك
              بعد تأكيد الدفع.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href={`/orders/${pendingOrderId}`}
                className={buttonClasses({ className: "min-h-[44px]" })}
              >
                متابعة حالة الطلب
              </Link>
              <Link
                href="/orders"
                className={buttonClasses({ variant: "secondary", className: "min-h-[44px]" })}
              >
                كل طلباتي
              </Link>
            </div>
          </div>
        ) : !eligibility.eligible ? (
          <div className="rounded-uf-2xl border border-uf-warning/30 bg-uf-surface p-8 text-center shadow-uf-sm">
            <div
              aria-hidden="true"
              className="mx-auto grid h-14 w-14 place-items-center rounded-uf-lg bg-uf-warning-soft text-uf-warning"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-7 w-7"
              >
                <path d="M12 3.5 21 19H3L12 3.5Z" />
                <path d="M12 9.5v4.5M12 16.6v.4" />
              </svg>
            </div>
            <h2 className="mt-4 text-xl font-extrabold text-uf-ink">
              الكورس قيد التجهيز — غير متاح للشراء حاليًا
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm font-medium leading-[1.9] text-uf-ink-2">
              {eligibility.message}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href={`/courses/${course.slug}`}
                className={buttonClasses({ className: "min-h-[44px]" })}
              >
                رجوع لصفحة الكورس
              </Link>
              <Link
                href="/courses"
                className={buttonClasses({ variant: "secondary", className: "min-h-[44px]" })}
              >
                تصفّح كورسات متاحة
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {!isSupabaseConfigured() && (
              <div
                role="note"
                className="rounded-uf-xl border border-uf-warning/25 bg-uf-warning-soft px-5 py-4 text-sm font-semibold leading-[1.9] text-uf-warning"
              >
                🧪 وضع تجريبي: بيانات الدفع الظاهرة وهمية لأغراض الاختبار، وإرسال الطلب هنا لن يُنشئ
                طلبًا حقيقيًا.
              </div>
            )}
            {rejectedOrderReason && (
              <div
                role="note"
                className="rounded-uf-xl border border-uf-danger/25 bg-uf-danger-soft px-5 py-4 text-sm font-semibold leading-[1.9] text-uf-danger"
              >
                <strong>ملاحظة من مراجعة طلبك السابق:</strong> {rejectedOrderReason}
                <br />
                تقدر ترفع إيصال جديد صحيح بالأسفل لإعادة تقديم الطلب.
              </div>
            )}
            <CheckoutForm
              courseId={course.id}
              courseSlug={course.slug}
              courseTitle={course.title}
              amount={Number(course.price)}
              paymobEnabled={isPaymobConfigured() && Number(course.price) > 0}
              payment={payment}
            />
          </div>
        )}
      </div>
    </div>
  );
}
