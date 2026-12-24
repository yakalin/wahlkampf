import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Vec3 } from './layout';

export const FONT_INTER = '/assets/3d/fonts/DejaVuSans-Bold.ttf';
export const FONT_FRAUNCES = '/assets/3d/fonts/DejaVuSerif-Bold.ttf';

/**
 * Comic-/Pop-Art-Tageshimmel: kräftiges Himmelblau, gelbe Sonne, gestufte Wolkenbänder
 * und ein dezentes Ben-Day-Punktraster. Läuft als billiger Fragment-Shader (eine Kugel,
 * keine Texturen, keine Laufzeit-Requests).
 */
export function SkyDome() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          // Direkte sRGB-Werte (Vector3 statt THREE.Color), damit der Custom-Shader
          // exakt die gewünschten Pop-Art-Farben ausgibt.
          top: { value: new THREE.Vector3(0.09, 0.38, 0.86) }, // kräftiges Comic-Blau
          mid: { value: new THREE.Vector3(0.23, 0.63, 0.96) }, // Himmelblau
          horizon: { value: new THREE.Vector3(0.68, 0.9, 0.99) }, // helles Cyan am Horizont
          glow: { value: new THREE.Vector3(1.0, 0.86, 0.38) }, // warmes Sonnengelb
          cloud: { value: new THREE.Vector3(1.0, 0.99, 0.95) }, // Cremeweiß
          cloudShade: { value: new THREE.Vector3(0.66, 0.84, 0.96) },
          ground: { value: new THREE.Vector3(0.55, 0.83, 0.55) }, // Wiesen-Grün unter dem Horizont
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vDir;
          uniform vec3 top;
          uniform vec3 mid;
          uniform vec3 horizon;
          uniform vec3 glow;
          uniform vec3 cloud;
          uniform vec3 cloudShade;
          uniform vec3 ground;

          void main() {
            vec3 d = normalize(vDir);
            float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);

            // Himmelverlauf: Horizont → Mittelblau → sattes Blau oben
            vec3 col = mix(horizon, mid, smoothstep(0.47, 0.60, h));
            col = mix(col, top, smoothstep(0.56, 0.90, h));

            // Sonnenglast + flacher Sonnenkern
            vec3 sunDir = normalize(vec3(-0.62, 0.12, -0.77));
            float sd = clamp(dot(d, sunDir), 0.0, 1.0);
            col += glow * pow(sd, 16.0) * 0.30;
            float core = smoothstep(0.9965, 0.9985, sd);
            col = mix(col, vec3(1.0, 0.95, 0.62), core);

            // Ben-Day-Punktraster im oberen Himmel (Pop-Art-Druck)
            float az = atan(d.z, d.x);
            vec2 q = vec2(az * 15.0, d.y * 36.0);
            vec2 cell = fract(q) - 0.5;
            float dotMask = smoothstep(0.34, 0.2, length(cell)) * smoothstep(0.1, 0.42, d.y);
            col = mix(col, col * 0.85, dotMask * 0.46);

            // Gestufte Comic-Wolkenbänder über dem Horizont (sauber über dem Raster)
            float band = smoothstep(0.045, 0.17, d.y) * (1.0 - smoothstep(0.3, 0.52, d.y));
            float waves = sin(az * 7.0 + d.y * 19.0) * 0.5 + 0.5;
            float puffs = sin(az * 19.0 - d.y * 26.0 + 1.3) * 0.5 + 0.5;
            float shape = waves * 0.62 + puffs * 0.38;
            float cl = smoothstep(0.6, 0.69, shape) * band;
            float rim = smoothstep(0.55, 0.61, shape) * (1.0 - cl) * band;
            col = mix(col, cloudShade, rim * 0.5);
            col = mix(col, cloud, cl * 0.92);

            // Unter dem Horizont weiche Wiese/Ferne
            col = mix(col, ground, smoothstep(0.50, 0.32, h));

            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [],
  );

  return (
    <mesh renderOrder={-20} frustumCulled={false}>
      <sphereGeometry args={[260, 32, 20]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}

/**
 * Pauschige Low-Poly-Wolken (ersetzt die früheren Nachtsterne) – ein InstancedMesh,
 * wenige Draw-Calls, helle weiße Puffs mit leichtem Comic-Schatten.
 */
export function Stars() {
  const ref = useRef<THREE.InstancedMesh>(null);

  const puffs = useMemo(() => {
    let state = 424242;
    const rand = () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };
    const out: Array<{ pos: Vec3; scale: Vec3 }> = [];
    const cloudCount = 10;
    for (let c = 0; c < cloudCount; c++) {
      const angle = (c / cloudCount) * Math.PI * 2 + rand() * 0.35;
      const radius = 150 + rand() * 55;
      const y = 36 + rand() * 58;
      const size = 6.5 + rand() * 5.5;
      const bx = Math.cos(angle) * radius;
      const bz = Math.sin(angle) * radius;
      const tx = -Math.sin(angle);
      const tz = Math.cos(angle);
      const puffsInCloud = 5;
      for (let p = 0; p < puffsInCloud; p++) {
        const offset = (p - (puffsInCloud - 1) / 2) * size * 1.15 + (rand() - 0.5) * size * 0.3;
        const depth = (rand() - 0.5) * size * 0.9;
        const lift = (p === 1 || p === 2 ? 0.32 : p === 0 || p === 3 ? 0 : -0.22) * size;
        const s = size * (p === 1 || p === 2 ? 1.08 : p === 0 || p === 3 ? 0.78 : 0.62) * (0.86 + rand() * 0.24);
        out.push({
          pos: [bx + tx * offset + Math.cos(angle) * depth, y + lift, bz + tz * offset + Math.sin(angle) * depth],
          scale: [s * 1.55, s * 0.72, s],
        });
      }
    }
    return out;
  }, []);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    puffs.forEach((p, i) => {
      dummy.position.set(p.pos[0], p.pos[1], p.pos[2]);
      dummy.rotation.set(0, (i % 7) * 0.4, 0);
      dummy.scale.set(p.scale[0], p.scale[1], p.scale[2]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [puffs]);

  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, puffs.length]}
      renderOrder={-10}
      frustumCulled={false}
    >
      <sphereGeometry args={[1, 12, 8]} />
      <meshBasicMaterial color="#fffdf6" toneMapped={false} transparent opacity={0.96} depthWrite={false} />
    </instancedMesh>
  );
}

