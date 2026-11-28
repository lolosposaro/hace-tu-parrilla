// Taller tab (HTML), CSV and PDF exports.
import { ANGLES, MATERIALS, heat, type Design } from './design';
import { planSheets, type Bar, type ProfilePlan, type SheetPlan } from './plan';
import { guide } from './guide';
import * as u from './units';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export function barSummary(b: Bar): string {
  const cnt = new Map<string, number>();
  for (const c of b.cuts) cnt.set(`${c.len}|${c.label}`, (cnt.get(`${c.len}|${c.label}`) ?? 0) + 1);
  return [...cnt].map(([k, q]) => { const [len, label] = k.split('|'); return `${q}× ${u.len(Number(len))} (${label})`; }).join(' + ');
}

export function renderTaller(d: Design, res: ProfilePlan[]): string {
  const kg = res.reduce((s, r) => s + r.kg, 0);
  const rows = res.map(r => `<tr><td>${esc(r.name)}</td><td class="n">${u.stock(r.stock)}</td><td class="n">${u.meters(r.meters)}</td>
    <td class="n">${u.meters(r.metersMargin)}</td><td class="n">${u.weight(r.kg)}</td><td class="n hl">${r.buy}</td></tr>`).join('');
  const bars = res.map(r => `<h3>${esc(r.name)} <span class="dim">· barras de ${u.stock(r.stock)}</span></h3>
    <table class="bars"><tr><th>#</th><th>cortes</th><th class="n">sobra</th></tr>${r.bars.map((b, i) =>
      `<tr><td>${i + 1}</td><td>${esc(barSummary(b))}</td><td class="n">${u.len(r.stock - b.used)}</td></tr>`).join('')}</table>`).join('');
  const pieces = d.pieces.map(x => `<tr><td>${esc(d.profiles[x.profile].name)}</td><td>${esc(x.label)}</td><td class="n">${u.len(x.len)}</td><td class="n">${x.qty}</td></tr>`).join('');
  const sp = planSheets(d);
  const desp = sp ? `<h2>${esc(sp.name)} <span class="dim">· hoja ${u.len(sp.W)} × ${u.len(sp.H)} o fraccionado por m²</span></h2>
  <table><tr><th>pieza</th><th class="n">medida</th><th class="n">cant</th></tr>${d.sheets.map(x =>
    `<tr><td>${esc(x.label)}</td><td class="n">${u.len(x.w)} × ${u.len(x.h)}</td><td class="n">${x.qty}</td></tr>`).join('')}</table>
  <p>Comprar <b class="hl">${sp.buy} hoja(s)</b> o fraccionado <b class="hl">${sp.m2Margin.toLocaleString('es-AR', { maximumFractionDigits: 2 })} m²</b> <span class="dim">(neto ${sp.m2.toLocaleString('es-AR', { maximumFractionDigits: 2 })} m² + margen)</span>. Se suelda abajo del marco, sobre las varillas de soporte.</p>` : '';
  const hw = d.hardware.map(h => `<tr><td>${esc(h.label)}</td><td class="n">${h.qty}</td><td>${esc(h.note)}</td></tr>`).join('');
  return `
  <div class="actions"><button data-act="csv">[c] descargar CSV</button><button data-act="pdf">[p] descargar PDF</button></div>
  <h2>Compra <span class="dim">· pérdida por corte ${u.len(d.p.kerf)} · margen ${d.p.margen}% · peso ≈ ${u.weight(kg)}</span></h2>
  <table><tr><th>perfil</th><th class="n">barra</th><th class="n">total</th><th class="n">+margen</th><th class="n">peso</th><th class="n">comprar</th></tr>${rows}</table>
  <h2>Cortes por barra</h2>${bars}${desp}
  <h2>Piezas</h2><table><tr><th>perfil</th><th>pieza</th><th class="n">largo</th><th class="n">cant</th></tr>${pieces}</table>
  <h2>Ferretería</h2><table><tr><th>ítem</th><th class="n">cant</th><th>detalle</th></tr>${hw}</table>
  <details class="guide"><summary>Guía de armado <span class="dim">· orden de soldadura, jigs y cómo evitar que se revire</span></summary>
  ${guide(d).map(g => `<h3>${esc(g.title)}</h3><ol>${g.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`).join('')}
  </details>
  <p class="legal">Valores orientativos. Verificá medidas en el taller antes de cortar.</p>`;
}

export function toCsv(res: ProfilePlan[], sp: SheetPlan | null = null): string {
  const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = ['perfil,barra,pieza,largo_mm,largo_in'];
  for (const r of res) r.bars.forEach((b, i) => b.cuts.forEach(c => lines.push([q(r.name), i + 1, q(c.label), c.len, q(u.inches(c.len))].join(','))));
  sp?.sheets.forEach((sheet, i) => sheet.forEach(c => lines.push([q(sp.name), `hoja ${i + 1}`, q(c.label), `${c.w}x${c.h}`, q(`${u.inches(c.w)} x ${u.inches(c.h)}`)].join(','))));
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
  save(new Blob(['\ufeff' + toCsv(res, planSheets(d))], { type: 'text/csv;charset=utf-8' }), fname(d, 'csv'));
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
  line(`${u.len(p.L)} x ${u.len(p.D)} · ${p.hojas} hoja(s) · altura ${u.height(p.altura)} (${H.nivel.toLowerCase()})`, 10);
  const fill = (r: string, luz: number) => (r === 'rejilla' ? 'metal desplegado 50x24' : `varilla luz ${u.len(luz)}`);
  line(`${MATERIALS[p.material].name} Ø${u.len(p.diametro)} · ${fill(p.relleno, p.luz)}` +
    (p.achurera ? ` · achurera ${u.len(p.achAncho)} ${fill(p.achRelleno, p.achLuz)}` : ''));
  line(`Hojas: ${ANGLES.find(a => a.id === p.anguloHoja)!.name} · Bastidor: ${ANGLES.find(a => a.id === p.anguloBastidor)!.name}`);
  line(`Soporte: ${p.soporte === '4patas' ? `4 patas · atrás ${u.height(p.inclinacion)} más alta` : `patas del lado achurera + cadena del lado del fuego (${p.ladoFuego === 'izq' ? 'izquierda' : 'derecha'}) · lado fuego ${u.height(p.inclinacion)} más alto`} · patas ${u.len(d.legLen)}`);
  line('Marcos con inglete a 45° en las 4 esquinas (como marco de foto). Varillas y desplegado soldados abajo de la cara superior.');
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
      if (z.relleno === 'rejilla') { doc.setFillColor(225, 225, 225); doc.rect(ox + (h.x0 + z.x0) * s, oy + 5 * s, (z.x1 - z.x0) * s, d.rodLen * s, 'FD'); }
      for (const zz of z.cross) doc.line(ox + (h.x0 + z.x0) * s, oy + zz * s, ox + (h.x0 + z.x1) * s, oy + zz * s);
    }
  }
  y = oy + p.D * s + 5;
  line(`${u.len(p.L)} x ${u.len(p.D)} · varilla ${u.len(d.rodLen)}`);

  doc.addPage(); y = 15;
  doc.setFont('courier', 'bold'); line('COMPRA', 12, 6); doc.setFont('courier', 'normal');
  for (const r of res) line(`${r.name}: ${r.buy} barra(s) de ${u.stock(r.stock)}  (${u.meters(r.meters)}, con margen ${u.meters(r.metersMargin)}, ${u.weight(r.kg)})`);
  const sp = planSheets(d);
  if (sp) line(`${sp.name}: ${sp.buy} hoja(s) de ${u.len(sp.W)} x ${u.len(sp.H)} o ${sp.m2Margin.toFixed(2)} m2 fraccionado · ${d.sheets.map(x => `${x.qty}x ${u.len(x.w)} x ${u.len(x.h)} (${x.label})`).join(', ')}`);
  for (const h of d.hardware) line(`${h.label}: ${h.qty}  (${h.note})`);
  y += 3;
  doc.setFont('courier', 'bold'); line('CORTES POR BARRA', 12, 6); doc.setFont('courier', 'normal');
  for (const r of res) {
    y += 1; doc.setFont('courier', 'bold'); line(r.name); doc.setFont('courier', 'normal');
    r.bars.forEach((b, i) => line(`  ${i + 1}. ${barSummary(b)}  · sobra ${u.len(r.stock - b.used)}`, 8, 4));
  }
  doc.addPage(); y = 15;
  doc.setFont('courier', 'bold'); line('GUIA DE ARMADO', 12, 6); doc.setFont('courier', 'normal');
  for (const g of guide(d)) {
    y += 2; doc.setFont('courier', 'bold'); line(g.title, 10, 5); doc.setFont('courier', 'normal');
    g.steps.forEach((st, i) => line(`${i + 1}. ${st}`, 8, 4));
  }
  y += 4;
  line('Valores orientativos. Verificá medidas en el taller antes de cortar.', 7);
  doc.save(fname(d, 'pdf'));
}
