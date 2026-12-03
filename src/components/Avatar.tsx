"use client";

import { IconLock } from "@/components/Icons";

interface AvatarProps {
  name: string;
  imageUrl?: string | null;
  isAnonymous?: boolean;
  size?: "sm" | "md" | "lg";
}

export function Avatar({
  name,
  imageUrl,
  isAnonymous = false,
  size = "md",
}: AvatarProps) {
  const dims =
    size === "sm"
      ? "h-8 w-8 text-xs"
      : size === "lg"
        ? "h-12 w-12 text-base"
        : "h-10 w-10 text-sm";

  if (isAnonymous) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-raised)] text-[var(--fg-muted)] ${dims}`}
        title="Anonimni profil"
      >
        <IconLock className={size === "lg" ? "h-4 w-4" : "h-3.5 w-3.5"} />
      </div>
    );
  }

  if (imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={imageUrl}
        alt={name}
        className={`shrink-0 rounded-full border border-[var(--border-strong)] object-cover ${dims}`}
        referrerPolicy="no-referrer"
      />
    );
  }

  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "KZ";

  return (
    <div
      className={`accent-pill flex shrink-0 items-center justify-center rounded-full font-display font-bold ${dims}`}
    >
      {initials}
    </div>
  );
}
