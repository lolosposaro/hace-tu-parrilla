// Assembly guide, parametrised with the actual design. Plain strings (also go to the PDF, so WinAnsi chars only).
// Distortion-control practice: many small tacks, tack from the centre/alternating, short skip/backstep welds,
// clamp to a flat table and let it cool in air (TWI "distortion control by fabrication techniques"; The Fabricator, tack welding).
import { DESPLEGADO, type Design } from './design';

export interface GuideSection { title: string; steps: string[] }

/** Tack order for n rods: both ends first (they lock the spacing), then keep splitting the biggest gap. 1-based. */
export function tackOrder(n: number): number[] {
  if (n <= 0) return [];
  if (n === 1) return [1];
  const out = [1, n];
  const queue: [number, number][] = [[1, n]];
  while (queue.length) {
    const [a, b] = queue.shift()!;
    if (b - a < 2) continue;
    const m = Math.floor((a + b) / 2);
    out.push(m);
    queue.push([a, m], [m, b]);
  }
  return out;
}

const mm = (v: number) => `${Math.round(v)} mm`;

export function guide(d: Design): GuideSection[] {
  const p = d.p, A1 = d.A1, A2 = d.A2;
  const diagHoja = Math.hypot(d.pw, p.D), diagBast = Math.hypot(p.L, p.D);
  const mainRods = d.hojas[0].zones[0].rods;
  const pitch = mainRods.length > 1 ? mainRods[1] - mainRods[0] : 0;
  const achZone = d.hojas.flatMap(h => h.zones).find(z => z.kind === 'ach');
  const achPitch = achZone && achZone.rods.length > 1 ? achZone.rods[1] - achZone.rods[0] : 0;
  const order = tackOrder(mainRods.length);
  const synergic = (A1.t + (mainRods.length ? p.diametro : DESPLEGADO.t)) / 2;
  const fire = p.ladoFuego === 'izq' ? 'izquierdo' : 'derecho';
  const hasSheet = d.sheets.length > 0;

  const s: GuideSection[] = [
    { title: '0. Antes de empezar', steps: [
      'Mesa o superficie bien plana (chequeala con una regla o un nivel largo). Todo lo que se suelda torcido sale de una mesa torcida.',
      'Prensas/sargentos (mínimo 4) y una escuadra magnética o de carpintero.',
      'Limpiar con disco flap la calamina y el óxido SOLO donde va soldadura (2-3 cm). Nunca soldar material galvanizado: el humo del zinc es tóxico.',
      p.material === 'aletado' ? 'Hierro de construcción: sacarle la calamina a toda la varilla, no solo a las puntas (va a tocar comida).' : '',
      p.material === 'inox' ? 'Inox: NO se suelda bien con el alambre flux común. Necesita alambre/electrodo para inox (ej. 308L) y no se cura. Probar antes en retazos.' : '',
      `Soldadora (Equus MIG-200MS, flux 0,8): conmutador en -, masa en +. Modo sinérgico con espesor aprox. ${synergic.toFixed(0)} mm (promedio entre el ángulo de ${A1.t} mm y ${mainRods.length ? `la varilla de ${p.diametro} mm` : 'el desplegado'}). Probar primero en retazos del mismo material.`,
      'Ciclo de trabajo 25 %: las pausas que pide la máquina también ayudan a que la pieza no se caliente de más.',
    ] },
    { title: '1. Cortes', steps: [
      'Cortar todo según la lista de "Cortes por barra" y marcar cada pieza con tiza (frente, fondo, lateral, pata...).',
      `Ingletes a 45 grados en las 4 piezas de cada marco. Las medidas de la lista son el LARGO EXTERIOR (de punta a punta del inglete).`,
      'Cortar las piezas iguales juntas (prensadas en paquete) para que salgan idénticas. Probar el 45 con la escuadra antes de cortar todas.',
      'Desbarbar todos los cortes: una rebaba de 1 mm ya no deja cerrar el inglete.',
    ] },
    { title: '2. Jigs para las varillas', steps: [
      pitch ? `Jig principal: una tabla de madera con ranuras (o clavos) cada ${pitch.toFixed(1)} mm de centro a centro, para varilla de ${p.diametro} mm (luz ${p.luz} mm). Hacer 2 iguales: una para cada punta de las varillas.` : '',
      achPitch ? `Jig de achurera: ranuras cada ${achPitch.toFixed(1)} mm (luz ${p.achLuz} mm).` : '',
      pitch ? `Alternativa rápida: separadores (tacos de madera o planchuela) de exactamente ${p.luz} mm de ancho entre varilla y varilla.` : '',
      'Marcar las ranuras con calibre, no con cinta métrica: el error de 0,5 mm por varilla se suma a lo largo de la parrilla.',
    ] },
    { title: '3. Marco de la hoja (lo más importante)', steps: [
      `Presentar las 4 piezas boca abajo (cara chata contra la mesa) formando el rectángulo de ${mm(d.pw)} x ${mm(p.D)}. Prensar a la mesa.`,
      `Medir las DOS diagonales: tienen que dar iguales, aprox. ${mm(diagHoja)} cada una. Si no dan iguales no esta a escuadra: empujar la esquina larga hasta que coincidan.`,
      'Un punto chico en cada esquina, por fuera, en este orden: esquina 1, la opuesta en diagonal, después las otras dos.',
      'Volver a medir diagonales. Si se movio, romper el punto con la amoladora y corregir AHORA: después es imposible.',
      'Recién con las diagonales iguales, un segúndo punto en cada esquina (por dentro).',
      achZone ? `Divisor de la achurera: medir desde el borde del lado del fuego (lado ${fire}) y puntearlo a ${mm(d.hojas[d.hojas.length - 1].div ?? 0)} del borde exterior, a escuadra con frente y fondo.` : '',
    ] },
    { title: '4. Varillas', steps: mainRods.length ? [
      'Dejar el marco boca abajo y prensado: las varillas apoyan sobre el ala de abajo y quedan soldadas debajo de la cara de arriba.',
      'Poner los dos jigs (uno en cada punta) y cargar todas las varillas antes de soldar ninguna.',
      `Orden de punteo (${mainRods.length} varillas): ${order.slice(0, 9).join(', ')}${order.length > 9 ? ', ... (siempre partiendo a la mitad el hueco más grande)' : ''}. Las primeras dos (las puntas) fijan la medida; después se reparte el calor.`,
      'Puntear primero UNA punta de todas las varillas (lado frente) y recién después la otra punta (lado fondo). Nunca las dos puntas de la misma varilla seguidas.',
      'Puntos cortos (1-2 segúndos). Si la zona esta muy caliente para tocarla cerca, pasar a otra zona.',
    ] : ['Este diseño no lleva varillas de cocción (todo desplegado).'] },
    { title: hasSheet ? '5. Metal desplegado' : '5. Achurera', steps: hasSheet ? [
      `Cortar el desplegado con amoladora (disco fino) a la medida de la lista (${d.sheets.map(x => `${mm(x.w)} x ${mm(x.h)}`).join(', ')}): entra medio ala por debajo de cada borde para poder agarrarlo.`,
      `Primero las varillas de soporte (cada ~${DESPLEGADO.soporte} mm), punteadas a los lados del rectángulo con el mismo criterio: puntas primero, después el medio.`,
      'Apoyar el desplegado y puntear cada ~100 mm, alternando lados opuestos (frente, fondo, izquierda, derecha...). No hacer cordón corrido: es chapa de 3,2 mm y se ondula.',
    ] : ['La achurera es de varilla: mismo procedimiento que el punto 4 con su jig.'] },
    { title: '6. Cordones finales (sin que se revire)', steps: [
      'Con todo punteado, volver a medir diagonales y chequear plano con la regla. Corregir antes de cordónear.',
      'Soldar en tramos cortos de 2-3 cm, salteados (1, 3, 5, después 2, 4, 6) y alternando esquinas opuestas en cruz.',
      'Cada esquina: completar el inglete de afuera hacia adentro. Después la esquina opuesta en diagonal.',
      'Dejar la pieza prensada a la mesa hasta que se enfrie. Enfriar al aire: nunca con agua.',
      'Picar la escoria del flux después de cada cordón y revisar que no queden poros.',
    ] },
    { title: '7. Bastidor y patas', steps: [
      `Bastidor: mismo método que el marco (ingletes, diagonales de aprox. ${mm(diagBast)}, puntos en cruz).`,
      d.frontOnly
        ? `Patas (2, de ${mm(d.legLen)}) del lado de la achurera: puntear a escuadra en las esquinas, chequear con escuadra en dos direcciones. Del lado del fuego van los 2 ganchos para las cadenas.`
        : `Patas: delanteras de ${mm(d.legLen)} y traseras de ${mm(d.legLen + p.inclinacion)}. Puntear a escuadra y chequear en dos direcciones antes de cordónear.`,
      'Presentar la parrilla sobre el bastidor antes del cordón final de las patas, para confirmar que apoya parejo.',
    ] },
    { title: '8. Terminación', steps: [
      'Amolar salpicaduras y cordónes que toquen la comida. Redondear puntas filosas.',
      p.material === 'inox' ? 'Inox: limpiar con cepillo de inox y decapante; no se cura.' : 'Curado: lavar, secar, pasar aceite (girasol/grasa vacuna) y calentarla fuerte 30-40 min. Repetir 2-3 veces.',
      'Valores orientativos. Probar en retazos y verificar medidas antes de cortar todo.',
    ] },
  ];
  return s.map(x => ({ ...x, steps: x.steps.filter(Boolean) }));
}
