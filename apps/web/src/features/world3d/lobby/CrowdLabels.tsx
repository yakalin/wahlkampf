/**
 * Comic-Namensschilder über den Lobby-Figuren.
 *
 * Jedes Schild ist ein Billboards aus hellem Papier, dicker Tinte-Kontur und hartem
 * Versatzschatten; der Name wird mit drei <Text> und der lokalen DejaVuSans-Bold-TTF
 * (troika-kompatibel, siehe AGENTS.md) gesetzt. Die Höhe kommt aus der kollisionsfreien
 * Layoutberechnung (versetzte Höhen bei vielen Personen).
 */
import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Text } from '@react-three/drei';
import { FONT_INTER } from '../Sky';
import { computePop } from './anim';
import type { LabelEntry, MemberRuntime } from './types';

const UNIT_PLANE = new THREE.PlaneGeometry(1, 1);

interface LabelMaterials {
  inkNormal: THREE.MeshBasicMaterial;
  paperNormal: THREE.MeshBasicMaterial;
  inkDim: THREE.MeshBasicMaterial;
  paperDim: THREE.MeshBasicMaterial;
}

interface CrowdLabelsProps {
  entries: LabelEntry[];
  membersRef: { current: Map<string, MemberRuntime> };
  reducedMotion: boolean;
}

function CrowdLabel({
  entry,
  mats,
  register,
}: {
  entry: LabelEntry;
  mats: LabelMaterials;
  register: (id: string, group: THREE.Group | null) => void;
}) {
  const dim = !entry.connected;
  const ink = dim ? mats.inkDim : mats.inkNormal;
  const paper = dim ? mats.paperDim : mats.paperNormal;
  const w = entry.width + entry.border * 2;
  const h = entry.height + entry.border * 2;
  const zPaper = entry.border * 0.35;
  const zText = entry.border * 0.9;
  return (
    <group
      ref={(g) => {
        register(entry.id, g);
      }}
    >
      {/* harter Versatzschatten */}
      <mesh
        geometry={UNIT_PLANE}
        material={ink}
        position={[entry.shadow, -entry.shadow, -entry.border * 0.5]}
        scale={[w, h, 1]}
      />
      {/* Tinte-Kontur */}
      <mesh geometry={UNIT_PLANE} material={ink} position={[0, 0, 0]} scale={[w, h, 1]} />
      {/* Papierfläche */}
      <mesh
        geometry={UNIT_PLANE}
        material={paper}
        position={[0, 0, zPaper]}
        scale={[entry.width, entry.height, 1]}
      />
      <Text
        font={FONT_INTER}
        fontSize={entry.fontWorld}
        color={dim ? '#6d665c' : '#1a140e'}
        fillOpacity={dim ? 0.85 : 1}
        anchorX="center"
        anchorY="middle"
        position={[0, 0, zText]}
      >
        {entry.name}
      </Text>
    </group>
  );
}

export function CrowdLabels({ entries, membersRef, reducedMotion }: CrowdLabelsProps) {
  const camera = useThree((s) => s.camera);
  const refs = useRef(new Map<string, THREE.Group>());

  const mats = useMemo<LabelMaterials>(
    () => ({
      inkNormal: new THREE.MeshBasicMaterial({ color: '#1a140e', toneMapped: false }),
      paperNormal: new THREE.MeshBasicMaterial({ color: '#fff6e0', toneMapped: false }),
      inkDim: new THREE.MeshBasicMaterial({ color: '#6f685f', toneMapped: false }),
      paperDim: new THREE.MeshBasicMaterial({ color: '#ece6da', toneMapped: false }),
    }),
    [],
  );

  useFrame(() => {
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    for (const entry of entries) {
      const group = refs.current.get(entry.id);
      if (!group) continue;
      const member = membersRef.current.get(entry.id);
      if (!member) {
        group.visible = false;
        continue;
      }
      const pop = computePop(member, now, reducedMotion);
      if (!pop.alive || pop.popScale <= 0.002) {
        group.visible = false;
        continue;
      }
      group.visible = true;
      group.position.set(entry.x, entry.worldY + pop.hopWorld, entry.z);
      group.quaternion.copy(camera.quaternion);
      group.scale.setScalar(pop.popScale);
    }
  });

  return (
    <group>
      {entries.map((entry) => (
        <CrowdLabel
          key={entry.id}
          entry={entry}
          mats={mats}
          register={(id, g) => {
            if (g) refs.current.set(id, g);
            else refs.current.delete(id);
          }}
        />
      ))}
    </group>
  );
}

export default CrowdLabels;
