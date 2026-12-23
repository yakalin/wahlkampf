import { useMemo } from 'react';
import * as THREE from 'three';
import type { Vec3 } from './layout';

export const FONT_INTER = '/assets/3d/fonts/DejaVuSans-Bold.ttf';
export const FONT_FRAUNCES = '/assets/3d/fonts/DejaVuSerif-Bold.ttf';

/** Abendhimmel als Gradient-Kuppel + warmes Horizontglühen. */
export function SkyDome() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          top: { value: new THREE.Color('#050a16') },
          mid: { value: new THREE.Color('#182c58') },
          horizon: { value: new THREE.Color('#a06a4b') },
          glow: { value: new THREE.Color('#ffb15c') },
          ground: { value: new THREE.Color('#070b15') },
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
          uniform vec3 ground;
          void main() {
            vec3 d = normalize(vDir);
            float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
            vec3 col = mix(horizon, mid, smoothstep(0.47, 0.60, h));
            col = mix(col, top, smoothstep(0.56, 0.92, h));
            vec3 sunDir = normalize(vec3(-0.62, 0.07, -0.78));
            float sunGlow = pow(clamp(dot(d, sunDir), 0.0, 1.0), 8.0);
            col += glow * sunGlow * 0.42;
            col = mix(col, ground, smoothstep(0.47, 0.37, h));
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

/** Dezente Sterne über dem Abendhimmel. */
export function Stars() {
  const geometry = useMemo(() => {
    const count = 420;
    const positions = new Float32Array(count * 3);
    let state = 1234567;
    const rand = () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      const theta = rand() * Math.PI * 2;
      const y = 0.1 + rand() * 0.88;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const radius = 235;
      positions[i * 3] = Math.cos(theta) * r * radius;
      positions[i * 3 + 1] = y * radius;
      positions[i * 3 + 2] = Math.sin(theta) * r * radius;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return g;
  }, []);

  return (
    <points geometry={geometry} frustumCulled={false}>
      <pointsMaterial color="#dbe8ff" size={1.6} sizeAttenuation transparent opacity={0.75} depthWrite={false} />
    </points>
  );
}

/** Glaskuppel aus Halbkugel + Rippen + Horizontalringen. */
export function GlassDome({
  position,
  radius,
  ribCount = 8,
  ringFractions = [0.32, 0.62, 0.84],
  color = '#9fd0ff',
  opacity = 0.16,
  emissive = '#2f5f9e',
  emissiveIntensity = 0.45,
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
            color="#d5e6ff"
            emissive={emissive}
            emissiveIntensity={emissiveIntensity}
            metalness={0.55}
            roughness={0.35}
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
              color="#d5e6ff"
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
              metalness={0.55}
              roughness={0.35}
            />
          </mesh>
        );
      })}
    </group>
  );
}
