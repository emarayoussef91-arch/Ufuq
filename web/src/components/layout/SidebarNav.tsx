"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon, { type IconName } from "@/components/ui/Icon";

export type SidebarNavItem = {
  href: string;
  label: string;
  icon: IconName;
  badge?: number | null;
  /** Only mark active on an exact pathname match (used for dashboard roots). */
  exact?: boolean;
};

type SidebarNavProps = {
  items: SidebarNavItem[];
  ariaLabel: string;
};

function isActivePath(pathname: string, href: string, exact?: boolean): boolean {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Shared dashboard navigation with a clear active-page indicator. */
export default function SidebarNav({ items, ariaLabel }: SidebarNavProps) {
  const pathname = usePathname() ?? "";

  return (
    <nav
      aria-label={ariaLabel}
      className="flex flex-row gap-1 overflow-x-auto overscroll-x-contain px-0.5 py-0.5 lg:flex-col lg:overflow-visible"
    >
      {items.map((item) => {
        const active = isActivePath(pathname, item.href, item.exact);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`relative flex min-h-[44px] shrink-0 touch-manipulation items-center gap-2.5 whitespace-nowrap rounded-[11px] px-3 py-2.5 text-sm transition-[background-color,color,box-shadow] duration-200 ${
              active
                ? "bg-uf-brand-soft font-extrabold text-uf-brand-ink shadow-[inset_0_0_0_1px_rgba(36,106,253,0.16)]"
                : "font-bold text-uf-ink-2 hover:bg-uf-surface-muted hover:text-uf-ink"
            }`}
          >
            {active && (
              <span
                aria-hidden="true"
                className="absolute -start-0.5 top-1/2 hidden h-5 w-1 -translate-y-1/2 rounded-full bg-uf-brand lg:block"
              />
            )}
            <Icon name={item.icon} className="h-[18px] w-[18px] shrink-0" />
            <span className="flex-1">{item.label}</span>
            {typeof item.badge === "number" && item.badge > 0 && (
              <span className="grid min-h-[20px] min-w-[20px] place-items-center rounded-full bg-uf-gold-soft px-1.5 text-[11px] font-extrabold leading-none text-uf-warning">
                {item.badge > 99 ? "99+" : item.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
