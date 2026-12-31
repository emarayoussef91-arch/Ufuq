type UfuqLogoProps = {
  size?: "sm" | "md" | "lg";
  className?: string;
};

const sizeMap = {
  sm: "h-9 w-9 rounded-xl",
  md: "h-10 w-10 rounded-xl",
  lg: "h-12 w-12 rounded-uf-xl",
};

/**
 * Refined Ufuq brand mark:
 * Open book wings (knowledge) + turquoise horizon (future & growth)
 * + rising gold sun (ambition & clarity).
 * Works crisply across Arabic & English contexts, light & dark themes.
 */
export default function UfuqLogo({ size = "sm", className = "" }: UfuqLogoProps) {
  return (
    <span
      aria-hidden="true"
      className={`group/logo relative inline-grid shrink-0 place-items-center overflow-hidden bg-[linear-gradient(140deg,#0d192f_0%,#1c4fd6_48%,#246afd_76%,#21b8a6_115%)] shadow-[0_10px_24px_-10px_rgba(36,106,253,0.72),0_0_0_1px_rgba(94,221,210,0.22),inset_0_1px_0_rgba(255,255,255,0.28)] transition-[transform,box-shadow] duration-200 ease-uf hover:scale-[1.04] hover:shadow-[0_14px_28px_-10px_rgba(36,106,253,0.82),0_0_0_1px_rgba(94,221,210,0.42),inset_0_1px_0_rgba(255,255,255,0.38)] ${sizeMap[size]} ${className}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_75%_20%,rgba(94,221,210,0.35),transparent_58%)]"
      />
      <svg
        viewBox="0 0 36 36"
        className="relative h-[70%] w-[70%]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        focusable="false"
      >
        {/* Rising golden sun of knowledge */}
        <circle cx="18" cy="12" r="3.2" fill="#F2B84B" />
        {/* Warm horizon glow arc */}
        <path
          d="M10.5 17a7.8 7.8 0 0 1 15 0"
          stroke="#FDE68A"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeOpacity="0.95"
        />
        {/* Open book / ascending horizon wings */}
        <path
          d="M6.2 24.4c3.6-2.7 7.8-2.9 11.8-.3 4-2.6 8.2-2.4 11.8.3"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Forward turquoise horizon line (growth & future) */}
        <path
          d="M9.4 28.4c2.8-1.7 5.7-1.8 8.6 0 2.9-1.8 5.8-1.7 8.6 0"
          stroke="#5EDDD2"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
