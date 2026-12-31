type IconKey =
  | "calculator"
  | "atom"
  | "flask"
  | "dna"
  | "microscope"
  | "book"
  | "language"
  | "landmark"
  | "globe"
  | "brain"
  | "code"
  | "default";

const ALIASES: Record<string, IconKey> = {
  calculator: "calculator",
  math: "calculator",
  "📐": "calculator",
  atom: "atom",
  physics: "atom",
  "⚛️": "atom",
  "⚛": "atom",
  flask: "flask",
  chemistry: "flask",
  "🧪": "flask",
  dna: "dna",
  biology: "dna",
  "🧬": "dna",
  microscope: "microscope",
  science: "microscope",
  sciences: "microscope",
  "🔬": "microscope",
  book: "book",
  arabic: "book",
  "📖": "book",
  "📘": "book",
  language: "language",
  languages: "language",
  english: "language",
  french: "language",
  "🇬🇧": "language",
  "🇫🇷": "language",
  landmark: "landmark",
  history: "landmark",
  "🏛️": "landmark",
  "🏛": "landmark",
  globe: "globe",
  geography: "globe",
  "🌍": "globe",
  "🌐": "globe",
  brain: "brain",
  philosophy: "brain",
  "🧠": "brain",
  code: "code",
  programming: "code",
  "💻": "code",
};

function resolveIconKey(icon?: string | null, slug?: string | null): IconKey {
  const fromIcon = icon?.trim().toLowerCase();
  if (fromIcon && ALIASES[fromIcon]) return ALIASES[fromIcon];
  const fromSlug = slug?.trim().toLowerCase();
  if (fromSlug && ALIASES[fromSlug]) return ALIASES[fromSlug];
  return "default";
}

type CategoryIconProps = {
  icon?: string | null;
  slug?: string | null;
  className?: string;
};

/**
 * Maps stored category icon identifiers (e.g. "calculator", "atom", "code")
 * or category slugs to consistent inline SVG icons.
 * Never outputs raw English identifier strings.
 */
export default function CategoryIcon({ icon, slug, className = "h-5 w-5" }: CategoryIconProps) {
  const key = resolveIconKey(icon, slug);
  const shared = {
    className: `${className} shrink-0`,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.85,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    focusable: false,
  };

  switch (key) {
    case "calculator":
      return (
        <svg {...shared}>
          <rect x="4" y="2" width="16" height="20" rx="2.5" />
          <path d="M8 6h8" />
          <path d="M8 11h.01M12 11h.01M16 11h.01" />
          <path d="M8 15h.01M12 15h.01M16 15v3" />
          <path d="M8 18h4" />
        </svg>
      );
    case "atom":
      return (
        <svg {...shared}>
          <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
          <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(0 12 12)" />
          <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(60 12 12)" />
          <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(120 12 12)" />
        </svg>
      );
    case "flask":
      return (
        <svg {...shared}>
          <path d="M10 3h4" />
          <path d="M10 3v5.5L4.8 18a2 2 0 0 0 1.75 3h10.9a2 2 0 0 0 1.75-3L14 8.5V3" />
          <path d="M7.5 14h9" />
        </svg>
      );
    case "dna":
      return (
        <svg {...shared}>
          <path d="M6 3c0 5 12 5 12 10s-12 5-12 8" />
          <path d="M18 3c0 5-12 5-12 10s12 5 12 8" />
          <path d="M8 6.5h8M7 10h10M7 14h10M8 17.5h8" />
        </svg>
      );
    case "microscope":
      return (
        <svg {...shared}>
          <path d="M6 18h8" />
          <path d="M3 22h18" />
          <path d="M14 22a7 7 0 1 0 0-14h-1" />
          <path d="M9 14h2" />
          <path d="M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2Z" />
          <path d="M12 6V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3" />
        </svg>
      );
    case "book":
      return (
        <svg {...shared}>
          <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H10a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4.5A2.5 2.5 0 0 1 2 19.5Z" />
          <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H14a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h5.5A2.5 2.5 0 0 1 22 19.5Z" />
        </svg>
      );
    case "language":
      return (
        <svg {...shared}>
          <path d="m5 8 6 6" />
          <path d="m4 14 6-6 2-3" />
          <path d="M2 5h12" />
          <path d="M7 2h1" />
          <path d="m22 22-5-10-5 10" />
          <path d="M14 18h6" />
        </svg>
      );
    case "landmark":
      return (
        <svg {...shared}>
          <path d="M3 21h18" />
          <path d="M4 18h16" />
          <path d="m12 3 9 5H3l9-5Z" />
          <path d="M6 10v8M10 10v8M14 10v8M18 10v8" />
        </svg>
      );
    case "globe":
      return (
        <svg {...shared}>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18" />
          <path d="M12 3a13.5 13.5 0 0 0 0 18 13.5 13.5 0 0 0 0-18Z" />
        </svg>
      );
    case "brain":
      return (
        <svg {...shared}>
          <path d="M9.5 4A3.5 3.5 0 0 0 6 7.5c0 .3.04.6.11.88A3.5 3.5 0 0 0 4 11.5c0 1.24.64 2.33 1.6 2.95A3.5 3.5 0 0 0 9 19a3 3 0 0 0 3-3V6.5A2.5 2.5 0 0 0 9.5 4Z" />
          <path d="M14.5 4A3.5 3.5 0 0 1 18 7.5c0 .3-.04.6-.11.88A3.5 3.5 0 0 1 20 11.5c0 1.24-.64 2.33-1.6 2.95A3.5 3.5 0 0 1 15 19a3 3 0 0 1-3-3V6.5A2.5 2.5 0 0 1 14.5 4Z" />
        </svg>
      );
    case "code":
      return (
        <svg {...shared}>
          <path d="m8 7-5 5 5 5" />
          <path d="m16 7 5 5-5 5" />
          <path d="m14 4-4 16" />
        </svg>
      );
    default:
      return (
        <svg {...shared}>
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
        </svg>
      );
  }
}
