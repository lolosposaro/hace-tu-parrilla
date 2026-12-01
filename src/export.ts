// Taller tab (HTML), CSV and PDF exports.
import { MATERIALS, heat, type Design } from './design';
import { planSheets, type Bar, type ProfilePlan, type SheetPlan } from './plan';
import { guide, tackOrder } from './guide';
import { jigFor, toStl } from './jig';
import { toDxf } from './dxf';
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
  <div class="actions"><button data-act="wa" class="wa">pedir presupuesto por WhatsApp</button><button data-act="csv">[c] descargar CSV</button><button data-act="pdf">[p] descargar PDF</button><button data-act="dxf">descargar DXF (planta)</button>${d.frames.filter(f => jigFor(d, f)).map(f => `<button data-act="jig-${f.kind}">descargar jig STL ${f.kind}</button>`).join('')}</div>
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

// Lolo's taller (#16): the budget request goes to his WhatsApp with the share link of this design
export const WHATSAPP = '59898545932';
export const whatsappUrl = (d: Design, link: string) =>
  `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Hola! Quiero presupuesto para esta parrilla: ${u.len(d.p.L)} × ${u.len(d.p.D)}, ${MATERIALS[d.p.material].name.toLowerCase()} Ø${u.len(d.p.diametro)}${d.p.quemador ? ', con quemador' : ''}.\n${link}`)}`;

export function downloadDxf(d: Design) {
  save(new Blob([toDxf(d)], { type: 'application/dxf' }), fname(d, 'dxf'));
}

export function downloadJig(d: Design, kind: string) {
  const f = d.frames.find(x => x.kind === kind), j = f && jigFor(d, f);
  if (!j) return;
  const name = `jig-${kind}-paso${j.pitch.toFixed(1)}-d${d.p.diametro}`;
  save(new Blob([toStl(j.boxes, name)], { type: 'model/stl' }), `${name}.stl`);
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
  line(`${u.len(p.L)} x ${u.len(p.D)} · parrilla ${u.len(d.frames[0].w)}${d.frames[1] ? ` + achurera ${u.len(d.frames[1].w)}` : ''} · altura ${u.height(p.altura)} (${H.nivel.toLowerCase()})`, 10);
  const fill = (r: string, luz: number) => (r === 'rejilla' ? 'metal desplegado 50x24' : `varilla luz ${u.len(luz)}`);
  line(`${MATERIALS[p.material].name} Ø${u.len(p.diametro)} · ${fill(p.relleno, p.luz)}` +
    (p.achurera ? ` · achurera ${u.len(p.achAncho)} ${fill(p.achRelleno, p.achLuz)}` : ''));
  line(`Marcos y patas: ${d.A.name}`);
  line(`Soporte: ${d.chains ? `achurera fija sobre 4 patas + parrilla con bisagras colgada de cadenas del lado del fuego (${p.ladoFuego === 'izq' ? 'izquierda' : 'derecha'}), inclinación ${d.incl}° (punta +${u.len(d.lift)})` : `${d.legs.length} patas, plana`} · patas ${u.len(d.legLen)}`);
  line('Marcos con inglete a 45° en las 4 esquinas (como marco de foto). Varillas y desplegado soldados abajo de la cara superior.');
  y += 2;
  if (snapshot) { doc.addImage(snapshot, 'JPEG', 15, y, 180, 100); y += 104; }

  // planta
  const s = Math.min(180 / p.L, 110 / p.D), ox = 15, oy = y + 4;
  doc.setFontSize(9); doc.text('Planta (frente abajo)', ox, y + 1);
  doc.setLineWidth(0.4); doc.rect(ox, oy, p.L * s, p.D * s);
  doc.setLineWidth(0.15);
  for (const f of d.frames) {
    const z = f.zone, X = (x: number) => ox + (f.x0 + x) * s;
    doc.rect(X(0), oy, f.w * s, p.D * s);
    for (const x of z.rods) doc.line(X(x), oy + 5 * s, X(x), oy + (p.D - 5) * s);
    if (z.relleno === 'rejilla') { doc.setFillColor(225, 225, 225); doc.rect(X(z.x0), oy + 5 * s, (z.x1 - z.x0) * s, d.rodLen * s, 'FD'); }
    for (const zz of z.cross) doc.line(X(z.x0), oy + zz * s, X(z.x1), oy + zz * s);
  }
  // cotas (#17): thin line with end ticks and the measure in the middle
  const dim = (x0: number, y0: number, x1: number, y1: number, label: string) => {
    const v = x0 === x1, t = 1.2;
    doc.setLineWidth(0.1); doc.line(x0, y0, x1, y1);
    if (v) { doc.line(x0 - t, y0, x0 + t, y0); doc.line(x1 - t, y1, x1 + t, y1); } else { doc.line(x0, y0 - t, x0, y0 + t); doc.line(x1, y1 - t, x1, y1 + t); }
    doc.setFontSize(6);
    doc.text(label, v ? x0 + 1.5 : (x0 + x1) / 2, v ? (y0 + y1) / 2 : y0 - 1, v ? { angle: 90 } : { align: 'center' });
  };
  for (const f of d.frames) dim(ox + f.x0 * s, oy - 2, ox + (f.x0 + f.w) * s, oy - 2, `${f.kind} ${u.len(f.w)}`);
  dim(ox, oy + p.D * s + 4, ox + p.L * s, oy + p.D * s + 4, `largo ${u.len(p.L)}`);
  dim(ox + p.L * s + 3, oy + p.D * s, ox + p.L * s + 3, oy, `fondo ${u.len(p.D)}`);
  const par = d.frames[0];
  if (par.zone.rods.length > 1) doc.text(`luz ${u.len(p.luz)} · paso ${u.len(Math.round((par.zone.rods[1] - par.zone.rods[0]) * 10) / 10)}`, ox + par.w * s / 2, oy + p.D * s / 2, { align: 'center' });
  y = oy + p.D * s + 9;
  line(`${u.len(p.L)} x ${u.len(p.D)} · varilla ${u.len(d.rodLen)}`);

  // vista lateral (#17), same scale: legs, frames (angle height) and the height over the coals
  const lh = d.top * s + 12;
  if (y + lh > 285) { doc.addPage(); y = 15; }
  doc.setFontSize(9); doc.text('Vista de frente (sin inclinación)', ox, y + 2);
  const gy = y + lh; // ground line
  doc.setLineWidth(0.3); doc.line(ox - 5, gy, ox + p.L * s + 5, gy);
  doc.setLineWidth(0.4);
  for (const f of d.frames) doc.rect(ox + f.x0 * s, gy - d.top * s, f.w * s, d.A.w * s);
  for (const l of new Set(d.legs.map(l => l.x))) doc.line(ox + l * s, gy, ox + l * s, gy - (d.top - d.A.w) * s);
  dim(ox - 3, gy, ox - 3, gy - d.top * s, `altura ${u.height(p.altura)}`);
  const lx = Math.max(...d.legs.map(l => l.x));
  dim(ox + lx * s + 3, gy, ox + lx * s + 3, gy - (d.top - d.A.w) * s, `pata ${u.len(d.legLen)}`);
  y = gy + 6;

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

  // orden de punteo (#64): plan of the parrilla, each rod with its tack number
  const rods = par.zone.rods;
  if (rods.length > 1) {
    doc.addPage(); y = 15;
    doc.setFont('courier', 'bold'); line('ORDEN DE PUNTEO', 12, 6); doc.setFont('courier', 'normal');
    line('Planta de la parrilla vista desde arriba (frente abajo). El número es el orden: primero una punta de todas las varillas, después la otra.', 8, 4);
    const order = tackOrder(rods.length), sc = Math.min(180 / par.w, 150 / p.D), ox = 15, oy = y + 10;
    doc.setLineWidth(0.4); doc.rect(ox, oy, par.w * sc, p.D * sc);
    doc.setLineWidth(0.2); doc.setFontSize(rods.length > 40 ? 5 : 7);
    rods.forEach((x, i) => {
      const X = ox + x * sc, n = order.indexOf(i + 1) + 1;
      doc.line(X, oy + 2, X, oy + p.D * sc - 2);
      doc.text(String(n), X, oy - 1 - (i % 2) * 3, { align: 'center' }); // staggered so close numbers don't overlap
    });
    y = oy + p.D * sc + 6;
  }

  // plantilla del jig 1:1 (#63): landscape page, top view with the slots, to check a print or mark a wooden jig
  const jigs = d.frames.map(f => ({ f, j: jigFor(d, f) })).filter(x => x.j);
  if (jigs.length) {
    doc.addPage('a4', 'landscape'); y = 15;
    doc.setFont('courier', 'bold'); line('PLANTILLA DEL JIG 1:1', 12, 6); doc.setFont('courier', 'normal');
    line('Imprimir al 100 % (sin "ajustar a página"). Verificar con la regla de 100 mm. Gris = ranura.', 8, 4);
    doc.setLineWidth(0.3); doc.line(15, y + 2, 115, y + 2); doc.line(15, y, 15, y + 4); doc.line(115, y, 115, y + 4);
    doc.setFontSize(7); doc.text('100 mm', 60, y + 6); y += 12;
    for (const { f, j } of jigs) {
      for (const [name, c, end] of [['inicio (el borde izquierdo es el tope)', j!.inicio, j!.inicio[j!.inicio.length - 1] + j!.pitch / 2], ['peine (se corre)', j!.peine, j!.peine.length * j!.pitch]] as const) {
        if (y > 170) { doc.addPage('a4', 'landscape'); y = 15; }
        doc.setFontSize(8); doc.text(`${f.kind} · ${name} · paso ${j!.pitch.toFixed(1)} mm · ranura ${j!.slot.toFixed(1)} mm`, 15, y); y += 2;
        doc.setLineWidth(0.3); doc.rect(15, y, end, 40);
        doc.setFillColor(200, 200, 200); // after text(): jsPDF's text colour is the fill colour
        for (const ci of c) doc.rect(15 + ci - j!.slot / 2, y, j!.slot, 40, 'FD');
        if (name.startsWith('inicio')) { doc.setLineWidth(1); doc.line(15, y, 15, y + 40); }
        y += 48;
      }
    }
  }
  doc.save(fname(d, 'pdf'));
}
