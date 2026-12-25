"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { claimCertificateAction } from "@/app/actions/certificates";

export default function ClaimCertificateButton({
  courseId,
  className,
}: {
  courseId: string;
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function claim() {
    if (pending) return;
    setError("");
    startTransition(async () => {
      const res = await claimCertificateAction(courseId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push(`/certificates/${res.certificateId}`);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-stretch gap-1.5 sm:items-end">
      <button
        type="button"
        onClick={claim}
        disabled={pending}
        className={
          className ??
          "rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
        }
      >
        {pending ? "جاري إصدار الشهادة..." : "🎓 استلم شهادتك الآن"}
      </button>
      {error && <p className="max-w-xs text-[11px] font-bold text-rose-600">{error}</p>}
    </div>
  );
}
