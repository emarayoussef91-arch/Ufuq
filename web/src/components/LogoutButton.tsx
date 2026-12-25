"use client";

import { useTransition } from "react";
import { signOutAction } from "@/app/actions/auth";

export default function LogoutButton({ className = "" }: { className?: string }) {
  const [pending, startTransition] = useTransition();

  return (
    <button
      onClick={() => startTransition(() => signOutAction())}
      disabled={pending}
      className={`rounded-xl px-3 py-2 text-sm font-bold text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 ${className}`}
    >
      {pending ? "..." : "خروج"}
    </button>
  );
}
