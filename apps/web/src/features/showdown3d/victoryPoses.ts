/**
 * Sieger-Animationen (Posen je Vorlage). Runde 4: eigene Datei, Besitz des Victory-Agents.
 * Neue Vorlagen (VictoryTemplate) hier ergänzen; Requisiten/Effekte in VictoryStage.tsx,
 * Sound-Cues in victoryCues.ts.
 */
import type { VictoryTemplate } from '@wk/content-schema';
import { baseGuardPose, clamp01, lerp, type RigPose } from './rig';

export function victoryPose(t: number, template: VictoryTemplate = 'generic_dance', phase = 0): RigPose {
  switch (template) {
    case 'pilot_flyby': {
      const p = baseGuardPose();
      const b = Math.abs(Math.sin(t * 3.4));
      const saluting = t < 0.85 ? 1 - clamp01((t - 0.55) / 0.3) : 0;
      const waving = clamp01((t - 0.85) / 0.3);
      p.offset.y = b * 0.06;
      p.rot.torso = [-0.08, Math.sin(t * 1.8) * 0.18, 0];
      p.rot.head = [-0.16, -Math.sin(t * 1.8) * 0.14, 0];
      // Rechte Hand: Mütze aufsetzen, dann winken
      p.rot.armR = [
        lerp(-2.65 - Math.sin(t * 6.2) * 0.22, -1.55, saluting),
        0.1,
        lerp(0.55, 0.95, saluting),
      ];
      p.rot.forearmR = [lerp(-0.4, -1.85, saluting), 0, 0.12];
      p.rot.armL = [-0.35, -0.05, -0.3];
      p.rot.forearmL = [-0.35, 0, -0.05];
      p.rot.legR = [-0.1 - b * 0.1, 0.05, 0.15];
      p.rot.shinR = [0.22 + b * 0.2, 0, 0];
      p.rot.legL = [-0.1 - b * 0.1, -0.05, -0.15];
      p.rot.shinL = [0.22 + b * 0.2, 0, 0];
      void waving;
      return p;
    }
    case 'deadpan_doppelwumms': {
      const p = baseGuardPose();
      // Regungslos dastehen: Arme locker, aufrechter Stand, kein Wippen
      p.offset.y = 0;
      p.rot.torso = [0.01, 0, 0];
      p.rot.head = [0, 0, 0];
      p.rot.armR = [-0.28, 0.05, 0.2];
      p.rot.forearmR = [-0.2, 0, 0.06];
      p.rot.armL = [-0.28, -0.05, -0.2];
      p.rot.forearmL = [-0.2, 0, -0.06];
      p.rot.legR = [-0.04, 0.04, 0.12];
      p.rot.shinR = [0.08, 0, 0];
      p.rot.legL = [-0.04, -0.04, -0.12];
      p.rot.shinL = [0.08, 0, 0];
      // Zwei knappe Nicksalven zu den Wumms-Explosionen
      const nod = (start: number): number => {
        if (t < start || t > start + 0.34) return 0;
        return Math.sin(((t - start) / 0.34) * Math.PI);
      };
      p.rot.head[0] += (nod(2.02) + nod(3.02)) * 0.3;
      if (t > 3.45) p.offset.y = 0.012 + Math.sin((t - 3.45) * 2.2) * 0.008;
      return p;
    }
    case 'kitchen_table': {
      const p = baseGuardPose();
      p.offset.y = -0.26;
      p.offset.z = 0.02;
      p.rot.pelvis = [0.05, 0, 0];
      p.rot.torso = [0.12, Math.sin(t * 2.4) * 0.16, 0];
      p.rot.head = [0.02, -Math.sin(t * 2.4) * 0.12 + Math.sin(t * 5) * 0.05, 0];
      p.rot.legR = [-1.35, 0.08, 0.16];
      p.rot.shinR = [1.25, 0, 0];
      p.rot.legL = [-1.35, -0.08, -0.16];
      p.rot.shinL = [1.25, 0, 0];
      p.rot.armR = [-0.85 + Math.sin(t * 3.2) * 0.25, 0.15, 0.55 + Math.sin(t * 2.1) * 0.2];
      p.rot.forearmR = [-1.35 + Math.sin(t * 4.1 + 0.7) * 0.35, 0, 0.1];
      p.rot.armL = [-0.8 + Math.sin(t * 2.7 + 1.2) * 0.22, -0.15, -0.55 - Math.sin(t * 2.3) * 0.18];
      p.rot.forearmL = [-1.3 + Math.sin(t * 3.6 + 2.1) * 0.3, 0, -0.1];
      return p;
    }
    case 'alphorn': {
      const p = baseGuardPose();
      const sway = Math.sin(t * 1.4 + phase * 0.1);
      p.offset.y = 0.02 + Math.sin(t * 2.2) * 0.015;
      p.offset.x = sway * 0.035;
      p.rot.pelvis = [0.04, 0, 0];
      p.rot.torso = [-0.12, sway * 0.08, 0];
      p.rot.head = [-0.24, 0, 0];
      p.rot.armR = [-1.75, 0.36, 0.42];
      p.rot.forearmR = [-1.55, 0, 0.25];
      p.rot.armL = [-1.65, -0.32, -0.38];
      p.rot.forearmL = [-1.7, 0, -0.22];
      p.rot.legR = [-0.12, 0.08, 0.16];
      p.rot.shinR = [0.22, 0, 0];
      p.rot.legL = [0.05, -0.08, -0.16];
      p.rot.shinL = [0.22, 0, 0];
      return p;
    }
    case 'selfie_viral': {
      const p = baseGuardPose();
      p.offset.y = Math.abs(Math.sin(t * 3.4)) * 0.05 - 0.02;
      p.offset.x = Math.sin(t * 1.6) * 0.04;
      p.rot.torso = [-0.05, Math.sin(t * 2.2) * 0.2, 0.04];
      p.rot.head = [-0.05, -Math.sin(t * 2.2) * 0.15, 0.12];
      p.rot.armR = [-2.35 + Math.sin(t * 3.1) * 0.12, 0.25, 0.38];
      p.rot.forearmR = [-0.55, 0.15, 0.05];
      p.rot.armL = [-1.9 + Math.sin(t * 6.5) * 0.35, -0.2, -0.75];
      p.rot.forearmL = [-0.4 - Math.sin(t * 6.5) * 0.25, 0, -0.15];
      p.rot.legR = [-0.12, 0.05, 0.16];
      p.rot.shinR = [0.25, 0, 0];
      p.rot.legL = [-0.05, -0.05, -0.15];
      p.rot.shinL = [0.2, 0, 0];
      return p;
    }
    case 'deportation_flight': {
      // Weidel: weist die Gegner freundlich-bestimmt in den Flieger, winkt beim Abflug
      const p = baseGuardPose();
      const bob = Math.abs(Math.sin(t * 2.4)) * 0.03;
      const board = clamp01((t - 1.2) / 0.35) * (1 - clamp01((t - 3.55) / 0.35));
      const wave = clamp01((t - 3.55) / 0.45);
      const sweep = Math.sin(t * 7.4);
      p.offset.y = bob;
      p.rot.torso = [-0.05, -0.16 + sweep * 0.08 * board, 0];
      p.rot.head = [-0.1, -0.25 + sweep * 0.05 * board, 0];
      // Linker Arm zeigt zum Flieger (links), danach Winken
      p.rot.armL = [
        lerp(lerp(-1.15, -1.5 + sweep * 0.14, board), -2.35 + sweep * 0.2, wave),
        -0.18,
        lerp(lerp(-0.9, -1.15, board), -0.62, wave),
      ];
      p.rot.forearmL = [lerp(lerp(-0.75, -0.12, board), -0.35, wave), 0, -0.08];
      // Rechter Arm lädt ein (wischende Bewegung), danach Winken
      p.rot.armR = [
        lerp(lerp(-0.9, -1.25 + sweep * 0.16, board), -2.35 - sweep * 0.2, wave),
        0.18,
        lerp(lerp(0.55, 0.85, board), 0.62, wave),
      ];
      p.rot.forearmR = [lerp(lerp(-1.45, -0.9 + sweep * 0.2, board), -0.35, wave), 0, 0.08];
      p.rot.legR = [-0.08, 0.05, 0.12];
      p.rot.shinR = [0.12, 0, 0];
      p.rot.legL = [-0.08, -0.05, -0.12];
      p.rot.shinL = [0.12, 0, 0];
      return p;
    }
    case 'money_rain': {
      // Merz: breitet die Arme weit aus, fängt den Geldregen auf
      const p = baseGuardPose();
      const open = clamp01(t / 0.45);
      const bounce = Math.abs(Math.sin(t * 3.0));
      const wave = Math.sin(t * 3.4);
      p.offset.y = bounce * 0.05;
      p.offset.x = wave * 0.02;
      p.rot.torso = [-0.12, wave * 0.08, 0];
      p.rot.head = [-0.22, wave * 0.12, 0];
      p.rot.armR = [lerp(-1.0, -0.42, open), 0.05, lerp(0.34, 1.5, open) + wave * 0.05];
      p.rot.forearmR = [lerp(-1.55, -0.55, open), 0, 0.15];
      p.rot.armL = [lerp(-1.08, -0.42, open), -0.05, lerp(-0.38, -1.5, open) - wave * 0.05];
      p.rot.forearmL = [lerp(-1.45, -0.55, open), 0, -0.15];
      p.rot.legR = [-0.08, 0.05, 0.12];
      p.rot.shinR = [0.12, 0, 0];
      p.rot.legL = [-0.08, -0.05, -0.12];
      p.rot.shinL = [0.12, 0, 0];
      return p;
    }
    case 'pirate_patch': {
      // Piraten-Scholz: rechte Hand führt die Augenklappe ans rechte Auge,
      // setzt den Dreispitz auf, dann stolze Pose mit zwei trockenen Nicksalven.
      const p = baseGuardPose();
      const v = (arr: number[]): [number, number, number] => [arr[0] ?? 0, arr[1] ?? 0, arr[2] ?? 0];
      const mix = (a: number[], b: number[], u: number): [number, number, number] => [
        lerp(a[0] ?? 0, b[0] ?? 0, u),
        lerp(a[1] ?? 0, b[1] ?? 0, u),
        lerp(a[2] ?? 0, b[2] ?? 0, u),
      ];
      const restArmR = v([-0.32, 0.06, 0.24]);
      const restForeR = v([-0.28, 0, 0.08]);
      const eyeArm = v([-1.52, 0.46, -0.29]);
      const eyeFore = v([-1.22, -0.45, -0.7]);
      const hatArm = v([-2.2, -0.5, 0.63]);
      const hatFore = v([-1.26, -0.34, -0.64]);
      const hipArmR = v([-0.59, -0.71, 0.22]);
      const hipForeR = v([-2.79, 0.47, 0.33]);
      const restArmL = v([-0.32, -0.06, -0.24]);
      const restForeL = v([-0.28, 0, -0.08]);
      const hipArmL = v([-0.56, 0.54, -0.33]);
      const hipForeL = v([-2.66, -0.37, -0.24]);

      const toEye = clamp01((t - 0.2) / 0.36) * (1 - clamp01((t - 0.84) / 0.2));
      const toHat = clamp01((t - 1.0) / 0.3) * (1 - clamp01((t - 1.58) / 0.26));
      const toHip = clamp01((t - 1.84) / 0.34);

      let armR = mix(restArmR, eyeArm, toEye);
      let foreR = mix(restForeR, eyeFore, toEye);
      armR = mix(armR, hatArm, toHat);
      foreR = mix(foreR, hatFore, toHat);
      armR = mix(armR, hipArmR, toHip);
      foreR = mix(foreR, hipForeR, toHip);

      const nodAt = (center: number): number => {
        if (t < center - 0.06 || t > center + 0.34) return 0;
        const u = (t - (center - 0.06)) / 0.4;
        return Math.sin(u * Math.PI * 2) * Math.max(0, 1 - u);
      };
      const nod = nodAt(4.05) + nodAt(4.6);
      const popPulse =
        Math.max(0, 1 - Math.abs(t - 4.05) / 0.2) + Math.max(0, 1 - Math.abs(t - 4.6) / 0.2);
      const sway = Math.sin(t * 1.15);
      const hold = clamp01((t - 1.9) / 0.3);

      p.offset.x = sway * 0.012 * hold;
      p.offset.y = Math.sin(t * 2.0) * 0.012 * hold - nod * 0.018 - popPulse * 0.022;
      p.rot.pelvis = [0, 0, 0];
      p.rot.torso = [
        lerp(0.02, -0.07, hold) + nod * 0.04 + popPulse * 0.045,
        sway * 0.05 * hold,
        0,
      ];
      p.rot.head = [
        -0.03 * hold + Math.sin(t * 1.1) * 0.025 * hold + nod * 0.26,
        -0.04 * toEye + 0.04 * toHat + sway * 0.04 * hold,
        0.035 * toEye,
      ];
      armR[2] += popPulse * 0.12;
      foreR[0] -= popPulse * 0.14;
      p.rot.armR = armR;
      p.rot.forearmR = foreR;
      const armL = mix(restArmL, hipArmL, toHip);
      const foreL = mix(restForeL, hipForeL, toHip);
      armL[2] -= popPulse * 0.12;
      foreL[0] -= popPulse * 0.14;
      p.rot.armL = armL;
      p.rot.forearmL = foreL;
      // lockere Schrittstellung
      p.rot.legR = [-0.06, 0.06, 0.14];
      p.rot.shinR = [0.11, 0, 0];
      p.rot.legL = [-0.06, -0.06, -0.14];
      p.rot.shinL = [0.11, 0, 0];
      return p;
    }
    case 'heat_pump_rain': {
      // Habeck: doziert mit offener Hand, die andere Hand nachdenklich am Kinn
      const p = baseGuardPose();
      const sway = Math.sin(t * 1.25);
      const gest = Math.sin(t * 3.0);
      p.offset.y = Math.sin(t * 1.8) * 0.015;
      p.rot.torso = [-0.03, sway * 0.1, 0.03];
      p.rot.head = [-0.08 + Math.sin(t * 2.1) * 0.04, -sway * 0.12, 0.12];
      p.rot.armR = [-1.85 + gest * 0.12, 0.25, 0.62];
      p.rot.forearmR = [-1.05 + gest * 0.22, 0, 0.2];
      p.rot.armL = [-1.05, -0.28, -0.25];
      p.rot.forearmL = [-2.35, 0.32, -0.15];
      p.rot.legR = [-0.03, 0.05, 0.12];
      p.rot.shinR = [0.08, 0, 0];
      p.rot.legL = [-0.03, -0.05, -0.12];
      p.rot.shinL = [0.08, 0, 0];
      return p;
    }
    case 'rent_cap_smash': {
      // Reichinnek: holt aus, schmettert den Mietendeckel drauf, dann TikTok-Tanz
      const p = baseGuardPose();
      if (t < 1.75) {
        const windup = clamp01(t / 0.5);
        const slam = clamp01((t - 1.42) / 0.33);
        p.offset.y = lerp(0.02, -0.1, slam);
        p.rot.torso = [lerp(-0.14, 0.24, slam), 0, 0];
        p.rot.head = [lerp(-0.1, 0.12, slam), 0, 0];
        p.rot.armR = [lerp(-2.65, -2.95, windup) + slam * 2.35, 0.12, 0.35];
        p.rot.forearmR = [lerp(-0.2, -0.1, slam), 0, 0.1];
        p.rot.armL = [-0.7, -0.2, -0.75];
        p.rot.forearmL = [-1.5, 0, -0.3];
        p.rot.legR = [-0.12, 0.05, 0.12];
        p.rot.shinR = [0.18, 0, 0];
        p.rot.legL = [-0.12, -0.05, -0.12];
        p.rot.shinL = [0.18, 0, 0];
      } else {
        const t2 = t - 1.75;
        const beat = Math.sin(t2 * 7.2);
        const hop = Math.abs(Math.sin(t2 * 3.6));
        p.offset.y = hop * 0.07;
        p.offset.x = Math.sin(t2 * 3.6) * 0.035;
        p.rot.torso = [-0.08, Math.sin(t2 * 2.4) * 0.2, 0];
        p.rot.head = [-0.14, -Math.sin(t2 * 2.4) * 0.16, 0];
        p.rot.armR = [-1.6 + beat * 0.45, 0.1, 0.85];
        p.rot.forearmR = [-1.35 - Math.max(0, beat) * 0.3, 0, 0.15];
        p.rot.armL = [-1.6 - beat * 0.45, -0.1, -0.85];
        p.rot.forearmL = [-1.35 - Math.max(0, -beat) * 0.3, 0, -0.15];
        p.rot.legR = [-0.12 - hop * 0.14, 0.05, 0.14];
        p.rot.shinR = [0.18 + hop * 0.22, 0, 0];
        p.rot.legL = [-0.12 - hop * 0.14, -0.05, -0.14];
        p.rot.shinL = [0.18 + hop * 0.22, 0, 0];
      }
      return p;
    }
    case 'generic_dance':
    default: {
      const p = baseGuardPose();
      const bounce = Math.abs(Math.sin(t * 4.6));
      const pump = Math.sin(t * 7.2);
      p.offset.y = bounce * 0.12 - 0.02;
      p.offset.yaw = Math.sin(t * 1.4) * 0.14;
      p.rot.torso = [-0.08, Math.sin(t * 2.6) * 0.25, 0];
      p.rot.head = [-0.18, -Math.sin(t * 2.6) * 0.22, 0];
      p.rot.armR = [-2.55 - pump * 0.2, 0.1, 0.55];
      p.rot.forearmR = [-0.35 - Math.max(0, pump) * 0.25, 0, 0.1];
      p.rot.armL = [-2.55 + pump * 0.2, -0.1, -0.55];
      p.rot.forearmL = [-0.35 - Math.max(0, -pump) * 0.25, 0, -0.1];
      p.rot.legR = [-0.14 - bounce * 0.15, 0.05, 0.16];
      p.rot.shinR = [0.24 + bounce * 0.25, 0, 0];
      p.rot.legL = [-0.14 - bounce * 0.15, -0.05, -0.16];
      p.rot.shinL = [0.24 + bounce * 0.25, 0, 0];
      return p;
    }
  }
}
