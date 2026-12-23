"use client";

import { useState, useTransition } from "react";
import { changePasswordAction } from "@/app/actions/profile";

export default function ChangePasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaved(false);
    if (!current) {
      setError("اكتب كلمة المرور الحالية");
      return;
    }
    if (next !== confirm) {
      setError("كلمتين المرور الجديدتين مش متطابقين");
      return;
    }
    startTransition(async () => {
      const res = await changePasswordAction(current, next);
      if (!res.ok) {
        setError(res.error ?? "تعذر تغيير كلمة المرور");
        return;
      }
      setCurrent("");
      setNext("");
      setConfirm("");
      setSaved(true);
    });
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-black text-slate-900">تغيير كلمة المرور</h2>
      <p className="mt-1 text-xs font-semibold text-slate-400">اختار كلمة المرور اللي تناسبك.</p>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div>
          <label className="mb-1.5 block text-sm font-bold text-slate-700">كلمة المرور الحالية</label>
          <input
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            placeholder="••••••••"
            dir="ltr"
            autoComplete="current-password"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-bold text-slate-700">الجديدة</label>
          <input
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            placeholder="اكتب كلمة المرور الجديدة"
            dir="ltr"
            autoComplete="new-password"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-bold text-slate-700">تأكيد الجديدة</label>
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="اكتبها تاني"
            dir="ltr"
            autoComplete="new-password"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100"
          />
        </div>
      </div>

      {error && <p className="mt-4 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-600">{error}</p>}
      {saved && <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700">تم تغيير كلمة المرور ✅ استخدمها في الدخول الجاي.</p>}

      <button
        type="submit"
        disabled={pending}
        className="mt-5 rounded-xl bg-brand px-6 py-3 text-sm font-extrabold text-white hover:bg-brand-dark disabled:opacity-60"
      >
        {pending ? "جاري التغيير..." : "تغيير كلمة المرور"}
      </button>
    </form>
  );
}
