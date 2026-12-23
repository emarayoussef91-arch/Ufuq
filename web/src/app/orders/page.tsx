import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getStudentOrders } from "@/lib/dashboard-queries";
import OrdersList from "@/components/OrdersList";

export default async function OrdersPage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/orders");

  const orders = await getStudentOrders(session.userId);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/dashboard" className="text-xs font-bold text-slate-400 hover:text-brand">
            ← رجوع لكورساتي
          </Link>
          <h1 className="mt-2 text-3xl font-black text-slate-900">طلباتي</h1>
          <p className="mt-1 text-sm text-slate-500">تابع حالة كل طلب شراء وإيصاله</p>
        </div>
        <Link href="/courses" className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-dark">
          + اشترِ كورس جديد
        </Link>
      </div>
      <OrdersList orders={orders} />
    </div>
  );
}
