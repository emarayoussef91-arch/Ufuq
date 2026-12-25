"use client";

import { useFormStatus } from "react-dom";

/**
 * زر Submit مع رسالة تأكيد قبل التنفيذ (للحذف/الإجراءات الخطيرة).
 * لازم يكون جوه <form> — بيستخدم useFormStatus لعرض حالة الإرسال.
 */
export default function ConfirmButton({
  message,
  children,
  pendingText = "جاري التنفيذ...",
  className = "rounded-xl bg-rose-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-600 disabled:opacity-60",
  title,
}: {
  message: string;
  children: React.ReactNode;
  pendingText?: string;
  className?: string;
  title?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      title={title}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
      className={className}
    >
      {pending ? pendingText : children}
    </button>
  );
}
