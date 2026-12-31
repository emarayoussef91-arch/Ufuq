"use client";

import { useSyncExternalStore } from "react";

function applyTheme(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}

function subscribe(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

  // Keep every open tab in sync when the preference changes elsewhere.
  function handleStorage(event: StorageEvent) {
    if (event.key !== "ufuq-theme" || (event.newValue !== "dark" && event.newValue !== "light"))
      return;
    applyTheme(event.newValue === "dark");
    callback();
  }
  window.addEventListener("storage", handleStorage);

  return () => {
    observer.disconnect();
    window.removeEventListener("storage", handleStorage);
  };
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
    applyTheme(next);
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
      className={`grid h-11 w-11 shrink-0 touch-manipulation place-items-center rounded-xl border border-uf-border bg-uf-surface text-uf-ink-2 shadow-uf-xs transition-[border-color,color,background-color,transform] duration-200 hover:border-uf-brand hover:bg-uf-brand-soft hover:text-uf-brand-ink active:scale-95 sm:h-10 sm:w-10 ${className}`}
    >
      {dark ? (
        <svg
          className="h-[18px] w-[18px]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3.6" />
          <path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M18 6l-1.4 1.4M7.4 16.6 6 18" />
        </svg>
      ) : (
        <svg
          className="h-[18px] w-[18px]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M20 15.2A8.5 8.5 0 0 1 8.8 4a7 7 0 1 0 11.2 11.2Z" />
        </svg>
      )}
    </button>
  );
}
