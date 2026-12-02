"use client";

import { Lock } from "lucide-react";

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
        ? "h-14 w-14 text-lg"
        : "h-10 w-10 text-sm";

  if (isAnonymous) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#18181C] text-zinc-400 ${dims}`}
        title="Anonimni profil"
      >
        <Lock className={size === "lg" ? "h-5 w-5" : "h-3.5 w-3.5"} />
      </div>
    );
  }

  if (imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={imageUrl}
        alt={name}
        className={`shrink-0 rounded-full border border-white/10 object-cover ${dims}`}
        referrerPolicy="no-referrer"
      />
    );
  }

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "KZ";

  return (
    <div
      className={`accent-pill flex shrink-0 items-center justify-center rounded-full font-semibold ${dims}`}
    >
      {initials}
    </div>
  );
}
