"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { submitAssignmentAction } from "@/app/actions/assignments";

type Props = {
  courseId: string;
  assignmentId: string;
  initialText?: string | null;
  existingFileUrl?: string | null;
  alreadySubmitted: boolean;
};

const inputCls =
  "w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-sm outline-none focus:border-uf-brand";

export default function AssignmentSubmitForm({
  courseId,
  assignmentId,
  initialText,
  existingFileUrl,
  alreadySubmitted,
}: Props) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(initialText ?? "");
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setError("");
    setOkMsg("");
    setPending(true);

    const fd = new FormData(e.currentTarget);
    fd.set("courseId", courseId);
    fd.set("assignmentId", assignmentId);
    fd.set("answerText", text);

    const res = await submitAssignmentAction(fd);
    setPending(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setOkMsg("تم تسليم الواجب ✅");
    if (fileRef.current) fileRef.current.value = "";
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div>
        <label className="mb-1 block text-xs font-bold text-uf-ink-2">إجابة الواجب (كتابة)</label>
        <textarea
          name="answerText"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          maxLength={5000}
          placeholder="اكتب حل الواجب هنا... (أو ارفع صورة/PDF للحل من تحت)"
          className={`${inputCls} leading-7`}
        />
        <p className="mt-1 text-[11px] font-semibold text-uf-ink-3">
          تقدر تكتب الحل في رسالة، أو ترفع صورة/PDF للحل — أو الاتنين مع بعض.
        </p>
      </div>

      <div>
        <label className="mb-1 block text-xs font-bold text-uf-ink-2">
          ملف الحل (اختياري) — PDF أو صورة (JPG / PNG / WEBP)
        </label>
        <input
          ref={fileRef}
          type="file"
          name="file"
          accept="application/pdf,.pdf,image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          className="block w-full cursor-pointer rounded-xl border border-uf-border bg-uf-surface text-xs font-semibold text-uf-ink-3 file:ml-0 file:mr-3 file:cursor-pointer file:rounded-l-xl file:border-0 file:bg-uf-brand-soft file:px-4 file:py-2.5 file:text-xs file:font-extrabold file:text-uf-brand-ink hover:file:bg-uf-brand-soft"
        />
        <p className="mt-1 text-[11px] font-semibold text-uf-ink-3">
          صوّر الحل وحوّله PDF أو ارفع الصورة مباشرة — أقصى حجم 10 ميجا. لو فيه ملف مسلّم قبل كده، رفع
          ملف جديد بيستبدله.
        </p>
        {existingFileUrl && (
          <a
            href={existingFileUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex items-center gap-2 rounded-lg border border-uf-brand/25 bg-uf-brand-soft px-3 py-2 text-xs font-extrabold text-uf-brand-ink hover:bg-uf-brand-soft"
          >
            📎 فتح الملف المسلّم حاليًا
          </a>
        )}
      </div>

      {error && (
        <p className="rounded-xl bg-uf-danger-soft px-3 py-2 text-xs font-semibold leading-6 text-uf-danger">
          {error}
        </p>
      )}
      {okMsg && (
        <p className="rounded-xl bg-uf-teal-soft px-3 py-2 text-xs font-semibold leading-6 text-uf-teal-ink">
          {okMsg}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-uf-brand px-5 py-2.5 text-xs font-extrabold text-white hover:bg-uf-brand-hover disabled:opacity-60"
      >
        {pending ? "جاري التسليم..." : alreadySubmitted ? "تحديث التسليم" : "تسليم الواجب"}
      </button>
    </form>
  );
}
