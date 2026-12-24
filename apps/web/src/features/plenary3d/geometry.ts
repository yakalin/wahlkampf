/**
 * Kleiner prozeduraler Geometrie-Baukasten für den Plenarsaal.
 *
 * Alle Teile (Stufen, Tische, Brüstungen, Aisle-Streifen …) werden zu wenigen
 * BufferGeometries zusammengefasst, damit der Saal mit einer Handvoll Draw-Calls
 * auskommt. Winkel werden von +Z aus gemessen: x = r·sin θ, z = r·cos θ.
 */
import * as THREE from 'three';

type V3 = [number, number, number];

export interface SectorOptions {
  r0: number;
  r1: number;
  y0: number;
  y1: number;
  a0: number;
  a1: number;
  segments?: number;
  top?: boolean;
  bottom?: boolean;
  inner?: boolean;
  outer?: boolean;
  caps?: boolean;
}

function polar(r: number, y: number, a: number): V3 {
  return [r * Math.sin(a), y, r * Math.cos(a)];
}

function radial(a: number): V3 {
  return [Math.sin(a), 0, Math.cos(a)];
}

function inward(a: number): V3 {
  return [-Math.sin(a), 0, -Math.cos(a)];
}

function tangent(a: number): V3 {
  return [Math.cos(a), 0, -Math.sin(a)];
}

function neg(v: V3): V3 {
  return [-v[0], -v[1], -v[2]];
}

export class MeshBuilder {
  private pos: number[] = [];
  private nrm: number[] = [];
  private uv: number[] = [];
  private idx: number[] = [];
  private count = 0;
  private readonly detail: number;

  /** @param detail >1 vergröbert die Segmentierung (für quality='low'). */
  constructor(detail = 1) {
    this.detail = Math.max(0.5, detail);
  }

  private quad(a: V3, b: V3, c: V3, d: V3, na: V3, nb: V3, nc: V3, nd: V3): void {
    const i = this.count;
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    this.nrm.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2], nd[0], nd[1], nd[2]);
    this.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    this.count += 4;
  }

  /** Fügt ein gekrümmtes Sektor-Volumen (Ringausschnitt) hinzu. */
  addSector(opts: SectorOptions): this {
    const {
      r0,
      r1,
      y0,
      y1,
      a0,
      a1,
      top = true,
      bottom = false,
      inner = true,
      outer = false,
      caps = true,
    } = opts;
    const span = a1 - a0;
    const segs =
      opts.segments ?? Math.max(2, Math.ceil((Math.abs(span) * Math.max(r0, r1)) / (1.15 * this.detail)));
    const dA = span / segs;
    const up: V3 = [0, 1, 0];
    const down: V3 = [0, -1, 0];

    for (let i = 0; i < segs; i++) {
      const ta = a0 + i * dA;
      const tb = ta + dA;

      if (top) {
        this.quad(
          polar(r0, y1, ta),
          polar(r1, y1, ta),
          polar(r1, y1, tb),
          polar(r0, y1, tb),
          up,
          up,
          up,
          up,
        );
      }
      if (bottom) {
        this.quad(
          polar(r0, y0, ta),
          polar(r0, y0, tb),
          polar(r1, y0, tb),
          polar(r1, y0, ta),
          down,
          down,
          down,
          down,
        );
      }
      if (inner) {
        const na = inward(ta);
        const nb = inward(tb);
        this.quad(
          polar(r0, y0, ta),
          polar(r0, y1, ta),
          polar(r0, y1, tb),
          polar(r0, y0, tb),
          na,
          na,
          nb,
          nb,
        );
      }
      if (outer) {
        const na = radial(ta);
        const nb = radial(tb);
        this.quad(
          polar(r1, y0, ta),
          polar(r1, y0, tb),
          polar(r1, y1, tb),
          polar(r1, y1, ta),
          na,
          nb,
          nb,
          na,
        );
      }
    }

    if (caps && Math.abs(span) < Math.PI * 2 - 1e-3) {
      const capA = a1;
      const tA = tangent(capA);
      this.quad(
        polar(r0, y0, capA),
        polar(r0, y1, capA),
        polar(r1, y1, capA),
        polar(r1, y0, capA),
        tA,
        tA,
        tA,
        tA,
      );
      const capB = a0;
      const tB = neg(tangent(capB));
      this.quad(
        polar(r0, y0, capB),
        polar(r1, y0, capB),
        polar(r1, y1, capB),
        polar(r0, y1, capB),
        tB,
        tB,
        tB,
        tB,
      );
    }
    return this;
  }

  /** Fügt eine Box (zentriert, optional um Y gedreht) hinzu. */
  addBox(cx: number, cy: number, cz: number, w: number, h: number, d: number, ry = 0): this {
    const hx = w / 2;
    const hy = h / 2;
    const hz = d / 2;
    const cos = Math.cos(ry);
    const sin = Math.sin(ry);
    const map = (x: number, y: number, z: number): V3 => [
      cx + x * cos + z * sin,
      cy + y,
      cz - x * sin + z * cos,
    ];
    const mapDir = (x: number, y: number, z: number): V3 => [x * cos + z * sin, y, -x * sin + z * cos];

    const px: V3 = mapDir(1, 0, 0);
    const nx: V3 = mapDir(-1, 0, 0);
    const py: V3 = [0, 1, 0];
    const ny: V3 = [0, -1, 0];
    const pz: V3 = mapDir(0, 0, 1);
    const nz: V3 = mapDir(0, 0, -1);

    // +X
    this.quad(
      map(hx, -hy, hz),
      map(hx, -hy, -hz),
      map(hx, hy, -hz),
      map(hx, hy, hz),
      px,
      px,
      px,
      px,
    );
    // -X
    this.quad(
      map(-hx, -hy, -hz),
      map(-hx, -hy, hz),
      map(-hx, hy, hz),
      map(-hx, hy, -hz),
      nx,
      nx,
      nx,
      nx,
    );
    // +Y
    this.quad(
      map(-hx, hy, hz),
      map(hx, hy, hz),
      map(hx, hy, -hz),
      map(-hx, hy, -hz),
      py,
      py,
      py,
      py,
    );
    // -Y
    this.quad(
      map(-hx, -hy, -hz),
      map(hx, -hy, -hz),
      map(hx, -hy, hz),
      map(-hx, -hy, hz),
      ny,
      ny,
      ny,
      ny,
    );
    // +Z
    this.quad(
      map(-hx, -hy, hz),
      map(hx, -hy, hz),
      map(hx, hy, hz),
      map(-hx, hy, hz),
      pz,
      pz,
      pz,
      pz,
    );
    // -Z
    this.quad(
      map(hx, -hy, -hz),
      map(-hx, -hy, -hz),
      map(-hx, hy, -hz),
      map(hx, hy, -hz),
      nz,
      nz,
      nz,
      nz,
    );
    return this;
  }

  get isEmpty(): boolean {
    return this.count === 0;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/** Deterministischer PRNG (mulberry32). */
export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
