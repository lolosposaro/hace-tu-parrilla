import './style.css';
import { ANGLES, DEFAULTS, DIAMETROS, LUCES, MATERIALS, computeDesign, heat, type Params } from './design';
import { plan } from './plan';
import { downloadCsv, downloadPdf, renderTaller } from './export';
import type { GrillView } from './scene';
import * as u from './units';

type Opt = [Params[keyof Params], string | (() => string)];
type Ctl = { key: keyof Params; label: string; show?: (p: Params) => boolean } &
  ({ kind: 'range'; min: number; max: number; step: number; unit: 'len' | 'altura' | '°' | '%' } | { kind: 'opts'; opts: Opt[] });

const fmtRange = (unit: string, v: number) =>
  unit === 'len' ? u.len(v) : unit === 'altura' ? u.height(v) : `${v} ${unit}`;
const optLabel = (l: Opt[1]) => (typeof l === 'function' ? l() : l);

const yesNo: Opt[] = [[true, 'sí'], [false, 'no']];
const relleno: Opt[] = [['varilla', 'varilla'], ['rejilla', 'desplegado']];
const luces: Opt[] = LUCES.map(v => [v, () => u.len(v)]);
const angles: Opt[] = ANGLES.map(a => [a.id, a.short]);
const stocks: Opt[] = [6000, 3000].map(v => [v, () => u.stock(v)]);
const ach = (p: Params) => p.achurera;

const PANELS: { title: string; ctls: Ctl[] }[] = [
  { title: 'Medidas', ctls: [
    { key: 'L', label: 'largo', kind: 'range', min: 400, max: 2000, step: 50, unit: 'len' },
    { key: 'D', label: 'fondo', kind: 'range', min: 300, max: 1000, step: 50, unit: 'len' },
    { key: 'altura', label: 'altura s/brasa', kind: 'range', min: 80, max: 250, step: 10, unit: 'altura' },
    { key: 'inclinacion', label: 'inclinación', kind: 'range', min: 0, max: 200, step: 10, unit: 'altura' },
    { key: 'hojas', label: 'hojas', kind: 'opts', opts: [[1, '1'], [2, '2'], [3, '3']] },
  ] },
  { title: 'Parrilla', ctls: [
    { key: 'relleno', label: 'relleno', kind: 'opts', opts: relleno },
    { key: 'luz', label: 'separación', kind: 'opts', opts: luces, show: p => p.relleno === 'varilla' },
    { key: 'achurera', label: 'achurera', kind: 'opts', opts: yesNo },
    { key: 'achAncho', label: '  ancho', kind: 'range', min: 150, max: 500, step: 10, unit: 'len', show: ach },
    { key: 'achRelleno', label: '  relleno', kind: 'opts', opts: relleno, show: ach },
    { key: 'achLuz', label: '  separación', kind: 'opts', opts: luces, show: p => p.achurera && p.achRelleno === 'varilla' },
    { key: 'apertura', label: 'abrir hojas', kind: 'range', min: 0, max: 60, step: 5, unit: '°' },
  ] },
  { title: 'Material', ctls: [
    { key: 'material', label: 'varilla', kind: 'opts', opts: (Object.keys(MATERIALS) as (keyof typeof MATERIALS)[]).map(k => [k, { liso: 'acero liso', aletado: 'construcción', inox: 'inox' }[k]]) },
    { key: 'diametro', label: 'diámetro', kind: 'opts', opts: DIAMETROS.map(v => [v, () => `Ø${u.len(v)}`]) },
    { key: 'anguloHoja', label: 'ángulo hojas', kind: 'opts', opts: angles },
    { key: 'anguloBastidor', label: 'ángulo bastidor', kind: 'opts', opts: angles },
  ] },
  { title: 'Soporte', ctls: [
    { key: 'soporte', label: 'soporte', kind: 'opts', opts: [['2patas', 'patas + cadena'], ['4patas', '4 patas']] },
    { key: 'ladoFuego', label: 'fuego', kind: 'opts', opts: [['izq', '◂ izquierda'], ['der', 'derecha ▸']] },
    { key: 'quemador', label: 'quemador', kind: 'opts', opts: yesNo },
  ] },
  { title: 'Compra', ctls: [
    { key: 'stockVarilla', label: 'barra varilla', kind: 'opts', opts: stocks },
    { key: 'stockPerfil', label: 'barra ángulo', kind: 'opts', opts: stocks },
    { key: 'kerf', label: 'pérdida corte', kind: 'range', min: 0, max: 5, step: 0.5, unit: 'len' },
    { key: 'margen', label: 'margen extra', kind: 'range', min: 0, max: 20, step: 1, unit: '%' },
  ] },
];

const params: Params = { ...DEFAULTS };
const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const side = $('#side'), hud = $('#hud'), warn = $('#warn'), taller = $('#taller');

