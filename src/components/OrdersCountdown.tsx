"use client";

import { useEffect, useState } from "react";
import { getZagrebInstantMs } from "@/lib/schedule";

interface OrdersCountdownProps {
  zagrebDate: string;
  endTime: string; // HH:MM in Europe/Zagreb
  onExpire?: () => void;
}

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (h > 0) {
    return `${h}:${pad(m)}:${pad(s)}`;
  }
  return `${pad(m)}:${pad(s)}`;
}

export function OrdersCountdown({
  zagrebDate,
  endTime,
  onExpire,
}: OrdersCountdownProps) {
  const targetMs = getZagrebInstantMs(zagrebDate, endTime);
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    Math.max(0, targetMs - Date.now())
  );

  useEffect(() => {
    let expiredFired = false;
    const tick = () => {
      const diff = targetMs - Date.now();
      if (diff <= 0) {
        setRemainingMs(0);
        if (!expiredFired) {
          expiredFired = true;
          onExpire?.();
        }
      } else {
        setRemainingMs(diff);
      }
    };

    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [targetMs, onExpire]);

  return (
    <span className="font-mono-num tabular whitespace-nowrap">
      {formatRemaining(remainingMs)}
    </span>
  );
}
