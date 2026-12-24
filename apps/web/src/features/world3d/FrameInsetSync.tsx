/**
 * Rückt das 3D-Bild in den freien Bereich neben HTML-Panels (`useWorld().frameInset`).
 *
 * Technik: `camera.setViewOffset` mit einem Bezugsrahmen, der kleiner ist als die Canvas –
 * das ursprüngliche Bild wird so verkleinert und im freien Rechteck zentriert (Zoom-out statt
 * Beschnitt). Kameraposition/-fahrten der CameraRig bleiben unverändert; der Übergang wird
 * weich interpoliert. Ohne Inset wird der View-Offset entfernt.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { useWorld } from './store';

export function FrameInsetSync() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  // aktueller (geglätteter) Zustand: Skalierung und Mittelpunkt des Bildes (Anteile)
  const cur = useRef({ s: 1, cx: 0.5, cy: 0.5 });

  useFrame((_, delta) => {
    const inset = useWorld.getState().frameInset;
    const l = inset ? Math.max(0, Math.min(0.6, inset.left)) : 0;
    const r = inset ? Math.max(0, Math.min(0.6, inset.right)) : 0;
    const t = inset ? Math.max(0, Math.min(0.6, inset.top)) : 0;
    const b = inset ? Math.max(0, Math.min(0.6, inset.bottom)) : 0;
    const target = {
      s: Math.max(0.35, Math.min(1 - l - r, 1 - t - b)),
      cx: (l + (1 - r)) / 2,
      cy: (t + (1 - b)) / 2,
    };
    const c = cur.current;
    const k = 1 - Math.exp(-Math.min(0.1, delta) * 5);
    const next = {
      s: c.s + (target.s - c.s) * k,
      cx: c.cx + (target.cx - c.cx) * k,
      cy: c.cy + (target.cy - c.cy) * k,
    };
    const settled =
      Math.abs(next.s - target.s) < 0.001 &&
      Math.abs(next.cx - target.cx) < 0.001 &&
      Math.abs(next.cy - target.cy) < 0.001;
    cur.current = settled ? target : next;
    const { s, cx, cy } = cur.current;

    const W = size.width;
    const H = size.height;
    if (W <= 0 || H <= 0) return;
    if (s >= 0.999 && Math.abs(cx - 0.5) < 0.001 && Math.abs(cy - 0.5) < 0.001) {
      if (camera.view?.enabled) camera.clearViewOffset();
      return;
    }
    const fullW = s * W;
    const fullH = s * H;
    const x = -(cx * W - fullW / 2);
    const y = -(cy * H - fullH / 2);
    const v = camera.view;
    if (
      v?.enabled &&
      Math.abs(v.fullWidth - fullW) < 0.01 &&
      Math.abs(v.fullHeight - fullH) < 0.01 &&
      Math.abs(v.offsetX - x) < 0.01 &&
      Math.abs(v.offsetY - y) < 0.01 &&
      v.width === W &&
      v.height === H
    ) {
      return;
    }
    camera.setViewOffset(fullW, fullH, x, y, W, H);
  });

  return null;
}
