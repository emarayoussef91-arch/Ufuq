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
 * Custom Ufuq brand mark: open book / horizon wings + rising sun
 * in the Hybrid Premium brand gradient + amber palette.
 */
export default function UfuqLogo({ size = "sm", className = "" }: UfuqLogoProps) {
  return (
    <span
      aria-hidden="true"
      className={`inline-grid shrink-0 place-items-center bg-[linear-gradient(135deg,#246bfd_0%,#4c7dff_45%,#6d5df6_100%)] shadow-[0_10px_22px_-10px_rgba(36,107,253,0.65),inset_0_1px_0_rgba(255,255,255,0.25)] ${sizeMap[size]} ${className}`}
    >
      <svg
        viewBox="0 0 36 36"
        className="h-[68%] w-[68%]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        focusable="false"
      >
        {/* Rising horizon sun */}
        <circle cx="18" cy="11.5" r="3.4" fill="#FBBF24" />
        {/* Horizon arc / rays */}
        <path
          d="M11 16.2a7.5 7.5 0 0 1 14 0"
          stroke="#FDE68A"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        {/* Open book / wings forming the horizon */}
        <path
          d="M6.5 24.5c3.5-2.6 7.5-2.8 11.5-.3 4-2.5 8-2.3 11.5.3"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M9 28c2.9-1.8 5.9-1.9 9 0 3.1-1.9 6.1-1.8 9 0"
          stroke="#E0E7FF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
