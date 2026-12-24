/**
 * Zeitgesteuerte Sound-/Requisiten-Cues der Sieger-Animationen (Runde 4: Besitz des Victory-Agents).
 * Wird von stage.ts (updateVictory) pro Frame aufgerufen, solange die Sieger-Animation läuft.
 */
import type { VictoryTemplate } from '@wk/content-schema';

export interface VictoryCueContext {
  /** Cue genau einmal auslösen, sobald `condition` wahr ist (Name → sfx.ts / onCue) */
  cueOnce(key: string, condition: boolean, cue: string): void;
  /** Pilotenausrüstung der Sieger ein-/ausblenden (Caricature) */
  setPilotGear(on: boolean): void;
}

export function updateVictoryCues(
  template: VictoryTemplate,
  elapsed: number,
  ctx: VictoryCueContext,
): void {
  const { cueOnce } = ctx;
  if (template === 'pilot_flyby' && elapsed > 0.3) ctx.setPilotGear(true);
  if (template === 'pilot_flyby') {
    cueOnce('plane-1', elapsed >= 0.9, 'plane');
    cueOnce('plane-2', elapsed >= 2.8, 'plane');
    cueOnce('plane-3', elapsed >= 4.6, 'plane');
  } else if (template === 'deadpan_doppelwumms') {
    cueOnce('wumms-1', elapsed >= 2.0, 'wumms');
    cueOnce('wumms-2', elapsed >= 3.0, 'wumms');
  } else if (template === 'alphorn') {
    cueOnce('horn-1', elapsed >= 0.42, 'alphorn');
    cueOnce('horn-2', elapsed >= 2.8, 'alphorn');
    const bellTimes = [1.25, 1.72, 2.18, 3.65, 4.15, 4.6];
    bellTimes.forEach((bt, i) => cueOnce(`bell-${i}`, elapsed >= bt, 'cowbell'));
  } else if (template === 'selfie_viral') {
    cueOnce('shutter-1', elapsed >= 0.4, 'shutter');
    cueOnce('shutter-2', elapsed >= 1.75, 'shutter');
    cueOnce('shutter-3', elapsed >= 3.2, 'shutter');
  } else if (template === 'kitchen_table') {
    cueOnce('table-pop', elapsed >= 0.12, 'pop');
  } else {
    cueOnce('dance-1', elapsed >= 0.15, 'party');
  }
}
