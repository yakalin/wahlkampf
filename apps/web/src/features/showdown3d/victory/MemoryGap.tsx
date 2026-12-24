/**
 * pirate_patch – Satire-Requisite: Gedächtnisnebel zieht durch die Arena, ein
 * Gedankenblasen-Fragezeichen schwebt über Scholz, Notizzettel lösen sich in Luft auf
 * und am Ende kommen zwei trockene „WUMMS“-Puffs. Rein visuell.
 */
import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { hashString, seededRandom } from '../resolve';
import { VICTORY_ORBIT_SPEED, VICTORY_ORBIT_START, type ShowdownWorld } from '../stage';
import { MEMORY_GAP_POPS } from '../victoryCues';
import { makeCanvasTexture, makeNoteTexture, makeSoftBlobTexture } from './helpers';

const NOTE_COUNT = 12;
const FOG_COUNT = 8;

const clamp01 = (u: number): number => (u < 0 ? 0 : u > 1 ? 1 : u);

const easeOutBack = (u: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
};

/** Sprechblasen-Wolke mit großem Fragezeichen */
function makeThoughtTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(512, 384, (ctx) => {
    ctx.clearRect(0, 0, 512, 384);
    const bumps: Array<[number, number, number]> = [
      [150, 190, 92],
      [245, 130, 108],
      [350, 180, 96],
      [410, 235, 72],
      [120, 260, 68],
      [260, 250, 100],
    ];
    // dunkler Rand
    ctx.fillStyle = '#1b2b4a';
    for (const [x, y, r] of bumps) {
      ctx.beginPath();
      ctx.arc(x, y, r + 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f8fbff';
    for (const [x, y, r] of bumps) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // kleine Gedankenbläschen zum Kopf hin
    ctx.fillStyle = '#1b2b4a';
    for (const [x, y, r] of [
      [80, 334, 24],
      [44, 366, 15],
    ] as const) {
      ctx.beginPath();
      ctx.arc(x, y, r + 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f8fbff';
    for (const [x, y, r] of [
      [80, 334, 24],
      [44, 366, 15],
    ] as const) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#c94a3d';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 190px Inter, system-ui, sans-serif';
    ctx.fillText('?', 256, 198);
    ctx.fillStyle = '#1b2b4a';
    ctx.font = '700 34px Inter, system-ui, sans-serif';
    ctx.fillText('Erinnerungslücke', 256, 300);
  });
}

function makeWummsTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(512, 256, (ctx) => {
    ctx.clearRect(0, 0, 512, 256);
    ctx.save();
    ctx.translate(256, 128);
    ctx.rotate(-0.06);
    ctx.font = '900 122px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 22;
    ctx.strokeStyle = '#5b4a32';
    ctx.strokeText('WUMMS!', 0, 0);
    ctx.fillStyle = '#d9c59a';
    ctx.fillText('WUMMS!', 0, 0);
    ctx.restore();
  });
}

export const MemoryGap = memo(function MemoryGap({ world }: { world: ShowdownWorld }) {
  const frameRef = useRef<THREE.Group>(null);
  const bubbleRef = useRef<THREE.Mesh>(null);
  const fogRefs = useRef<Array<THREE.Mesh | null>>([]);
  const noteRefs = useRef<Array<THREE.Mesh | null>>([]);
  const popGroupsRef = useRef<Array<THREE.Group | null>>([]);
  const popDustRefs = useRef<Array<THREE.Mesh | null>>([]);
  const popTextRefs = useRef<Array<THREE.Mesh | null>>([]);
  const firedRef = useRef<Record<string, boolean>>({});

  const thoughtTex = useMemo(() => makeThoughtTexture(), []);
  const noteTex = useMemo(() => makeNoteTexture(), []);
  const fogTex = useMemo(() => makeSoftBlobTexture('138, 164, 204', 0.95), []);
  const dustTex = useMemo(() => makeSoftBlobTexture('214, 197, 160', 0.9), []);
  const wummsTex = useMemo(() => makeWummsTexture(), []);
  useEffect(
    () => () => {
      thoughtTex.dispose();
      noteTex.dispose();
      fogTex.dispose();
      dustTex.dispose();
      wummsTex.dispose();
    },
    [thoughtTex, noteTex, fogTex, dustTex, wummsTex],
  );

  const fogSeeds = useMemo(() => {
    const rnd = seededRandom(hashString(`fog:${world.seed}`));
    return Array.from({ length: FOG_COUNT }, (_, i) => ({
      startX: -4.2 + rnd() * 8.4,
      y: 0.65 + rnd() * 2.25,
      z: -1.4 + rnd() * 2.9,
      size: 2.1 + rnd() * 2.0,
      drift: 0.3 + rnd() * 0.36,
      bob: 1.1 + rnd() * 1.4,
      phase: rnd() * Math.PI * 2,
      opacity: 0.3 + rnd() * 0.2,
      dir: i % 2 === 0 ? 1 : -1,
    }));
  }, [world.seed]);

  const noteSeeds = useMemo(() => {
    const rnd = seededRandom(hashString(`notes:${world.seed}`));
    return Array.from({ length: NOTE_COUNT }, (_, i) => ({
      angle: (i / NOTE_COUNT) * Math.PI * 2 + rnd() * 0.4,
      radius: 1.25 + rnd() * 1.55,
      y: 0.65 + rnd() * 1.85,
      drift: 0.35 + rnd() * 0.55,
      rise: 0.12 + rnd() * 0.22,
      spinX: (rnd() - 0.5) * 2.5,
      spinY: (rnd() - 0.5) * 2.5,
      spinZ: (rnd() - 0.5) * 2.5,
      dissolveAt: 2.1 + rnd() * 1.75,
      scale: 0.22 + rnd() * 0.12,
    }));
  }, [world.seed]);

  useFrame((_, delta) => {
    const v = world.victory;
    const frame = frameRef.current;
    if (!frame) return;
    if (!v || v.template !== 'pirate_patch') {
      frame.visible = false;
      return;
    }
    frame.visible = true;
    const t = world.time - v.startSec;
    frame.position.set(v.center.x, 0, v.center.z);
    frame.rotation.y = t * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;

    // Gedankenblase
    const bubble = bubbleRef.current;
    if (bubble) {
      const pop = clamp01((t - 0.3) / 0.42);
      bubble.visible = pop > 0.01;
      const s = pop <= 0 ? 0.001 : easeOutBack(pop) * (1 + Math.sin(t * 2.6) * 0.03);
      bubble.scale.set(1.72 * s, 1.29 * s, 1);
      bubble.position.set(1.06 + Math.sin(t * 1.4) * 0.05, 2.36 + Math.sin(t * 2.0) * 0.06, 0.95);
      const mat = bubble.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.min(1, pop * 2.2);
    }

    // Nebelschwaden
    for (let i = 0; i < FOG_COUNT; i++) {
      const fog = fogRefs.current[i];
      if (!fog) continue;
      const s = fogSeeds[i]!;
      const span = 9.2;
      const rawX = s.startX + s.dir * s.drift * t + 4.6;
      const x = (((rawX % span) + span) % span) - 4.6;
      const fadeIn = clamp01(t / 0.7);
      const edgeFade = 1 - Math.min(1, Math.abs(x) / 4.8) * 0.5;
      fog.position.set(x, s.y + Math.sin(t * s.bob + s.phase) * 0.12, s.z);
      fog.rotation.z = Math.sin(t * 0.5 + s.phase) * 0.3;
      fog.scale.set(s.size * 1.45, s.size, 1);
      const mat = fog.material as THREE.MeshBasicMaterial;
      mat.opacity = s.opacity * fadeIn * edgeFade;
    }

    // Notizzettel kreisen und lösen sich in Luft auf
    for (let i = 0; i < NOTE_COUNT; i++) {
      const note = noteRefs.current[i];
      if (!note) continue;
      const s = noteSeeds[i]!;
      if (t > s.dissolveAt + 0.35) {
        note.visible = false;
        continue;
      }
      note.visible = true;
      const appear = clamp01((t - 0.15 - i * 0.04) / 0.35);
      const life = clamp01((s.dissolveAt + 0.35 - t) / 0.35);
      const a = s.angle + t * s.drift;
      const r = s.radius * (0.72 + 0.3 * Math.sin(t * 0.9 + i));
      note.position.set(
        Math.cos(a) * r,
        s.y + t * s.rise * 0.45 + Math.sin(t * 1.7 + i) * 0.08,
        Math.sin(a) * r * 0.55 + 0.1,
      );
      note.rotation.set(
        t * s.spinX + i,
        t * s.spinY + i * 0.7,
        t * s.spinZ + i * 0.3,
      );
      const dissolveScale = Math.min(1, life * 1.4);
      note.scale.setScalar(s.scale * appear * dissolveScale);
      const mat = note.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.min(1, appear * 1.6) * Math.min(1, life * 1.5);
    }

    // Trockene Doppel-Wumms-Puffs
    for (let i = 0; i < MEMORY_GAP_POPS.length; i++) {
      const group = popGroupsRef.current[i];
      const pop = MEMORY_GAP_POPS[i] ?? 4.05;
      const age = t - pop;
      if (age >= 0 && age < 0.03 && !firedRef.current[`${v.startSec}:${i}`]) {
        firedRef.current[`${v.startSec}:${i}`] = true;
        world.camera.shake = Math.max(world.camera.shake, 0.16);
      }
      if (!group) continue;
      if (age < 0 || age > 0.7) {
        group.visible = false;
        continue;
      }
      group.visible = true;
      const u = age / 0.7;
      group.position.set(i === 0 ? -2.25 : 2.2, i === 0 ? 2.25 : 2.45, 0.0);
      const popScale = age < 0.16 ? easeOutBack(age / 0.16) : 1;
      group.scale.set(popScale, popScale, 1);
      const text = popTextRefs.current[i];
      if (text) {
        const mat = text.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.max(0, 1 - Math.max(0, u - 0.6) / 0.4);
      }
      const dust = popDustRefs.current[i];
      if (dust) {
        dust.scale.set(1.6 + u * 1.4, 1.3 + u * 1.1, 1);
        dust.rotation.z = u * 0.8 * (i === 0 ? 1 : -1);
        const mat = dust.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - u) * 0.85;
      }
    }
    void delta;
  });

  return (
    <group ref={frameRef} visible={false}>
      {/* Gedächtnisnebel */}
      {fogSeeds.map((s, i) => (
        <mesh
          key={i}
          ref={(el) => {
            fogRefs.current[i] = el;
          }}
          position={[s.startX, s.y, s.z]}
        >
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            map={fogTex}
            transparent
            opacity={0.25}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}

      {/* Gedankenblase mit Fragezeichen */}
      <mesh ref={bubbleRef} position={[1.06, 2.36, 0.95]} visible={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={thoughtTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      {/* Notizzettel */}
      {noteSeeds.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            noteRefs.current[i] = el;
          }}
          visible={false}
          scale={0.001}
        >
          <planeGeometry args={[1, 1.25]} />
          <meshBasicMaterial map={noteTex} transparent side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}

      {/* Zwei trockene WUMMS-Puffs */}
      {[0, 1].map((i) => (
        <group
          key={i}
          ref={(el) => {
            popGroupsRef.current[i] = el;
          }}
          visible={false}
        >
          <mesh
            ref={(el) => {
              popDustRefs.current[i] = el;
            }}
            position={[0, 0, -0.05]}
          >
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={dustTex} transparent opacity={0.8} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh
            ref={(el) => {
              popTextRefs.current[i] = el;
            }}
            position={[0, 0, 0.12]}
          >
            <planeGeometry args={[1.25, 0.625]} />
            <meshBasicMaterial map={wummsTex} transparent depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
});
