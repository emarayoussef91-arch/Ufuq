"use client";

import { useEffect, useState } from "react";

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const [dark, setDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
    setMounted(true);
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    document.documentElement.style.colorScheme = next ? "dark" : "light";
    try {
      localStorage.setItem("ufuq-theme", next ? "dark" : "light");
    } catch {
      // تجاهل
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "التبديل للوضع النهاري" : "التبديل للوضع الليلي"}
      title={dark ? "الوضع النهاري" : "الوضع الليلي"}
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-base text-slate-600 transition hover:border-brand hover:text-brand ${className}`}
    >
      <span aria-hidden>{mounted ? (dark ? "☀️" : "🌙") : "🌙"}</span>
    </button>
  );
}
