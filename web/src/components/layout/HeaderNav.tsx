"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type HeaderNavProps = {
  isAuthenticated: boolean;
  homeHref: string;
  homeLabel: string;
};

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** روابط التنقل الرئيسية للتابلت وسطح المكتب مع تمييز الصفحة الحالية. */
export default function HeaderNav({ isAuthenticated, homeHref, homeLabel }: HeaderNavProps) {
  const pathname = usePathname() ?? "/";

  const links = [
    { href: "/", label: "الرئيسية" },
    { href: "/subjects", label: "المواد" },
    { href: "/courses", label: "الكورسات" },
    { href: "/teachers", label: "المدرسون" },
    ...(isAuthenticated ? [{ href: homeHref, label: homeLabel }] : []),
  ];

  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="hidden items-center gap-1 rounded-full border border-uf-border bg-uf-surface-muted p-1 text-[13px] font-bold text-uf-ink-2 md:flex"
    >
      {links.map((link) => {
        const active = isActivePath(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap rounded-full px-3.5 py-2 leading-none transition-[background-color,color,box-shadow] duration-200 lg:px-4 ${
              active
                ? "bg-uf-surface text-uf-ink shadow-uf-xs"
                : "hover:bg-uf-surface/70 hover:text-uf-ink"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
