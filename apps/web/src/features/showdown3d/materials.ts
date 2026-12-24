import * as THREE from 'three';
import type { StagedFighter } from './resolve';

export interface FighterMaterials {
  skin: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  hairTie: THREE.MeshStandardMaterial;
  outfit: THREE.MeshStandardMaterial;
  shirt: THREE.MeshStandardMaterial;
  tie: THREE.MeshStandardMaterial;
  glove: THREE.MeshStandardMaterial;
  cuff: THREE.MeshStandardMaterial;
  shoe: THREE.MeshStandardMaterial;
  pants: THREE.MeshStandardMaterial;
  frame: THREE.MeshStandardMaterial;
  lens: THREE.MeshPhysicalMaterial;
  eye: THREE.MeshStandardMaterial;
  pupil: THREE.MeshStandardMaterial;
  mouth: THREE.MeshStandardMaterial;
  brow: THREE.MeshStandardMaterial;
  stubble: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
  pearl: THREE.MeshStandardMaterial;
  visor: THREE.MeshStandardMaterial;
}

function safeColor(hex: string, fallback: string): THREE.Color {
  try {
    return new THREE.Color(hex);
  } catch {
    return new THREE.Color(fallback);
  }
}

function std(
  color: THREE.ColorRepresentation,
  roughness = 0.58,
  metalness = 0.02,
  extra: Partial<THREE.MeshStandardMaterialParameters> = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

/**
 * Materialien einer Karikatur bzw. eines Logo-Dummies. Pro Figur memoisiert und
 * beim Unmount disposed. Alle Figuren nutzen denselben Materialumfang.
 */
export function createFighterMaterials(fighter: StagedFighter): FighterMaterials {
  const party = safeColor(fighter.color, '#f5c542');
  const app = fighter.appearance;
  const logo = fighter.logoOnly;

  const partyLight = party.clone().lerp(new THREE.Color('#ffffff'), 0.35);
  const partyLighter = party.clone().lerp(new THREE.Color('#ffffff'), 0.55);
  const partyDark = party.clone().lerp(new THREE.Color('#0b1020'), 0.42);
  const partyDeep = party.clone().lerp(new THREE.Color('#050914'), 0.68);

  if (logo) {
    return {
      skin: std(partyLight, 0.42, 0.05),
      hair: std(partyDark, 0.5, 0.05),
      hairTie: std(partyDeep, 0.6, 0.05),
      outfit: std(party, 0.38, 0.08),
      shirt: std(partyDark, 0.45, 0.05),
      tie: std(partyLighter, 0.4, 0.05),
      glove: std(partyLight, 0.35, 0.08),
      cuff: std(partyDeep, 0.5, 0.05),
      shoe: std('#11182b', 0.6, 0.1),
      pants: std(partyDark, 0.5, 0.05),
      frame: std('#0d1528', 0.4, 0.2),
      lens: new THREE.MeshPhysicalMaterial({
        color: '#9fdcff',
        roughness: 0.15,
        metalness: 0.1,
        transparent: true,
        opacity: 0.35,
      }),
      eye: std('#eaf2ff', 0.4),
      pupil: std('#101627', 0.4),
      mouth: std(partyDeep, 0.6),
      brow: std(partyDeep, 0.5),
      stubble: std(partyDeep, 0.6),
      accent: std(partyLighter, 0.4, 0.06),
      gold: std('#f5c542', 0.3, 0.7),
      white: std('#f4f7ff', 0.45),
      pearl: std('#f6f1e4', 0.28, 0.08),
      visor: std('#0b1326', 0.25, 0.35),
    };
  }

  const skin = safeColor(app.skin, '#f1c7a5');
  const hair = safeColor(app.hair_color, '#4a3b2c');
  const outfit = safeColor(app.outfit_color, '#2b3445');
  const shirt = safeColor(app.shirt_color, '#f2f2f2');
  const pants =
    app.outfit === 'shirt' || app.outfit === 'sweater'
      ? new THREE.Color('#2f3f5e')
      : outfit.clone().lerp(new THREE.Color('#0b1020'), 0.25);

  return {
    skin: std(skin, 0.62, 0.0),
    hair: std(hair, app.hair_style === 'ponytail' ? 0.5 : 0.72, 0.0, { side: THREE.DoubleSide }),
    hairTie: std(hair.clone().lerp(new THREE.Color('#9a7b58'), 0.35), 0.8, 0.0),
    outfit: std(outfit, 0.66, 0.0),
    shirt: std(shirt, 0.6, 0.0),
    tie: std(party, 0.5, 0.05),
    glove: std(party, 0.34, 0.06),
    cuff: std(party.clone().lerp(new THREE.Color('#ffffff'), 0.65), 0.5, 0.02),
    shoe: std('#171a24', 0.5, 0.08),
    pants: std(pants, 0.68, 0.0),
    frame: std('#1c1f29', 0.35, 0.25),
    lens: new THREE.MeshPhysicalMaterial({
      color: '#cfe9ff',
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.22,
      transmission: 0,
    }),
    eye: std('#ffffff', 0.4),
    pupil: std('#1b1b25', 0.35),
    mouth: std('#7a3b34', 0.6),
    brow: std(hair.clone().lerp(new THREE.Color('#161616'), 0.45), 0.65),
    stubble: std(hair.clone().lerp(skin, 0.58), 0.94, 0, { side: THREE.DoubleSide }),
    accent: std(party, 0.42, 0.05),
    gold: std('#f5c542', 0.28, 0.75),
    white: std('#f4f7ff', 0.45),
    pearl: std('#f6f1e4', 0.28, 0.08),
    visor: std('#10182c', 0.3, 0.25),
  };
}

export function disposeFighterMaterials(m: FighterMaterials): void {
  const seen = new Set<THREE.Material>();
  for (const mat of Object.values(m)) {
    if (!seen.has(mat)) {
      seen.add(mat);
      mat.dispose();
    }
  }
}
