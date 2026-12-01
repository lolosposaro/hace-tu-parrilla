import './style.css';
import { ANGLES, DEFAULTS, DIAMETROS, LUCES, MATERIALS, QUEMADOR_DIAMETROS, RANGOS, computeDesign, heat, type Params } from './design';
import { plan } from './plan';
import { downloadCsv, downloadDxf, downloadJig, downloadPdf, renderTaller, whatsappUrl } from './export';
import type { GrillView } from './scene';
import * as u from './units';
import { PRESETS, decode, encode, type Ctl, type Opt } from './share';


const fmtRange = (unit: string, v: number) =>
  unit === 'len' ? u.len(v) : unit === 'altura' ? u.height(v) : `${v} ${unit}`;
const optLabel = (l: Opt[1]) => (typeof l === 'function' ? l() : l);

const yesNo: Opt[] = [[true, 'sí'], [false, 'no']];
const relleno: Opt[] = [['varilla', 'varilla'], ['rejilla', 'desplegado']];
const luces: Opt[] = LUCES.map(v => [v, () => u.len(v)]);
const angles: Opt[] = ANGLES.map(a => [a.id, a.short]);
const stocks: Opt[] = [6000, 3000].map(v => [v, () => u.stock(v)]);
const ach = (p: Params) => p.achurera || p.soporte === 'cadenas';

const PANELS: { title: string; toggle?: 'quemador'; ctls: Ctl[] }[] = [
  { title: 'Medidas', ctls: [
    { key: 'L', label: 'largo', kind: 'range', min: 400, max: 2000, step: 50, unit: 'len' },
    { key: 'D', label: 'fondo', kind: 'range', min: 300, max: 1000, step: 50, unit: 'len' },
    { key: 'altura', label: 'altura s/brasa', kind: 'range', min: RANGOS.altura[0], max: RANGOS.altura[1], step: 10, unit: 'altura' },
  ] },
  { title: 'Parrilla', ctls: [
    { key: 'relleno', label: 'relleno', kind: 'opts', opts: relleno },
    { key: 'luz', label: 'separación', kind: 'opts', opts: luces, show: p => p.relleno === 'varilla' },
    { key: 'achurera', label: 'achurera', kind: 'opts', opts: yesNo, show: p => p.soporte === '4patas' },
    { key: 'achAncho', label: '  ancho', kind: 'range', min: 150, max: 500, step: 10, unit: 'len', show: ach },
    { key: 'achRelleno', label: '  relleno', kind: 'opts', opts: relleno, show: ach },
    { key: 'achLuz', label: '  separación', kind: 'opts', opts: luces, show: p => p.achurera && p.achRelleno === 'varilla' },
  ] },
  { title: 'Material', ctls: [
    { key: 'material', label: 'varilla', kind: 'opts', opts: (Object.keys(MATERIALS) as (keyof typeof MATERIALS)[]).map(k => [k, { liso: 'acero liso', aletado: 'construcción', inox: 'inox' }[k]]) },
    { key: 'diametro', label: 'diámetro', kind: 'opts', opts: DIAMETROS.map(v => [v, () => `Ø${u.len(v)}`]) },
    { key: 'angulo', label: 'ángulo', kind: 'opts', opts: angles },
  ] },
  { title: 'Soporte', ctls: [
    { key: 'soporte', label: 'soporte', kind: 'opts', opts: [['cadenas', 'cadenas + bisagra'], ['4patas', '4 patas']] },
    { key: 'cadenas', label: 'cadenas', kind: 'opts', opts: [[1, '1 al medio'], [2, '2 en las puntas']], show: p => p.soporte === 'cadenas' },
    { key: 'inclinacion', label: 'inclinación', kind: 'range', min: RANGOS.inclinacion[0], max: RANGOS.inclinacion[1], step: 1, unit: '°', show: p => p.soporte === 'cadenas' },
    { key: 'ladoFuego', label: 'fuego', kind: 'opts', opts: [['izq', '◂ izquierda'], ['der', 'derecha ▸']] },
    { key: 'paredes', label: 'paredes', kind: 'opts', opts: yesNo },
  ] },
  { title: 'Quemador', toggle: 'quemador', ctls: [
    { key: 'quemadorTipo', label: 'forma', kind: 'opts', opts: [['U', 'U'], ['V', 'V'], ['recto', 'recto']], show: p => p.quemador },
    { key: 'quemadorAncho', label: 'ancho', kind: 'range', min: RANGOS.quemadorAncho[0], max: RANGOS.quemadorAncho[1], step: 10, unit: 'len', show: p => p.quemador },
    { key: 'quemadorFondo', label: 'fondo', kind: 'range', min: RANGOS.quemadorFondo[0], max: RANGOS.quemadorFondo[1], step: 10, unit: 'len', show: p => p.quemador },
    { key: 'quemadorAlto', label: 'alto', kind: 'range', min: RANGOS.quemadorAlto[0], max: RANGOS.quemadorAlto[1], step: 10, unit: 'len', show: p => p.quemador },
    { key: 'quemadorAltura', label: 'alto piso', kind: 'range', min: RANGOS.quemadorAltura[0], max: RANGOS.quemadorAltura[1], step: 10, unit: 'altura', show: p => p.quemador },
    { key: 'quemadorDiametro', label: 'diámetro', kind: 'opts', opts: QUEMADOR_DIAMETROS.map(v => [v, () => `Ø${u.len(v)}`]), show: p => p.quemador },
  ] },
  { title: 'Compra', ctls: [
    { key: 'stockVarilla', label: 'barra varilla', kind: 'opts', opts: stocks },
    { key: 'stockPerfil', label: 'barra ángulo', kind: 'opts', opts: stocks },
    { key: 'kerf', label: 'pérdida corte', kind: 'range', min: 0, max: 5, step: 0.5, unit: 'len' },
    { key: 'margen', label: 'margen extra', kind: 'range', min: 0, max: 20, step: 1, unit: '%' },
  ] },
];

