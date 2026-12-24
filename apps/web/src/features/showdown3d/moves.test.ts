import { describe, expect, it } from 'vitest';
import { SHOWDOWN_MOVES } from '@wk/game-logic';
import {
  BACKFLIP_DODGE_DURATION,
  CLIPS,
  MOVE_NAMES,
  TAUNT_DURATION,
  sampleFighterPose,
  type PoseRuntime,
} from './moves';
import { RIG_DIMS, type AnimAction } from './rig';

function poseRuntime(action: AnimAction, tumble: PoseRuntime['tumble'] = null): PoseRuntime {
  return {
    action,
    phase: 0.4,
    yHop: 0,
    tumble,
    gait: {
      phase: 0,
      speed: 0,
      runBlend: 0,
      dirX: 0,
      dirZ: 1,
      turnPhase: 0,
      turnAmt: 0,
      bounce: 0,
      scale: 1.2,
      hipX: RIG_DIMS.hipX,
    },
  };
}

function allFinite(pose: ReturnType<typeof sampleFighterPose>): boolean {
  if (!pose) return false;
  const values = [
    ...Object.values(pose.rot).flat(),
    pose.offset.x,
    pose.offset.y,
    pose.offset.z,
    pose.offset.yaw,
  ];
  return values.every((v) => Number.isFinite(v));
}

describe('Runde 7: Move-Clips, Backflip-Ausweichen, Taunt und Tumble', () => {
  it('jeder Move hat einen gültigen Keyframe-Clip mit Trefferzeit', () => {
    expect(Object.keys(CLIPS).sort()).toEqual([...SHOWDOWN_MOVES].sort());
    for (const move of SHOWDOWN_MOVES) {
      const clip = CLIPS[move];
      expect(clip.hit, `${move}: Trefferzeit`).toBeGreaterThan(0);
      expect(clip.hit, `${move}: Trefferzeit`).toBeLessThan(clip.duration);
      expect(clip.keys.length, `${move}: Keys`).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < clip.keys.length; i++) {
        expect(clip.keys[i]!.t).toBeGreaterThanOrEqual(clip.keys[i - 1]!.t);
      }
      const rt = poseRuntime({ type: 'move', move, start: 0 });
      for (const t of [0, clip.hit, clip.duration * 0.5, clip.duration]) {
        const pose = sampleFighterPose(rt, t);
        expect(allFinite(pose), `${move}@${t}`).toBe(true);
      }
      expect(MOVE_NAMES[move].length).toBeGreaterThan(0);
    }
  });

  it('Backflip-Ausweichen rollt rückwärts in der Luft', () => {
    const rt = poseRuntime({ type: 'dodge', start: 0, variant: 'backflip' });
    const mid = sampleFighterPose(rt, BACKFLIP_DODGE_DURATION * 0.5);
    expect(mid).not.toBeNull();
    expect(mid!.offset.y).toBeGreaterThan(0.4);
    expect(mid!.rot.pelvis[0]).toBeLessThan(-1.5);
    const end = sampleFighterPose(rt, BACKFLIP_DODGE_DURATION + 0.1);
    expect(allFinite(end)).toBe(true);
    expect(Math.abs(end!.rot.pelvis[0])).toBeLessThan(0.5);
  });

  it('Taunt hebt beide Arme (Flex) und zeigt dann zum Gegner', () => {
    const rt = poseRuntime({ type: 'taunt', start: 0 });
    const flex = sampleFighterPose(rt, 0.22);
    expect(flex).not.toBeNull();
    expect(flex!.rot.armR[0]).toBeLessThan(-2.2);
    expect(flex!.rot.armL[0]).toBeLessThan(-2.2);
    const point = sampleFighterPose(rt, 0.55);
    expect(point!.rot.armR[0]).toBeGreaterThan(-1.9);
    expect(point!.rot.forearmR[0]).toBeGreaterThan(-0.5);
    const done = sampleFighterPose(rt, TAUNT_DURATION + 0.1);
    expect(allFinite(done)).toBe(true);
  });

  it('Uppercut/Suplex-Tumble schleudert den Getroffenen in einem Bogen', () => {
    const rt = poseRuntime(
      { type: 'hit', start: 0, reaction: 'stagger', move: 'uppercut' },
      { start: 0, dur: 0.8, height: 1.2, spin: -Math.PI * 2 },
    );
    const mid = sampleFighterPose(rt, 0.4);
    expect(mid).not.toBeNull();
    expect(mid!.offset.y).toBeGreaterThan(0.5);
    expect(mid!.rot.pelvis[0]).toBeLessThan(-2);
    expect(allFinite(mid)).toBe(true);
    const landed = sampleFighterPose(rt, 0.95);
    expect(allFinite(landed)).toBe(true);
    expect(Math.abs(landed!.rot.pelvis[0])).toBeLessThan(0.5);
  });
});
