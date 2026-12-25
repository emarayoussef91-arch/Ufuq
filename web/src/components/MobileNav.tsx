"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import LogoutButton from "@/components/LogoutButton";
import UfuqLogo from "@/components/UfuqLogo";

type MobileNavProps = {
  isAuthenticated: boolean;
  userName?: string;
  role?: string;
  homeHref: string;
  unreadCount?: number;
};

type NavItem = {
  href: string;
  label: string;
  icon: string;
  badge?: number;
};

/** نفس نقطة تحوّل روابط التابلت وسطح المكتب في الهيدر */
const DESKTOP_QUERY = "(min-width: 768px)";

function roleLabel(role?: string): string {
  if (role === "admin") return "إدارة المنصة";
  if (role === "teacher") return "مدرس";
  return "طالب";
}

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function MobileNav({
  isAuthenticated,
  userName,
  role,
  homeHref,
  unreadCount = 0,
}: MobileNavProps) {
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

    // لو الشاشة اتوسّعت لسطح المكتب والقائمة مفتوحة: نقفلها ونرجّع السكرول
    const desktopMq = window.matchMedia(DESKTOP_QUERY);
    function handleBreakpoint(e: MediaQueryListEvent) {
      if (e.matches) setOpen(false);
    }
    desktopMq.addEventListener("change", handleBreakpoint);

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
      desktopMq.removeEventListener("change", handleBreakpoint);
    };
  }, [open]);

  function closeDrawer() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  const dashboardLabel = role === "admin" ? "لوحة الإدارة" : role === "teacher" ? "لوحة المدرس" : "كورساتي";
  const dashboardIcon = role === "admin" ? "🛠️" : role === "teacher" ? "👨‍🏫" : "🎓";

  const links: NavItem[] = [
    { href: "/", label: "الرئيسية", icon: "🏠" },
    { href: "/courses", label: "الكورسات", icon: "📚" },
    { href: "/teachers", label: "المدرسون", icon: "👨‍🏫" },
    ...(isAuthenticated
      ? [
          { href: homeHref, label: dashboardLabel, icon: dashboardIcon },
          { href: "/notifications", label: "الإشعارات", icon: "🔔", badge: unreadCount },
          { href: "/certificates", label: "شهاداتي", icon: "🎓" },
          { href: "/orders", label: "طلباتي", icon: "🧾" },
          { href: "/profile", label: "حسابي", icon: "👤" },
        ]
      : []),
  ];

  return (
    <div className="md:hidden">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label="فتح القائمة"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls="mobile-nav-drawer"
        className="grid h-11 w-11 shrink-0 touch-manipulation place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <svg
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[999] md:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="القائمة الرئيسية"
            id="mobile-nav-drawer"
          >
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
              onClick={closeDrawer}
              aria-hidden="true"
            />
            <div
              ref={drawerRef}
              className="fixed inset-y-0 right-0 flex w-[min(88vw,340px)] flex-col overflow-hidden bg-white shadow-2xl sm:w-[380px]"
              style={{
                paddingTop: "max(1rem, env(safe-area-inset-top))",
                paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))",
                paddingRight: "max(1rem, env(safe-area-inset-right))",
                paddingLeft: "max(1rem, env(safe-area-inset-left))",
              }}
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-4">
                <Link
                  href="/"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  <UfuqLogo size="sm" />
                  <span className="flex flex-col leading-none">
                    <span className="text-xl font-extrabold text-slate-900">أُفُق</span>
                    <span className="mt-1 text-[11px] font-semibold text-slate-500">منصة تعليمية</span>
                  </span>
                </Link>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={closeDrawer}
                  aria-label="إغلاق القائمة"
                  className="grid h-11 w-11 shrink-0 touch-manipulation place-items-center rounded-xl border border-slate-200 text-slate-700 transition hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  <svg
                    className="h-5 w-5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>

              {/* موبايل: عمود واحد • تابلت: عمودين عشان الاستفادة من المساحة */}
              <nav
                aria-label="تنقل الموقع"
                className="mt-5 grid flex-1 grid-cols-1 content-start gap-1.5 overflow-y-auto overscroll-contain pb-1 sm:grid-cols-2"
              >
                {links.map((item) => {
                  const active = isActivePath(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-[46px] touch-manipulation items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-bold transition ${
                        active
                          ? "bg-indigo-50 text-brand ring-1 ring-indigo-100"
                          : "text-slate-700 hover:bg-slate-100 hover:text-brand"
                      }`}
                    >
                      <span aria-hidden="true" className="text-base">
                        {item.icon}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {typeof item.badge === "number" && item.badge > 0 && (
                        <span className="grid min-h-[20px] min-w-[20px] shrink-0 place-items-center rounded-full bg-rose-500 px-1.5 text-[10px] font-black leading-none text-white">
                          {item.badge > 99 ? "99+" : item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>

              <div className="mt-4 space-y-2.5 border-t border-slate-200 pt-4">
                {isAuthenticated ? (
                  <>
                    {userName && (
                      <div className="flex items-center gap-2.5 rounded-2xl bg-slate-50 px-3 py-2.5">
                        <span
                          aria-hidden="true"
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-indigo-50 text-sm font-black text-brand"
                        >
                          {userName.slice(0, 1)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-extrabold text-slate-800">{userName}</span>
                          <span className="block text-[11px] font-semibold text-slate-500">{roleLabel(role)}</span>
                        </span>
                      </div>
                    )}
                    <LogoutButton className="flex min-h-[46px] w-full touch-manipulation items-center justify-center border border-slate-200 text-slate-700 hover:border-rose-200" />
                  </>
                ) : (
                  <>
                    <Link
                      href="/login"
                      onClick={() => setOpen(false)}
                      className="flex min-h-[46px] w-full touch-manipulation items-center justify-center rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-800 transition hover:border-brand hover:text-brand"
                    >
                      تسجيل الدخول
                    </Link>
                    <Link
                      href="/register?role=student"
                      onClick={() => setOpen(false)}
                      className="flex min-h-[46px] w-full touch-manipulation items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-brand-dark"
                    >
                      حساب طالب جديد
                    </Link>
                    <Link
                      href="/register?role=teacher"
                      onClick={() => setOpen(false)}
                      className="flex min-h-[46px] w-full touch-manipulation items-center justify-center rounded-xl bg-indigo-50 px-4 py-2.5 text-sm font-extrabold text-brand transition hover:bg-indigo-100"
                    >
                      سجّل كمدرس
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
