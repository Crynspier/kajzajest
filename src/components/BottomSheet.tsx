"use client";

import { useEffect, type ReactNode } from "react";
import { IconX } from "@/components/Icons";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-t-2xl border-t border-[var(--border-strong)] bg-[var(--surface)] px-5 pb-6 pt-3 text-[var(--fg)] transition-transform md:max-w-md md:rounded-2xl md:border md:pb-5">
        {/* Drag handle (mobile) */}
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-[var(--border-strong)] md:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-lg font-bold leading-snug text-[var(--fg)]">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[var(--fg-muted)]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zatvori"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] text-[var(--fg-muted)] transition hover:text-[var(--fg)]"
          >
            <IconX className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-4 max-h-[75dvh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
