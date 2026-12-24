/**
 * rent_cap_smash – Satire-Requisite: ein gigantischer Topfdeckel („MIETENDECKEL“)
 * kracht oben auf ein Modell-Hochhaus mit Mietpreis-Schildern. Schilder purzeln
 * herunter, TikTok-artige Herzen steigen auf, dazu der Views-Zähler im Overlay.
 * Rein visuell – kein Mini-Gegner, alle Requisiten sauber getrennt.
 */
import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useStageGeometries } from '../assets';
import { hashString, seededRandom } from '../resolve';
import { VICTORY_ORBIT_SPEED, VICTORY_ORBIT_START, type ShowdownWorld } from '../stage';
import { RENT_CAP_SLAM_AT } from '../victoryCues';
import { makeCanvasTexture, makeSoftBlobTexture, makeTextPlate, roundedRect, useStageAspect } from './helpers';

/* Hochhaus (lokal, Ursprung = Bodenmitte) */
const BODY_H = 1.78;
const ROOF_TOP = 1.84;
const BODY_W = 0.8;
const BODY_D = 0.66;
const LID_R = 1.0;
const LID_H = 0.3;
const TAG_COUNT = 5;
const HEART_COUNT = 14;

/* Layout (Frame +z zeigt zur Kamera) */
const LANDSCAPE = { x: 1.98, z: -0.35, scale: 1 };
const PORTRAIT = { x: 0.36, z: -0.72, scale: 0.62 };
/** Landepositionen der fünf Schilder (x-Offset relativ zum Haus, in Reihenfolge). */
const TAG_LAND_OFFSETS = [-0.86, -0.38, 0.1, 0.58, 1.06] as const;

const clamp01 = (u: number): number => (u < 0 ? 0 : u > 1 ? 1 : u);
const easeOutCubic = (u: number): number => 1 - Math.pow(1 - u, 3);
const easeInQuad = (u: number): number => u * u;
const easeOutBack = (u: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
};

const TAG_TEXTS = ['MIETE ↑', '12,50', 'MIETE ↑', '15,00', 'MIETE ↑'] as const;
const TAG_OFFSETS: Array<[number, number]> = [
  [-0.15, 1.54],
  [0.15, 1.24],
  [-0.15, 0.94],
  [0.15, 0.65],
  [-0.15, 0.38],
];
const HEART_COLORS = ['#ff5d8f', '#ff8fab', '#ffffff', '#7fd4ff', '#ff4f7a'];

function makeImpactTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(512, 512, (ctx) => {
    ctx.clearRect(0, 0, 512, 512);
    ctx.save();
    ctx.translate(256, 256);
    // Strahlenstern
    ctx.beginPath();
    const spikes = 14;
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const r = i % 2 === 0 ? 236 : 142;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffd166';
    ctx.fill();
    ctx.lineWidth = 16;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0b1020';
    ctx.stroke();
    ctx.rotate(-0.08);
    ctx.font = '900 112px Impact, "Arial Black", Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 20;
    ctx.strokeStyle = '#0b1020';
    ctx.strokeText('KLONK!', 0, 4);
    ctx.fillStyle = '#b3261e';
    ctx.fillText('KLONK!', 0, 4);
    ctx.restore();
  });
}

