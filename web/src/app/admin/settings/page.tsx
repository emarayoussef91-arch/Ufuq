import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getPaymentSettings } from "@/lib/settings";
import { updatePaymentSettingsAction } from "@/app/admin/actions";

type Search = Promise<{ msg?: string; err?: string }>;

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-brand focus:bg-white";

export default async function AdminSettingsPage({ searchParams }: { searchParams: Search }) {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/admin/settings");
  if (session.profile.role !== "admin") redirect("/dashboard");
  if (session.isDemo) redirect("/admin");

  const { msg, err } = await searchParams;
  const settings = await getPaymentSettings();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-slate-900">💳 بيانات الدفع اليدوي</h2>
        <p className="mt-1 text-sm leading-7 text-slate-500">
          الأرقام والعناوين اللي بتظهر للطالب في صفحة الشراء عشان يحوّل عليها. أي تعديل هنا بيظهر للطلبة فورًا.
        </p>
      </div>

      {msg && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{msg}</p>}
      {err && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{err}</p>}

      <form action={updatePaymentSettingsAction} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6">
        <div>
          <h3 className="flex items-center gap-2 text-base font-black text-slate-900">📱 فودافون كاش / محفظة إلكترونية</h3>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">رقم المحفظة</label>
              <input
                name="walletNumber"
                defaultValue={settings.wallet_number}
                placeholder="01xxxxxxxxx"
                dir="ltr"
                inputMode="tel"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">اسم صاحب المحفظة (اختياري)</label>
              <input
                name="walletName"
                defaultValue={settings.wallet_name}
                placeholder="مثال: أُفُق للخدمات التعليمية"
                className={inputClass}
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-5">
          <h3 className="flex items-center gap-2 text-base font-black text-slate-900">🏦 إنستاباي</h3>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">عنوان إنستاباي (IPA)</label>
              <input
                name="instapayAddress"
                defaultValue={settings.instapay_address}
                placeholder="name@instapay"
                dir="ltr"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">اسم صاحب الحساب (اختياري)</label>
              <input name="instapayName" defaultValue={settings.instapay_name} className={inputClass} />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-5">
          <h3 className="flex items-center gap-2 text-base font-black text-slate-900">🏧 تحويل بنكي</h3>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">اسم البنك</label>
              <input
                name="bankName"
                defaultValue={settings.bank_name}
                placeholder="مثال: بنك مصر"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">اسم صاحب الحساب</label>
              <input name="bankAccountName" defaultValue={settings.bank_account_name} className={inputClass} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">رقم الحساب</label>
              <input
                name="bankAccountNumber"
                defaultValue={settings.bank_account_number}
                dir="ltr"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">IBAN (اختياري)</label>
              <input name="bankIban" defaultValue={settings.bank_iban} placeholder="EG..." dir="ltr" className={inputClass} />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-5">
          <button
            type="submit"
            className="rounded-xl bg-brand px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-brand-dark"
          >
            حفظ بيانات الدفع
          </button>
          <p className="mt-2 text-xs font-semibold text-slate-400">
            💡 سيبه فاضي لو مش عايز الطريقة دي تظهر — والطالب هيشوف رسالة إنها لسه مش متاحة.
          </p>
        </div>
      </form>
    </div>
  );
}
