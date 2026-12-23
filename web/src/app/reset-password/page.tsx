import { connection } from "next/server";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import ResetPasswordForm from "./ResetPasswordForm";

export default async function ResetPasswordPage() {
  await connection();
  const session = await getSession();

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-4 py-12">
      <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/60">
        <div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-indigo-50 text-2xl">🔐</div>
        <h1 className="text-2xl font-black text-slate-900">كلمة مرور جديدة</h1>

        {session ? (
          <>
            <p className="mt-1.5 text-sm leading-7 text-slate-500">
              أهلاً {session.profile.full_name} — اكتب كلمة المرور الجديدة بتاعتك.
            </p>
            <ResetPasswordForm />
          </>
        ) : (
          <>
            <p className="mt-1.5 text-sm leading-7 text-slate-500">
              لينك إعادة التعيين انتهت صلاحيته أو مستخدم قبل كده. اطلب لينك جديد وحاول تاني.
            </p>
            <Link
              href="/forgot-password"
              className="mt-6 block w-full rounded-xl bg-brand px-6 py-3.5 text-center text-sm font-extrabold text-white hover:bg-brand-dark"
            >
              طلب لينك جديد
            </Link>
          </>
        )}

        <p className="mt-6 text-center text-sm text-slate-500">
          <Link href="/login" className="font-bold text-brand hover:underline">
            رجوع لتسجيل الدخول
          </Link>
        </p>
      </div>
    </div>
  );
}
