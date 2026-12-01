// Pure model: params -> layout + piece list. No DOM, no Three. All lengths in mm.
//
// The grill is two picture-frame rectangles of 90° angle side by side along the length (x):
//   [ parrilla (rods) | achurera (desplegado or rods) ]   fire end at x = 0, achurera at x = L.
// 'cadenas': the achurera is the fixed base on 4 legs; the parrilla is hinged to it and its free end hangs
//            from two ceiling chains by hooks, so it can be lifted (inclinación).
// '4patas' : both frames welded into one rigid grill on legs; always flat.

export type Material = 'liso' | 'aletado' | 'inox';
export type Relleno = 'varilla' | 'rejilla';
export type Soporte = 'cadenas' | '4patas';
export type Lado = 'izq' | 'der';
/** Fire basket shape: 'U' = vertical bars back + sides, open front; 'V' = two slanted walls forming a cradle. */
export type Quemador = 'U' | 'V' | 'recto';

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
/** Quemador: everything is round acero dulce rod (ribs, rails, legs), never flat bar/angle/inox; Ø10 is the minimum that survives the fire (Lolo: "más grueso"). */
export const QUEMADOR_DIAMETROS = [10, 12, 16];
// shortcut: rule-of-thumb max free span per Ø, not a structural calc; replace with real deflection math if it matters.
export const MAX_SPAN: Record<number, number> = { 6: 450, 8: 650, 10: 850, 12: 1050 };
/** "Rejilla" = metal desplegado. 50×24 mm rhombus, 3.2 mm: the common grill/achurera mesh in UY (sold for parrillas). */
export const DESPLEGADO = { name: 'Metal desplegado 50×24 · 3,2 mm', rombo: [50, 24], t: 3.2, sheet: [1500, 3000], soporte: 150 };
export const MITER = '(inglete 45°)';
/** Validated with Lolo (2026-11-28): height over the coals and how much the chains may lift the parrilla. */
export const RANGOS = { altura: [80, 200], inclinacion: [0, 10], quemadorAltura: [80, 300], quemadorAncho: [250, 600], quemadorFondo: [300, 800], quemadorAlto: [200, 450] } as const; // inclinación in degrees: usually flat or 5–7°
export const HINGE_GAP = 10; // mm between the two frames when hinged: the pitón sits on top over this gap; lifting only opens it
export const BISAGRA = { d: 16, len: 100, leaf: 3 }; // weldable hinge a munición (pitón + 2 aletas)

export interface Params {
  L: number; D: number; altura: number;
  relleno: Relleno; luz: number;
  achurera: boolean; achAncho: number; achRelleno: Relleno; achLuz: number;
  material: Material; diametro: number; angulo: string;
  soporte: Soporte; ladoFuego: Lado; quemador: boolean; quemadorTipo: Quemador; quemadorAltura: number; quemadorDiametro: number;
  quemadorAncho: number; quemadorFondo: number; quemadorAlto: number; // basket outside size, mm (ancho across, fondo = log length, alto = wall height)
  cadenas: 1 | 2; // chains hanging the parrilla: one in the middle or one per corner
  paredes: boolean; // brick back + side walls of the asador in the 3D (visual only)
  stockVarilla: number; stockPerfil: number; kerf: number; margen: number;
  inclinacion: number; // degrees the chains lift the parrilla around the hinge; always 0 with '4patas'
}

export const DEFAULTS: Params = {
  L: 1000, D: 600, altura: 120,
  relleno: 'varilla', luz: 15,
  achurera: true, achAncho: 300, achRelleno: 'rejilla', achLuz: 10,
  material: 'liso', diametro: 8, angulo: 'a1x316',
  soporte: 'cadenas', ladoFuego: 'izq', quemador: true, quemadorTipo: 'U', quemadorAltura: 150, quemadorDiametro: 12, cadenas: 2,
  quemadorAncho: 400, quemadorFondo: 500, quemadorAlto: 300, // typical canasta in Lolo's reference photos (logs ~45–50 cm)
  stockVarilla: 6000, stockPerfil: 6000, kerf: 3, margen: 7,
  inclinacion: 0, paredes: false,
};

