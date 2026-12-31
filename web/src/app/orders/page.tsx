import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getStudentOrders } from "@/lib/services/dashboard-queries";
import OrdersList from "@/components/courses/OrdersList";

export default async function OrdersPage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/orders");

  const orders = await getStudentOrders(session.userId);

  return (
    <div className="bg-uf-canvas">
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-5xl px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-10">
          <nav
            aria-label="مسار التصفح"
            className="flex items-center gap-2 text-xs font-semibold text-[#a9b8d0]"
          >
            <Link href="/" className="rounded transition-colors hover:text-white">
              الرئيسية
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/dashboard" className="rounded transition-colors hover:text-white">
              لوحة التحكم
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-white">طلباتي</span>
          </nav>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-[clamp(1.7rem,3.6vw,2.4rem)] font-extrabold leading-[1.3] tracking-[-.01em] text-white">
                طلباتي
              </h1>
              <p className="mt-2 text-sm font-medium text-[#b6c5db]">
                تابع حالة كل طلب شراء وإيصاله
              </p>
            </div>
            <Link
              href="/courses"
              className="inline-flex h-[44px] items-center gap-2 rounded-[13px] bg-uf-surface px-5 text-sm font-extrabold text-[#0f1b31] shadow-[0_14px_30px_-14px_rgba(0,0,0,.6)] transition-[transform,background-color] duration-200 hover:-translate-y-px hover:bg-[#edf2ff]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
                className="h-4 w-4"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              اشترِ كورس جديد
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <OrdersList orders={orders} />
      </div>
    </div>
  );
}
