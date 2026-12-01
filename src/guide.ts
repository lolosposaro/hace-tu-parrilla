// Assembly guide, parametrised with the actual design. Plain strings (also go to the PDF: WinAnsi chars only).
// Distortion-control practice: many small tacks, tack from the ends/centre alternating, short skip/backstep welds,
// clamp to a flat table and let it cool in air (TWI "distortion control by fabrication techniques"; The Fabricator, tack welding).
import { BISAGRA, DESPLEGADO, type Design, type Frame } from './design';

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
const pitchOf = (f?: Frame) => (f && f.zone.rods.length > 1 ? f.zone.rods[1] - f.zone.rods[0] : 0);

export function guide(d: Design): GuideSection[] {
  const p = d.p, A = d.A;
  const [par, ach] = d.frames;
  const rods = par.zone.rods;
  const pitch = pitchOf(par), achPitch = pitchOf(ach);
  const order = tackOrder(rods.length);
  const synergic = (A.t + (rods.length ? p.diametro : DESPLEGADO.t)) / 2;
  const fire = p.ladoFuego === 'izq' ? 'izquierdo' : 'derecho';
  const hasSheet = d.sheets.length > 0;
  const frameSteps = (f: Frame, name: string) => [
    `${name}: presentar las 4 piezas boca abajo (cara chata contra la mesa) formando ${mm(f.w)} x ${mm(p.D)}. Prensar a la mesa.`,
    `Medir las DOS diagonales: tienen que dar iguales, aprox. ${mm(Math.hypot(f.w, p.D))} cada una. Si no dan iguales no está a escuadra: empujar la esquina larga hasta que coincidan.`,
  ];

  const s: GuideSection[] = [
    { title: '0. Antes de empezar', steps: [
      'Mesa o superficie bien plana (chequeala con una regla o un nivel largo). Todo lo que se suelda sobre una mesa torcida sale torcido.',
      'Prensas/sargentos (mínimo 4) y una escuadra magnética o de carpintero.',
      'Limpiar con disco flap la calamina y el óxido SOLO donde va soldadura (2-3 cm). Nunca soldar material galvanizado: el humo del zinc es tóxico.',
      p.material === 'aletado' ? 'Hierro de construcción: sacarle la calamina a toda la varilla, no solo a las puntas (va a tocar comida).' : '',
      p.material === 'inox' ? 'Inox: NO se suelda bien con el alambre flux común. Necesita alambre/electrodo para inox (ej. 308L) y no se cura. Probar antes en retazos.' : '',
      `Soldadora (Equus MIG-200MS, flux 0,8): conmutador en -, masa en +. Modo sinérgico con espesor aprox. ${synergic.toFixed(0)} mm (promedio entre el ángulo de ${A.t} mm y ${rods.length ? `la varilla de ${p.diametro} mm` : 'el desplegado'}). Probar primero en retazos del mismo material.`,
      'Ciclo de trabajo 25 %: las pausas que pide la máquina también ayudan a que la pieza no se caliente de más.',
    ] },
    { title: '1. Cortes', steps: [
      'Cortar todo según la lista de "Cortes por barra" y marcar cada pieza con tiza (parrilla/achurera, frente, lateral, pata...).',
      'Ingletes a 45 grados en las 4 piezas de cada marco. Las medidas de la lista son el LARGO EXTERIOR (de punta a punta del inglete).',
      'Cortar las piezas iguales juntas (prensadas en paquete) para que salgan idénticas. Probar el 45 con la escuadra antes de cortar todas.',
      'Desbarbar todos los cortes: una rebaba de 1 mm ya no deja cerrar el inglete.',
    ] },
    { title: '2. Jigs para las varillas', steps: [
      pitch ? `Jig impreso (botón "descargar jig STL" arriba): ranuras cada ${pitch.toFixed(1)} mm de centro a centro, para varilla de ${p.diametro} mm (luz ${p.luz} mm). El archivo trae 2 piezas: "inicio" (su punta es el tope: apoyarla contra la cara de adentro del ángulo lateral y la primera ranura cae sobre la primera varilla) y "peine" (para seguir: su primera ranura sobre la última varilla punteada). Imprimir 2 juegos, uno para cada punta de las varillas. Se imprime con las ranuras para arriba y se usa dado vuelta; los sargentos van sobre la cara plana.` : '',
      pitch ? 'Material del jig: PETG o ASA (el PLA se ablanda con el calor). Puntear a 3 cm o más del jig, o sacarlo después de puntear y antes de cordonear.' : '',
      pitch ? `Sin impresora: una tabla de madera con ranuras (o clavos) cada ${pitch.toFixed(1)} mm, 2 iguales (una por punta).` : '',
      achPitch ? `Jig de la achurera: ranuras cada ${achPitch.toFixed(1)} mm (luz ${p.achLuz} mm).` : '',
      pitch ? `Alternativa rápida: separadores (tacos de madera o planchuela) de exactamente ${p.luz} mm de ancho entre varilla y varilla.` : '',
      'Marcar las ranuras con calibre, no con cinta métrica: el error de 0,5 mm por varilla se suma a lo largo de la parrilla.',
    ] },
    { title: '3. Marcos (lo más importante)', steps: [
      ...frameSteps(par, 'Marco de la parrilla'),
      ...(ach ? frameSteps(ach, 'Marco de la achurera') : []),
      'Un punto chico en cada esquina, por fuera, en este orden: esquina 1, la opuesta en diagonal, después las otras dos.',
      'Volver a medir diagonales. Si se movió, romper el punto con la amoladora y corregir AHORA: después es imposible.',
      'Recién con las diagonales iguales, un segundo punto en cada esquina (por dentro).',
    ] },
    { title: '4. Varillas', steps: rods.length ? [
      'Dejar el marco boca abajo y prensado: las varillas apoyan sobre el ala de abajo y quedan soldadas debajo de la cara de arriba.',
      'Poner los dos jigs (uno en cada punta) y cargar todas las varillas antes de soldar ninguna.',
      `Orden de punteo (${rods.length} varillas): ${order.slice(0, 9).join(', ')}${order.length > 9 ? ', ... (siempre partiendo a la mitad el hueco más grande)' : ''}. Las primeras dos (las puntas) fijan la medida; después se reparte el calor.`,
      'Puntear primero UNA punta de todas las varillas (lado frente) y recién después la otra punta (lado fondo). Nunca las dos puntas de la misma varilla seguidas.',
      'Puntos cortos (1-2 segundos). Si la zona está muy caliente para tocarla cerca, pasar a otra zona.',
    ] : ['Este diseño no lleva varillas de cocción en la parrilla (es desplegado).'] },
    { title: hasSheet ? '5. Metal desplegado' : '5. Achurera', steps: hasSheet ? [
      `Cortar el desplegado con amoladora (disco fino) a la medida de la lista (${d.sheets.map(x => `${mm(x.w)} x ${mm(x.h)}`).join(', ')}): entra medio ala por debajo de cada lado del marco para poder agarrarlo.`,
      `Primero las varillas de soporte (cada ~${DESPLEGADO.soporte} mm), punteadas a los lados del marco con el mismo criterio: puntas primero, después el medio.`,
      'Apoyar el desplegado y puntear cada ~100 mm, alternando lados opuestos (frente, fondo, izquierda, derecha...). No hacer cordón corrido: es chapa de 3,2 mm y se ondula.',
    ] : ['La achurera es de varilla: mismo procedimiento que el punto 4 con su jig.'] },
    { title: '6. Cordones finales (sin que se revire)', steps: [
      'Con todo punteado, volver a medir diagonales y chequear plano con la regla. Corregir antes de cordonear.',
      'Soldar en tramos cortos de 2-3 cm, salteados (1, 3, 5, después 2, 4, 6) y alternando esquinas opuestas en cruz.',
      'Cada esquina: completar el inglete de afuera hacia adentro. Después la esquina opuesta en diagonal.',
      'Dejar la pieza prensada a la mesa hasta que se enfríe. Enfriar al aire: nunca con agua.',
      'Picar la escoria del flux después de cada cordón y revisar que no queden poros.',
    ] },
    d.chains
      ? { title: '7. Patas, bisagras, ganchos y cadenas', steps: [
        `Patas: 4 de ${mm(d.legLen)} bajo las esquinas de la achurera (es la base fija). Puntear a escuadra y chequear en dos direcciones antes de cordonear.`,
        `Bisagras: apoyar parrilla y achurera boca arriba en la misma mesa, alineadas y con un separador de ${mm(ach!.x0 - par.w)} entre los dos marcos. Las 2 bisagras (a munición, ${BISAGRA.len} mm) van arriba de esa junta, cerca del frente y del fondo: el pitón sobre la separación y cada aleta apoyada plana y soldada sobre la cara de arriba del ángulo (una aleta a la parrilla, la otra a la achurera). Al levantar la parrilla la junta se abre, no choca. Los dos pitones con el eje bien alineado (si no, traba). Soldar solo las aletas, nunca el pitón.`,
        `Ganchos U: ${d.p.cadenas === 1 ? '1 gancho en el medio' : '2 ganchos, uno cerca de cada esquina,'} de la punta libre de la parrilla (lado del fuego, ${fire}): varilla doblada en U invertida, las dos patitas soldadas arriba del ángulo. De ahí cuelga${d.p.cadenas === 1 ? ' la cadena' : 'n las cadenas'}.`,
        `Cadenas: del techo/campana a los ganchos, con un gancho S para elegir el eslabón. Lo normal es recta (0°) o 5-7° para cocinar más lento; este diseño: ${d.incl}° (la punta sube ${mm(d.lift)}).`,
        'Probar el movimiento antes de curar: tiene que subir y bajar sin trabar ni torcer la achurera.',
      ] }
      : { title: '7. Patas', steps: [
        `Patas: ${d.legs.length} de ${mm(d.legLen)} en las esquinas${d.legs.length > 4 ? ' y en la unión entre parrilla y achurera' : ''}. Puntear a escuadra y chequear en dos direcciones antes de cordonear.`,
        ach ? 'Unir parrilla y achurera: lado contra lado sobre la mesa, puntos alternados arriba y abajo, chequear que queden en el mismo plano.' : '',
      ] },
    { title: '8. Terminación', steps: [
      'Amolar salpicaduras y cordones que toquen la comida. Redondear puntas filosas.',
      p.material === 'inox' ? 'Inox: limpiar con cepillo de inox y decapante; no se cura.' : 'Curado: lavar, secar, pasar aceite (girasol/grasa vacuna) y calentarla fuerte 30-40 min. Repetir 2-3 veces.',
      'Valores orientativos. Probar en retazos y verificar medidas antes de cortar todo.',
    ] },
  ];
  return s.map(x => ({ ...x, steps: x.steps.filter(Boolean) }));
}