// --- build controls ---
type Row = { ctl: Ctl; el: HTMLElement; step: (dir: number) => void; sync: () => void };
const rows: Row[] = [];
PANELS.forEach((panel, pi) => {
  const box = document.createElement('section');
  box.className = 'panel';
  box.innerHTML = `<h2 class="ptitle"><span class="key">[${pi + 1}]</span> ${panel.title}</h2>`;
  for (const ctl of panel.ctls) {
    const el = document.createElement('div');
    el.className = 'row';
    el.tabIndex = 0;
    el.dataset.panel = String(pi);
    el.innerHTML = `<span class="lbl">${ctl.label}</span><span class="ctl"></span>`;
    const c = el.querySelector('.ctl')!;
    let row: Row;
    if (ctl.kind === 'range') {
      c.innerHTML = `<input type="range" tabindex="-1" min="${ctl.min}" max="${ctl.max}" step="${ctl.step}" aria-label="${ctl.label}"><output></output>`;
      const input = c.querySelector('input')!, out = c.querySelector('output')!;
      input.addEventListener('input', () => set(ctl.key, Number(input.value)));
      row = {
        ctl, el,
        step: dir => set(ctl.key, Math.min(ctl.max, Math.max(ctl.min, (params[ctl.key] as number) + dir * ctl.step))),
        sync: () => { const v = params[ctl.key] as number; input.value = String(v); out.textContent = fmtRange(ctl.unit, v); },
      };
    } else {
      const btns = ctl.opts.map(([v, label]) => {
        const b = document.createElement('button');
                b.tabIndex = -1;
        b.addEventListener('click', () => { set(ctl.key, v); el.focus({ preventScroll: true }); });
        c.appendChild(b);
        return b;
      });
      row = {
        ctl, el,
        step: dir => {
          const i = ctl.opts.findIndex(([v]) => v === params[ctl.key]);
          set(ctl.key, ctl.opts[(i + dir + ctl.opts.length) % ctl.opts.length][0]);
        },
        sync: () => btns.forEach((b, i) => { b.textContent = optLabel(ctl.opts[i][1]); b.classList.toggle('on', ctl.opts[i][0] === params[ctl.key]); }),
      };
    }
    rows.push(row);
    box.appendChild(el);
  }
  side.insertBefore(box, warn);
});

// --- 3D view (lazy so a WebGL failure never breaks the configurator) ---
let view: GrillView | null = null;
import('./scene').then(({ GrillView }) => {
  try { view = new GrillView($('#canvas')); update(); }
  catch { $('#canvas').innerHTML = '<p class="nogl">Tu navegador no pudo abrir el 3D.<br>Probá en Chrome o Firefox. El taller y las descargas funcionan igual.</p>'; }
});

// --- state ---
let design = computeDesign(params), res = plan(design), queued = false;
function set<K extends keyof Params>(k: K, v: Params[K]) {
  params[k] = v;
  if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; update(); }); }
}
function update() {
  design = computeDesign(params, u.len);
  res = plan(design);
  for (const r of rows) { r.sync(); r.el.hidden = !!r.ctl.show && !r.ctl.show(params); }
  const h = heat(params.altura);
  const [a, b] = params.soporte === '2patas' ? ['achurera', 'lado fuego'] : ['adelante', 'atrás'];
  hud.innerHTML = `<span class="dim">${a}</span> ${u.height(params.altura)} <span class="dim">· ${b}</span> ${u.height(params.altura + params.inclinacion)} <b class="${h.color}">▸ ${h.nivel}</b> <span class="dim">${h.desc}</span>`;
  warn.hidden = !design.warnings.length;
  warn.innerHTML = `<h2 class="ptitle"><span class="key">[!]</span> avisos</h2>` + design.warnings.map(w => `<p>${w}</p>`).join('');
  taller.innerHTML = renderTaller(design, res);
  view?.update(design);
}
update();

// --- tabs, actions, keys ---
const setTab = (t: 'diseno' | 'taller') => {
  document.body.dataset.tab = t;
  document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
};
const act = (a: string) => {
  if (a === 'csv') downloadCsv(design, res);
  if (a === 'pdf') downloadPdf(design, res, view?.snapshot() ?? null);
};
document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab as 'diseno')));
const unitsBtn = $('#units');
const syncUnits = () => (unitsBtn.innerHTML = `<span class="key">u</span> ${u.units() === 'metric' ? 'mm' : 'in'}`);
const toggleUnits = () => { u.setUnits(u.units() === 'metric' ? 'imperial' : 'metric'); syncUnits(); update(); };
unitsBtn.addEventListener('click', toggleUnits);
syncUnits();
taller.addEventListener('click', e => { const a = (e.target as HTMLElement).dataset.act; if (a) act(a); });
setTab('diseno');

document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const vis = rows.filter(r => !r.el.hidden);
  const cur = vis.findIndex(r => r.el === document.activeElement || r.el.contains(document.activeElement));
  const focus = (i: number) => vis[(i + vis.length) % vis.length].el.focus();
  const k = e.key;
  if (/^[1-5]$/.test(k)) focus(vis.findIndex(r => r.el.dataset.panel === String(Number(k) - 1)));
  else if (k === 'j' || k === 'ArrowDown') focus(cur + 1);
  else if (k === 'k' || k === 'ArrowUp') focus(cur < 0 ? 0 : cur - 1);
  else if ((k === 'h' || k === 'ArrowLeft') && cur >= 0) vis[cur].step(-1);
  else if ((k === 'l' || k === 'ArrowRight') && cur >= 0) vis[cur].step(1);
  else if (k === 't') setTab('taller');
  else if (k === 'd') setTab('diseno');
  else if (k === 'c') act('csv');
  else if (k === 'p') act('pdf');
  else if (k === 'r') view?.frame();
  else if (k === 'u') toggleUnits();
  else return;
  e.preventDefault();
});

// --- Instagram / Facebook in-app browser ---
if (/Instagram|FBAN|FBAV|FB_IAB/i.test(navigator.userAgent)) {
  const ig = $('#ig');
  ig.hidden = false;
  ig.querySelector('button')!.addEventListener('click', () => (ig.hidden = true));
}
