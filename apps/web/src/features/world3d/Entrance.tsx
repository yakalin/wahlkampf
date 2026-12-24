import { memo, useMemo } from 'react';
import { Text } from '@react-three/drei';
import { FONT_INTER, GlassDome } from './Sky';

const COLUMN_X = [-8.6, -5.6, -2.8, 2.8, 5.6, 8.6];
const WING_WINDOW_X = [11.7, 13.6, 15.5];
const WING_WINDOW_Y = [2.5, 6.3];
const LAMP_POSITIONS: Array<[number, number]> = [
  [-11.5, 10],
  [11.5, 10],
  [-15.5, 19.5],
  [15.5, 19.5],
  [-12.5, 26],
  [12.5, 26],
];

/** Vorplatz mit Säulenportal, Treppe, warm erleuchteten Fenstern und Glaskuppel. */
export const Entrance = memo(function Entrance({ shadows }: { shadows: boolean }) {
  const steps = useMemo(
    () =>
      Array.from({ length: 5 }, (_, i) => {
        const top = -0.9 + (i + 1) * 0.18;
        const height = top + 0.9;
        const zCenter = 0.6 + (4 - i + 0.5) * 0.9;
        return { top, height, yCenter: (-0.9 + top) / 2, zCenter };
      }),
    [],
  );

  return (
    <group>
      {/* Weite dunkle Fläche um das Gebäude */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.92, -20]} receiveShadow={shadows}>
        <planeGeometry args={[340, 340]} />
        <meshStandardMaterial color="#8bd27f" roughness={0.96} metalness={0.04} />
      </mesh>

      {/* Vorplatz */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.9, 17]} receiveShadow={shadows}>
        <planeGeometry args={[46, 38]} />
        <meshStandardMaterial color="#f3d59b" roughness={0.86} metalness={0.08} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.885, 10.4]}>
        <ringGeometry args={[7.2, 7.5, 48]} />
        <meshBasicMaterial color="#ff5ca8" transparent opacity={0.5} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.885, 10.4]}>
        <ringGeometry args={[3.3, 3.48, 40]} />
        <meshBasicMaterial color="#ffd43b" transparent opacity={0.55} />
      </mesh>

      {/* Treppe */}
      {steps.map((s, i) => (
        <mesh key={i} position={[0, s.yCenter, s.zCenter]} receiveShadow={shadows} castShadow={shadows}>
          <boxGeometry args={[23, s.height, 0.9]} />
          <meshStandardMaterial color={i % 2 === 0 ? '#fff6e0' : '#ffe7bd'} roughness={0.82} />
        </mesh>
      ))}
      {/* Treppenwangen */}
      {[-11.9, 11.9].map((x) => (
        <mesh key={x} position={[x, -0.15, 2.85]} castShadow={shadows} receiveShadow={shadows}>
          <boxGeometry args={[0.55, 1.5, 5.0]} />
          <meshStandardMaterial color="#e7b77b" roughness={0.85} />
        </mesh>
      ))}

      {/* Hauptbaukörper */}
      <mesh position={[0, 5.1, -11]} castShadow={shadows} receiveShadow={shadows}>
        <boxGeometry args={[34, 12.0, 22]} />
        <meshStandardMaterial color="#ffe3b0" roughness={0.86} metalness={0.02} />
      </mesh>
      {/* Sockel */}
      <mesh position={[0, -0.05, -11]} castShadow={shadows} receiveShadow={shadows}>
        <boxGeometry args={[35.2, 1.7, 23.2]} />
        <meshStandardMaterial color="#e2ad72" roughness={0.9} />
      </mesh>
      {/* Gesims + Dachplatte */}
      <mesh position={[0, 10.95, -11]} castShadow={shadows}>
        <boxGeometry args={[35.4, 0.6, 23.2]} />
        <meshStandardMaterial color="#fff8e8" roughness={0.8} />
      </mesh>
      <mesh position={[0, 11.4, -11]} castShadow={shadows} receiveShadow={shadows}>
        <boxGeometry args={[35.0, 0.35, 23.0]} />
        <meshStandardMaterial color="#ef6f6c" roughness={0.9} />
      </mesh>

      {/* Eckpylonen */}
      {[
        [-14.6, -1.7],
        [14.6, -1.7],
        [-14.6, -20.3],
        [14.6, -20.3],
      ].map(([x, z], i) => (
        <group key={i} position={[x ?? 0, 0, z ?? 0]}>
          <mesh position={[0, 5.8, 0]} castShadow={shadows}>
            <boxGeometry args={[3.4, 13.4, 3.4]} />
            <meshStandardMaterial color="#ffd9a0" roughness={0.86} />
          </mesh>
          <mesh position={[0, 13.4, 0]} rotation={[0, Math.PI / 4, 0]} castShadow={shadows}>
            <coneGeometry args={[2.65, 1.9, 4]} />
            <meshStandardMaterial color="#e85d75" roughness={0.7} />
          </mesh>
          <mesh position={[0, 8.4, 1.72]}>
            <boxGeometry args={[0.9, 3.0, 0.12]} />
            <meshStandardMaterial color="#ffe07a" emissive="#ffb02e" emissiveIntensity={0.55} />
          </mesh>
        </group>
      ))}

      {/* Säulenportikus */}
      {COLUMN_X.map((x) => (
        <group key={x} position={[x, 0, 2.5]}>
          <mesh position={[0, 4.25, 0]} castShadow={shadows}>
            <cylinderGeometry args={[0.4, 0.46, 8.5, 14]} />
            <meshStandardMaterial color="#fffdf6" roughness={0.72} />
          </mesh>
          <mesh position={[0, 8.52, 0]} castShadow={shadows}>
            <boxGeometry args={[1.18, 0.42, 1.18]} />
            <meshStandardMaterial color="#fff2d6" roughness={0.74} />
          </mesh>
          <mesh position={[0, 0.18, 0]}>
            <boxGeometry args={[1.12, 0.36, 1.12]} />
            <meshStandardMaterial color="#ffd9a0" roughness={0.8} />
          </mesh>
        </group>
      ))}
      {/* Architrav + Abschluss */}
      <mesh position={[0, 9.45, 2.45]} castShadow={shadows}>
        <boxGeometry args={[20.6, 1.5, 3.7]} />
        <meshStandardMaterial color="#fff2d6" roughness={0.8} />
      </mesh>
      <mesh position={[0, 10.4, 2.6]} castShadow={shadows}>
        <boxGeometry args={[21.6, 0.42, 4.3]} />
        <meshStandardMaterial color="#e9b97c" roughness={0.76} />
      </mesh>

      {/* Portal */}
      <mesh position={[0, 3.25, 0.02]}>
        <boxGeometry args={[5.0, 6.7, 0.35]} />
        <meshStandardMaterial color="#24507c" roughness={0.5} metalness={0.25} />
      </mesh>
      {[-1.08, 1.08].map((x) => (
        <mesh key={x} position={[x, 3.0, 0.22]}>
          <planeGeometry args={[2.0, 5.5]} />
          <meshStandardMaterial color="#ffe07a" emissive="#ffb02e" emissiveIntensity={1.25} roughness={0.2} />
        </mesh>
      ))}
      {/* Portalmullion + Rahmen */}
      <mesh position={[0, 3.0, 0.26]}>
        <boxGeometry args={[0.16, 5.6, 0.16]} />
        <meshStandardMaterial color="#3a2a20" metalness={0.5} roughness={0.4} />
      </mesh>
      {[1.4, 3.1, 4.4].map((y) => (
        <mesh key={y} position={[0, y, 0.26]}>
          <boxGeometry args={[4.2, 0.1, 0.16]} />
          <meshStandardMaterial color="#3a2a20" metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      {[-2.45, 2.45].map((x) => (
        <mesh key={x} position={[x, 3.6, 0.2]} castShadow={shadows}>
          <boxGeometry args={[0.5, 7.2, 0.75]} />
          <meshStandardMaterial color="#ffe0a8" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 7.35, 0.2]} castShadow={shadows}>
        <boxGeometry args={[5.5, 0.55, 0.85]} />
        <meshStandardMaterial color="#ffe0a8" roughness={0.8} />
      </mesh>

      {/* Kampagnen-Plakate im Comic-Stil: gelbes Banner über dem Portal + Pop-Art-Plakate */}
      <group>
        {/* Harter Versatzschatten hinter dem Banner */}
        <mesh position={[0.16, 9.32, 4.3]}>
          <boxGeometry args={[18.15, 1.62, 0.1]} />
          <meshStandardMaterial color="#1a140e" roughness={0.85} />
        </mesh>
        {/* Großer Schriftzug über dem Portal */}
        <mesh position={[0, 9.46, 4.42]}>
          <boxGeometry args={[17.8, 1.46, 0.12]} />
          <meshStandardMaterial color="#ffd43b" emissive="#ffd43b" emissiveIntensity={0.28} roughness={0.6} />
        </mesh>
        {[-0.68, 0.68].map((y) => (
          <mesh key={`banner-h-${y}`} position={[0, 9.46 + y, 4.5]}>
            <boxGeometry args={[17.8, 0.16, 0.08]} />
            <meshStandardMaterial color="#1a140e" roughness={0.75} />
          </mesh>
        ))}
        {[-8.82, 8.82].map((x) => (
          <mesh key={`banner-v-${x}`} position={[x, 9.46, 4.5]}>
            <boxGeometry args={[0.16, 1.46, 0.08]} />
            <meshStandardMaterial color="#1a140e" roughness={0.75} />
          </mesh>
        ))}
        <Text
          position={[0, 9.47, 4.52]}
          font={FONT_INTER}
          fontSize={1.0}
          letterSpacing={0.09}
          anchorX="center"
          anchorY="middle"
          color="#1a140e"
        >
          WAHLKAMPF!
        </Text>

        {/* Zwei senkrechte Pop-Art-Plakate am Säulengang rechts des Portals */}
        {[
          { x: 4.2, label: 'POLITIK', size: 0.36, bg: '#56d8e8', strip: '#1a140e' },
          { x: 7.1, label: 'ERLEBEN', size: 0.33, bg: '#ff9cc9', strip: '#1a140e' },
        ].map((b) => (
          <group key={b.label} position={[b.x, 6.45, 4.46]}>
            {/* Versatzschatten */}
            <mesh position={[0.14, -0.14, -0.06]}>
              <boxGeometry args={[1.9, 4.4, 0.08]} />
              <meshStandardMaterial color="#1a140e" roughness={0.85} />
            </mesh>
            <mesh>
              <boxGeometry args={[1.9, 4.4, 0.08]} />
              <meshStandardMaterial
                color={b.bg}
                emissive={b.bg}
                emissiveIntensity={0.22}
                roughness={0.7}
              />
            </mesh>
            {[-2.1, 2.1].map((y) => (
              <mesh key={y} position={[0, y, 0.06]}>
                <boxGeometry args={[1.9, 0.18, 0.07]} />
                <meshStandardMaterial color={b.strip} roughness={0.75} />
              </mesh>
            ))}
            {[-0.86, 0.86].map((x) => (
              <mesh key={`side-${x}`} position={[x, 0, 0.06]}>
                <boxGeometry args={[0.16, 4.4, 0.07]} />
                <meshStandardMaterial color={b.strip} roughness={0.75} />
              </mesh>
            ))}
            {/* Gelber Sticker-Kreis oben */}
            <mesh position={[0, 1.52, 0.07]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.34, 0.34, 0.05, 20]} />
              <meshStandardMaterial color="#ffd43b" roughness={0.55} />
            </mesh>
            <Text
              position={[0, 0.42, 0.1]}
              font={FONT_INTER}
              fontSize={b.size}
              letterSpacing={0.03}
              anchorX="center"
              anchorY="middle"
              color="#1a140e"
            >
              {b.label}
            </Text>
            <mesh position={[0, -0.62, 0.07]}>
              <boxGeometry args={[1.1, 0.1, 0.03]} />
              <meshStandardMaterial color="#1a140e" roughness={0.7} />
            </mesh>
            <Text
              position={[0, -1.28, 0.1]}
              font={FONT_INTER}
              fontSize={0.21}
              letterSpacing={0.07}
              anchorX="center"
              anchorY="middle"
              color="#1a140e"
            >
              WAHLKAMPF
            </Text>
          </group>
        ))}
      </group>

      {/* Warm erleuchtete Fenster in den Seitenflügeln */}
      {WING_WINDOW_X.flatMap((x) =>
        WING_WINDOW_Y.map((y) => (
          <group key={`${x}-${y}`}>
            {[-x, x].map((wx) => (
              <group key={wx} position={[wx, y, 0.04]}>
                <mesh position={[0, 0, 0]}>
                  <boxGeometry args={[1.28, 2.7, 0.22]} />
                  <meshStandardMaterial color="#f0bd7f" roughness={0.85} />
                </mesh>
                <mesh position={[0, 0, 0.12]}>
                  <planeGeometry args={[0.96, 2.36]} />
                  <meshStandardMaterial
                    color="#ffe680"
                    emissive="#ffb02e"
                    emissiveIntensity={wx < 0 ? 0.42 : 0.82}
                    roughness={0.25}
                  />
                </mesh>
                <mesh position={[0, 0, 0.14]}>
                  <boxGeometry args={[0.07, 2.4, 0.05]} />
                  <meshStandardMaterial color="#3b2b20" />
                </mesh>
                <mesh position={[0, 0.1, 0.14]}>
                  <boxGeometry args={[1.0, 0.07, 0.05]} />
                  <meshStandardMaterial color="#3b2b20" />
                </mesh>
              </group>
            ))}
          </group>
        )),
      )}

      {/* Dachkuppel */}
      <mesh position={[0, 12.15, -8]} castShadow={shadows}>
        <cylinderGeometry args={[7.0, 7.3, 1.3, 28]} />
        <meshStandardMaterial color="#e9b97c" roughness={0.85} />
      </mesh>
      <GlassDome position={[0, 12.7, -8]} radius={6.3} ribCount={10} opacity={0.3} color="#9fe9ff" emissive="#58c9ee" emissiveIntensity={0.45} />
      {/* Warmes Licht im Kuppelinneren */}
      <mesh position={[0, 14.4, -8]}>
        <cylinderGeometry args={[0.9, 1.5, 2.6, 12]} />
        <meshStandardMaterial color="#fff1a8" emissive="#ffc43d" emissiveIntensity={2.2} transparent opacity={0.86} />
      </mesh>
      <mesh position={[0, 12.74, -8]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[6.3, 0.09, 8, 48]} />
        <meshStandardMaterial color="#ffd43b" emissive="#ffb02e" emissiveIntensity={0.45} metalness={0.4} roughness={0.4} />
      </mesh>

      {/* Laternen auf dem Vorplatz */}
      {LAMP_POSITIONS.map(([x, z], i) => (
        <group key={i} position={[x, -0.9, z]}>
          <mesh position={[0, 2.25, 0]}>
            <cylinderGeometry args={[0.09, 0.14, 4.5, 8]} />
            <meshStandardMaterial color="#3b2f2a" metalness={0.6} roughness={0.45} />
          </mesh>
          <mesh position={[0, 4.55, 0]}>
            <sphereGeometry args={[0.26, 12, 10]} />
            <meshStandardMaterial color="#fff2a8" emissive="#ffc43d" emissiveIntensity={2.4} />
          </mesh>
        </group>
      ))}

      {/* Hecken als Rahmung */}
      {[-20.5, 20.5].map((x) => (
        <mesh key={x} position={[x, -0.35, 8]} receiveShadow={shadows}>
          <boxGeometry args={[2.0, 1.1, 18]} />
          <meshStandardMaterial color="#3fae5a" roughness={0.95} />
        </mesh>
      ))}

      {/* Licht vor dem Portal + warme Fassadenfluter */}
      <pointLight position={[0, 4.2, 8.5]} color="#ffbe73" intensity={96} distance={42} decay={2} />
      <pointLight position={[7.5, 6.2, 4.2]} color="#ffd39c" intensity={52} distance={26} decay={2} />
      <pointLight position={[-7.5, 6.2, 4.2]} color="#ffd39c" intensity={24} distance={24} decay={2} />
    </group>
  );
});
