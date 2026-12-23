import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useStageGeometries } from './assets';
import type { StageQuality } from './resolve';

function makeMatTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 30, size / 2, size / 2, size * 0.72);
    g.addColorStop(0, '#1d3474');
    g.addColorStop(0.6, '#152858');
    g.addColorStop(1, '#0d1b3e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // dezente diagonale Linienstruktur
    ctx.strokeStyle = 'rgba(120,170,255,0.06)';
    ctx.lineWidth = 2;
    for (let i = -size; i < size * 2; i += 34) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }

    // goldener Rand
    ctx.strokeStyle = '#f5c542';
    ctx.lineWidth = 8;
    ctx.strokeRect(18, 18, size - 36, size - 36);
    ctx.strokeStyle = 'rgba(245,197,66,0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(34, 34, size - 68, size - 68);

    // Mittelmedaillon (abstrakt, kein Wappen)
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.strokeStyle = 'rgba(245,197,66,0.85)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 108, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(92,200,255,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(245,197,66,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 60, Math.sin(a) * 60);
      ctx.lineTo(Math.cos(a) * 108, Math.sin(a) * 108);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(245,197,66,0.85)';
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 42, Math.sin(a) * 42, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Eck-Akzente
    ctx.fillStyle = 'rgba(245,197,66,0.7)';
    for (const [x, y] of [
      [52, 52],
      [size - 52, 52],
      [52, size - 52],
      [size - 52, size - 52],
    ] as const) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-11, -11, 22, 22);
      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeScreenTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a1638');
    g.addColorStop(1, '#101f4a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(92,200,255,0.55)';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f5c542';
    ctx.shadowColor = 'rgba(245,197,66,0.8)';
    ctx.shadowBlur = 24;
    ctx.font = 'bold 84px "Press Start 2P", ui-monospace, monospace';
    ctx.fillText('PLENUM', w / 2, h * 0.42);
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#9fd8ff';
    ctx.font = 'bold 28px ui-monospace, monospace';
    ctx.fillText('S C H L A G A B T A U S C H', w / 2, h * 0.78);
    ctx.shadowBlur = 0;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface SeatInstance {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: [number, number, number];
}

const SEAT_MATRIX: THREE.Matrix4[] = [];
const BACK_MATRIX: THREE.Matrix4[] = [];
let seatMatricesReady = false;

function prepareSeatMatrices(): void {
  if (seatMatricesReady) return;
  seatMatricesReady = true;
  const tiers = [
    { r: 7.4, y: -0.25 },
    { r: 8.9, y: 0.35 },
    { r: 10.4, y: 0.95 },
  ];
  const arc = 2.05;
  const perTier = 23;
  const dummy = new THREE.Object3D();
  for (const tier of tiers) {
    for (let i = 0; i < perTier; i++) {
      const a = -arc + (i / (perTier - 1)) * arc * 2;
      const x = tier.r * Math.sin(a);
      const z = -tier.r * Math.cos(a);
      const yaw = -a;
      const seat: SeatInstance = { x, y: tier.y + 0.42, z, yaw, scale: [0.46, 0.1, 0.46] };
      dummy.position.set(seat.x, seat.y, seat.z);
      dummy.rotation.set(0, seat.yaw, 0);
      dummy.scale.set(seat.scale[0], seat.scale[1], seat.scale[2]);
      dummy.updateMatrix();
      SEAT_MATRIX.push(dummy.matrix.clone());

      const bx = (tier.r + 0.22) * Math.sin(a);
      const bz = -(tier.r + 0.22) * Math.cos(a);
      dummy.position.set(bx, tier.y + 0.74, bz);
      dummy.rotation.set(-0.08, yaw, 0);
      dummy.scale.set(0.46, 0.64, 0.11);
      dummy.updateMatrix();
      BACK_MATRIX.push(dummy.matrix.clone());
    }
  }
}

export const PlenaryHall = memo(function PlenaryHall({ quality }: { quality: StageQuality }) {
  const geoms = useStageGeometries();
  const high = quality === 'high';
  const matTex = useMemo(() => makeMatTexture(), []);
  const screenTex = useMemo(() => makeScreenTexture(), []);
  const parapets = useMemo(
    () =>
      [7.0, 8.5, 10.0].map((r, i) => {
        const g = new THREE.CylinderGeometry(r, r, 0.42, 56, 1, true, Math.PI - 2.08, 4.16);
        return { g, y: -0.35 + i * 0.6 };
      }),
    [],
  );
  const domeRibs = useMemo(
    () =>
      [
        new THREE.TorusGeometry(15, 0.05, 6, 64, Math.PI),
        new THREE.TorusGeometry(14.55, 0.04, 6, 64),
        new THREE.TorusGeometry(12.7, 0.04, 6, 64),
      ],
    [],
  );
  const domeShell = useMemo(
    () => new THREE.SphereGeometry(15, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    [],
  );

  useEffect(
    () => () => {
      matTex.dispose();
      screenTex.dispose();
      for (const p of parapets) p.g.dispose();
      for (const d of domeRibs) d.dispose();
      domeShell.dispose();
    },
    [matTex, screenTex, parapets, domeRibs, domeShell],
  );

  prepareSeatMatrices();
  const seatRef = useRef<THREE.InstancedMesh>(null);
  const backRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const seats = seatRef.current;
    if (seats) {
      SEAT_MATRIX.forEach((m, i) => seats.setMatrixAt(i, m));
      seats.instanceMatrix.needsUpdate = true;
      seats.computeBoundingSphere();
    }
    const backs = backRef.current;
    if (backs) {
      BACK_MATRIX.forEach((m, i) => backs.setMatrixAt(i, m));
      backs.instanceMatrix.needsUpdate = true;
      backs.computeBoundingSphere();
    }
  }, []);

  const ropeHeights = [0.45, 0.86, 1.27];
  const ropeColors = ['#eef3ff', '#5cc8ff', '#f5c542'];
  const corners: Array<[number, number]> = [
    [-4.45, -4.45],
    [4.45, -4.45],
    [4.45, 4.45],
    [-4.45, 4.45],
  ];

  return (
    <group>
      {/* Grundbeleuchtung */}
      <ambientLight intensity={0.55} color="#b7c9ff" />
      <hemisphereLight args={['#86a8ff', '#0a1024', 0.82]} />
      <directionalLight
        position={[5, 9, 7]}
        intensity={1.55}
        color="#fff0d4"
        castShadow={high}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-camera-near={1}
        shadow-camera-far={28}
        shadow-bias={-0.0005}
      />
      <spotLight
        position={[0, 10, 3.5]}
        angle={0.62}
        penumbra={0.65}
        intensity={165}
        distance={26}
        decay={1.55}
        color="#ffe7b8"
        castShadow={high}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0008}
      />
      <pointLight position={[-7, 3.5, -5]} intensity={38} distance={18} decay={1.8} color="#3d8bff" />
      <pointLight position={[7, 3.5, -5]} intensity={38} distance={18} decay={1.8} color="#3d8bff" />
      <pointLight position={[0, 2.6, 6.5]} intensity={16} distance={14} decay={2} color="#ffd27a" />

      {/* Lichtkegel (sichtbare Bühnenstrahlen) */}
      {[
        { x: -3.4, z: 1.5, color: '#f5c542', opacity: 0.035 },
        { x: 3.4, z: 1.0, color: '#5cc8ff', opacity: 0.04 },
        { x: 0, z: -2.2, color: '#ffffff', opacity: 0.028 },
      ].map((beam) => (
        <mesh
          key={`${beam.x}-${beam.z}`}
          geometry={geoms.cone}
          position={[beam.x, 5.2, beam.z]}
          scale={[3.1, 10.4, 3.1]}
        >
          <meshBasicMaterial
            color={beam.color}
            transparent
            opacity={beam.opacity}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ))}

      {/* Boden */}
      <mesh position={[0, -0.67, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={high}>
        <circleGeometry args={[22, 56]} />
        <meshStandardMaterial color="#080e1f" roughness={0.42} metalness={0.35} />
      </mesh>
      <mesh position={[0, -0.655, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[6.5, 6.85, 64]} />
        <meshBasicMaterial color="#5cc8ff" transparent opacity={0.22} depthWrite={false} />
      </mesh>

      {/* Boxring-Plattform */}
      <mesh position={[0, -0.335, 0]} receiveShadow={high}>
        <boxGeometry args={[9, 0.66, 9]} />
        <meshStandardMaterial color="#101a3a" roughness={0.5} metalness={0.25} />
      </mesh>
      <mesh position={[0, -0.305, 0]}>
        <boxGeometry args={[9.04, 0.05, 9.04]} />
        <meshStandardMaterial color="#f5c542" roughness={0.35} metalness={0.55} emissive="#f5c542" emissiveIntensity={0.25} />
      </mesh>
      {/* Ringmatte */}
      <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={high}>
        <planeGeometry args={[8.62, 8.62]} />
        <meshStandardMaterial map={matTex} roughness={0.72} metalness={0.05} />
      </mesh>

      {/* Eckpfosten */}
      {corners.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.78, 0]} castShadow={high}>
            <cylinderGeometry args={[0.11, 0.14, 1.56, 14]} />
            <meshStandardMaterial color="#1b2748" roughness={0.42} metalness={0.35} />
          </mesh>
          <mesh position={[0, 1.58, 0]}>
            <sphereGeometry args={[0.15, 16, 12]} />
            <meshStandardMaterial color="#f5c542" roughness={0.28} metalness={0.7} emissive="#f5c542" emissiveIntensity={0.35} />
          </mesh>
          <mesh position={[0, 0.63, 0]}>
            <cylinderGeometry args={[0.145, 0.145, 0.08, 14]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#e3000f' : '#2f5fd0'} roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Seile */}
      {ropeHeights.map((h, ri) =>
        [-4.45, 4.45].map((z) => (
          <mesh
            key={`rx-${ri}-${z}`}
            geometry={geoms.cylinderRope}
            position={[0, h, z]}
            scale={[0.034, 8.9, 0.034]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <meshStandardMaterial
              color={ropeColors[ri] ?? '#ffffff'}
              roughness={0.45}
              metalness={0.1}
              emissive={ropeColors[ri] ?? '#ffffff'}
              emissiveIntensity={0.12}
            />
          </mesh>
        )),
      )}
      {ropeHeights.map((h, ri) =>
        [-4.45, 4.45].map((x) => (
          <mesh
            key={`rz-${ri}-${x}`}
            geometry={geoms.cylinderRope}
            position={[x, h, 0]}
            scale={[0.034, 8.9, 0.034]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <meshStandardMaterial
              color={ropeColors[ri] ?? '#ffffff'}
              roughness={0.45}
              metalness={0.1}
              emissive={ropeColors[ri] ?? '#ffffff'}
              emissiveIntensity={0.12}
            />
          </mesh>
        )),
      )}

      {/* Halbrund der blauen Sitzreihen */}
      <instancedMesh
        ref={seatRef}
        args={[geoms.box, undefined, SEAT_MATRIX.length]}
        frustumCulled={false}
      >
        <meshStandardMaterial color="#2f6fc4" roughness={0.62} metalness={0.08} />
      </instancedMesh>
      <instancedMesh
        ref={backRef}
        args={[geoms.box, undefined, BACK_MATRIX.length]}
        frustumCulled={false}
      >
        <meshStandardMaterial color="#255aa6" roughness={0.66} metalness={0.06} />
      </instancedMesh>

      {/* Brüstungen/Desk-Ringe */}
      {parapets.map((p, i) => (
        <mesh key={i} geometry={p.g} position={[0, p.y, 0]}>
          <meshStandardMaterial
            color="#16264f"
            roughness={0.55}
            metalness={0.2}
            side={THREE.DoubleSide}
            emissive="#3d7fe0"
            emissiveIntensity={0.12}
          />
        </mesh>
      ))}

      {/* Glaskuppel-Andeutung */}
      <group position={[0, -1, 0]}>
        <mesh geometry={domeShell} renderOrder={-1}>
          <meshBasicMaterial
            color="#4f9cff"
            transparent
            opacity={0.035}
            side={THREE.BackSide}
            depthWrite={false}
          />
        </mesh>
        {[0, Math.PI / 4, Math.PI / 2, (Math.PI * 3) / 4].map((rotY, i) => (
          <mesh key={i} geometry={domeRibs[0]} rotation={[0, rotY, 0]}>
            <meshBasicMaterial color="#6fb8ff" transparent opacity={0.25} depthWrite={false} />
          </mesh>
        ))}
        <mesh geometry={domeRibs[1]} rotation={[Math.PI / 2, 0, 0]} position={[0, 4.2, 0]}>
          <meshBasicMaterial color="#6fb8ff" transparent opacity={0.14} depthWrite={false} />
        </mesh>
        <mesh geometry={domeRibs[2]} rotation={[Math.PI / 2, 0, 0]} position={[0, 8.4, 0]}>
          <meshBasicMaterial color="#6fb8ff" transparent opacity={0.1} depthWrite={false} />
        </mesh>
      </group>

      {/* Große Anzeigetafel im Hintergrund */}
      <group position={[0, 4.15, -12.6]}>
        <mesh>
          <planeGeometry args={[11, 2.75]} />
          <meshBasicMaterial map={screenTex} toneMapped={false} />
        </mesh>
        <mesh position={[0, 1.43, -0.05]}>
          <boxGeometry args={[11.3, 0.1, 0.12]} />
          <meshBasicMaterial color="#5cc8ff" />
        </mesh>
        <mesh position={[0, -1.43, -0.05]}>
          <boxGeometry args={[11.3, 0.1, 0.12]} />
          <meshBasicMaterial color="#5cc8ff" />
        </mesh>
        <mesh position={[-5.64, 0, -0.05]}>
          <boxGeometry args={[0.1, 2.95, 0.12]} />
          <meshBasicMaterial color="#5cc8ff" />
        </mesh>
        <mesh position={[5.64, 0, -0.05]}>
          <boxGeometry args={[0.1, 2.95, 0.12]} />
          <meshBasicMaterial color="#5cc8ff" />
        </mesh>
      </group>
      <mesh position={[0, 1.7, -12.5]}>
        <boxGeometry args={[2.4, 2.0, 0.6]} />
        <meshStandardMaterial color="#141e3d" roughness={0.4} metalness={0.4} />
      </mesh>
      <mesh position={[0, 2.75, -12.15]}>
        <boxGeometry args={[1.4, 0.18, 0.35]} />
        <meshStandardMaterial color="#f5c542" roughness={0.35} metalness={0.5} emissive="#f5c542" emissiveIntensity={0.3} />
      </mesh>
    </group>
  );
});
