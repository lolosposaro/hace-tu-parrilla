// Cut plan: first-fit decreasing bin packing per profile (port of parrilla.py `pack`).
import { DESPLEGADO, type Design, type SheetPiece } from './design';

export interface Cut { label: string; len: number }
export interface Bar { cuts: Cut[]; used: number }
export interface ProfilePlan {
  key: string; name: string; stock: number; bars: Bar[];
  meters: number; metersMargin: number; kg: number; buy: number;
}

export function pack(items: { label: string; len: number; qty: number }[], stock: number, kerf: number): Bar[] {
  const flat = items.flatMap(i => Array.from({ length: i.qty }, () => ({ label: i.label, len: i.len })));
  // same order as Python sorted((l, lab), reverse=True)
  flat.sort((a, b) => b.len - a.len || (a.label < b.label ? 1 : a.label > b.label ? -1 : 0));
  const bars: Bar[] = [];
  for (const c of flat) {
    const b = bars.find(b => b.used + c.len + kerf <= stock);
    if (b) { b.cuts.push(c); b.used += c.len + kerf; }
    else bars.push({ cuts: [c], used: c.len + kerf }); // oversize pieces get their own bar; design.ts warns
  }
  return bars;
}

export function plan(d: Design): ProfilePlan[] {
  const keys = [...new Set(d.pieces.map(x => x.profile))];
  return keys.map(key => {
    const pr = d.profiles[key];
    const items = d.pieces.filter(x => x.profile === key);
    const bars = pack(items, pr.stock, d.p.kerf);
    const meters = items.reduce((s, x) => s + x.len * x.qty, 0) / 1000;
    const metersMargin = meters * (1 + d.p.margen / 100);
    return {
      key, name: pr.name, stock: pr.stock, bars, meters, metersMargin,
      kg: meters * pr.kgm,
      buy: Math.max(bars.length, Math.ceil((metersMargin * 1000) / pr.stock)),
    };
  });
}

// --- metal desplegado: shelf packing of rectangles on a stock sheet ---
export interface Placed { label: string; w: number; h: number; x: number; y: number }
export interface SheetPlan { name: string; W: number; H: number; sheets: Placed[][]; m2: number; m2Margin: number; buy: number }

// shortcut: simple shelf packing (rows), no rotation search; fine for a handful of grill-sized pieces.
export function packSheets(items: SheetPiece[], W: number, H: number, kerf: number): Placed[][] {
  const flat = items.flatMap(i => Array.from({ length: i.qty }, () => {
    const [w, h] = i.w > W ? [i.h, i.w] : [i.w, i.h]; // turn it if it only fits sideways
    return { label: i.label, w, h };
  })).sort((a, b) => b.h - a.h || b.w - a.w);
  const sheets: { placed: Placed[]; shelves: { y: number; h: number; x: number }[] }[] = [];
  for (const c of flat) {
    let done = false;
    for (const sh of sheets) {
      const shelf = sh.shelves.find(f => c.h <= f.h && f.x + c.w <= W);
      if (shelf) { sh.placed.push({ ...c, x: shelf.x, y: shelf.y }); shelf.x += c.w + kerf; done = true; break; }
      const top = sh.shelves.reduce((m, f) => Math.max(m, f.y + f.h + kerf), 0);
      if (top + c.h <= H) { sh.shelves.push({ y: top, h: c.h, x: c.w + kerf }); sh.placed.push({ ...c, x: 0, y: top }); done = true; break; }
    }
    if (!done) sheets.push({ placed: [{ ...c, x: 0, y: 0 }], shelves: [{ y: 0, h: c.h, x: c.w + kerf }] });
  }
  return sheets.map(s => s.placed);
}

export function planSheets(d: Design): SheetPlan | null {
  if (!d.sheets.length) return null;
  const [W, H] = DESPLEGADO.sheet;
  const m2 = d.sheets.reduce((s, x) => s + (x.w * x.h * x.qty) / 1e6, 0);
  const sheets = packSheets(d.sheets, W, H, d.p.kerf);
  return { name: DESPLEGADO.name, W, H, sheets, m2, m2Margin: m2 * (1 + d.p.margen / 100), buy: sheets.length };
}