/** rods: cooking rods (x, frame-local). cross: support rods under the desplegado (z). sheet: desplegado bounds [x0,x1,z0,z1], half a flange under each side for welding. */
export interface Zone { x0: number; x1: number; relleno: Relleno; rods: number[]; cross: number[]; sheet: [number, number, number, number] | null }
export interface Frame { kind: 'parrilla' | 'achurera'; x0: number; w: number; zone: Zone }
export interface Piece { profile: string; label: string; len: number; qty: number }
export interface SheetPiece { label: string; w: number; h: number; qty: number }
export interface Profile { name: string; kgm: number; stock: number }
export interface Hardware { label: string; qty: number; note: string }

export interface Design {
  p: Params; A: Angle; chains: boolean;
  /** incl: degrees (clamped); lift: mm the free end of the parrilla rises */
  frames: Frame[]; rodLen: number; legLen: number; top: number; incl: number; lift: number;
  hingeX: number | null; legs: { x: number; z: number }[];
  pieces: Piece[]; sheets: SheetPiece[]; profiles: Record<string, Profile>; hardware: Hardware[]; warnings: string[];
}

export const angleById = (id: string) => ANGLES.find(a => a.id === id) ?? ANGLES[2];

/** How many rods of Ø d fit in `width` with clear gap `gap`, and their centre pitch. Same rule as parrilla.py. */
export function layout(width: number, d: number, gap: number) {
  if (width < d) return { k: 0, pitch: 0 };
  const k = Math.floor((width + gap) / (d + gap));
  return { k, pitch: k > 1 ? (width - d) / (k - 1) : 0 };
}

/** Heat guide, validated with Lolo: 8 cm strong, 12 cm standard, 14–16 cm slow. */
export function heat(alturaMm: number) {
  const cm = alturaMm / 10;
  if (cm < 10) return { cm, nivel: 'FUEGO FUERTE', desc: 'sellar, vuelta y vuelta, cortes finos', color: 'red' };
  if (cm < 14) return { cm, nivel: 'ESTÁNDAR', desc: 'asado tradicional', color: 'yellow' };
  return { cm, nivel: 'FUEGO LENTO', desc: 'cocción larga, cortes gruesos', color: 'blue' };
}

/** Quemador basket geometry (mm), shared by the 3D and the cut list. W = half width, H = wall height, len = depth (log length);
 *  U bottom is a half-ellipse W × ry; V goes from ±VB at the bottom to ±VT at the top. Ribs every ~65 mm, joined by rails. */
export function quemadorGeom(p: Params) {
  const W = p.quemadorAncho / 2, H = p.quemadorAlto, len = p.quemadorFondo, kind = p.quemadorTipo;
  const ry = Math.min(W, H), VB = W * 0.33, VT = W;
  const nRib = Math.round(len / 65) + 1;
  const halfEllipse = (Math.PI / 2) * (3 * (W + ry) - Math.sqrt((3 * W + ry) * (W + 3 * ry))); // Ramanujan
  const ribLen = kind === 'U' ? 2 * (H - ry) + halfEllipse : kind === 'V' ? 2 * Math.hypot(VT - VB, H) + 2 * VB : 2 * H + 2 * W;
  const nRails = kind === 'V' ? 4 : 5, railLen = len + 30;
  const foot = kind === 'U' ? W * 0.7 : kind === 'V' ? VB : W, footY = kind === 'U' ? ry - ry * 0.714 : 0;
  const legLen = Math.hypot(50, 40, p.quemadorAltura + footY); // splayed 50 out, 40 along
  return { W, H, len, ry, VB, VT, nRib, ribLen, nRails, railLen, foot, footY, legLen };
}

const EDGE = 5;
/** U hook (∩) welded on the parrilla's free-end angle: Ø of the bend and leg length. */
export const GANCHO_U = { r: 25, leg: 15 };
const GANCHO_LEN = Math.round(Math.PI * GANCHO_U.r + 2 * GANCHO_U.leg);

