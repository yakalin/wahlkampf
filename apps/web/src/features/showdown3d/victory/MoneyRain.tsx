/**
 * money_rain – Satire-Requisite: Merz mit offenen Armen, es regnet Fantasie-Scheine
 * („WAHLKAMPF-TALER“, ausdrücklich kein Euro-Motiv). Aktenkoffer plumpst, ein
 * Aktenstapel landet auf einer am Boden liegenden Figur (echte Ragdoll-Position,
 * keine Mini-Gegner). Stempeluhr stempelt im Takt. Rein visuell.
 */
import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useStageGeometries } from '../assets';
import { hashString, seededRandom } from '../resolve';
import { VICTORY_ORBIT_SPEED, VICTORY_ORBIT_START, type ShowdownWorld } from '../stage';
import { makeCanvasTexture, makeFantasyBillTexture, makeTextPlate, useStageAspect } from './helpers';

const BILL_COUNT = 110;

const LANDSCAPE = {
  caseX: 2.32,
  caseZ: 0.15,
  caseScale: 1,
  stampX: -1.92,
  stampZ: -0.42,
  stampScale: 1,
  fallbackX: -2.55,
  fallbackZ: 0.25,
  billSpread: 1,
};
const PORTRAIT = {
  caseX: 0.78,
  caseZ: -0.35,
  caseScale: 0.68,
  stampX: -0.84,
  stampZ: -0.4,
  stampScale: 0.66,
  fallbackX: -0.52,
  fallbackZ: -0.35,
  billSpread: 0.55,
};

const clamp01 = (u: number): number => (u < 0 ? 0 : u > 1 ? 1 : u);

const STAMP_TIMES = [2.55, 3.15, 3.75, 4.35] as const;
const FILES_DROP_START = 1.5;
const FILES_DROP_AT = 1.92;

