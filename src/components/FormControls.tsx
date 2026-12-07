"use client";

import { useEffect, useId, useRef, useState } from "react";
import { IconCheck, IconChevronDown } from "@/components/Icons";

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
  size?: "md" | "sm";
}

export function ToggleSwitch({
  checked,
  onChange,
  ariaLabel,
  size = "md",
}: ToggleSwitchProps) {
  const isSm = size === "sm";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]/50 ${
        isSm ? "h-5 w-9" : "h-6 w-10"
      } ${
        checked
          ? "border-[var(--brand)] bg-[var(--brand)]"
          : "border-[var(--border-strong)] bg-[var(--surface-raised)]"
      }`}
    >
      <span
        className={`pointer-events-none block rounded-full transition-transform ${
          isSm ? "h-3.5 w-3.5" : "h-4 w-4"
        } ${
          checked
            ? `${isSm ? "translate-x-[17px]" : "translate-x-[19px]"} bg-[var(--brand-on)]`
            : "translate-x-[3px] bg-[var(--fg-muted)]"
        }`}
      />
    </button>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  labelId?: string;
}

export function CustomSelect({
  value,
  onChange,
  options,
  placeholder = "Odaberi...",
  labelId,
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selected = options.find((o) => o.value === value) ?? null;

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function handleTriggerKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const idx = options.findIndex((o) => o.value === value);
      const delta = e.key === "ArrowDown" ? 1 : -1;
      const nextIdx = (idx + delta + options.length) % options.length;
      const nextOpt = options[nextIdx];
      if (nextOpt) onChange(nextOpt.value);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-labelledby={labelId}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-[var(--surface)] px-3 py-2 text-left text-sm transition focus-visible:outline-none ${
          open
            ? "border-[var(--brand)]"
            : "border-[var(--border)] hover:border-[var(--border-strong)]"
        }`}
      >
        <span
          className={`truncate ${
            selected && selected.value !== ""
              ? "text-[var(--fg)]"
              : "text-[var(--fg-muted)]"
          }`}
        >
          {selected ? selected.label : placeholder}
        </span>
        <IconChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--fg-subtle)] transition-transform ${
            open ? "rotate-180 text-[var(--fg-muted)]" : ""
          }`}
        />
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-labelledby={labelId}
          className="absolute left-0 right-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--surface-raised)] p-1 shadow-xl"
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <li key={opt.value || "__empty__"} role="option" aria-selected={active}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition ${
                    active
                      ? "bg-[var(--brand-soft)] font-medium text-[var(--brand-fg)]"
                      : "text-[var(--fg)] hover:bg-[var(--surface)]"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {active && (
                    <IconCheck className="h-3.5 w-3.5 shrink-0 text-[var(--brand-fg)]" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