export function computeDesign(p: Params, fmt: (mm: number) => string = mm => `${mm} mm`): Design {
  const d = p.diametro, A = angleById(p.angulo), w = A.w;
  const chains = p.soporte === 'cadenas';
  const withAch = chains || p.achurera; // with chains the achurera is the base the parrilla hinges on
  const gap = chains ? HINGE_GAP : 0;
  const achW = withAch ? Math.max(2 * w + 80, Math.min(p.achAncho, p.L - 2 * w - 120)) : 0;
  const parW = p.L - achW - (withAch ? gap : 0);
  const rodLen = p.D - 10;
  const incl = chains ? Math.min(Math.max(p.inclinacion, RANGOS.inclinacion[0]), RANGOS.inclinacion[1]) : 0;
  // rods / desplegado are welded under the frame's top face: cooking surface = frame top - t
  const legRaw = p.altura - (w - A.t);
  const legLen = Math.max(30, Math.round(legRaw));
  const top = legLen + w; // frame top face height

  const fill = (width: number, relleno: Relleno, luz: number): Zone => {
    const x0 = w + EDGE, x1 = width - w - EDGE;
    if (relleno === 'rejilla') {
      const k = Math.max(1, Math.floor(rodLen / DESPLEGADO.soporte) - 1);
      return { x0, x1, relleno, rods: [], cross: Array.from({ length: k }, (_, j) => 5 + ((j + 1) * rodLen) / (k + 1)), sheet: [w / 2, width - w / 2, w / 2, p.D - w / 2] };
    }
    const a = layout(x1 - x0, d, luz);
    return { x0, x1, relleno, rods: Array.from({ length: a.k }, (_, j) => x0 + d / 2 + j * a.pitch), cross: [], sheet: null };
  };
  const frames: Frame[] = [{ kind: 'parrilla', x0: 0, w: parW, zone: fill(parW, p.relleno, p.luz) }];
  if (withAch) frames.push({ kind: 'achurera', x0: p.L - achW, w: achW, zone: fill(achW, p.achRelleno, p.achLuz) });
  const par = frames[0], ach = frames[1];

  const legs = chains
    ? [ach.x0, p.L].flatMap(x => [{ x, z: 0 }, { x, z: p.D }])
    : [0, ...(p.L > 1400 && ach ? [ach.x0] : []), p.L].flatMap(x => [{ x, z: 0 }, { x, z: p.D }]);

  const crossPieces = (f: Frame | undefined, label: string) =>
    f && f.zone.cross.length ? [{ profile: 'rod', label, len: Math.round(f.zone.x1 - f.zone.x0), qty: f.zone.cross.length }] : [];
  const qd = p.quemadorDiametro, qKey = p.material === 'liso' && d === qd ? 'rod' : 'quemador';
  const pieces: Piece[] = [
    { profile: 'rod', label: 'Varilla de cocción', len: rodLen, qty: par.zone.rods.length },
    { profile: 'rod', label: 'Varilla achurera', len: rodLen, qty: ach?.zone.rods.length ?? 0 },
    ...crossPieces(par, 'Soporte desplegado'),
    ...crossPieces(ach, 'Soporte desplegado achurera'),
    { profile: 'rod', label: 'Gancho U para cadena (doblar)', len: GANCHO_LEN, qty: chains ? p.cadenas : 0 },
    { profile: A.id, label: `Parrilla · frente/fondo ${MITER}`, len: Math.round(parW), qty: 2 },
    { profile: A.id, label: `Parrilla · laterales ${MITER}`, len: p.D, qty: 2 },
    { profile: A.id, label: 'Parrilla · travesaño central', len: Math.round(parW - 2 * w), qty: p.D >= 700 ? 1 : 0 },
    { profile: A.id, label: `Achurera · frente/fondo ${MITER}`, len: Math.round(achW), qty: ach ? 2 : 0 },
    { profile: A.id, label: `Achurera · laterales ${MITER}`, len: p.D, qty: ach ? 2 : 0 },
    { profile: A.id, label: chains ? 'Patas (bajo la achurera)' : 'Patas', len: legLen, qty: legs.length },
    // quemador: always round acero dulce, own Ø; shares bars with the cooking rods when it's the same rod
    ...(p.quemador ? (() => {
      const g = quemadorGeom(p);
      return [
        { profile: qKey, label: `Quemador · costilla ${p.quemadorTipo} (doblar)`, len: Math.round(g.ribLen), qty: g.nRib },
        { profile: qKey, label: 'Quemador · riel', len: Math.round(g.railLen), qty: g.nRails },
        { profile: qKey, label: 'Quemador · pata (inclinada)', len: Math.round(g.legLen), qty: 4 },
      ];
    })() : []),
  ].filter(x => x.qty > 0);

  const sheets: SheetPiece[] = frames.filter(f => f.zone.sheet).map(f => ({
    label: f.kind === 'parrilla' ? 'Metal desplegado' : 'Metal desplegado achurera',
    w: Math.round(f.zone.sheet![1] - f.zone.sheet![0]), h: Math.round(f.zone.sheet![3] - f.zone.sheet![2]), qty: 1,
  }));

  const angleKgm = (a: Angle) => ((2 * a.w - a.t) * a.t * 7850) / 1e6;
  const profiles: Record<string, Profile> = {
    rod: { name: `${MATERIALS[p.material].rod} Ø${d} mm`, kgm: (Math.PI / 4) * d * d * MATERIALS[p.material].density / 1e6, stock: p.stockVarilla },
    [A.id]: { name: A.name, kgm: angleKgm(A), stock: p.stockPerfil },
    ...(qKey === 'quemador' ? { quemador: { name: `${MATERIALS.liso.rod} Ø${qd} mm (quemador)`, kgm: (Math.PI / 4) * qd * qd * MATERIALS.liso.density / 1e6, stock: p.stockVarilla } } : {}),
  };

  const hardware: Hardware[] = chains ? [
    { label: 'Bisagra soldable', qty: 2, note: `a munición Ø${BISAGRA.d} × ${BISAGRA.len} mm, arriba de la junta: aletas soldadas sobre la cara chata de parrilla y achurera` },
    { label: 'Cadena de colgar', qty: p.cadenas, note: p.cadenas === 1 ? 'del techo/campana al gancho U del medio de la punta' : 'del techo/campana a los 2 ganchos U de la punta' },
    { label: 'Gancho S', qty: p.cadenas, note: 'para elegir el eslabón (altura de la parrilla)' },
    { label: 'Taco/argolla de techo', qty: p.cadenas, note: 'según el techo' },
  ] : [];

  const warnings: string[] = [];
  if (frames.some(f => f.zone.rods.length) && rodLen > MAX_SPAN[d]) warnings.push(`Ø${d} en ${fmt(rodLen)} de largo puede flexar: subí el Ø o bajá el fondo.`);
  if (legRaw < 30) warnings.push(`Con este ángulo la altura mínima real es ${fmt(Math.round(p.altura - legRaw + 30))}.`);
  if (withAch && achW !== p.achAncho) warnings.push(`La achurera se ajustó a ${fmt(Math.round(achW))} para que entre.`);
  // shortcut: rule of thumb (3/4" too narrow past 60 cm, 1/8" too thin past 1 m), not a thermal calc; Lolo can tune it
  const lado = Math.max(parW, achW, p.D);
  if (A.w < 25 && lado > 600) warnings.push(`Ángulo ${A.short} muy fino para un marco de ${fmt(Math.round(lado))}: se dobla con el calor. Usá 1" o más.`);
  else if (A.t < 4 && lado > 1000) warnings.push(`Ángulo de ${A.short} en ${fmt(Math.round(lado))} se puede doblar con el calor: mejor 3/16".`);
  if (p.material === 'aletado') warnings.push('Hierro de construcción: quitale la calamina y curalo antes de cocinar.');
  for (const x of pieces) {
    const s = profiles[x.profile].stock;
    if (x.len + p.kerf > s) warnings.push(`${x.label} (${fmt(x.len)}) no entra en la barra (${fmt(s)}).`);
  }

  return {
    p, A, chains, frames, rodLen, legLen, top, incl, lift: Math.round(parW * Math.sin((incl * Math.PI) / 180)),
    hingeX: chains ? parW + gap / 2 : null, legs, pieces, sheets, profiles, hardware, warnings,
  };
}
