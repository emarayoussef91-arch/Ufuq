"use client";

import { useState, useTransition } from "react";
import { updateProfileAction } from "@/app/actions/profile";

type Props = {
  fullName: string;
  phone: string;
  guardianPhone: string;
  email: string;
  role: string;
};

export default function ProfileForm({ fullName, phone, guardianPhone, email, role }: Props) {
  const [name, setName] = useState(fullName);
  const [tel, setTel] = useState(phone);
  const [guardian, setGuardian] = useState(guardianPhone);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaved(false);
    const fd = new FormData();
    fd.set("fullName", name);
    fd.set("phone", tel);
    if (role === "student") fd.set("guardianPhone", guardian);
    startTransition(async () => {
      const res = await updateProfileAction(fd);
      if (!res.ok) {
        setError(res.error ?? "تعذر الحفظ");
        return;
      }
      setSaved(true);
    });
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-black text-slate-900">البيانات الأساسية</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-sm font-bold text-slate-700">الاسم الكامل</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-bold text-slate-700">رقم الموبايل</label>
          <input
            value={tel}
            onChange={(e) => setTel(e.target.value)}
            dir="ltr"
            placeholder="01xxxxxxxxx"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100"
          />
        </div>
        {role === "student" && (
          <div>
            <label className="mb-1.5 block text-sm font-bold text-slate-700">رقم موبايل ولي الأمر</label>
            <input
              value={guardian}
              onChange={(e) => setGuardian(e.target.value)}
              dir="ltr"
              placeholder="01xxxxxxxxx"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100"
            />
          </div>
        )}
        <div>
          <label className="mb-1.5 block text-sm font-bold text-slate-700">البريد الإلكتروني</label>
          <input
            value={email || "—"}
            disabled
            dir="ltr"
            className="w-full rounded-xl border border-slate-100 bg-slate-100 px-4 py-3 text-sm text-slate-500"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-bold text-slate-700">نوع الحساب</label>
          <input
            value={role === "admin" ? "إدارة" : role === "teacher" ? "مدرس" : "طالب"}
            disabled
            className="w-full rounded-xl border border-slate-100 bg-slate-100 px-4 py-3 text-sm text-slate-500"
          />
        </div>
      </div>
      {error && <p className="mt-4 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-600">{error}</p>}
      {saved && <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700">تم حفظ البيانات ✅</p>}
      <button
        type="submit"
        disabled={pending}
        className="mt-5 rounded-xl bg-brand px-6 py-3 text-sm font-extrabold text-white hover:bg-brand-dark disabled:opacity-60"
      >
        {pending ? "جاري الحفظ..." : "حفظ التعديلات"}
      </button>
    </form>
  );
}
