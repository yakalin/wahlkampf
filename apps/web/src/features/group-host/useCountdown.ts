import { useEffect, useState } from 'react';

export interface Countdown {
  /** Millisekunden bis zum Ende (0, wenn abgelaufen oder kein Timer) */
  remainingMs: number;
  /** Gerundete Restsekunden (nach oben) */
  seconds: number;
  /** true, wenn ein endsAt gesetzt ist */
  active: boolean;
  /** true, wenn ein endsAt gesetzt und erreicht ist */
  expired: boolean;
}

/** Countdown auf Basis eines Server-Zeitstempels (`endsAt`, ms seit Epoche). */
export function useCountdown(endsAt: number | null | undefined): Countdown {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt == null) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [endsAt]);

  if (endsAt == null) {
    return { remainingMs: 0, seconds: 0, active: false, expired: false };
  }
  const remainingMs = Math.max(0, endsAt - now);
  return {
    remainingMs,
    seconds: Math.ceil(remainingMs / 1000),
    active: true,
    expired: remainingMs <= 0,
  };
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}
