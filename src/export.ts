// Taller tab (HTML), CSV and PDF exports.
import { ANGLES, MATERIALS, heat, type Design } from './design';
import type { Bar, ProfilePlan } from './plan';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const m = (v: number, dp = 1) => v.toLocaleString('es-AR', { maximumFractionDigits: dp, minimumFractionDigits: dp });

export function barSummary(b: Bar): string {
  const cnt = new Map<string, number>();
  for (const c of b.cuts) cnt.set(`${c.len}|${c.label}`, (cnt.get(`${c.len}|${c.label}`) ?? 0) + 1);
  return [...cnt].map(([k, q]) => { const [len, label] = k.split('|'); return `${q}× ${len} (${label})`; }).join(' + ');
}

export function renderTaller(d: Design, res: ProfilePlan[]): string {
  const kg = res.reduce((s, r) => s + r.kg, 0);
  const rows = res.map(r => `<tr><td>${esc(r.name)}</td><td class="n">${r.stock / 1000} m</td><td class="n">${m(r.meters)}</td>
    <td class="n">${m(r.metersMargin)}</td><td class="n">${m(r.kg, 0)}</td><td class="n hl">${r.buy}</td></tr>`).join('');
  const bars = res.map(r => `<h3>${esc(r.name)} <span class="dim">· barras de ${r.stock / 1000} m</span></h3>
    <table class="bars"><tr><th>#</th><th>cortes</th><th class="n">sobra</th></tr>${r.bars.map((b, i) =>
      `<tr><td>${i + 1}</td><td>${esc(barSummary(b))}</td><td class="n">${Math.round(r.stock - b.used)}</td></tr>`).join('')}</table>`).join('');
  const pieces = d.pieces.map(x => `<tr><td>${esc(d.profiles[x.profile].name)}</td><td>${esc(x.label)}</td><td class="n">${x.len}</td><td class="n">${x.qty}</td></tr>`).join('');
  const hw = d.hardware.map(h => `<tr><td>${esc(h.label)}</td><td class="n">${h.qty}</td><td>${esc(h.note)}</td></tr>`).join('');
  return `
  <div class="actions"><button data-act="csv">[c] descargar CSV</button><button data-act="pdf">[p] descargar PDF</button></div>
  <h2>Compra <span class="dim">· kerf ${d.p.kerf} mm · margen ${d.p.margen}% · peso ≈ ${m(kg, 0)} kg</span></h2>
  <table><tr><th>perfil</th><th class="n">barra</th><th class="n">metros</th><th class="n">+margen</th><th class="n">kg</th><th class="n">comprar</th></tr>${rows}</table>
  <h2>Cortes por barra</h2>${bars}
  <h2>Piezas</h2><table><tr><th>perfil</th><th>pieza</th><th class="n">mm</th><th class="n">cant</th></tr>${pieces}</table>
  <h2>Ferretería</h2><table><tr><th>ítem</th><th class="n">cant</th><th>detalle</th></tr>${hw}</table>
  <p class="legal">Valores orientativos. Verificá medidas en el taller antes de cortar.</p>`;
}

export function toCsv(res: ProfilePlan[]): string {
  const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = ['perfil,barra,pieza,largo_mm'];
  for (const r of res) r.bars.forEach((b, i) => b.cuts.forEach(c => lines.push([q(r.name), i + 1, q(c.label), c.len].join(','))));
  return lines.join('\n') + '\n';
}

function save(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const fname = (d: Design, ext: string) => `parrilla-${d.p.L}x${d.p.D}.${ext}`;

export function downloadCsv(d: Design, res: ProfilePlan[]) {
  save(new Blob(['﻿' + toCsv(res)], { type: 'text/csv;charset=utf-8' }), fname(d, 'csv'));
}

export async function downloadPdf(d: Design, res: ProfilePlan[], snapshot: string | null) {
  const { jsPDF } = await import('jspdf'); // lazy: ~300 KB only when asked
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const p = d.p, H = heat(p.altura);
  let y = 15;
  const line = (t: string, size = 9, gap = 4.6) => {
    if (y > 282) { doc.addPage(); y = 15; }
    doc.setFontSize(size);
    for (const part of doc.splitTextToSize(t, 180)) { doc.text(part, 15, y); y += gap; }
  };
  doc.setFont('courier', 'bold');
  line('HACE TU PARRILLA', 16, 7);
  doc.setFont('courier', 'normal');
  line(`${p.L} x ${p.D} mm · ${p.hojas} hoja(s) · altura ${H.cm} cm (${H.nivel.toLowerCase()})`, 10);
  line(`${MATERIALS[p.material].name} Ø${p.diametro} · ${p.relleno} luz ${p.luz} mm` +
    (p.achurera ? ` · achurera ${p.achAncho} mm ${p.achRelleno} luz ${p.achLuz} mm` : ''));
  line(`Hojas: ${ANGLES.find(a => a.id === p.anguloHoja)!.name} · Bastidor: ${ANGLES.find(a => a.id === p.anguloBastidor)!.name}`);
  line(`Soporte: ${p.soporte === '4patas' ? 'patas al piso' : '2 patas + ganchos al techo'} · patas ${d.legLen} mm`);
  y += 2;
  if (snapshot) { doc.addImage(snapshot, 'JPEG', 15, y, 180, 100); y += 104; }

  // planta
  const s = Math.min(180 / p.L, 110 / p.D), ox = 15, oy = y + 4;
  doc.setFontSize(9); doc.text('Planta (frente abajo)', ox, y + 1);
  doc.setLineWidth(0.4); doc.rect(ox, oy, p.L * s, p.D * s);
  doc.setLineWidth(0.15);
  for (const h of d.hojas) {
    doc.rect(ox + h.x0 * s, oy, h.w * s, p.D * s);
    for (const z of h.zones) {
      for (const x of z.rods) doc.line(ox + (h.x0 + x) * s, oy + 5 * s, ox + (h.x0 + x) * s, oy + (p.D - 5) * s);
      for (const zz of z.cross) doc.line(ox + (h.x0 + z.x0) * s, oy + zz * s, ox + (h.x0 + z.x1) * s, oy + zz * s);
    }
  }
  y = oy + p.D * s + 5;
  line(`${p.L} mm x ${p.D} mm · varilla ${d.rodLen} mm`);

  doc.addPage(); y = 15;
  doc.setFont('courier', 'bold'); line('COMPRA', 12, 6); doc.setFont('courier', 'normal');
  for (const r of res) line(`${r.name}: ${r.buy} barra(s) de ${r.stock / 1000} m  (${m(r.meters)} m, con margen ${m(r.metersMargin)} m, ${m(r.kg, 0)} kg)`);
  for (const h of d.hardware) line(`${h.label}: ${h.qty}  (${h.note})`);
  y += 3;
  doc.setFont('courier', 'bold'); line('CORTES POR BARRA', 12, 6); doc.setFont('courier', 'normal');
  for (const r of res) {
    y += 1; doc.setFont('courier', 'bold'); line(r.name); doc.setFont('courier', 'normal');
    r.bars.forEach((b, i) => line(`  ${i + 1}. ${barSummary(b)}  · sobra ${Math.round(r.stock - b.used)}`, 8, 4));
  }
  y += 4;
  line('Valores orientativos. Verificá medidas en el taller antes de cortar.', 7);
  doc.save(fname(d, 'pdf'));
}
