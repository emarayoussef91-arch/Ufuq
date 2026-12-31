import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getStudentOrderDetail } from "@/lib/services/dashboard-queries";
import {
  formatDateTime,
  formatPrice,
  gradientFor,
  orderStatusLabels,
  paymentMethodLabels,
} from "@/lib/utils/format";

type Params = Promise<{ id: string }>;

export default async function OrderDetailPage({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?next=/orders/${id}`);

  const order = await getStudentOrderDetail(id, session.userId);
  if (!order) notFound();

  const st = orderStatusLabels[order.status] ?? orderStatusLabels.pending;
  const course = order.course;
  const gradient = gradientFor((course?.id ?? id) + (course?.title ?? ""));
  const receiptHref = order.receipt_signed_url ?? null;

  const steps = [
    {
      key: "submitted",
      label: "تم إرسال الطلب",
      desc: "استلمنا طلبك والإيصال",
      done: true,
      icon: "📨",
    },
    {
      key: "review",
      label: "مراجعة الإيصال",
      desc: order.status === "pending" ? "الإدارة بتراجع الإيصال حاليًا" : "تمت المراجعة",
      done: order.status !== "pending",
      current: order.status === "pending",
      icon: "🔍",
    },
    {
      key: "done",
      label: order.status === "rejected" ? "الطلب مرفوض" : "تفعيل الكورس",
      desc:
        order.status === "paid"
          ? "الكورس مفتوح في حسابك"
          : order.status === "rejected"
            ? "راجع الملاحظات وابعت طلب جديد"
            : "هيتفعّل تلقائيًا بعد تأكيد الدفع",
      done: order.status === "paid",
      failed: order.status === "rejected",
      icon: order.status === "rejected" ? "❌" : "🎓",
    },
  ];

  return (
    <div className="bg-uf-canvas">
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-3xl px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-10">
          <nav
            aria-label="مسار التصفح"
            className="flex items-center gap-2 text-xs font-semibold text-[#a9b8d0]"
          >
            <Link href="/" className="rounded transition-colors hover:text-white">
              الرئيسية
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/orders" className="rounded transition-colors hover:text-white">
              طلباتي
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-white">تفاصيل الطلب</span>
          </nav>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-[clamp(1.7rem,3.6vw,2.4rem)] font-extrabold leading-[1.3] tracking-[-.01em] text-white">
                تفاصيل الطلب
              </h1>
              <p className="mt-2 text-xs font-medium text-[#b6c5db]" dir="ltr">
                #{order.id.slice(0, 8)}
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-extrabold ring-1 ring-white/20 ${st.cls}`}
            >
              {st.label}
            </span>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        {/* الكورس */}
        <div className="mt-6 flex flex-wrap items-center gap-4 rounded-uf-xl border border-uf-border bg-uf-surface p-4">
          <div
            className={`flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${gradient}`}
          >
            {course?.thumbnail_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={course.thumbnail_url}
                alt={course.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-2xl font-black text-white/30">
                {(course?.title ?? "ك").slice(0, 1)}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold text-uf-ink-3">الكورس</div>
            {course ? (
              <Link
                href={`/courses/${course.slug}`}
                className="text-base font-extrabold text-uf-ink hover:text-uf-brand-ink"
              >
                {course.title}
              </Link>
            ) : (
              <span className="text-base font-extrabold text-uf-ink">كورس</span>
            )}
            <div className="mt-1 text-lg font-black text-uf-brand-ink">
              {formatPrice(Number(order.amount))}
            </div>
          </div>
          {order.status === "paid" && course && (
            <Link
              href={`/learn/${course.id}`}
              className="rounded-xl bg-uf-brand px-5 py-2.5 text-sm font-extrabold text-white hover:bg-uf-brand-hover"
            >
              ابدأ التعلم ←
            </Link>
          )}
          {order.status === "rejected" && course && (
            <Link
              href={`/checkout/${course.slug}`}
              className="rounded-xl bg-uf-brand px-5 py-2.5 text-sm font-extrabold text-white hover:bg-uf-brand-hover"
            >
              إعادة المحاولة
            </Link>
          )}
        </div>

        {/* خطوات الطلب */}
        <div className="mt-5 rounded-uf-xl border border-uf-border bg-uf-surface p-5">
          <h2 className="text-sm font-black text-uf-ink">حالة الطلب</h2>
          <ol className="mt-4 grid gap-3 sm:grid-cols-3">
            {steps.map((s) => (
              <li
                key={s.key}
                className={`rounded-uf-xl border p-4 ${
                  s.failed
                    ? "border-uf-danger/25 bg-uf-danger-soft"
                    : s.done || s.current
                      ? "border-uf-brand/25 bg-uf-brand-soft/60"
                      : "border-uf-border bg-uf-surface-muted"
                }`}
              >
                <div className="text-xl">{s.icon}</div>
                <div className="mt-2 text-sm font-extrabold text-uf-ink">{s.label}</div>
                <div className="mt-0.5 text-[11px] font-semibold leading-5 text-uf-ink-3">
                  {s.desc}
                </div>
              </li>
            ))}
          </ol>
          {order.status === "pending" && (
            <p className="mt-4 rounded-xl bg-uf-warning-soft px-4 py-3 text-xs font-semibold leading-6 text-uf-warning">
              ⏳ غالبًا الدفع بيتأكد خلال وقت قصير. تقدر تتابع الحالة من هنا أو من صفحة «طلباتي» في
              أي وقت.
            </p>
          )}
          {order.status === "rejected" && (
            <p className="mt-4 rounded-xl bg-uf-danger-soft px-4 py-3 text-xs font-semibold leading-6 text-uf-danger">
              ❌ الإيصال مرفوض
              {order.rejection_reason || order.notes
                ? `: ${order.rejection_reason || order.notes}`
                : " — تأكد من صحة الصورة ورقم العملية، وبعدين ابعت طلب جديد."}{" "}
              لو الإيصال سليم ورفض بالغلط تواصل مع الدعم.
            </p>
          )}
        </div>

        {/* بيانات الدفع */}
        <div className="mt-5 rounded-uf-xl border border-uf-border bg-uf-surface p-5">
          <h2 className="text-sm font-black text-uf-ink">بيانات الدفع</h2>
          <dl className="mt-4 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-[11px] font-bold text-uf-ink-3">المبلغ</dt>
              <dd className="mt-0.5 font-extrabold text-uf-ink">
                {formatPrice(Number(order.amount))}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-bold text-uf-ink-3">طريقة الدفع</dt>
              <dd className="mt-0.5 font-bold text-uf-ink-2">
                {paymentMethodLabels[order.payment_method] ?? order.payment_method}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-bold text-uf-ink-3">رقم العملية / المرجع</dt>
              <dd className="mt-0.5 font-bold text-uf-ink-2" dir="ltr">
                {order.payment_reference ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-bold text-uf-ink-3">تاريخ الطلب</dt>
              <dd className="mt-0.5 font-semibold text-uf-ink-2">
                {formatDateTime(order.created_at)}
              </dd>
            </div>
            {order.coupon_code && (
              <div>
                <dt className="text-[11px] font-bold text-uf-ink-3">كوبون الخصم</dt>
                <dd className="mt-0.5 font-bold text-uf-teal-ink" dir="ltr">
                  {order.coupon_code}
                </dd>
              </div>
            )}
            {order.reviewed_at && (
              <div>
                <dt className="text-[11px] font-bold text-uf-ink-3">تاريخ المراجعة</dt>
                <dd className="mt-0.5 font-semibold text-uf-ink-2">
                  {formatDateTime(order.reviewed_at)}
                </dd>
              </div>
            )}
          </dl>

          {receiptHref ? (
            <a
              href={receiptHref}
              target="_blank"
              rel="noreferrer"
              className="mt-5 inline-block rounded-xl border border-uf-border px-4 py-2 text-xs font-bold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
            >
              🧾 عرض الإيصال المرفوع
            </a>
          ) : (
            <p className="mt-5 text-[11px] font-semibold text-uf-ink-3">مفيش إيصال متاح للعرض.</p>
          )}
        </div>
      </div>
    </div>
  );
}
