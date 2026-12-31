"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";

export type DropdownItem = {
  label: string;
  onSelect?: () => void;
  href?: string;
  icon?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
};

type DropdownProps = {
  trigger: ReactNode;
  items: DropdownItem[];
  align?: "start" | "end";
  ariaLabel?: string;
  className?: string;
  menuClassName?: string;
  disabled?: boolean;
};

export default function Dropdown({
  trigger,
  items,
  align = "end",
  ariaLabel,
  className = "",
  menuClassName = "",
  disabled = false,
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const close = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent | TouchEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      menuRef.current
        ?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')
        ?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  function onMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "Tab") {
      setOpen(false);
      return;
    }
    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    const nodes = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not([aria-disabled="true"])',
      ) ?? [],
    );
    if (nodes.length === 0) return;

    event.preventDefault();
    const current = nodes.indexOf(document.activeElement as HTMLElement);
    let next = current;
    if (event.key === "ArrowDown") next = (current + 1) % nodes.length;
    if (event.key === "ArrowUp") next = (current - 1 + nodes.length) % nodes.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = nodes.length - 1;
    nodes[next]?.focus();
  }

  return (
    <div
      ref={rootRef}
      className={`relative inline-block ${className}`}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          event.stopPropagation();
          close(true);
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={ariaLabel}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-uf-border-strong bg-uf-surface px-4 text-sm font-bold leading-none text-uf-ink shadow-uf-xs transition-[border-color,background-color,color,box-shadow] duration-200 hover:border-uf-brand hover:bg-uf-brand-soft hover:text-uf-brand-ink disabled:pointer-events-none disabled:opacity-50"
      >
        {trigger}
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`h-4 w-4 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={ariaLabel}
          onKeyDown={onMenuKeyDown}
          className={`absolute top-[calc(100%+8px)] z-50 min-w-[190px] rounded-uf-md border border-uf-border bg-uf-surface p-1.5 shadow-uf-lg ${
            align === "start" ? "start-0" : "end-0"
          } ${menuClassName}`}
        >
          {items.map((item, index) => {
            const itemClass = `flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-start text-[13px] font-semibold transition-colors ${
              item.danger
                ? "text-uf-danger hover:bg-uf-danger-soft"
                : "text-uf-ink-2 hover:bg-uf-surface-muted hover:text-uf-ink"
            } ${item.disabled ? "pointer-events-none opacity-45" : ""}`;

            return (
              <div key={`${item.label}-${index}`}>
                {item.separatorBefore && (
                  <div role="separator" className="my-1 h-px bg-uf-border" />
                )}
                {item.href && !item.disabled ? (
                  <Link
                    href={item.href}
                    role="menuitem"
                    className={itemClass}
                    onClick={() => close(true)}
                  >
                    {item.icon}
                    {item.label}
                  </Link>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    aria-disabled={item.disabled || undefined}
                    disabled={item.disabled}
                    className={itemClass}
                    onClick={() => {
                      if (item.disabled) return;
                      item.onSelect?.();
                      close(true);
                    }}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
