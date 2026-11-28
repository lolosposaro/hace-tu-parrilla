// Pure model: params -> layout + piece list. No DOM, no Three. All lengths in mm.

export type Material = 'liso' | 'aletado' | 'inox';
export type Relleno = 'varilla' | 'rejilla';
/** '2patas': legs under the achurera end, chains to the ceiling on the fire end. '4patas': four legs, back higher. */
export type Soporte = '4patas' | '2patas';
export type Lado = 'izq' | 'der';

export interface Angle { id: string; name: string; short: string; w: number; t: number }
export const ANGLES: Angle[] = [
  { id: 'a34x18', name: 'Ángulo 3/4" x 1/8"', short: '3/4×1/8', w: 19.05, t: 3.2 },
  { id: 'a1x18', name: 'Ángulo 1" x 1/8"', short: '1×1/8', w: 25.4, t: 3.2 },
  { id: 'a1x316', name: 'Ángulo 1" x 3/16"', short: '1×3/16', w: 25.4, t: 4.8 },
  { id: 'a114x18', name: 'Ángulo 1 1/4" x 1/8"', short: '1¼×1/8', w: 31.75, t: 3.2 },
  { id: 'a114x316', name: 'Ángulo 1 1/4" x 3/16"', short: '1¼×3/16', w: 31.75, t: 4.8 },
  { id: 'a112x316', name: 'Ángulo 1 1/2" x 3/16"', short: '1½×3/16', w: 38.1, t: 4.8 },
];

export const MATERIALS: Record<Material, { name: string; rod: string; density: number }> = {
  liso: { name: 'Acero dulce liso', rod: 'Redondo liso', density: 7850 },
  aletado: { name: 'Hierro de construcción', rod: 'Hierro aletado', density: 7850 },
  inox: { name: 'Acero inoxidable', rod: 'Redondo inox', density: 7930 },
};
export const DIAMETROS = [6, 8, 10, 12];
export const LUCES = [10, 15, 20]; // the 3 jig spacings
// shortcut: rule-of-thumb max free span per Ø, not a structural calc; replace with real deflection math if it matters.
export const MAX_SPAN: Record<number, number> = { 6: 450, 8: 650, 10: 850, 12: 1050 };
/** "Rejilla" = metal desplegado. 50×24 mm rhombus, 3.2 mm: the common grill/achurera mesh in UY (sold for parrillas). */
export const DESPLEGADO = { name: 'Metal desplegado 50×24 · 3,2 mm', rombo: [50, 24], t: 3.2, sheet: [1500, 3000], soporte: 150 };
export const MITER = '(inglete 45°)';

export interface Params {
  L: number; D: number; altura: number; hojas: number;
  relleno: Relleno; luz: number;
  achurera: boolean; achAncho: number; achRelleno: Relleno; achLuz: number;
  material: Material; diametro: number; anguloHoja: string; anguloBastidor: string;
  soporte: Soporte; ladoFuego: Lado; quemador: boolean;
  stockVarilla: number; stockPerfil: number; kerf: number; margen: number;
  apertura: number; // degrees, visual only
  inclinacion: number; // mm: '4patas' back higher than front; '2patas' fire end higher than achurera end
}

export const DEFAULTS: Params = {
  L: 1000, D: 600, altura: 120, hojas: 1,
  relleno: 'varilla', luz: 15,
  achurera: true, achAncho: 250, achRelleno: 'rejilla', achLuz: 10,
  material: 'liso', diametro: 8, anguloHoja: 'a1x316', anguloBastidor: 'a1x316',
  soporte: '2patas', ladoFuego: 'izq', quemador: true,
  stockVarilla: 6000, stockPerfil: 6000, kerf: 3, margen: 7,
  apertura: 0, inclinacion: 50,
};

/** rods: cooking rods (x). cross: support rods under the desplegado (z). sheet: desplegado bounds [x0,x1,z0,z1], overlapping the frame flanges for welding. */
export interface Zone { kind: 'main' | 'ach'; x0: number; x1: number; relleno: Relleno; rods: number[]; cross: number[]; sheet: [number, number, number, number] | null }
/** div: x of the divider angle (left edge of its top flange) between rods and achurera. */
export interface HojaLayout { x0: number; w: number; zones: Zone[]; div: number | null }
export interface Piece { profile: string; label: string; len: number; qty: number }
export interface SheetPiece { label: string; w: number; h: number; qty: number }
export interface Profile { name: string; kgm: number; stock: number }
export interface Hardware { label: string; qty: number; note: string }

export interface Design {
  p: Params; A1: Angle; A2: Angle;
  pw: number; rodLen: number; legLen: number; hb: number; legsX: number[]; frontOnly: boolean;
  hojas: HojaLayout[];
  pieces: Piece[]; sheets: SheetPiece[]; profiles: Record<string, Profile>; hardware: Hardware[]; warnings: string[];
}

