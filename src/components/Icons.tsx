"use client";

import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const base: IconProps = {
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
};

export function IconPulse(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M1.5 8.5h3l2-5 3 9 2-4h3" />
    </svg>
  );
}

export function IconMenuBoard(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="2.5" y="2" width="11" height="12" rx="1.75" />
      <path d="M5 5.5h6M5 8.25h6M5 11h3.5" />
    </svg>
  );
}

export function IconBars(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M2 13.5h12" />
      <path d="M3.5 13.5V8.5H6v5M6.75 13.5V3.5h2.5v10M10 13.5V6.5h2.5v7" />
    </svg>
  );
}

export function IconPerson(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="8" cy="5.25" r="2.6" />
      <path d="M2.75 13.5c.85-2.6 2.9-3.75 5.25-3.75s4.4 1.15 5.25 3.75" />
    </svg>
  );
}

export function IconInfoCircle(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 7.25v3.5M8 4.8h.01" />
    </svg>
  );
}

export function IconSun(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="8" cy="8" r="2.75" />
      <path d="M8 1.5v1.4M8 13.1v1.4M1.5 8h1.4M13.1 8h1.4M3.4 3.4l1 1M11.6 11.6l1 1M12.6 3.4l-1 1M4.4 11.6l-1 1" />
    </svg>
  );
}

export function IconMoon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M12.9 10.1A5.25 5.25 0 0 1 5.9 3.1a5.25 5.25 0 1 0 7 7Z" />
    </svg>
  );
}

export function IconShare(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M8 9.75V2.25M5.25 5 8 2.25 10.75 5" />
      <path d="M3 9.25v3a1.5 1.5 0 0 0 1.5 1.5h7a1.5 1.5 0 0 0 1.5-1.5v-3" />
    </svg>
  );
}

export function IconRefresh(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M13 8a5 5 0 1 1-1.35-3.42" />
      <path d="M13 2.5v2.75h-2.75" />
    </svg>
  );
}

export function IconPin(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M8 14s4.5-3.85 4.5-7.25a4.5 4.5 0 1 0-9 0C3.5 10.15 8 14 8 14Z" />
      <circle cx="8" cy="6.75" r="1.4" />
    </svg>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3 8.5 6.4 12 13 4.5" />
    </svg>
  );
}

export function IconX(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}

export function IconPlus(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}

export function IconSearch(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="7.2" cy="7.2" r="4.4" />
      <path d="m10.5 10.5 3 3" />
    </svg>
  );
}

export function IconLock(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="3.25" y="7" width="9.5" height="6.5" rx="1.5" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

export function IconStar({ filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <svg
      {...base}
      fill={filled ? "currentColor" : "none"}
      {...props}
    >
      <path d="m8 2 1.75 3.7 4.05.52-2.96 2.82.74 4.01L8 11.12 4.42 13.05l.74-4.01L2.2 6.22l4.05-.52L8 2Z" />
    </svg>
  );
}

export function IconArrowLeft(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M13 8H3M6.5 4.5 3 8l3.5 3.5" />
    </svg>
  );
}

export function IconArrowUpRight(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M4.5 11.5 11.5 4.5M6 4.5h5.5V10" />
    </svg>
  );
}

export function IconChevronRight(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M6 3.5 10.5 8 6 12.5" />
    </svg>
  );
}

export function IconChevronDown(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3.5 6 8 10.5 12.5 6" />
    </svg>
  );
}

export function IconUndo(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M4.5 6.5H10a3.25 3.25 0 1 1 0 6.5H7" />
      <path d="M6.75 4 4.25 6.5 6.75 9" />
    </svg>
  );
}

export function IconDownload(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M8 2.5v7.5M5.25 7.25 8 10l2.75-2.75" />
      <path d="M3 12.5h10" />
    </svg>
  );
}

export function IconPalette(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="8" cy="8" r="5.75" />
      <circle cx="5.75" cy="6.75" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="8" cy="5.25" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="10.25" cy="6.75" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="9.75" cy="10" r="1.15" />
    </svg>
  );
}

export function IconLogout(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M6.5 2.75H4a1.25 1.25 0 0 0-1.25 1.25v8A1.25 1.25 0 0 0 4 13.25h2.5" />
      <path d="M10.25 5.25 13 8l-2.75 2.75M13 8H6.5" />
    </svg>
  );
}

export function IconFlame(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M8.5 2.2c.6 2.4-1.4 3.4-1.4 5.2 0 .9.7 1.6 1.5 1.6 1 0 1.6-.9 1.6-2 1.6 1.2 2.3 2.7 2.3 4.3a4.5 4.5 0 1 1-9 0c0-2.6 2.1-4.8 5-9.1Z" />
    </svg>
  );
}

/* Official brand marks */
export function BrandGoogle(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" {...props}>
      <path
        fill="currentColor"
        d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.24-.94 2.29-2 2.99v2.48h3.24c1.9-1.75 2.99-4.32 2.99-7.39 0-.67-.06-1.34-.18-2Z"
      />
      <path
        fill="currentColor"
        opacity="0.82"
        d="M12.17 21.5c2.7 0 4.96-.9 6.62-2.43l-3.24-2.48c-.9.6-2.04.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.24v2.56A10 10 0 0 0 12.17 21.5Z"
      />
      <path
        fill="currentColor"
        opacity="0.65"
        d="M6.58 13.43a6 6 0 0 1 0-3.86V7.01H3.24a10 10 0 0 0 0 8.98l3.34-2.56Z"
      />
      <path
        fill="currentColor"
        opacity="0.92"
        d="M12.17 5.45c1.47 0 2.79.51 3.83 1.5l2.87-2.87C17.12 2.45 14.86 1.5 12.17 1.5a10 10 0 0 0-8.93 5.51l3.34 2.56c.79-2.36 2.99-4.12 5.59-4.12Z"
      />
    </svg>
  );
}

export function BrandDiscord(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.2 18.2 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.4C.6 9.1-.2 13.7.2 18.2a20 20 0 0 0 6 3l1.3-2.1a13 13 0 0 1-2-.9l.5-.4a14.1 14.1 0 0 0 12 0l.5.4a13 13 0 0 1-2 .9l1.3 2.1a20 20 0 0 0 6-3c.5-5.2-.8-9.7-3.5-13.8ZM8.4 15.4c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4c1.2 0 2.2 1.1 2.1 2.4 0 1.3-.9 2.4-2.1 2.4Zm7.2 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4c1.2 0 2.2 1.1 2.1 2.4 0 1.3-.9 2.4-2.1 2.4Z" />
    </svg>
  );
}

export function BrandGitHub(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.38v-1.49c-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.4 7.4 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}
