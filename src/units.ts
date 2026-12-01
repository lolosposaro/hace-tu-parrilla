// Display-only units. Everything is computed in mm; this only formats.
export type Units = 'metric' | 'imperial';

let current: Units = (() => {
  try { const s = localStorage.getItem('units'); if (s === 'metric' || s === 'imperial') return s; } catch { /* private mode */ }
  return typeof navigator !== 'undefined' && navigator.language === 'en-US' ? 'imperial' : 'metric';
})();

export const units = () => current;
export function setUnits(u: Units) {
  current = u;
  try { localStorage.setItem('units', u); } catch { /* ignore */ }
}

/** mm -> inches rounded to 1/16", e.g. 39 3/8" */
export function inches(mm: number): string {
  const t = Math.round((mm / 25.4) * 16);
  const w = Math.floor(t / 16);
  let n = t % 16, d = 16;
  while (n && n % 2 === 0) { n /= 2; d /= 2; }
  return n ? (w ? `${w} ${n}/${d}"` : `${n}/${d}"`) : `${w}"`;
}

const num = (v: number, dp: number) => v.toLocaleString('es-AR', { maximumFractionDigits: dp, minimumFractionDigits: dp });

export const len = (mm: number) => (current === 'metric' ? `${Math.round(mm * 10) / 10} mm` : inches(mm));
export const height = (mm: number) => (current === 'metric' ? `${mm / 10} cm` : inches(mm));
export const meters = (m: number) => (current === 'metric' ? `${num(m, 1)} m` : `${num(m * 3.28084, 1)} ft`);
export const weight = (kg: number) => (current === 'metric' ? `${num(kg, 0)} kg` : `${num(kg * 2.20462, 0)} lb`);
export const stock = (mm: number) => (current === 'metric' ? `${mm / 1000} m` : `${num((mm / 304.8), 1)} ft`);

/** Slider step (#18): in imperial a metric step becomes the nearest 1/8" (at least 1/32"), in mm. */
export const step = (mm: number) => (current === 'metric' ? mm : Math.max(25.4 / 32, (Math.round((mm / 25.4) * 8) / 8) * 25.4));
/** In imperial, snap a value to whole steps so the sliders land on clean fractions; metric is untouched. */
export const snap = (mm: number, stepMm: number) => (current === 'metric' ? mm : Math.round(Math.round(mm / stepMm) * stepMm * 100) / 100);
