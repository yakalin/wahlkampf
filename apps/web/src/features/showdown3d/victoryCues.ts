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

/** Landezeitpunkte der Wärmepumpen (auch in HeatPumpRain.tsx verwendet). */
export const HEAT_PUMP_LANDINGS = [0.9, 1.45, 2.0, 2.55, 3.1] as const;
/** Einschlagzeitpunkt des Mietendeckels (auch in RentCapSmash.tsx verwendet). */
export const RENT_CAP_SLAM_AT = 1.72;
/** Piraten-Scholz: Augenklappe, Hut-Anflug/-Landung (auch in PirateScholz.tsx verwendet). */
export const PIRATE_PATCH_AT = 0.78;
export const PIRATE_HAT_AT = 1.32;
export const PIRATE_HAT_LAND = 1.54;
/** Zeitpunkte der beiden trockenen „WUMMS!“-Puffs (auch in PirateScholz.tsx verwendet). */
export const PIRATE_POPS = [4.05, 4.6] as const;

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
  } else if (template === 'deportation_flight') {
    cueOnce('jet-approach', elapsed >= 0.1, 'jet');
    cueOnce('cabin-door', elapsed >= 1.15, 'door');
    [1.78, 2.12, 2.46, 2.8].forEach((bt, i) => cueOnce(`board-${i}`, elapsed >= bt, 'poof'));
    cueOnce('jet-takeoff', elapsed >= 3.75, 'jet');
  } else if (template === 'money_rain') {
    cueOnce('cash-start', elapsed >= 0.2, 'cash');
    cueOnce('case-thud', elapsed >= 1.25, 'thud');
    cueOnce('files-thud', elapsed >= 1.92, 'thud');
    cueOnce('cash-mid', elapsed >= 2.0, 'cash');
    [2.55, 3.15, 3.75, 4.35].forEach((st, i) => cueOnce(`stamp-${i}`, elapsed >= st, 'stamp'));
    cueOnce('cash-late', elapsed >= 4.0, 'cash');
  } else if (template === 'pirate_patch') {
    cueOnce('gull-1', elapsed >= 0.4, 'gull');
    cueOnce('flag', elapsed >= 0.22, 'paper');
    cueOnce('patch', elapsed >= PIRATE_PATCH_AT, 'poof');
    cueOnce('hat-bell', elapsed >= PIRATE_HAT_LAND, 'shipBell');
    cueOnce('chest', elapsed >= 2.0, 'pop');
    cueOnce('coins', elapsed >= 2.25, 'cash');
    cueOnce('gull-2', elapsed >= 2.85, 'gull');
    PIRATE_POPS.forEach((pt, i) => cueOnce(`drypop-${i}`, elapsed >= pt, 'drypop'));
  } else if (template === 'heat_pump_rain') {
    cueOnce('fan-whirr', elapsed >= 0.15, 'fan');
    HEAT_PUMP_LANDINGS.forEach((lt, i) => cueOnce(`pump-thud-${i}`, elapsed >= lt, 'clank'));
    cueOnce('fan-whirr-2', elapsed >= 2.2, 'fan');
  } else if (template === 'rent_cap_smash') {
    cueOnce('building-rise', elapsed >= 0.15, 'pop');
    cueOnce('lid-slam', elapsed >= RENT_CAP_SLAM_AT, 'lidSlam');
    cueOnce('tags-fly', elapsed >= 2.0, 'paper');
    [2.35, 2.85, 3.35, 3.85, 4.4].forEach((ht, i) => cueOnce(`heart-${i}`, elapsed >= ht, 'heart'));
  } else {
    cueOnce('dance-1', elapsed >= 0.15, 'party');
  }
}
