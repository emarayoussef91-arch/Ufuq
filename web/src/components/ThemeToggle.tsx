"use client";

import { useSyncExternalStore } from "react";

function subscribe(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

function getSnapshot(): boolean {
  return document.documentElement.classList.contains("dark");
}

function getServerSnapshot(): boolean {
  return false;
}

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const dark = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  function toggle() {
    const next = !document.documentElement.classList.contains("dark");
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
      aria-pressed={dark}
      title={dark ? "الوضع النهاري" : "الوضع الليلي"}
      className={`grid h-11 w-11 shrink-0 touch-manipulation place-items-center rounded-xl border border-slate-200 bg-white text-base text-slate-700 transition hover:border-brand hover:text-brand sm:h-10 sm:w-10 ${className}`}
    >
      <span aria-hidden="true">{dark ? "☀️" : "🌙"}</span>
    </button>
  );
}