export const MoneyRain = memo(function MoneyRain({ world }: { world: ShowdownWorld }) {
  const geoms = useStageGeometries();
  const aspect = useStageAspect();
  const portrait = aspect < 0.85;
  const frameRef = useRef<THREE.Group>(null);
  const billsRef = useRef<THREE.InstancedMesh>(null);
  const caseRef = useRef<THREE.Group>(null);
  const caseLidRef = useRef<THREE.Group>(null);
  const filesRef = useRef<THREE.Group>(null);
  const stampRef = useRef<THREE.Group>(null);
  const stampArmRef = useRef<THREE.Group>(null);
  const cardRef = useRef<THREE.Mesh>(null);
  const clockHandRef = useRef<THREE.Mesh>(null);
  const filesTargetId = useRef<string | null>(null);

  const billTex = useMemo(() => makeFantasyBillTexture(), []);
  const clockTex = useMemo(
    () =>
      makeCanvasTexture(256, 256, (ctx) => {
        ctx.clearRect(0, 0, 256, 256);
        ctx.fillStyle = '#f7f4e3';
        ctx.beginPath();
        ctx.arc(128, 128, 122, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 12;
        ctx.strokeStyle = '#1d3557';
        ctx.stroke();
        ctx.strokeStyle = '#1d3557';
        ctx.lineWidth = 7;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(128 + Math.cos(a) * 94, 128 + Math.sin(a) * 94);
          ctx.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110);
          ctx.stroke();
        }
        ctx.fillStyle = '#c94a3d';
        ctx.font = '900 44px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('9–5', 128, 172);
      }),
    [],
  );
  const cardTex = useMemo(
    () => makeTextPlate('ÜBERSTUNDEN', { width: 384, height: 128, background: '#f7f3e3', border: '#39445e', color: '#1d3557', fontSize: 38, radius: 10 }),
    [],
  );
  useEffect(
    () => () => {
      billTex.dispose();
      clockTex.dispose();
      cardTex.dispose();
    },
    [billTex, clockTex, cardTex],
  );

  const billSeeds = useMemo(() => {
    const rnd = seededRandom(hashString(`cash:${world.seed}`));
    return Array.from({ length: BILL_COUNT }, (_, i) => {
      let x = (rnd() - 0.5) * 6.6;
      // nicht direkt vor dem Gesicht des Siegers kleben
      if (Math.abs(x) < 0.55 && i % 3 !== 0) x += x >= 0 ? 0.8 : -0.8;
      return {
        x,
        z: (rnd() - 0.5) * 2.6 - 0.15,
        phase: rnd(),
        speed: 0.85 + rnd() * 0.55,
        sway: 0.15 + rnd() * 0.35,
        freq: 1.1 + rnd() * 2.1,
        spinX: (rnd() - 0.5) * 7.5,
        spinY: (rnd() - 0.5) * 6.5,
        spinZ: (rnd() - 0.5) * 4.5,
        tilt: rnd() * Math.PI,
        scale: 0.72 + rnd() * 0.62,
        tint: i % 5 === 0 ? '#fff5cc' : i % 5 === 1 ? '#e4f5df' : '#ffffff',
      };
    });
  }, [world.seed]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useFrame(() => {
    const v = world.victory;
    const frame = frameRef.current;
    if (!frame) return;
    if (!v || v.template !== 'money_rain') {
      frame.visible = false;
      filesTargetId.current = null;
      return;
    }
    frame.visible = true;
    const elapsed = world.time - v.startSec;
    const orbit = elapsed * VICTORY_ORBIT_SPEED + VICTORY_ORBIT_START;
    frame.position.set(v.center.x, 0, v.center.z);
    frame.rotation.y = orbit;

    const L = portrait ? PORTRAIT : LANDSCAPE;

    // Geldregen
    const mesh = billsRef.current;
    if (mesh) {
      const active = elapsed > 0.15;
      mesh.visible = active;
      if (active) {
        for (let i = 0; i < billSeeds.length; i++) {
          const s = billSeeds[i]!;
          const cycle = 4.3 / s.speed;
          const local = (elapsed + s.phase * cycle) % cycle;
          const u = local / cycle;
          const fallY = 5.05 * (1 - u) + 0.025;
          const swayX = Math.sin(elapsed * s.freq + s.phase * 17) * s.sway;
          const x = s.x * L.billSpread + swayX;
          const z = s.z * (portrait ? 0.75 : 1) + Math.cos(elapsed * s.freq * 0.7 + s.phase * 11) * s.sway * 0.55;
          dummy.position.set(x, fallY, z);
          const spin = elapsed * 2.2 + i;
          if (u > 0.9) {
            // flach auf dem Boden liegen (lesbar, leicht über dem Boden)
            const flat = clamp01((u - 0.9) / 0.08);
            dummy.rotation.set(
              -Math.PI / 2 + Math.sin(spin) * 0.2 * (1 - flat),
              s.tilt,
              s.tilt * 0.7,
            );
            dummy.position.y = fallY + 0.02;
          } else {
            dummy.rotation.set(
              spin * s.spinX + s.tilt,
              spin * s.spinY,
              spin * s.spinZ,
            );
          }
          dummy.scale.set(0.36 * s.scale, 0.2 * s.scale, 1);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          mesh.setColorAt(i, color.set(s.tint));
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }

    // Aktenkoffer fällt rechts herunter
    const kase = caseRef.current;
    if (kase) {
      const fallStart = 0.72;
      const landAt = fallStart + 0.46;
      const restY = 0.27 * L.caseScale;
      if (elapsed < fallStart) {
        kase.visible = false;
      } else {
        kase.visible = true;
        let y = restY;
        let roll = 0.25;
        if (elapsed < landAt) {
          const u = (elapsed - fallStart) / 0.46;
          y = 5.0 - (5.0 - restY) * u * u;
          roll = 0.25 + u * 2.4;
        } else {
          const t2 = elapsed - landAt;
          const bounce = Math.exp(-t2 * 6) * Math.abs(Math.sin(t2 * 15)) * 0.3 * L.caseScale;
          y = restY + bounce;
          roll = Math.sin(t2 * 12) * 0.05 * Math.exp(-t2 * 4);
        }
        kase.position.set(L.caseX, y, L.caseZ);
        kase.rotation.set(0.04, -0.3, roll);
        kase.scale.setScalar(L.caseScale);
      }
    }
    if (caseLidRef.current) {
      const open = clamp01((elapsed - 1.32) / 0.25) * 0.45;
      caseLidRef.current.rotation.x = -open;
    }

    // Aktenstapel landet auf einer echten, am Boden liegenden Figur
    if (filesTargetId.current === null && elapsed > 0.15) {
      let bestId: string | null = null;
      let bestScore = -Infinity;
      for (const rt of world.fighters.values()) {
        if (v.winnerIds.includes(rt.data.partyId)) continue;
        if (!rt.ragdoll && !rt.ko) continue;
        const px = rt.ragdoll ? rt.ragdollPelvis[0] : rt.pos.x;
        const pz = rt.ragdoll ? rt.ragdollPelvis[2] : rt.pos.z;
        const dx = px - v.center.x;
        const dz = pz - v.center.z;
        const lx = dx * Math.cos(orbit) - dz * Math.sin(orbit);
        const lz = dx * Math.sin(orbit) + dz * Math.cos(orbit);
        let score = Math.min(2.2, Math.abs(lx)) + lz * 1.2 + (rt.ragdoll ? 0.35 : 0);
        // nicht hinter Stempeluhr, Koffer oder Sieger:in verstecken
        if (Math.abs(lx - L.stampX) < 0.8 && Math.abs(lz - L.stampZ) < 0.8) score -= 2;
        if (Math.abs(lx - L.caseX) < 0.8 && Math.abs(lz - L.caseZ) < 0.8) score -= 2;
        if (Math.abs(lx) < 0.75 && Math.abs(lz) < 0.75) score -= 2;
        if (!rt.ragdoll && !rt.ko) score -= 5;
        if (score > bestScore) {
          bestScore = score;
          bestId = rt.data.partyId;
        }
      }
      filesTargetId.current = bestId;
    }

    const files = filesRef.current;
    if (files) {
      const dropStart = FILES_DROP_START;
      if (elapsed < dropStart) {
        files.visible = false;
      } else {
        files.visible = true;
        const targetRt = filesTargetId.current ? world.fighters.get(filesTargetId.current) : undefined;
        let tx = L.fallbackX;
        let tz = L.fallbackZ;
        let targetBaseY = 0.2;
        if (targetRt) {
          if (targetRt.ragdoll) {
            tx = targetRt.ragdollPelvis[0];
            tz = targetRt.ragdollPelvis[2];
            targetBaseY = Math.max(0.22, targetRt.ragdollPelvis[1] + 0.2);
          } else if (targetRt.ko) {
            tx = targetRt.pos.x;
            tz = targetRt.pos.z;
            targetBaseY = 0.24;
          }
        }
        // Weltziel in Frame-Koordinaten umrechnen (Frame dreht mit der Kamera)
        const dx = tx - v.center.x;
        const dz = tz - v.center.z;
        const lx = dx * Math.cos(orbit) - dz * Math.sin(orbit);
        const lz = dx * Math.sin(orbit) + dz * Math.cos(orbit);
        let fy: number;
        if (elapsed < FILES_DROP_AT) {
          const u = clamp01((elapsed - dropStart) / (FILES_DROP_AT - dropStart));
          fy = 4.8 - (4.8 - targetBaseY) * u * u;
        } else {
          const t2 = elapsed - FILES_DROP_AT;
          fy = targetBaseY + Math.exp(-t2 * 7) * Math.abs(Math.sin(t2 * 16)) * 0.12;
        }
        files.position.set(lx, fy, lz);
        files.rotation.y = Math.sin(elapsed * 3) * 0.08;
      }
    }

    // Stempeluhr: Arm schlägt im Takt, Karte kommt heraus
    const stamp = stampRef.current;
    if (stamp) {
      stamp.position.set(L.stampX, 0, L.stampZ);
      stamp.scale.setScalar(L.stampScale);
    }
    if (stampArmRef.current) {
      let pulse = 0;
      for (const st of STAMP_TIMES) {
        const d = elapsed - st;
        if (d >= -0.22 && d <= 0.1) {
          pulse = Math.max(pulse, d < 0 ? clamp01((d + 0.22) / 0.22) : 1 - clamp01(d / 0.1));
        }
      }
      stampArmRef.current.rotation.x = -0.55 - pulse * 0.95;
    }
    if (cardRef.current) {
      const last = STAMP_TIMES.filter((s) => elapsed >= s).pop();
      if (last === undefined) cardRef.current.visible = false;
      else {
        const d = elapsed - last;
        cardRef.current.visible = d < 0.55;
        cardRef.current.position.y = 0.44 + Math.min(0.25, d * 0.9);
        const mat = cardRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.max(0, 1 - d / 0.55);
      }
    }
    if (clockHandRef.current) {
      clockHandRef.current.rotation.z = -elapsed * 2.6;
    }
  });

  return (
    <group ref={frameRef} visible={false}>
      {/* Fantasie-Geldscheine */}
      <instancedMesh
        ref={billsRef}
        args={[geoms.plane, undefined, BILL_COUNT]}
        frustumCulled={false}
        visible={false}
      >
        <meshBasicMaterial
          map={billTex}
          transparent
          alphaTest={0.1}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </instancedMesh>

      {/* Aktenkoffer */}
      <group ref={caseRef} visible={false} position={[LANDSCAPE.caseX, 0.27, LANDSCAPE.caseZ]}>
        <mesh geometry={geoms.box} scale={[0.72, 0.48, 0.26]}>
          <meshStandardMaterial color="#6b4226" roughness={0.55} metalness={0.08} />
        </mesh>
        <group ref={caseLidRef} position={[0, 0.24, -0.13]}>
          <mesh geometry={geoms.box} position={[0, 0.05, 0.13]} scale={[0.74, 0.12, 0.27]}>
            <meshStandardMaterial color="#7c4d2e" roughness={0.5} metalness={0.08} />
          </mesh>
        </group>
        {/* Griff + Schlösser */}
        <mesh geometry={geoms.torus} position={[0, 0.3, 0]} rotation={[0, Math.PI / 2, 0]} scale={[0.11, 0.11, 0.07]}>
          <meshStandardMaterial color="#2b2118" roughness={0.5} />
        </mesh>
        {[-0.22, 0.22].map((x) => (
          <mesh key={x} geometry={geoms.box} position={[x, 0.08, 0.135]} scale={[0.09, 0.07, 0.03]}>
            <meshStandardMaterial color="#e0b64a" roughness={0.3} metalness={0.65} />
          </mesh>
        ))}
      </group>

      {/* Aktenstapel (Landeposition folgt der liegenden Figur) */}
      <group ref={filesRef} visible={false}>
        {[0, 1, 2].map((i) => (
          <mesh
            key={i}
            geometry={geoms.box}
            position={[(i % 2 === 0 ? 1 : -1) * 0.025, 0.05 + i * 0.1, 0]}
            rotation={[0, (i - 1) * 0.12, 0]}
            scale={[0.52, 0.1, 0.38]}
          >
            <meshStandardMaterial color={i % 2 === 0 ? '#e4dcc4' : '#cfd8e4'} roughness={0.65} />
          </mesh>
        ))}
        <mesh geometry={geoms.box} position={[0, 0.14, 0.196]} scale={[0.16, 0.06, 0.02]}>
          <meshStandardMaterial color="#c94a3d" roughness={0.5} />
        </mesh>
      </group>

      {/* Stempeluhr */}
      <group ref={stampRef} position={[LANDSCAPE.stampX, 0, LANDSCAPE.stampZ]} rotation={[0, 0.18, 0]}>
        <mesh geometry={geoms.box} position={[0, 0.08, 0]} scale={[0.46, 0.16, 0.36]}>
          <meshStandardMaterial color="#5e6a7d" roughness={0.45} metalness={0.45} />
        </mesh>
        <mesh geometry={geoms.box} position={[0, 0.72, -0.08]} scale={[0.16, 1.15, 0.14]}>
          <meshStandardMaterial color="#aab6c6" roughness={0.4} metalness={0.5} />
        </mesh>
        {/* Uhrgehäuse */}
        <mesh geometry={geoms.cylinder} position={[0, 1.34, 0.1]} rotation={[Math.PI / 2, 0, 0]} scale={[0.42, 0.14, 0.42]}>
          <meshStandardMaterial color="#d7dee8" roughness={0.35} metalness={0.45} />
        </mesh>
        <mesh position={[0, 1.34, 0.245]}>
          <planeGeometry args={[0.66, 0.66]} />
          <meshBasicMaterial map={clockTex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh ref={clockHandRef} geometry={geoms.box} position={[0, 1.34, 0.255]} scale={[0.03, 0.24, 0.012]}>
          <meshBasicMaterial color="#c94a3d" />
        </mesh>
        {/* Stempelarm */}
        <group ref={stampArmRef} position={[0.14, 1.02, 0.22]}>
          <mesh geometry={geoms.box} position={[0, -0.2, 0]} scale={[0.1, 0.54, 0.1]}>
            <meshStandardMaterial color="#39445e" roughness={0.45} metalness={0.3} />
          </mesh>
          <mesh geometry={geoms.cylinder} position={[0, -0.52, 0]} scale={[0.09, 0.16, 0.09]}>
            <meshStandardMaterial color="#c94a3d" roughness={0.5} />
          </mesh>
        </group>
        {/* Kärtchen-Slot */}
        <mesh geometry={geoms.box} position={[0, 0.42, 0.1]} scale={[0.26, 0.06, 0.2]}>
          <meshStandardMaterial color="#39445e" roughness={0.5} metalness={0.3} />
        </mesh>
        <mesh ref={cardRef} position={[0, 0.44, 0.13]} visible={false}>
          <planeGeometry args={[0.4, 0.14]} />
          <meshBasicMaterial map={cardTex} transparent depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
});
