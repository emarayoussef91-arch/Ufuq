import type { ReactNode, SVGProps } from "react";

export type IconName =
  | "home"
  | "bookOpen"
  | "users"
  | "wallet"
  | "chart"
  | "edit"
  | "plus"
  | "search"
  | "graduation"
  | "video"
  | "clipboard"
  | "live"
  | "shield"
  | "sparkles"
  | "bell"
  | "user"
  | "clock"
  | "check"
  | "arrowLeft"
  | "layout"
  | "play"
  | "fileText"
  | "award"
  | "compass"
  | "settings"
  | "megaphone"
  | "ticket"
  | "layers"
  | "walletCard"
  | "lifeBuoy";

const PATHS: Record<IconName, ReactNode> = {
  home: (
    <>
      <path d="M3.5 10.5 12 3.5l8.5 7" />
      <path d="M5.5 9.5V20h13V9.5" />
      <path d="M9.5 20v-5.5h5V20" />
    </>
  ),
  bookOpen: (
    <>
      <path d="M12 6.5C10.4 5.2 8.2 4.5 4.5 4.5v14c3.7 0 5.9.7 7.5 2 1.6-1.3 3.8-2 7.5-2v-14c-3.7 0-5.9.7-7.5 2Z" />
      <path d="M12 6.5v14" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 20v-1.4A4.1 4.1 0 0 1 7.6 14.5h2.8a4.1 4.1 0 0 1 4.1 4.1V20" />
      <path d="M15.5 5.2a3.2 3.2 0 0 1 0 5.9M17 14.7a4 4 0 0 1 3.5 4V20" />
    </>
  ),
  wallet: (
    <>
      <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18a1.5 1.5 0 0 1 1.5 1.5v1" />
      <path d="M4 7.5v9A2.5 2.5 0 0 0 6.5 19H19a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5Z" />
      <path d="M15.5 13.5h.01" />
    </>
  ),
  walletCard: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="M3.5 10h17M7 15h4" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20V4M4 20h16" />
      <path d="m7.5 15 3.5-4 3 2.5 4.5-6" />
    </>
  ),
  edit: (
    <>
      <path d="M12 20h8" />
      <path d="M16.5 3.8a2.1 2.1 0 0 1 3 3L8 18.3l-4 1 1-4Z" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  graduation: (
    <>
      <path d="m2.5 9.5 9.5-4.5 9.5 4.5L12 14Z" />
      <path d="M6.5 11.8v4.4c1.5 1.5 3.4 2.3 5.5 2.3s4-.8 5.5-2.3v-4.4" />
      <path d="M21.5 9.5v5.5" />
    </>
  ),
  video: (
    <>
      <rect x="3" y="6" width="12.5" height="12" rx="2.5" />
      <path d="m15.5 10.5 4.2-2.6a.7.7 0 0 1 1 .6v7a.7.7 0 0 1-1 .6l-4.2-2.6Z" />
    </>
  ),
  clipboard: (
    <>
      <rect x="5" y="4.5" width="14" height="16" rx="2.3" />
      <path d="M9 4.5h6v3H9zM8.5 12h7M8.5 15.5h5" />
    </>
  ),
  live: (
    <>
      <circle cx="12" cy="12" r="2.3" />
      <path d="M7.4 7.4a6.5 6.5 0 0 0 0 9.2M16.6 7.4a6.5 6.5 0 0 1 0 9.2M4.5 4.5a10.6 10.6 0 0 0 0 15M19.5 4.5a10.6 10.6 0 0 1 0 15" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5 19 6v5.3c0 4.3-2.7 7.4-7 9.2-4.3-1.8-7-4.9-7-9.2V6Z" />
      <path d="m9 12 2.1 2.1L15.2 10" />
    </>
  ),
  sparkles: (
    <>
      <path d="m12 3 1.7 5L19 9.7l-5.3 1.7L12 16.5l-1.7-5.1L5 9.7l5.3-1.7Z" />
      <path d="m18.5 15 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8Z" />
    </>
  ),
  bell: (
    <>
      <path d="M18 8.5a6 6 0 1 0-12 0c0 5.5-2.2 6.5-2.2 6.5h16.4S18 14 18 8.5Z" />
      <path d="M10.2 19a2 2 0 0 0 3.6 0" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20v-1.4A4.6 4.6 0 0 1 9.6 14h4.8a4.6 4.6 0 0 1 4.6 4.6V20" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 1.8" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  arrowLeft: <path d="M19 12H5m6 6-6-6 6-6" />,
  layout: (
    <>
      <rect x="3.5" y="4" width="17" height="16" rx="2.5" />
      <path d="M3.5 9.5h17M9.5 9.5V20" />
    </>
  ),
  play: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m10 8.5 5 3.5-5 3.5Z" />
    </>
  ),
  fileText: (
    <>
      <path d="M14 3.5H6.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V9Z" />
      <path d="M14 3.5V9h5.5M8 13h8M8 16.5h5" />
    </>
  ),
  award: (
    <>
      <circle cx="12" cy="9" r="5.5" />
      <path d="m8.5 13.5-1.3 7 4.8-2.6 4.8 2.6-1.3-7" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m15.5 8.5-2 5-5 2 2-5Z" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19 12a7.4 7.4 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7.5 7.5 0 0 0-2-1.2L14.2 3h-4.4l-.4 2.7a7.5 7.5 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5a7.4 7.4 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-1a7.5 7.5 0 0 0 2 1.2l.4 2.7h4.4l.4-2.7a7.5 7.5 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2Z" />
    </>
  ),
  megaphone: (
    <>
      <path d="M4 10.5v3l3 .8V9.7Z" />
      <path d="M7 9.7 18 5v14L7 14.3Z" />
      <path d="M9 15.2V19a1.5 1.5 0 0 0 1.5 1.5h1L10.5 16" />
    </>
  ),
  ticket: (
    <>
      <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4Z" />
      <path d="M13 5v2M13 11v2M13 17v2" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3.5 8.5 4.5L12 12.5 3.5 8Z" />
      <path d="m4.5 12 7.5 4 7.5-4M4.5 16l7.5 4 7.5-4" />
    </>
  ),
  lifeBuoy: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="m6 6 3.5 3.5M14.5 14.5 18 18M18 6l-3.5 3.5M9.5 14.5 6 18" />
    </>
  ),
};

export default function Icon({
  name,
  className = "h-5 w-5",
  strokeWidth = 1.8,
  ...props
}: Omit<SVGProps<SVGSVGElement>, "name"> & {
  name: IconName;
  strokeWidth?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      {PATHS[name]}
    </svg>
  );
}
