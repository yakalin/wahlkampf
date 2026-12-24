import type { ShowdownFighterInput } from '@wk/game-logic';

/**
 * Öffentliche Schnittstelle der Showdown-Bühne. Wird genutzt von:
 *  - Solo: routes/Plenary.tsx (Plenarsaal → Showdown → Auswertung)
 *  - Gruppe: features/group-host/HostStage.tsx (Phase "showdown", eingebettet auf dem Beamer)
 *
 * Die Bühne ist rein visuell: Ausgang, Platzierungen und eingeblendete Werte kommen
 * ausschließlich aus dem deterministischen ShowdownScript (@wk/game-logic).
 */
export interface ShowdownStageProps {
  /** Ergebnisse je Partei (Solo: fromPartyMatches, Gruppe: fromGroupMatches) */
  inputs: ShowdownFighterInput[];
  /** Seed für die Choreografie (gleiches Ergebnis → gleiche Show) */
  seed: string;
  /** 'person' = Karikaturen, 'logo' = neutrale Partei-Dummies */
  fighterMode: 'person' | 'logo';
  /** Wird aufgerufen, wenn die Show zu Ende ist (oder übersprungen wurde) */
  onFinished: () => void;
  /** Ton initial an? (Autoplay-Policy: erst nach Nutzerinteraktion) */
  sound?: boolean;
  /** Steuerleiste (Ton, Tempo, Überspringen) anzeigen – im Host-Modus steuert ggf. der Host */
  controls?: boolean;
  /**
   * Kampf im Vollbild (fix über dem ganzen Browserfenster, Standard true).
   * Bei false wird die Bühne weiterhin eingebettet (aspect-video) dargestellt.
   */
  fullscreen?: boolean;
  className?: string;
}
