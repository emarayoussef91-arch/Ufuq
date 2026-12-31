import { connection } from "next/server";
import Link from "next/link";
import { getSession } from "@/lib/services/auth";
import ResetPasswordForm from "./ResetPasswordForm";
import { buttonClasses } from "@/components/ui/Button";

export default async function ResetPasswordPage() {
  await connection();
  const session = await getSession();

  return (
    <div className="bg-uf-canvas">
      <div aria-hidden="true" className="uf-band uf-grid-overlay relative h-36 overflow-hidden" />
      <div className="relative mx-auto -mt-28 max-w-md px-4 pb-14">
        <div className="rounded-uf-2xl border border-uf-border bg-uf-surface p-6 shadow-uf-lg sm:p-8">
          <div
            aria-hidden="true"
            className="mb-4 grid h-12 w-12 place-items-center rounded-uf-lg bg-uf-brand-soft text-uf-brand-ink"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-6 w-6"
            >
              <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
              <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
              <circle cx="12" cy="15.5" r="1.3" fill="currentColor" stroke="none" />
            </svg>
          </div>
          <h1 className="text-[26px] font-extrabold leading-tight text-uf-ink">كلمة مرور جديدة</h1>

          {session ? (
            <>
              <p className="mt-1.5 text-sm font-medium leading-[1.85] text-uf-ink-2">
                أهلاً {session.profile.full_name} — اكتب كلمة المرور الجديدة بتاعتك.
              </p>
              <ResetPasswordForm />
            </>
          ) : (
            <>
              <p className="mt-1.5 text-sm font-medium leading-[1.85] text-uf-ink-2">
                لينك إعادة التعيين انتهت صلاحيته أو مستخدم قبل كده. اطلب لينك جديد وحاول تاني.
              </p>
              <Link
                href="/forgot-password"
                className={buttonClasses({
                  size: "lg",
                  fullWidth: true,
                  className: "mt-6 min-h-[48px]",
                })}
              >
                طلب لينك جديد
              </Link>
            </>
          )}

          <p className="mt-6 border-t border-uf-border pt-5 text-center text-sm font-medium text-uf-ink-2">
            <Link href="/login" className="font-bold text-uf-brand-ink hover:underline">
              رجوع لتسجيل الدخول
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