/** Glaskuppel aus Halbkugel + Rippen + Horizontalringen (helle Tageslicht-Variante). */
export function GlassDome({
  position,
  radius,
  ribCount = 8,
  ringFractions = [0.32, 0.62, 0.84],
  color = '#bdf3ff',
  opacity = 0.28,
  emissive = '#58c9ee',
  emissiveIntensity = 0.5,
}: {
  position: Vec3;
  radius: number;
  ribCount?: number;
  ringFractions?: number[];
  color?: string;
  opacity?: number;
  emissive?: string;
  emissiveIntensity?: number;
}) {
  const ribs = useMemo(
    () => Array.from({ length: ribCount }, (_, i) => (i * Math.PI) / ribCount),
    [ribCount],
  );
  const ribTube = Math.max(0.035, radius * 0.014);

  return (
    <group position={position}>
      <mesh renderOrder={3}>
        <sphereGeometry args={[radius, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial
          color={color}
          transparent
          opacity={opacity}
          roughness={0.1}
          metalness={0.05}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      {ribs.map((rot, i) => (
        <mesh key={i} rotation={[0, rot, 0]}>
          <torusGeometry args={[radius, ribTube, 6, 40, Math.PI]} />
          <meshStandardMaterial
            color="#fffdf6"
            emissive={emissive}
            emissiveIntensity={emissiveIntensity}
            metalness={0.25}
            roughness={0.45}
          />
        </mesh>
      ))}
      {ringFractions.map((f, i) => {
        const y = f * radius;
        const r = Math.sqrt(Math.max(0.01, radius * radius - y * y));
        return (
          <mesh key={`ring-${i}`} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[r, ribTube * 0.75, 6, 48]} />
            <meshStandardMaterial
              color="#fffdf6"
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
              metalness={0.25}
              roughness={0.45}
            />
          </mesh>
        );
      })}
    </group>
  );
}
