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
      <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-6">
        <h2 className="text-lg font-black text-uf-ink">نبذة عنك</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-uf-ink-2">
              المادة اللي بتدرّسها
            </label>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="مثال: الرياضيات"
              className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-4 py-3 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-uf-ink-2">سنين الخبرة</label>
            <input
              value={experienceYears}
              onChange={(e) => setExperienceYears(e.target.value)}
              type="number"
              min={0}
              dir="ltr"
              className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-4 py-3 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-sm font-bold text-uf-ink-2">
              نبذة قصيرة تظهر للطلبة
            </label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={4}
              placeholder="اتكلم عن خبرتك وأسلوبك في الشرح"
              className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-4 py-3 text-sm leading-7 outline-none focus:border-uf-brand focus:bg-uf-surface"
            />
          </div>
        </div>
      </div>

      <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-6">
        <h2 className="text-lg font-black text-uf-ink">بيانات استلام الأرباح</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-uf-ink-2">طريقة الاستلام</label>
            <select
              value={payoutMethod}
              onChange={(e) => setPayoutMethod(e.target.value)}
              className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-4 py-3 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
            >
              {payoutMethods.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-uf-ink-2">
              رقم المحفظة / عنوان إنستاباي / رقم الحساب
            </label>
            <input
              value={payoutDetails}
              onChange={(e) => setPayoutDetails(e.target.value)}
              dir="ltr"
              placeholder="01xxxxxxxxx"
              className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-4 py-3 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
            />
          </div>
        </div>
      </div>

      {error && (
        <p className="rounded-xl bg-uf-danger-soft px-4 py-2.5 text-sm font-semibold text-uf-danger">
          {error}
        </p>
      )}
      {saved && (
        <p className="rounded-xl bg-uf-teal-soft px-4 py-2.5 text-sm font-semibold text-uf-teal-ink">
          تم حفظ البيانات ✅
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-uf-brand px-6 py-3 text-sm font-extrabold text-white hover:bg-uf-brand-hover disabled:opacity-60"
      >
        {pending ? "جاري الحفظ..." : "حفظ البيانات"}
      </button>
    </form>
  );
}