export const RentCapSmash = memo(function RentCapSmash({ world }: { world: ShowdownWorld }) {
  const geoms = useStageGeometries();
  const aspect = useStageAspect();
  const portrait = aspect < 0.85;
  const frameRef = useRef<THREE.Group>(null);
  const buildingRef = useRef<THREE.Group>(null);
  const lidRef = useRef<THREE.Group>(null);
  const tagRefs = useRef<Array<THREE.Mesh | null>>([]);
  const heartRefs = useRef<Array<THREE.Group | null>>([]);
  const roofRingRef = useRef<THREE.Mesh>(null);
  const dustRefs = useRef<Array<THREE.Mesh | null>>([]);
  const impactRef = useRef<THREE.Mesh>(null);
  const firedRef = useRef(false);

  const tagTexs = useMemo(
    () =>
      TAG_TEXTS.map((text, i) =>
        makeTextPlate(text, {
          width: 256,
          height: 112,
          background: '#fff3d1',
          border: '#c94a3d',
          color: i % 2 === 0 ? '#b3261e' : '#1d3557',
          fontSize: 52,
          radius: 14,
        }),
      ),
    [],
  );
  const lidLabelTex = useMemo(
    () =>
      makeCanvasTexture(1024, 220, (ctx) => {
        ctx.clearRect(0, 0, 1024, 220);
        ctx.fillStyle = '#b3261e';
        ctx.fillRect(0, 0, 1024, 220);
        ctx.strokeStyle = '#f7e6b0';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(0, 14);
        ctx.lineTo(1024, 14);
        ctx.moveTo(0, 206);
        ctx.lineTo(1024, 206);
        ctx.stroke();
        const text = 'MIETENDECKEL';
        let size = 120;
        ctx.font = `900 ${size}px Inter, system-ui, sans-serif`;
        while (ctx.measureText(text).width > 950 && size > 46) {
          size -= 4;
          ctx.font = `900 ${size}px Inter, system-ui, sans-serif`;
        }
        ctx.fillStyle = '#fff7ec';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, 512, 112);
      }),
    [],
  );
  const dustTex = useMemo(() => makeSoftBlobTexture('232, 220, 196', 0.92), []);
  const impactTex = useMemo(() => makeImpactTexture(), []);
  useEffect(
    () => () => {
      tagTexs.forEach((t) => t.dispose());
      lidLabelTex.dispose();
      dustTex.dispose();
      impactTex.dispose();
    },
    [tagTexs, lidLabelTex, dustTex, impactTex],
  );

  const customGeos = useMemo(() => {
    // Gebogene Beschriftung direkt auf der Deckelwand (kein schwebendes Schild)
    const labelBand = new THREE.CylinderGeometry(
      LID_R + 0.012,
      LID_R + 0.012,
      0.21,
      32,
      1,
      true,
      -0.72,
      1.44,
    );
    const rim = new THREE.TorusGeometry(LID_R, 0.035, 8, 36);
    const ring = new THREE.RingGeometry(0.62, 0.84, 36);
    return { labelBand, rim, ring };
  }, []);
  useEffect(
    () => () => {
      customGeos.labelBand.dispose();
      customGeos.rim.dispose();
      customGeos.ring.dispose();
    },
    [customGeos],
  );

  const heartSeeds = useMemo(() => {
    const rnd = seededRandom(hashString(`mietendeckel:${world.seed}`));
    return Array.from({ length: HEART_COUNT }, (_, i) => ({
      phase: i / HEART_COUNT + rnd() * 0.06,
      dx: (rnd() - 0.5) * 1.65,
      dz: 0.18 + rnd() * 0.65,
      sway: 0.08 + rnd() * 0.14,
      freq: 1.2 + rnd() * 1.5,
      scale: 0.7 + rnd() * 0.5,
      color: HEART_COLORS[i % HEART_COLORS.length] ?? '#ff5d8f',
    }));
  }, [world.seed]);

  const tagFallSeeds = useMemo(() => {
    const rnd = seededRandom(hashString(`tags:${world.seed}`));
    return Array.from({ length: TAG_COUNT }, (_, i) => ({
      vy: 0.5 + rnd() * 0.4,
      spinX: (rnd() - 0.5) * 8,
      spinZ: (rnd() - 0.5) * 10,
      yaw: (rnd() - 0.5) * 0.8,
      zOff: 0.46 + (i % 3) * 0.16,
    }));
  }, []);

  const dustSeeds = useMemo(
    () => [
      { dx: -0.55, dz: 0.28, r: 0.7 },
      { dx: 0.52, dz: 0.3, r: 0.75 },
      { dx: -0.38, dz: -0.32, r: 0.65 },
      { dx: 0.42, dz: -0.28, r: 0.7 },
    ],
    [],
  );

  useFrame((_, delta) => {
    const v = world.victory;
    const frame = frameRef.current;
    if (!frame) return;
    if (!v || v.template !== 'rent_cap_smash') {
      frame.visible = false;
      firedRef.current = false;
      return;
    }
    frame.visible = true;
    const t = world.time - v.startSec;
    const orbit = t * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;
    frame.position.set(v.center.x, 0, v.center.z);
    frame.rotation.y = orbit;

    const L = portrait ? PORTRAIT : LANDSCAPE;
    const bs = L.scale;

    // Hochhaus ploppt zu Beginn aus dem Boden
    const building = buildingRef.current;
    let buildingY = 0;
    let roofTop = ROOF_TOP * bs;
    if (building) {
      const rise = clamp01((t - 0.08) / 0.54);
      buildingY = rise >= 1 ? 0 : -2.35 * bs * (1 - easeOutBack(rise));
      building.visible = rise > 0.01;
      let squash = 0;
      if (t >= RENT_CAP_SLAM_AT) {
        const d = t - RENT_CAP_SLAM_AT;
        squash = Math.exp(-d * 6.2) * Math.cos(d * 18) * 0.1;
      }
      building.position.set(L.x, buildingY, L.z);
      building.scale.set(bs * (1 + squash * 0.32), bs * (1 - squash), bs * (1 + squash * 0.32));
      roofTop = ROOF_TOP * bs * (1 - squash) + buildingY;
    }

    // Riesiger Topfdeckel (Ursprung = Unterkante)
    const lid = lidRef.current;
    if (lid) {
      const appear = clamp01((t - 0.44) / 0.62);
      if (appear <= 0) {
        lid.visible = false;
      } else {
        lid.visible = true;
        const hoverY = roofTop + 0.22;
        let y = hoverY;
        let x = L.x;
        let rotX = 0;
        let rotZ = 0;
        if (t < 1.06) {
          // Deckel schwebt von oben herein
          y = 3.55 + (hoverY - 3.55) * easeOutCubic(clamp01((t - 0.44) / 0.62));
          rotZ = Math.sin(t * 5.2) * 0.05 * (1 - appear);
          rotX = 0.04 * (1 - appear);
        } else if (t < 1.36) {
          y = hoverY + Math.sin((t - 1.06) * 4.4) * 0.035;
          rotZ = Math.sin(t * 3.1) * 0.02;
          rotX = 0.025 + Math.sin(t * 2.4) * 0.015;
        } else if (t < 1.62) {
          // Ausholen: Deckel hebt sich zitternd
          const u = (t - 1.36) / 0.26;
          y = hoverY + easeOutCubic(u) * 0.1;
          x = L.x + Math.sin(t * 54) * 0.028;
          rotZ = Math.sin(t * 48) * 0.022;
        } else if (t < RENT_CAP_SLAM_AT) {
          // Einschlag: Deckel kracht oben aufs Haus
          const u = clamp01((t - 1.62) / (RENT_CAP_SLAM_AT - 1.62));
          y = hoverY + 0.1 + (roofTop - (hoverY + 0.1)) * easeInQuad(u);
          rotZ = Math.sin(t * 62) * 0.018;
        } else {
          const d = t - RENT_CAP_SLAM_AT;
          if (!firedRef.current) {
            firedRef.current = true;
            world.camera.shake = Math.max(world.camera.shake, 0.55);
          }
          const bounce = Math.exp(-d * 8) * Math.abs(Math.sin(d * 17)) * 0.04;
          y = roofTop + bounce;
          rotZ = Math.sin(d * 18) * 0.024 * Math.exp(-d * 4.5);
          rotX = 0.015;
        }
        lid.position.set(x, y, L.z);
        lid.rotation.set(rotX, Math.sin(t * 1.3) * 0.018, rotZ);
        lid.scale.setScalar(bs);
      }
    }

    // Mietpreis-Schilder: hängen am Haus, purzeln beim Einschlag herunter
    for (let i = 0; i < TAG_COUNT; i++) {
      const tag = tagRefs.current[i];
      if (!tag) continue;
      const off = TAG_OFFSETS[i] ?? [0, 1];
      const fp = tagFallSeeds[i]!;
      const rise = clamp01((t - 0.1) / 0.54);
      if (rise <= 0.01) {
        tag.visible = false;
        continue;
      }
      tag.scale.setScalar(bs);
      if (t < RENT_CAP_SLAM_AT) {
        tag.visible = true;
        const dangle = Math.sin(t * 2.8 + i * 1.3) * 0.07;
        tag.position.set(
          L.x + off[0] * bs,
          buildingY + off[1] * bs,
          L.z + (BODY_D / 2 + 0.026) * bs,
        );
        tag.rotation.set(0, Math.sin(t * 1.7 + i) * 0.12, dangle);
      } else {
        tag.visible = true;
        const d = t - RENT_CAP_SLAM_AT;
        const startY = off[1] * bs;
        const x0 = L.x + off[0] * bs;
        const z0 = L.z + (BODY_D / 2 + 0.026) * bs;
        const landY = 0.078 * bs;
        const yRaw = startY + fp.vy * d - 5.4 * d * d;
        const settled = yRaw <= landY;
        const landT = Math.max(
          0.01,
          (fp.vy + Math.sqrt(Math.max(0, fp.vy * fp.vy + 4 * 5.4 * (startY - landY)))) / (2 * 5.4),
        );
        const uH = easeOutCubic(clamp01(d / landT));
        const targetX = L.x + (TAG_LAND_OFFSETS[i] ?? 0) * bs;
        const targetZ = L.z + (BODY_D / 2 + fp.zOff) * bs;
        tag.position.set(
          x0 + (targetX - x0) * uH,
          settled ? landY : yRaw,
          z0 + (targetZ - z0) * uH,
        );
        if (settled) {
          // lesbar schräg aufgestellt, nicht im Boden
          tag.rotation.set(-0.7, fp.yaw * 0.5, fp.spinZ * 0.04);
        } else {
          tag.rotation.set(fp.spinX * d, fp.yaw + d * 2.4, fp.spinZ * d);
        }
      }
    }

    // Staub-/Druckwelle auf dem Dach beim Einschlag
    const sd = t - RENT_CAP_SLAM_AT;
    if (roofRingRef.current) {
      const ring = roofRingRef.current;
      if (sd < 0 || sd > 0.75) ring.visible = false;
      else {
        ring.visible = true;
        ring.position.set(L.x, roofTop + 0.015, L.z);
        const u = sd / 0.75;
        ring.scale.setScalar(bs * (0.95 + u * 1.75));
        const mat = ring.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - u) * 0.72;
      }
    }
    for (let i = 0; i < dustSeeds.length; i++) {
      const dust = dustRefs.current[i];
      const s = dustSeeds[i]!;
      if (!dust) continue;
      if (sd < 0 || sd > 0.7) {
        dust.visible = false;
        continue;
      }
      dust.visible = true;
      const u = sd / 0.7;
      const e = easeOutCubic(u);
      dust.position.set(
        L.x + s.dx * bs * (1 + e * 0.9),
        roofTop + 0.16 * bs + e * 0.28,
        L.z + (BODY_D / 2 + s.dz) * bs,
      );
      dust.scale.setScalar(bs * (0.55 + e * 0.85) * s.r);
      dust.rotation.z = (i - 1.5) * 0.5 + u * (i % 2 === 0 ? 0.7 : -0.7);
      const mat = dust.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - u) * 0.82;
    }
    if (impactRef.current) {
      const imp = impactRef.current;
      if (sd < 0 || sd > 0.42) imp.visible = false;
      else {
        imp.visible = true;
        const u = sd / 0.42;
        const pop = sd < 0.12 ? easeOutBack(sd / 0.12) : 1;
        imp.position.set(L.x + 0.12 * bs, roofTop + 0.5 * bs, L.z + 1.08 * bs);
        imp.scale.setScalar(bs * 0.78 * Math.max(0.001, pop * (1 - Math.max(0, u - 0.65) * 0.8)));
        const mat = imp.material as THREE.MeshBasicMaterial;
        mat.opacity = 1 - Math.max(0, (u - 0.55) / 0.45);
      }
    }

    // TikTok-artige Herzen steigen auf
    const heartBaseY = ROOF_TOP * bs + 0.16;
    for (let i = 0; i < HEART_COUNT; i++) {
      const h = heartRefs.current[i];
      if (!h) continue;
      if (t < 1.86) {
        h.visible = false;
        continue;
      }
      h.visible = true;
      const s = heartSeeds[i]!;
      const life = (((t - 1.86) * 0.34 + s.phase) % 1 + 1) % 1;
      const y = heartBaseY + life * 1.5;
      const x = L.x + s.dx * bs + Math.sin(t * s.freq + i) * s.sway;
      const z = L.z + s.dz * bs + Math.cos(t * s.freq * 0.7 + i * 1.3) * 0.1;
      h.position.set(x, y, z);
      const pop = Math.min(1, life * 6) * Math.min(1, (1 - life) * 3.2);
      h.scale.setScalar(Math.max(0.001, s.scale * pop * bs));
      h.rotation.y = Math.sin(t * 1.6 + i) * 0.45;
      h.rotation.z = Math.sin(t * 2.2 + i) * 0.16;
      const mesh = h.children[0] as THREE.Mesh | undefined;
      const basic = mesh?.material as THREE.MeshBasicMaterial | undefined;
      if (basic) basic.color.set(s.color);
    }
    void delta;
  });

  return (
    <group ref={frameRef} visible={false}>
      {/* Modell-Hochhaus */}
      <group ref={buildingRef} position={[LANDSCAPE.x, 0, LANDSCAPE.z]} visible={false}>
        {/* Fassade */}
        <mesh geometry={geoms.box} position={[0, BODY_H / 2, 0]} scale={[BODY_W, BODY_H, BODY_D]}>
          <meshStandardMaterial color="#dccdb8" roughness={0.72} />
        </mesh>
        {/* Sockel */}
        <mesh geometry={geoms.box} position={[0, 0.07, 0]} scale={[BODY_W + 0.12, 0.14, BODY_D + 0.1]}>
          <meshStandardMaterial color="#7a6f62" roughness={0.7} />
        </mesh>
        {/* Dachplatte */}
        <mesh geometry={geoms.box} position={[0, BODY_H + 0.03, 0]} scale={[BODY_W + 0.12, 0.06, BODY_D + 0.12]}>
          <meshStandardMaterial color="#b8a88f" roughness={0.65} />
        </mesh>
        {/* Fensterfront */}
        {Array.from({ length: 5 }, (_, row) =>
          Array.from({ length: 3 }, (_, col) => {
            const lit = (row + col) % 3 === 0;
            return (
              <mesh
                key={`w-${row}-${col}`}
                geometry={geoms.box}
                position={[(col - 1) * 0.21, 0.42 + row * 0.31, BODY_D / 2 + 0.008]}
                scale={[0.135, 0.17, 0.022]}
              >
                <meshStandardMaterial
                  color={lit ? '#ffe28a' : '#384a66'}
                  emissive={lit ? '#ffd166' : '#12203a'}
                  emissiveIntensity={lit ? 0.45 : 0.15}
                  roughness={0.25}
                  metalness={0.2}
                />
              </mesh>
            );
          }),
        )}
        {/* Seitenfenster links */}
        {Array.from({ length: 4 }, (_, row) =>
          [-0.14, 0.14].map((dz) => (
            <mesh
              key={`s-${row}-${dz}`}
              geometry={geoms.box}
              position={[-BODY_W / 2 - 0.008, 0.5 + row * 0.32, dz]}
              scale={[0.022, 0.17, 0.13]}
            >
              <meshStandardMaterial color="#384a66" roughness={0.25} metalness={0.2} emissive="#12203a" emissiveIntensity={0.15} />
            </mesh>
          )),
        )}
        {/* Hauseingang */}
        <mesh geometry={geoms.box} position={[0, 0.26, BODY_D / 2 + 0.012]} scale={[0.2, 0.3, 0.026]}>
          <meshStandardMaterial color="#4b3524" roughness={0.6} />
        </mesh>
      </group>

      {/* Mietpreis-Schilder */}
      {TAG_TEXTS.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            tagRefs.current[i] = el;
          }}
          visible={false}
        >
          <planeGeometry args={[0.44, 0.19]} />
          <meshBasicMaterial map={tagTexs[i]} transparent side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}

      {/* Riesiger Mietendeckel (Topfdeckel) */}
      <group ref={lidRef} visible={false} position={[LANDSCAPE.x, ROOF_TOP + 0.54, LANDSCAPE.z]}>
        {/* Deckelkörper */}
        <mesh geometry={geoms.cylinder} position={[0, LID_H / 2, 0]} scale={[LID_R, LID_H, LID_R]}>
          <meshStandardMaterial color="#b3261e" roughness={0.4} metalness={0.3} />
        </mesh>
        {/* Metallrand oben */}
        <mesh geometry={customGeos.rim} position={[0, LID_H, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <meshStandardMaterial color="#d5dde8" roughness={0.3} metalness={0.58} />
        </mesh>
        {/* Gebogene Beschriftung am Deckelrand */}
        <mesh geometry={customGeos.labelBand} position={[0, LID_H * 0.52, 0]}>
          <meshStandardMaterial map={lidLabelTex} roughness={0.45} metalness={0.1} />
        </mesh>
        {/* Deckelknauf */}
        <mesh geometry={geoms.cylinder} position={[0, LID_H + 0.075, 0]} scale={[0.07, 0.15, 0.07]}>
          <meshStandardMaterial color="#6d7a8c" roughness={0.4} metalness={0.45} />
        </mesh>
        <mesh geometry={geoms.sphere} position={[0, LID_H + 0.18, 0]} scale={[0.18, 0.1, 0.18]}>
          <meshStandardMaterial color="#2b3547" roughness={0.35} metalness={0.35} />
        </mesh>
      </group>

      {/* Druckwelle auf dem Dach */}
      <mesh ref={roofRingRef} geometry={customGeos.ring} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <meshBasicMaterial color="#fff1cf" transparent opacity={0.6} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {dustSeeds.map((_, i) => (
        <mesh
          key={`dust-${i}`}
          ref={(el) => {
            dustRefs.current[i] = el;
          }}
          visible={false}
        >
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={dustTex} transparent opacity={0.7} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
      <mesh ref={impactRef} visible={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={impactTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      {/* Herzen */}
      {heartSeeds.map((s, i) => (
        <group
          key={i}
          ref={(el) => {
            heartRefs.current[i] = el;
          }}
          visible={false}
        >
          <mesh geometry={geoms.sphereLow} scale={[0.105, 0.105, 0.052]}>
            <meshBasicMaterial color={s.color} transparent opacity={0.95} depthWrite={false} />
          </mesh>
          <mesh geometry={geoms.sphereLow} position={[0.105, 0.01, 0]} scale={[0.105, 0.105, 0.052]}>
            <meshBasicMaterial color={s.color} transparent opacity={0.95} depthWrite={false} />
          </mesh>
          <mesh geometry={geoms.cone} position={[0.052, -0.115, 0]} rotation={[0, 0, Math.PI]} scale={[0.135, 0.18, 0.042]}>
            <meshBasicMaterial color={s.color} transparent opacity={0.95} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
});
