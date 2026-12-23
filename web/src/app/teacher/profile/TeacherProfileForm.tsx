"use client";

import { useState, useTransition } from "react";
import { updateTeacherProfileAction } from "@/app/teacher/actions";

type Props = {
  subject: string;
  bio: string;
  experienceYears: number;
  payoutMethod: string;
  payoutDetails: string;
};

const payoutMethods = [
  { id: "vodafone_cash", label: "فودافون كاش" },
  { id: "instapay", label: "إنستاباي" },
  { id: "bank_transfer", label: "تحويل بنكي" },
];

export default function TeacherProfileForm(props: Props) {
  const [subject, setSubject] = useState(props.subject);
  const [bio, setBio] = useState(props.bio);
  const [experienceYears, setExperienceYears] = useState(String(props.experienceYears || ""));
  const [payoutMethod, setPayoutMethod] = useState(props.payoutMethod || "vodafone_cash");
  const [payoutDetails, setPayoutDetails] = useState(props.payoutDetails);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaved(false);
    const fd = new FormData();
    fd.set("subject", subject);
    fd.set("bio", bio);
    fd.set("experienceYears", experienceYears || "0");
    fd.set("payoutMethod", payoutMethod);
    fd.set("payoutDetails", payoutDetails);

    startTransition(async () => {
      const res = await updateTeacherProfileAction(fd);
      if (!res.ok) {
        setError(res.error ?? "تعذر الحفظ");
        return;
      }
      setSaved(true);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-black text-slate-900">نبذة عنك</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-slate-700">المادة اللي بتدرّسها</label>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="مثال: الرياضيات" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-brand focus:bg-white" />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-slate-700">سنين الخبرة</label>
            <input value={experienceYears} onChange={(e) => setExperienceYears(e.target.value)} type="number" min={0} dir="ltr" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-brand focus:bg-white" />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-sm font-bold text-slate-700">نبذة قصيرة تظهر للطلبة</label>
            <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={4} placeholder="اتكلم عن خبرتك وأسلوبك في الشرح" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-7 outline-none focus:border-brand focus:bg-white" />
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-black text-slate-900">بيانات استلام الأرباح</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-slate-700">طريقة الاستلام</label>
            <select value={payoutMethod} onChange={(e) => setPayoutMethod(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-brand focus:bg-white">
              {payoutMethods.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-slate-700">رقم المحفظة / عنوان إنستاباي / رقم الحساب</label>
            <input value={payoutDetails} onChange={(e) => setPayoutDetails(e.target.value)} dir="ltr" placeholder="01xxxxxxxxx" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-brand focus:bg-white" />
          </div>
        </div>
      </div>

      {error && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-600">{error}</p>}
      {saved && <p className="rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700">تم حفظ البيانات ✅</p>}

      <button type="submit" disabled={pending} className="rounded-xl bg-brand px-6 py-3 text-sm font-extrabold text-white hover:bg-brand-dark disabled:opacity-60">
        {pending ? "جاري الحفظ..." : "حفظ البيانات"}
      </button>
    </form>
  );
}
