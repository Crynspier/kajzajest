"use client";

interface BrandLogoProps {
  className?: string;
}

/**
 * Dynamic Kajzajest mark — adapts instantly to the active CSS accent theme
 * (--brand, --brand-fg, --brand-soft, --surface).
 */
export function BrandLogo({ className = "h-9 w-9" }: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Kajzajest logo"
    >
      {/* Rounded dark container tinted softly by active accent */}
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="11"
        fill="var(--surface-raised)"
        stroke="var(--brand-border)"
        strokeWidth="1.25"
      />
      <rect
        x="1.75"
        y="1.75"
        width="36.5"
        height="36.5"
        rx="10.25"
        fill="var(--brand-soft)"
      />

      {/* Rising steam lines (subtle, balanced) */}
      <path
        d="M15.5 14.5C15.5 12.7 16.8 12.2 16.8 10.5"
        stroke="var(--brand-fg)"
        strokeWidth="1.7"
        strokeLinecap="round"
        opacity="0.9"
      />
      <path
        d="M20 13.5C20 11.4 21.3 10.9 21.3 9"
        stroke="var(--brand-fg)"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M24.5 14.5C24.5 12.7 25.8 12.2 25.8 10.5"
        stroke="var(--brand-fg)"
        strokeWidth="1.7"
        strokeLinecap="round"
        opacity="0.9"
      />

      {/* Minimalist cloche / warm dish dome */}
      <path
        d="M11 24.5C11 19.53 15.03 15.5 20 15.5C24.97 15.5 29 19.53 29 24.5"
        fill="var(--brand)"
        fillOpacity="0.22"
        stroke="var(--brand-fg)"
        strokeWidth="1.85"
        strokeLinecap="round"
      />

      {/* Crisp cafeteria tray base ("tacna") */}
      <path
        d="M8.5 25.5H31.5"
        stroke="var(--brand-fg)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M11.5 29H28.5"
        stroke="var(--brand)"
        strokeWidth="1.85"
        strokeLinecap="round"
      />

      {/* Live indicator dot */}
      <circle cx="31.5" cy="8.5" r="2.75" fill="var(--brand)" />
      <circle cx="31.5" cy="8.5" r="1.25" fill="var(--brand-fg)" />
    </svg>
  );
}
