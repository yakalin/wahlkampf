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
