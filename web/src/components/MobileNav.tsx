"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import LogoutButton from "@/components/LogoutButton";

type MobileNavProps = {
  isAuthenticated: boolean;
  userName?: string;
  role?: string;
  homeHref: string;
};

export default function MobileNav({ isAuthenticated, userName, role, homeHref }: MobileNavProps) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  const prevPathRef = useRef(pathname);
  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      setOpen(false);
    }
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (e.key === "Tab" && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function closeDrawer() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  const dashboardLabel = role === "admin" ? "لوحة الإدارة" : role === "teacher" ? "لوحة المدرس" : "كورساتي";

  return (
    <div className="md:hidden">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label="فتح القائمة"
        aria-expanded={open}
        aria-controls="mobile-nav-drawer"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>

      {open && (
        <div className="fixed inset-0 z-[100] md:hidden" role="dialog" aria-modal="true" aria-label="القائمة الرئيسية" id="mobile-nav-drawer">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={closeDrawer}
            aria-hidden="true"
          />
          <div
            ref={drawerRef}
            className="fixed inset-y-0 right-0 flex w-[min(86vw,320px)] flex-col bg-white shadow-2xl"
            style={{
              paddingTop: "max(1rem, env(safe-area-inset-top))",
              paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))",
              paddingRight: "max(1rem, env(safe-area-inset-right))",
              paddingLeft: "max(1rem, env(safe-area-inset-left))",
            }}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <Link href="/" onClick={() => setOpen(false)} className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-violet-600 text-lg font-black text-white">
                  أ
                </span>
                <span className="text-xl font-extrabold text-slate-900">أُفُق</span>
              </Link>
              <button
                ref={closeRef}
                type="button"
                onClick={closeDrawer}
                aria-label="إغلاق القائمة"
                className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-700 transition hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>

            <nav aria-label="تنقل الجوال" className="mt-5 flex flex-1 flex-col gap-1.5 overflow-y-auto">
              {[
                { href: "/", label: "الرئيسية" },
                { href: "/courses", label: "الكورسات" },
                { href: "/teachers", label: "المدرسون" },
                ...(isAuthenticated ? [{ href: homeHref, label: dashboardLabel }] : []),
                ...(isAuthenticated
                  ? [
                      { href: "/notifications", label: "الإشعارات" },
                      { href: "/certificates", label: "شهاداتي" },
                      { href: "/orders", label: "طلباتي" },
                      { href: "/profile", label: "حسابي" },
                    ]
                  : []),
              ].map((item) => {
                const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-[44px] items-center rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                      active
                        ? "bg-indigo-50 text-brand"
                        : "text-slate-700 hover:bg-slate-100 hover:text-brand"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="mt-4 space-y-2.5 border-t border-slate-200 pt-4">
              {isAuthenticated ? (
                <>
                  {userName && (
                    <div className="flex items-center gap-2.5 px-2 text-sm font-bold text-slate-800">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-indigo-50 text-sm font-black text-brand">
                        {userName.slice(0, 1)}
                      </span>
                      <span className="truncate">{userName}</span>
                    </div>
                  )}
                  <div className="flex justify-start">
                    <LogoutButton />
                  </div>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setOpen(false)}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-800 transition hover:border-brand hover:text-brand"
                  >
                    تسجيل الدخول
                  </Link>
                  <Link
                    href="/register?role=student"
                    onClick={() => setOpen(false)}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-brand-dark"
                  >
                    حساب طالب جديد
                  </Link>
                  <Link
                    href="/register?role=teacher"
                    onClick={() => setOpen(false)}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-indigo-50 px-4 py-2.5 text-sm font-extrabold text-brand transition hover:bg-indigo-100"
                  >
                    سجّل كمدرس
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
