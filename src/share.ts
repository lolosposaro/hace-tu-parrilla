// Design <-> query string, for share links (#15) and remembering the last design (#50).
// Only what differs from DEFAULTS goes in the URL; every incoming value is checked against the controls.
import { DEFAULTS, type Params } from './design';

export type Opt = [Params[keyof Params], string | (() => string)];
export type Ctl = { key: keyof Params; label: string; show?: (p: Params) => boolean } &
  ({ kind: 'range'; min: number; max: number; step: number; unit: 'len' | 'altura' | '°' | '%' } | { kind: 'opts'; opts: Opt[] });

export const encode = (p: Params) =>
  new URLSearchParams((Object.keys(p) as (keyof Params)[]).filter(k => p[k] !== DEFAULTS[k]).map(k => [k, String(p[k])])).toString();

/** Untrusted input (URL / storage): unknown keys and values outside the controls are ignored; ranges are clamped. */
export function decode(qs: string, ctls: Ctl[]): Partial<Params> {
  const byKey = new Map(ctls.map(c => [c.key, c])), out: Partial<Record<keyof Params, unknown>> = {};
  for (const [k, raw] of new URLSearchParams(qs)) {
    const key = k as keyof Params, c = byKey.get(key);
    if (key === 'quemador' && (raw === 'true' || raw === 'false')) out.quemador = raw === 'true';
    else if (c?.kind === 'range') { const n = Number(raw); if (raw !== '' && Number.isFinite(n)) out[key] = Math.min(c.max, Math.max(c.min, n)); }
    else if (c?.kind === 'opts') { const o = c.opts.find(([v]) => String(v) === raw); if (o) out[key] = o[0]; }
  }
  return out as Partial<Params>;
}

/** Ready-made designs (#44), stored as share links so they go through the same validation. */
export const PRESETS: [string, string][] = [
  ['Uruguaya clásica', ''], // the defaults: 1000×600 on chains, Ø8 every 15 mm, desplegado achurera, U quemador
  ['Cuñado 2000×1000', 'L=2000&D=1000&diametro=12&angulo=a114x316&achAncho=500&quemadorAncho=500&quemadorFondo=600'],
  ['Chica de balcón', 'L=600&D=400&soporte=4patas&achurera=false&quemador=false&angulo=a1x18&luz=10'],
];

