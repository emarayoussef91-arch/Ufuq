import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import CheckoutForm from "@/components/CheckoutForm";
import { getCourseBySlug } from "@/lib/queries";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatPrice, getCoursePurchaseEligibility } from "@/lib/format";
import { isPaymobConfigured } from "@/lib/paymob";
import { getPaymentSettings } from "@/lib/settings";
import { SITE_NAME } from "@/lib/site-url";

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
    const [{ data: enrollment }, { data: activeOrder }, { data: latestRejected }] = await Promise.all([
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
        (latestRejected as { rejection_reason?: string | null; notes?: string | null }).rejection_reason?.trim() ||
        (latestRejected as { notes?: string | null }).notes?.trim() ||
        null;
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
      <div className="mb-8">
        <Link href={`/courses/${course.slug}`} className="text-xs font-bold text-slate-600 hover:text-brand">
          ← رجوع للكورس
        </Link>
        <h1 className="mt-2 text-2xl font-black text-slate-900 sm:text-3xl">إتمام الشراء</h1>
        <p className="mt-1 text-sm text-slate-600">
          {course.title} — {formatPrice(Number(course.price))}
        </p>
      </div>

      {alreadyEnrolled ? (
        <div className="rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
          <div aria-hidden="true" className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-2xl">🎓</div>
          <h2 className="mt-4 text-xl font-black text-slate-900">انت مشترك في الكورس ده بالفعل</h2>
          <p className="mt-2 text-sm text-slate-600">تقدر تدخل وتشاهد كل الدروس المتاحة فورًا من حسابك.</p>
          <Link href={`/learn/${course.id}`} className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-brand px-6 py-2.5 text-sm font-extrabold text-white hover:bg-brand-dark">
            افتح الكورس الآن ←
          </Link>
        </div>
      ) : pendingOrderId ? (
        <div className="rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-sm">
          <div aria-hidden="true" className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-amber-50 text-2xl">⏳</div>
          <h2 className="mt-4 text-xl font-black text-slate-900">عندك طلب قيد المراجعة على الكورس ده</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-slate-600">
            استلمنا طلبك وإيصال الدفع بالفعل. فريق أُفُق بيراجع الطلب حاليًا وهيفعّل الكورس في حسابك بعد تأكيد الدفع.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href={`/orders/${pendingOrderId}`} className="inline-flex min-h-[44px] items-center rounded-xl bg-brand px-6 py-2.5 text-sm font-extrabold text-white hover:bg-brand-dark">
              متابعة حالة الطلب
            </Link>
            <Link href="/orders" className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-200 px-6 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50">
              كل طلباتي
            </Link>
          </div>
        </div>
      ) : !eligibility.eligible ? (
        <div className="rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-sm">
          <div aria-hidden="true" className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-amber-50 text-2xl">🚧</div>
          <h2 className="mt-4 text-xl font-black text-slate-900">الكورس قيد التجهيز — غير متاح للشراء حاليًا</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-slate-600">{eligibility.message}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href={`/courses/${course.slug}`} className="inline-flex min-h-[44px] items-center rounded-xl bg-brand px-6 py-2.5 text-sm font-extrabold text-white hover:bg-brand-dark">
              رجوع لصفحة الكورس
            </Link>
            <Link href="/courses" className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-200 px-6 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50">
              تصفّح كورسات متاحة
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {rejectedOrderReason && (
            <div role="note" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm font-semibold leading-7 text-rose-800">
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
  );
}
