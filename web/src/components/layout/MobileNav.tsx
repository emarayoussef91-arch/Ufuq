"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import LogoutButton from "@/components/layout/LogoutButton";
import UfuqLogo from "@/components/layout/UfuqLogo";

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

  const dashboardLabel =
    role === "admin" ? "لوحة الإدارة" : role === "teacher" ? "لوحة المدرس" : "كورساتي";
  const dashboardIcon = role === "admin" ? "🛠️" : role === "teacher" ? "👨‍🏫" : "🎓";

  const links: NavItem[] = [
    { href: "/", label: "الرئيسية", icon: "🏠" },
    { href: "/subjects", label: "المواد الدراسية", icon: "🔬" },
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
        className="grid h-11 w-11 shrink-0 touch-manipulation place-items-center rounded-xl border border-uf-border bg-uf-surface text-uf-ink-2 shadow-uf-xs transition-[border-color,background-color,color] duration-200 hover:border-uf-brand hover:bg-uf-brand-soft hover:text-uf-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-uf-brand"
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
              className="uf-modal-backdrop fixed inset-0 bg-uf-navy-950/65 backdrop-blur-sm"
              onClick={closeDrawer}
              aria-hidden="true"
            />
            <div
              ref={drawerRef}
              className="uf-drawer-panel fixed inset-y-0 start-0 flex w-[min(88vw,340px)] flex-col overflow-hidden border-e border-uf-border bg-uf-surface text-uf-ink shadow-uf-lg sm:w-[380px]"
              style={{
                paddingTop: "max(1rem, env(safe-area-inset-top))",
                paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))",
                paddingRight: "max(1rem, env(safe-area-inset-right))",
                paddingLeft: "max(1rem, env(safe-area-inset-left))",
              }}
            >
              <div className="flex items-center justify-between gap-2 border-b border-uf-border pb-4">
                <Link
                  href="/"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  <UfuqLogo size="sm" />
                  <span className="flex flex-col leading-none">
                    <span className="text-xl font-extrabold text-uf-ink">أُفُق</span>
                    <span className="mt-1 text-[11px] font-semibold text-uf-ink-3">
                      منصة تعليمية
                    </span>
                  </span>
                </Link>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={closeDrawer}
                  aria-label="إغلاق القائمة"
                  className="grid h-11 w-11 shrink-0 touch-manipulation place-items-center rounded-xl border border-uf-border bg-uf-surface text-uf-ink-2 transition-[border-color,background-color,color] duration-200 hover:border-uf-brand hover:bg-uf-brand-soft hover:text-uf-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-uf-brand"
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
                      className={`flex min-h-[46px] touch-manipulation items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors ${
                        active
                          ? "bg-uf-brand-soft text-uf-brand-ink ring-1 ring-uf-brand/20"
                          : "text-uf-ink-2 hover:bg-uf-surface-muted hover:text-uf-ink"
                      }`}
                    >
                      <span aria-hidden="true" className="text-base">
                        {item.icon}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {typeof item.badge === "number" && item.badge > 0 && (
                        <span className="grid min-h-[20px] min-w-[20px] shrink-0 place-items-center rounded-full bg-uf-danger-solid px-1.5 text-[10px] font-black leading-none text-white">
                          {item.badge > 99 ? "99+" : item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>

              <div className="mt-4 space-y-2.5 border-t border-uf-border pt-4">
                {isAuthenticated ? (
                  <>
                    {userName && (
                      <div className="flex items-center gap-2.5 rounded-uf-lg border border-uf-border bg-uf-surface-muted px-3 py-2.5">
                        <span
                          aria-hidden="true"
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#246bfd,#17a99a)] text-sm font-black text-white"
                        >
                          {userName.slice(0, 1)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-extrabold text-uf-ink">
                            {userName}
                          </span>
                          <span className="block text-[11px] font-semibold text-uf-ink-3">
                            {roleLabel(role)}
                          </span>
                        </span>
                      </div>
                    )}
                    <LogoutButton className="flex min-h-[46px] w-full touch-manipulation items-center justify-center rounded-xl border border-uf-border-strong text-uf-ink-2 hover:border-uf-danger/40 hover:text-uf-danger" />
                  </>
                ) : (
                  <>
                    <Link
                      href="/login"
                      onClick={() => setOpen(false)}
                      className="flex min-h-[46px] w-full touch-manipulation items-center justify-center rounded-xl border border-uf-border-strong bg-uf-surface px-4 py-2.5 text-sm font-bold text-uf-ink transition-colors hover:border-uf-brand hover:text-uf-brand-ink"
                    >
                      تسجيل الدخول
                    </Link>
                    <Link
                      href="/register?role=student"
                      onClick={() => setOpen(false)}
                      className="flex min-h-[46px] w-full touch-manipulation items-center justify-center rounded-xl bg-uf-brand px-4 py-2.5 text-sm font-extrabold text-white shadow-[0_10px_22px_-12px_rgba(36,107,253,.6)] transition-colors hover:bg-uf-brand-hover"
                    >
                      حساب طالب جديد
                    </Link>
                    <Link
                      href="/register?role=teacher"
                      onClick={() => setOpen(false)}
                      className="flex min-h-[46px] w-full touch-manipulation items-center justify-center rounded-xl bg-uf-brand-soft px-4 py-2.5 text-sm font-extrabold text-uf-brand-ink transition-colors hover:bg-uf-surface-muted"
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
