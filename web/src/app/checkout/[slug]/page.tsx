import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import CheckoutForm from "@/components/CheckoutForm";
import { getCourseBySlug } from "@/lib/queries";
import { formatPrice } from "@/lib/format";
import { isPaymobConfigured } from "@/lib/paymob";
import { getPaymentSettings } from "@/lib/settings";

type Params = Promise<{ slug: string }>;

export default async function CheckoutPage({ params }: { params: Params }) {
  await connection();
  const { slug } = await params;
  const [course, payment] = await Promise.all([getCourseBySlug(slug), getPaymentSettings()]);
  if (!course) notFound();

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="mb-8">
        <Link href={`/courses/${course.slug}`} className="text-xs font-bold text-slate-400 hover:text-brand">
          ← رجوع للكورس
        </Link>
        <h1 className="mt-2 text-3xl font-black text-slate-900">إتمام الشراء</h1>
        <p className="mt-1 text-sm text-slate-500">
          خطوتين بس وطلبك يروح للمراجعة — سعر الكورس {formatPrice(Number(course.price))}
        </p>
      </div>
      <CheckoutForm
        courseId={course.id}
        courseSlug={course.slug}
        courseTitle={course.title}
        amount={Number(course.price)}
        paymobEnabled={isPaymobConfigured() && Number(course.price) > 0}
        payment={payment}
      />
    </div>
  );
}
