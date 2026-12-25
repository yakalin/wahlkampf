/**
 * Einfache Sprache: Anzeige-Einstellung.
 *
 * - `preference`: Wahl im Solo-Rundgang (lokal gespeichert, keine personenbezogenen Daten).
 * - `sessionOverride`: Im Gruppenmodus gibt der Host die Sprache für Beamer UND alle Handys vor
 *   (Session-Option `plainLanguage`); solange eine Session läuft, gilt diese Vorgabe.
 */
import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface PlainLanguageState {
  preference: boolean;
  sessionOverride: boolean | null;
  setPreference(v: boolean): void;
  setSessionOverride(v: boolean | null): void;
}

export const usePlainLanguageStore = create<PlainLanguageState>()(
  persist(
    (set) => ({
      preference: false,
      sessionOverride: null,
      setPreference: (preference) => set({ preference }),
      setSessionOverride: (sessionOverride) => set({ sessionOverride }),
    }),
    {
      name: 'plenum-lang-v1',
      version: 1,
      // nur die eigene Wahl speichern, nie die Session-Vorgabe
      partialize: (s) => ({ preference: s.preference }),
    },
  ),
);

/** Ist Einfache Sprache gerade aktiv? */
export function usePlainLanguage(): boolean {
  return usePlainLanguageStore((s) => s.sessionOverride ?? s.preference);
}

/**
 * Übernimmt im Gruppenmodus die Session-Vorgabe (Host-Bildschirm und Teilnehmer-Handys).
 * `value === undefined` (keine Session) → eigene Wahl gilt wieder.
 */
export function useSessionPlainLanguage(value: boolean | undefined) {
  const setSessionOverride = usePlainLanguageStore((s) => s.setSessionOverride);
  useEffect(() => {
    setSessionOverride(value === undefined ? null : value);
  }, [value, setSessionOverride]);
  useEffect(() => () => setSessionOverride(null), [setSessionOverride]);
}