export const angleById = (id: string) => ANGLES.find(a => a.id === id) ?? ANGLES[1];

/** How many rods of Ø d fit in `width` with clear gap `gap`, and their centre pitch. Same rule as parrilla.py. */
export function layout(width: number, d: number, gap: number) {
  if (width < d) return { k: 0, pitch: 0 };
  const k = Math.floor((width + gap) / (d + gap));
  return { k, pitch: k > 1 ? (width - d) / (k - 1) : 0 };
}

export function heat(alturaMm: number) {
  const cm = alturaMm / 10;
  if (cm < 10) return { cm, nivel: 'FUEGO FUERTE', desc: 'sellar, vuelta y vuelta, cortes finos', color: 'red' };
  if (cm < 14) return { cm, nivel: 'ESTÁNDAR', desc: 'asado tradicional', color: 'yellow' };
  return { cm, nivel: 'FUEGO LENTO', desc: 'cocción larga, cortes gruesos', color: 'blue' };
}

const EDGE = 5, GAP_HOJAS = 5, PATITA = 40, MANIJA = 400, GANCHO = 200;

export function computeDesign(p: Params, fmt: (mm: number) => string = mm => `${mm} mm`): Design {
  const n = p.hojas, d = p.diametro;
  const A1 = angleById(p.anguloHoja), A2 = angleById(p.anguloBastidor);
  const w1 = A1.w;
  const pw = (p.L - GAP_HOJAS * (n - 1)) / n;
  const rodLen = p.D - 10;
  const U = pw - 2 * (w1 + EDGE);
  const zone0 = w1 + EDGE;
  const ach = p.achurera ? Math.max(0, Math.min(p.achAncho, U - 60)) : 0;
  // hoja frame is a plain 90° angle, flat face up and flange hanging outside (┌ ┐), mitered like a picture frame;
  // rods / desplegado welded under the top face, so the cooking surface sits t below the frame top
  const legRaw = p.altura - A2.w - (w1 - A1.t);
  const legLen = Math.max(30, Math.round(legRaw));
  const hb = legLen + A2.w;

  const fill = (kind: Zone['kind'], x0: number, x1: number, relleno: Relleno, luz: number): Zone => {
    if (relleno === 'rejilla') {
      const k = Math.max(1, Math.floor(rodLen / DESPLEGADO.soporte) - 1); // support rods under the sheet
      return {
        kind, x0, x1, relleno, rods: [],
        cross: Array.from({ length: k }, (_, j) => 5 + ((j + 1) * rodLen) / (k + 1)),
        sheet: [x0 - EDGE - w1 / 2, x1 + EDGE + w1 / 2, w1 / 2, p.D - w1 / 2], // half a flange of overlap each side
      };
    }
    const a = layout(x1 - x0, d, luz);
    return { kind, x0, x1, relleno, rods: Array.from({ length: a.k }, (_, j) => x0 + d / 2 + j * a.pitch), cross: [], sheet: null };
  };
  const hojas: HojaLayout[] = Array.from({ length: n }, (_, i) => {
    const last = i === n - 1 && ach > 0;
    const Um = U - (last ? ach : 0);
    const zones = [fill('main', zone0, zone0 + Um, p.relleno, p.luz)];
    const div = last ? zone0 + Um + EDGE : null;
    if (div !== null) zones.push(fill('ach', div + w1 + EDGE, zone0 + U, p.achRelleno, p.achLuz));
    return { x0: i * (pw + GAP_HOJAS), w: pw, zones, div };
  });

  const perSide = p.L > 1400 ? 3 : 2;
  const legsX = perSide === 3 ? [0, p.L / 2, p.L] : [0, p.L];
  const frontOnly = p.soporte === '2patas'; // name kept: legs only on one end

  const zonesOf = (k: Zone['kind']) => hojas.flatMap(h => h.zones.filter(z => z.kind === k));
  const count = (zs: Zone[], f: (z: Zone) => number) => zs.reduce((s, z) => s + f(z), 0);
  const main = zonesOf('main'), achz = zonesOf('ach');
  const crossBy = (zs: Zone[], label: string) => {
    const m = new Map<number, number>();
    for (const z of zs) if (z.cross.length) m.set(Math.round(z.x1 - z.x0), (m.get(Math.round(z.x1 - z.x0)) ?? 0) + z.cross.length);
    return [...m].map(([len, qty]) => ({ profile: 'rod', label, len, qty }));
  };
  const nDiv = hojas.filter(h => h.div !== null).length;

  const pieces: Piece[] = [
    { profile: 'rod', label: 'Varilla de cocción', len: rodLen, qty: count(main, z => z.rods.length) },
    { profile: 'rod', label: 'Varilla achurera', len: rodLen, qty: count(achz, z => z.rods.length) },
    ...crossBy(main, 'Soporte desplegado'),
    ...crossBy(achz, 'Soporte desplegado achurera'),
    { profile: 'rod', label: 'Patita de hoja', len: PATITA, qty: 4 * n },
    { profile: 'rod', label: 'Manija (doblar en U)', len: MANIJA, qty: n },
    { profile: 'rod', label: 'Gancho de colgar (doblar)', len: GANCHO, qty: frontOnly ? 2 : 0 },
    { profile: A1.id, label: `Hoja · frente/fondo ${MITER}`, len: Math.round(pw), qty: 2 * n },
    { profile: A1.id, label: `Hoja · laterales ${MITER}`, len: p.D, qty: 2 * n },
    { profile: A1.id, label: 'Hoja · divisor achurera', len: Math.round(p.D - 2 * w1), qty: nDiv },
    { profile: A1.id, label: 'Hoja · travesaño central', len: Math.round(pw - 2 * w1), qty: p.D >= 700 ? n : 0 },
    { profile: A2.id, label: `Bastidor · largueros ${MITER}`, len: p.L, qty: 2 },
    { profile: A2.id, label: `Bastidor · cabezales ${MITER}`, len: p.D, qty: 2 },
    { profile: A2.id, label: 'Bastidor · travesaños', len: Math.round(p.D - 2 * A2.w), qty: n - 1 },
    ...(frontOnly
      ? [{ profile: A2.id, label: 'Patas (lado achurera)', len: legLen, qty: 2 }]
      : [{ profile: A2.id, label: 'Patas delanteras', len: legLen, qty: perSide },
        { profile: A2.id, label: 'Patas traseras', len: legLen + Math.round(p.inclinacion), qty: perSide }]),
  ].filter(x => x.qty > 0);

  const sheetBy = (zs: Zone[], label: string): SheetPiece[] => {
    const m = new Map<string, number>();
    for (const z of zs) if (z.sheet) {
      const k = `${Math.round(z.sheet[1] - z.sheet[0])}x${Math.round(z.sheet[3] - z.sheet[2])}`;
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m].map(([k, qty]) => { const [w, h] = k.split('x').map(Number); return { label, w, h, qty }; });
  };
  const sheets = [...sheetBy(main, 'Metal desplegado'), ...sheetBy(achz, 'Metal desplegado achurera')];

  const angleKgm = (a: Angle) => ((2 * a.w - a.t) * a.t * 7850) / 1e6;
  const profiles: Record<string, Profile> = {
    rod: { name: `${MATERIALS[p.material].rod} Ø${d} mm`, kgm: (Math.PI / 4) * d * d * MATERIALS[p.material].density / 1e6, stock: p.stockVarilla },
    [A1.id]: { name: A1.name, kgm: angleKgm(A1), stock: p.stockPerfil },
    [A2.id]: { name: A2.name, kgm: angleKgm(A2), stock: p.stockPerfil },
  };

  const hardware: Hardware[] = [
    { label: 'Bisagra soldable', qty: 2 * n, note: 'a munición, Ø13 mm' },
    ...(frontOnly ? [
      { label: 'Cadena de colgar', qty: 2, note: 'del techo/campana al lado del fuego; regula la altura de ese lado' },
      { label: 'Gancho S', qty: 2, note: 'para elegir el eslabón' },
      { label: 'Taco/argolla de techo', qty: 2, note: 'según el techo' },
    ] : []),
  ];

  const warnings: string[] = [];
  if (hojas.some(h => h.zones.some(z => z.rods.length)) && rodLen > MAX_SPAN[d]) warnings.push(`Ø${d} en ${fmt(rodLen)} de largo puede flexar: subí el Ø o bajá el fondo.`);
  if (legRaw < 30) warnings.push(`Con estos perfiles la altura mínima real es ${fmt(Math.round(p.altura - legRaw + 30))}.`);
  if (p.achurera && ach < p.achAncho) warnings.push('La achurera es más ancha que la hoja: se achicó.');
  if (p.material === 'aletado') warnings.push('Hierro de construcción: quitale la calamina y curalo antes de cocinar.');
  for (const x of pieces) {
    const s = profiles[x.profile].stock;
    if (x.len + p.kerf > s) warnings.push(`${x.label} (${fmt(x.len)}) no entra en la barra (${fmt(s)}).`);
  }

  return { p, A1, A2, pw, rodLen, legLen, hb, legsX, frontOnly, hojas, pieces, sheets, profiles, hardware, warnings };
}