// shared link wins; otherwise the last design on this browser (#15, #50)
const STORE = 'hace-tu-parrilla:diseno';
const saved = (() => { try { return localStorage.getItem(STORE) ?? ''; } catch { return ''; } })();
const params: Params = { ...DEFAULTS, ...decode(location.search.slice(1) || saved, PANELS.flatMap(p => p.ctls)) };
const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const side = $('#side'), hud = $('#hud'), warn = $('#warn'), taller = $('#taller');

// --- build controls ---
type Row = { ctl: Ctl; el: HTMLElement; step: (dir: number) => void; sync: () => void };
const rows: Row[] = [];
const toggles: (() => void)[] = []; // panel on/off switches (quemador)
PANELS.forEach((panel, pi) => {
  const box = document.createElement('section');
  box.className = 'panel';
  box.innerHTML = `<h2 class="ptitle"><span class="key">[${pi + 1}]</span> ${panel.title}</h2>`;
  if (panel.toggle) {
    const k = panel.toggle, sw = document.createElement('button');
    sw.className = 'switch';
    sw.dataset.panel = String(pi);
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-label', panel.title);
    sw.addEventListener('click', () => set(k, !params[k]));
    box.prepend(sw);
    toggles.push(() => { sw.setAttribute('aria-checked', String(params[k])); box.classList.toggle('off', !params[k]); });
  }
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
      const st = () => (ctl.unit === 'len' || ctl.unit === 'altura' ? u.step(ctl.step) : ctl.step); // inch steps in imperial (#18)
      const put = (v: number) => set(ctl.key, Math.min(ctl.max, Math.max(ctl.min, ctl.unit === 'len' || ctl.unit === 'altura' ? u.snap(v, st()) : v)));
      input.addEventListener('input', () => put(Number(input.value)));
      row = {
        ctl, el,
        step: dir => put((params[ctl.key] as number) + dir * st()),
        sync: () => { const v = params[ctl.key] as number; input.step = String(st()); input.value = String(v); out.textContent = fmtRange(ctl.unit, v); },
      };
    } else {
      const btns = ctl.opts.map(([v]) => {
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

// --- presets (#44): a link each, applied over the defaults ---
const presets = document.createElement('section');
presets.className = 'panel presets';
presets.innerHTML = '<h2 class="ptitle">Ejemplos</h2><div class="ctl"></div>';
const presetBtns = PRESETS.map(([name, qs]) => {
  const b = document.createElement('button');
  b.textContent = name;
  b.addEventListener('click', () => { Object.assign(params, DEFAULTS, decode(qs, PANELS.flatMap(p => p.ctls))); update(); view?.frame(); });
  presets.querySelector('.ctl')!.appendChild(b);
  return b;
});
side.prepend(presets);
const presetQs = PRESETS.map(([, q]) => encode({ ...DEFAULTS, ...decode(q, PANELS.flatMap(p => p.ctls)) })); // same key order as the live URL

// --- 3D view (lazy so a WebGL failure never breaks the configurator) ---
let view: GrillView | null = null;
import('./scene').then(({ GrillView }) => {
  try { view = new GrillView($('#canvas')); update(); }
  catch { $('#canvas').innerHTML = `<img class="nogl-img" src="${import.meta.env.BASE_URL}og.jpg" alt="Parrilla uruguaya con quemador, vista 3D"><p class="nogl">Tu navegador no pudo abrir el 3D (esta es una imagen fija).<br>Probá en Chrome o Firefox. El taller y las descargas funcionan igual.</p>`; }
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
  toggles.forEach(t => t());
  for (const r of rows) { r.sync(); r.el.hidden = !!r.ctl.show && !r.ctl.show(params); }
  const h = heat(params.altura);
  const tilt = design.incl ? ` <span class="dim">· parrilla ${design.incl}°, punta</span> ${u.height(params.altura + design.lift)}` : '';
  hud.innerHTML = `<span class="dim">altura</span> ${u.height(params.altura)}${tilt} <b class="${h.color}">▸ ${h.nivel}</b> <span class="dim">${h.desc}</span>`;
  warn.hidden = !design.warnings.length;
  warn.innerHTML = `<h2 class="ptitle"><span class="key">[!]</span> avisos</h2>` + design.warnings.map(w => `<p>${w}</p>`).join('');
  taller.innerHTML = renderTaller(design, res);
  view?.update(design);
  const qs = encode(params);
  presetBtns.forEach((b, i) => b.classList.toggle('on', presetQs[i] === qs));
  history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
  try { localStorage.setItem(STORE, qs); } catch { /* private mode: just don't remember */ }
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
  if (a.startsWith('jig-')) downloadJig(design, a.slice(4));
  if (a === 'dxf') downloadDxf(design);
  if (a === 'wa') window.open(whatsappUrl(design, location.href), '_blank', 'noopener');
};
document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab as 'diseno')));
const unitsBtn = $('#units');
const syncUnits = () => (unitsBtn.innerHTML = `<span class="key">u</span> ${u.units() === 'metric' ? 'mm' : 'in'}`);
const toggleUnits = () => { u.setUnits(u.units() === 'metric' ? 'imperial' : 'metric'); syncUnits(); update(); };
unitsBtn.addEventListener('click', toggleUnits);
const shareBtn = $('#share');
const share = async () => {
  const url = location.href;
  try {
    if (navigator.share) await navigator.share({ title: 'Mi parrilla', url });
    else { await navigator.clipboard.writeText(url); shareBtn.innerHTML = '<span class="key">s</span> ¡copiado!'; setTimeout(syncShare, 1500); }
  } catch { /* user cancelled the share sheet */ }
};
const syncShare = () => (shareBtn.innerHTML = '<span class="key">s</span> compartir');
shareBtn.addEventListener('click', share);
const reset = () => { Object.assign(params, DEFAULTS); update(); }; // remembering (#50) needs a way back to a clean design
$('#reset').addEventListener('click', reset);
syncShare();
syncUnits();
taller.addEventListener('click', e => { const a = (e.target as HTMLElement).dataset.act; if (a) act(a); });
setTab('diseno');

document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const vis = rows.filter(r => !r.el.hidden);
  const cur = vis.findIndex(r => r.el === document.activeElement || r.el.contains(document.activeElement));
  const focus = (i: number) => vis[(i + vis.length) % vis.length].el.focus();
  const k = e.key;
  if (/^[1-9]$/.test(k) && Number(k) <= PANELS.length) {
    const i = vis.findIndex(r => r.el.dataset.panel === String(Number(k) - 1));
    // a switched-off panel has no rows: focus its switch so space turns it back on
    if (i < 0) document.querySelector<HTMLElement>(`.switch[data-panel="${Number(k) - 1}"]`)?.focus();
    else focus(i);
  }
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
  else if (k === 's') void share();
  else if (k === 'n') reset();
  else if (k === '?') { const h = $<HTMLDialogElement>('#help'); if (h.open) h.close(); else h.showModal(); }
  else return;
  e.preventDefault();
});

// --- Instagram / Facebook in-app browser ---
if (/Instagram|FBAN|FBAV|FB_IAB/i.test(navigator.userAgent)) {
  const ig = $('#ig');
  ig.hidden = false;
  ig.querySelector('button')!.addEventListener('click', () => (ig.hidden = true));
}
