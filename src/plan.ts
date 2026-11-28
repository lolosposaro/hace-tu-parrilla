// Cut plan: first-fit decreasing bin packing per profile (port of parrilla.py `pack`).
import type { Design } from './design';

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
