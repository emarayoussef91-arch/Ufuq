"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updatePasswordAction } from "@/app/actions/auth";
import { roleHome } from "@/lib/demo-auth";

export default function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("كلمتين المرور مش متطابقين");
      return;
    }
    startTransition(async () => {
      const res = await updatePasswordAction(password);
      if (!res.ok) {
        setError(res.error ?? "تعذر تغيير كلمة المرور");
        return;
      }
      router.push(roleHome(res.role ?? "student"));
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-4">
      <div>
        <label className="mb-1.5 block text-sm font-bold text-slate-700">كلمة المرور الجديدة</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="اكتب كلمة المرور الجديدة"
          dir="ltr"
          autoComplete="new-password"
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100"
        />
      </div>
      <div>
        <label className="mb-1.5 block text-sm font-bold text-slate-700">تأكيد كلمة المرور</label>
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
      {error && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-600">{error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-brand px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-brand-dark disabled:opacity-60"
      >
        {pending ? "جاري الحفظ..." : "حفظ كلمة المرور والدخول"}
      </button>
    </form>
  );
}
