// 3D-printable jig (comb) for spacing the rods, built from the real pitch of the design. Pure: boxes -> ASCII STL.
//
// It prints spine-down with the slots up; in use it's flipped over the rod ends, slots down over the rods.
// Two bodies in one STL: "inicio" (its end face is the tope: it butts against the inner face of the side angle,
// so the first slot lands on the first rod) and "peine" (half a pitch at each end, for leapfrogging: first slot
// over the last rod already tacked). The flat top is where the 2 sargentos go.
import type { Design, Frame } from './design';

// shortcut: assumes a ~220 mm printer bed; make it a setting if Lolo's printer is smaller/bigger.
export const JIG_MAX = 200;
export const JIG_HOLGURA = 0.3; // slot clearance over the rod Ø (#80: validate with a test print)
const JIG_ANCHO = 40, JIG_LOMO = 6; // comb width (along the rods) and solid spine over the slots

type Box = [number, number, number, number, number, number]; // x0 x1 y0 y1 z0 z1

export interface Jig { pitch: number; slot: number; depth: number; inicio: number[]; peine: number[]; boxes: Box[] }

/** Comb with `n` slots centred at `c` (mm from x = 0), ending at `end`, placed at z = z0. */
function comb(c: number[], end: number, slot: number, depth: number, z0: number): Box[] {
  const z1 = z0 + JIG_ANCHO, y0 = JIG_LOMO, out: Box[] = [[0, end, 0, JIG_LOMO, z0, z1]]; // spine on the bed, slots face up (no overhangs)
  let x = 0;
  for (const ci of c) { out.push([x, ci - slot / 2, y0, y0 + depth, z0, z1]); x = ci + slot / 2; }
  if (end > x) out.push([x, end, y0, y0 + depth, z0, z1]);
  return out;
}

export function jigFor(d: Design, f: Frame): Jig | null {
  const rods = f.zone.rods, dia = d.p.diametro;
  if (rods.length < 2) return null;
  const pitch = rods[1] - rods[0], slot = dia + JIG_HOLGURA, depth = Math.round(dia * 6) / 10; // rod sits 60 % deep
  const off = rods[0] - d.A.t; // from the inner face of the side angle (the tope) to the first rod centre
  const n1 = Math.min(rods.length, Math.floor((JIG_MAX - off - pitch / 2) / pitch) + 1);
  const n2 = Math.min(rods.length, Math.floor(JIG_MAX / pitch));
  const inicio = Array.from({ length: n1 }, (_, i) => off + i * pitch);
  const peine = Array.from({ length: n2 }, (_, i) => pitch / 2 + i * pitch);
  const boxes = [
    ...comb(inicio, inicio[n1 - 1] + pitch / 2, slot, depth, 0),
    ...comb(peine, n2 * pitch, slot, depth, JIG_ANCHO + 20),
  ];
  return { pitch, slot, depth, inicio, peine, boxes };
}

export function toStl(boxes: Box[], name: string): string {
  const f = (n: number) => n.toFixed(3);
  const out = [`solid ${name}`];
  for (const [x0, x1, y0, y1, z0, z1] of boxes) {
    // STL is Z-up for slicers: our y (height) goes to Z, z (width) to Y
    const v = (x: number, y: number, z: number) => [x, z, y];
    const quads: [number[], number[][]][] = [
      [[0, 0, -1], [v(x0, y0, z0), v(x0, y0, z1), v(x1, y0, z1), v(x1, y0, z0)]],
      [[0, 0, 1], [v(x0, y1, z0), v(x1, y1, z0), v(x1, y1, z1), v(x0, y1, z1)]],
      [[0, -1, 0], [v(x0, y0, z0), v(x1, y0, z0), v(x1, y1, z0), v(x0, y1, z0)]],
      [[0, 1, 0], [v(x0, y0, z1), v(x0, y1, z1), v(x1, y1, z1), v(x1, y0, z1)]],
      [[-1, 0, 0], [v(x0, y0, z0), v(x0, y1, z0), v(x0, y1, z1), v(x0, y0, z1)]],
      [[1, 0, 0], [v(x1, y0, z0), v(x1, y0, z1), v(x1, y1, z1), v(x1, y1, z0)]],
    ];
    for (const [nrm, [a, b, c, dd]] of quads) for (const tri of [[a, b, c], [a, c, dd]]) {
      out.push(`facet normal ${nrm.join(' ')}`, ' outer loop', ...tri.map(p => `  vertex ${p.map(f).join(' ')}`), ' endloop', 'endfacet');
    }
  }
  out.push(`endsolid ${name}`);
  return out.join('\n') + '\n';
}
