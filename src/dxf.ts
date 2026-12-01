// Plan view (planta) as DXF R12 lines, mm, origin at the front-left corner of the parrilla, y = depth (front = 0).
// Layers: MARCO (outer + inner edge of the angle), VARILLA (rods / desplegado supports), DESPLEGADO (sheet outline).
import type { Design } from './design';

type Seg = [string, number, number, number, number];

export function planSegments(d: Design): Seg[] {
  const D = d.p.D, w = d.A.w, out: Seg[] = [];
  const rect = (layer: string, x0: number, y0: number, x1: number, y1: number) =>
    out.push([layer, x0, y0, x1, y0], [layer, x1, y0, x1, y1], [layer, x1, y1, x0, y1], [layer, x0, y1, x0, y0]);
  for (const f of d.frames) {
    const X = (x: number) => f.x0 + x, z = f.zone;
    rect('MARCO', X(0), 0, X(f.w), D);
    rect('MARCO', X(w), w, X(f.w - w), D - w);
    for (const x of z.rods) out.push(['VARILLA', X(x), 5, X(x), D - 5]);
    for (const y of z.cross) out.push(['VARILLA', X(z.x0), y, X(z.x1), y]);
    if (z.sheet) rect('DESPLEGADO', X(z.sheet[0]), z.sheet[2], X(z.sheet[1]), z.sheet[3]);
  }
  return out;
}

export function toDxf(d: Design): string {
  const n = (v: number) => (Math.round(v * 100) / 100).toString();
  const body = planSegments(d).flatMap(([layer, x0, y0, x1, y1]) =>
    ['0', 'LINE', '8', layer, '10', n(x0), '20', n(y0), '30', '0', '11', n(x1), '21', n(y1), '31', '0']);
  return ['0', 'SECTION', '2', 'ENTITIES', ...body, '0', 'ENDSEC', '0', 'EOF'].join('\n') + '\n';
}
