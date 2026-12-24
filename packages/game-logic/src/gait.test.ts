import { describe, expect, it } from 'vitest';
import { gaitCycleParams, gaitFootSample, gaitRunBlend } from './gait';

describe('gait helpers', () => {
  it('Skalierung verlängert den Weltzyklus proportional', () => {
    const a = gaitCycleParams(2, 1);
    const b = gaitCycleParams(2, 1.5);
    expect(b.cycleLenWorld).toBeCloseTo(a.cycleLenWorld * 1.5, 6);
    expect(b.cycleLenLocal).toBeCloseTo(a.cycleLenLocal, 6);
    expect(b.strideLocal).toBeCloseTo(a.strideLocal, 6);
  });

  it('Laufen erhöht Trittfrequenz und senkt die Standphase', () => {
    expect(gaitRunBlend(1)).toBe(0);
    expect(gaitRunBlend(4.5)).toBe(1);
    const walk = gaitCycleParams(1.4, 1.2);
    const run = gaitCycleParams(4.2, 1.2);
    expect(run.duty).toBeLessThan(walk.duty);
    expect(run.liftLocal).toBeGreaterThan(walk.liftLocal);
    // Schritte pro Sekunde steigen deutlich
    const walkCadence = 2 * (1.4 / walk.cycleLenWorld);
    const runCadence = 2 * (4.2 / run.cycleLenWorld);
    expect(runCadence).toBeGreaterThan(walkCadence * 1.15);
  });

  it('Übergänge Stand ↔ Schwung sind stetig', () => {
    const params = gaitCycleParams(2, 1.2);
    const eps = 1e-5;
    const beforeStanceEnd = gaitFootSample(params.duty - eps, 'right', params);
    const stanceEnd = gaitFootSample(params.duty, 'right', params);
    const swingStart = gaitFootSample(params.duty + eps, 'right', params);
    expect(stanceEnd.swing).toBe(true);
    expect(beforeStanceEnd.swing).toBe(false);
    expect(Math.abs(beforeStanceEnd.along - stanceEnd.along)).toBeLessThan(1e-4);
    expect(Math.abs(swingStart.along - stanceEnd.along)).toBeLessThan(1e-4);
    expect(swingStart.lift).toBeLessThan(1e-4);
    // Ende des Schwungs = Anfang des nächsten Zyklus (Standphase)
    const swingEnd = gaitFootSample(1 - eps, 'right', params);
    const nextStance = gaitFootSample(0, 'right', params);
    expect(Math.abs(swingEnd.along - nextStance.along)).toBeLessThan(1e-3);
    expect(nextStance.lift).toBe(0);
  });

  it('Standfuß hat relativ zum Boden exakt Geschwindigkeit 0 (kein Gleiten)', () => {
    for (const [speed, scale] of [
      [1.2, 1.2],
      [2.4, 1.0],
      [4.2, 1.35],
    ] as const) {
      const params = gaitCycleParams(speed, scale);
      const dt = 1 / 240;
      // Wurzel bewegt sich mit konstantem Tempo in +z (Blickrichtung +z)
      let rootZ = 0;
      let phase = 0.137;
      let prevFoot = { z: rootZ + gaitFootSample(phase, 'right', params).along * scale, swing: false };
      let stanceSamples = 0;
      let maxSlip = 0;
      for (let i = 0; i < 1200; i++) {
        const dist = speed * dt;
        rootZ += dist;
        phase += dist / params.cycleLenWorld;
        const foot = gaitFootSample(phase, 'right', params);
        const worldZ = rootZ + foot.along * scale;
        if (!foot.swing && !prevFoot.swing) {
          maxSlip = Math.max(maxSlip, Math.abs(worldZ - prevFoot.z));
          stanceSamples++;
        }
        prevFoot = { z: worldZ, swing: foot.swing };
      }
      expect(stanceSamples).toBeGreaterThan(100);
      expect(maxSlip).toBeLessThan(1e-9);
    }
  });

  it('Hebt den Fuß nur im Schwung und nie negativ', () => {
    const params = gaitCycleParams(3, 1.2);
    let maxLift = 0;
    let swingFrames = 0;
    for (let i = 0; i < 400; i++) {
      const sample = gaitFootSample(i / 100, 'left', params);
      expect(sample.lift).toBeGreaterThanOrEqual(0);
      if (sample.swing) {
        swingFrames++;
        maxLift = Math.max(maxLift, sample.lift);
      } else {
        expect(sample.lift).toBe(0);
      }
    }
    expect(swingFrames).toBeGreaterThan(0);
    expect(maxLift).toBeCloseTo(params.liftLocal, 1);
  });
});
