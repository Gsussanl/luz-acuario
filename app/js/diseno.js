// Diseñador del acuario: vista frontal armada con imágenes PNG (app/img/plantas/<id>.png, app/img/paisaje/<id>.png;
// nombres en PROMPTS-IMAGENES.md). Cada planta, roca o tronco es un objeto con posición libre.
//
// Modelo (versión 3): { version: 3, objetos: [{ id, planta | paisaje, x, b, escala, espejo, v, sobre?, enterrar? }], sustrato }
//   enterrar = 0–60: % del alto de una roca o tronco que queda bajo la arena (no se dibuja; lo unido baja con ella).
//   x = centro horizontal (% del largo).
//   b = profundidad, como la altura del piso del acuario en la vista: ARENA[0] = vidrio de atrás, ARENA[1] = vidrio del frente.
//   Todo se apoya en la arena: en pantalla su base queda a la altura real del sustrato en ese punto (alturaSustrato).
//   sobre = { id, x, y, z }: planta unida a una roca o tronco (x: −50 a 50 % de su ancho; y: 0 base a 100 = su superficie en ese punto;
//   z: −1 detrás, 0 encima, 1 delante).
// Versión 2 (b de 78 a 95 y "encima" si b < 78) se convierte con aV3. El modelo por celdas se migra con celdasAObjetos.

export const PLANOS = ['fondo', 'medio', 'frente'];
export const PAISAJE = [
  { id: 'roca-seiryu', nombre: 'Roca Seiryu', alto: 14, ancho: 1.3 },
  { id: 'roca-dragon', nombre: 'Roca Dragon', alto: 14, ancho: 1.3, variantes: 3 },
  { id: 'roca-pagoda', nombre: 'Roca Pagoda', alto: 16, ancho: 1.2 },
  { id: 'roca-negra', nombre: 'Roca negra', alto: 12, ancho: 1.3, variantes: 2 },
  { id: 'roca-elefante', nombre: 'Roca piel de elefante', alto: 14, ancho: 1.3 },
  { id: 'tronco-spider', nombre: 'Tronco Spider', alto: 28, ancho: 1.6 },
  { id: 'tronco-dragon', nombre: 'Tronco leño', alto: 30, ancho: 2.2 },
  { id: 'tronco-manzanita', nombre: 'Tronco Manzanita', alto: 30, ancho: 1.8 },
  { id: 'tronco-raiz', nombre: 'Tronco raíz', alto: 26, ancho: 1.4 },
  { id: 'tronco-oscuro', nombre: 'Tronco oscuro', alto: 18, ancho: 2.4, variantes: 3 },
];
// Variantes: <id>.png, <id>-2.png, <id>-3.png… Cada roca usa la suya para que no se vean clonadas.
export const archivoPaisaje = (pa, v = 0) => {
  const n = v % (pa.variantes || 1);
  return `img/paisaje/${pa.id}${n ? `-${n + 1}` : ''}.png`;
};
// Profundidad: el piso del acuario se ve en 94 % de la vista al fondo y en 100 % al frente (perspectiva chica).
export const ARENA = [94, 100];
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
/** Profundidad 0 (atrás) a 1 (frente) desde b, y al revés. */
export const profundidad = b => limitar((b - ARENA[0]) / (ARENA[1] - ARENA[0]), 0, 1);
export const bDe = d => ARENA[0] + limitar(d, 0, 1) * (ARENA[1] - ARENA[0]);
// Dónde apoya cada plano (profundidad 0.12, 0.41, 0.76).
export const BASE = { fondo: bDe(0.12), medio: bDe(0.41), frente: bDe(0.76) };
// Modelo anterior (versión 2): solo para convertir diseños guardados y armar plantillas.
const V2 = { ARENA: [78, 95], BASE: { fondo: 80, medio: 85, frente: 91 } };
const perspectivaV2 = b => 1 - 0.15 * limitar((b - 78) / 15, 0, 1);

export const seccionesPara = largo => Math.min(6, Math.max(3, Math.round(largo / 20)));
export const clave = (plano, i) => `${plano}-${i}`;
const escapar = s => String(s).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
export const esAlfombra = p => p.zona === 'primer' || p.zona === 'flotante';
/** Alfombra real (Cuba, Monte Carlo…): se dibuja como tapiz. Las de primer plano con forma "mata" (Staurogyne…) se dibujan como matas. */
export const esTapiz = p => p.forma ? p.forma === 'tapiz' : p.zona === 'primer';
/** Musgo: unido a una roca o tronco se dibuja recortado con la silueta de la pieza (cojines bajos que siguen su contorno). */
export const esMusgo = p => p?.forma === 'musgo';
/** Plano según la profundidad: sirve para avisos, autocompletar y el ancho de las copias. */
export const planoDe = b => { const d = profundidad(b); return d < 0.265 ? 'fondo' : d < 0.59 ? 'medio' : 'frente'; };
/** Perspectiva: lo de adelante se ve un poco más chico (1 al fondo, 0.85 al frente). */
const perspectiva = b => 1 - 0.15 * limitar(profundidad(b) * 17 / 15, 0, 1);

/** Llena la cuadrícula según la zona de cada planta: tallos atrás, arbustos al medio, alfombras al frente, epífitas en un tronco. */
export function autocompletar(plantas, secciones) {
  const celdas = {};
  const zonaAPlano = { fondo: 'fondo', medio: 'medio', primer: 'frente' };
  for (const plano of PLANOS) {
    const lista = plantas.filter(p => zonaAPlano[p.zona] === plano);
    if (!lista.length) continue;
    for (let i = 0; i < secciones; i++) celdas[clave(plano, i)] = { planta: lista[i % lista.length].id };
  }
  const epifitas = plantas.filter(p => p.zona === 'epifita');
  if (epifitas.length) {
    const centro = Math.floor(secciones / 2);
    epifitas.forEach((p, j) => {
      const i = Math.min(secciones - 1, centro + j - Math.floor(epifitas.length / 2));
      celdas[clave('medio', i)] = { paisaje: j % 2 ? 'roca-seiryu' : 'tronco-spider', planta: p.id };
    });
  }
  return celdas;
}

let contador = 0;
export const nuevoId = () => `o${Date.now().toString(36)}${(contador++).toString(36)}`;

/** Migra el diseño por celdas a objetos libres, en el mismo lugar donde se veían. */
export function celdasAObjetos(celdas, secciones, catalogo, alto = 45, largo = 100) {
  const objetos = []; // se arma en unidades de la versión 2 y se convierte al final
  for (const plano of PLANOS) for (let i = 0; i < secciones; i++) {
    const c = celdas[clave(plano, i)]; if (!c) continue;
    const r = azar(`${plano}-${i}`);
    const x = (i + 0.5) * 100 / secciones + (r() - 0.5) * 3, b = V2.BASE[plano];
    const pa = PAISAJE.find(z => z.id === c.paisaje);
    if (pa) objetos.push({ id: nuevoId(), paisaje: pa.id, x, b, escala: 1, espejo: false, v: i + PLANOS.indexOf(plano) });
    const p = catalogo.find(z => z.id === c.planta); if (!p) continue;
    // Epífita sobre roca o tronco: su base sube (queda encima); una alfombra queda delante de la base de la roca.
    const sobre = pa && !esAlfombra(p) ? pa.alto / alto * 100 * perspectivaV2(b) * 0.6 : 0;
    objetos.push({ id: nuevoId(), planta: p.id, x, b: b - sobre + (pa && esAlfombra(p) ? 0.5 : 0), escala: 1, espejo: false });
  }
  return aV3(objetos, { largo, alto });
}

/** ¿La base de la planta (versión 2) cae dentro de la roca o tronco? Así se detectaba lo "montado" antes. */
function montadoV2(o, base, largo, alto) {
  const pa = PAISAJE.find(x => x.id === base.paisaje); if (!pa) return false;
  const w = 2000 / largo * pa.ancho * (base.escala || 1);
  const h = Math.min(80, pa.alto / alto * 100 * perspectivaV2(base.b) * (base.escala || 1));
  return o.planta && o.b < V2.ARENA[0] && Math.abs(o.x - base.x) <= w / 2 && o.b <= base.b && o.b >= base.b - h;
}
/**
 * Convierte objetos de la versión 2 a la 3: la misma profundidad relativa en la arena nueva, y las plantas que estaban
 * encima de una roca o tronco pasan a estar unidas a él (sobre) en el mismo punto. Lo que flotaba en el agua baja a la arena.
 */
export function aV3(objetos, { largo = 100, alto = 45 } = {}) {
  const rocas = objetos.filter(o => o.paisaje);
  return objetos.map(o => {
    if (o.sobre) return { ...o };
    const n = { ...o, b: bDe((o.b - V2.ARENA[0]) / (V2.ARENA[1] - V2.ARENA[0])) };
    if (!o.planta || o.b >= V2.ARENA[0]) return n;
    const soportes = rocas.filter(r => montadoV2(o, r, largo, alto)).sort((a, b) => (a.b - o.b) - (b.b - o.b));
    const r = soportes[0]; if (!r) return { ...n, b: bDe(0.06) };
    const pa = PAISAJE.find(x => x.id === r.paisaje), esc = r.escala || 1;
    const wCm = 20 * pa.ancho * esc, hCm = Math.min(80, pa.alto / alto * 100 * perspectivaV2(r.b) * esc) / 100 * alto;
    // Desde la base de la roca, en cm (y hacia abajo), deshaciendo su giro y su volteo.
    const dx = (o.x - r.x) / 100 * largo, dy = (o.b - r.b) / 100 * alto, a = -(r.rot || 0) * Math.PI / 180;
    let lx = dx * Math.cos(a) - dy * Math.sin(a); const ly = dx * Math.sin(a) + dy * Math.cos(a);
    if (r.espejo) lx = -lx;
    return { ...n, b: bDe((r.b - V2.ARENA[0]) / (V2.ARENA[1] - V2.ARENA[0])), sobre: { id: r.id, x: Math.round(limitar(lx / wCm * 100, -50, 50)), y: Math.round(limitar(-ly / hCm * 100, 0, 100)), z: 0 } };
  });
}

/** Diseño como objetos, venga del modelo nuevo, de la versión 2 o del de celdas. */
export const objetosDe = (diseno, catalogo, alto, largo = 100) =>
  diseno?.objetos ? (diseno.version >= 3 ? diseno.objetos : aV3(diseno.objetos, { largo, alto }))
    : diseno?.celdas ? celdasAObjetos(diseno.celdas, diseno.secciones || 5, catalogo, alto, largo) : [];
/** Roca o tronco al que está unida una planta (si existe). */
export const soporteDe = (o, objetos) => o?.sobre ? objetos.find(z => z.id === o.sobre.id && z.paisaje) : null;
/** Profundidad (b) con la que cuenta un objeto: la de su roca si está unido. */
export const bEfectiva = (o, objetos) => soporteDe(o, objetos)?.b ?? o.b;

/** Dónde aparece algo nuevo: en su plano natural, en el centro. */
export function posicionInicial(item, catalogo) {
  const p = item.planta && catalogo.find(z => z.id === item.planta);
  const plano = p ? ({ fondo: 'fondo', medio: 'medio', primer: 'frente', flotante: 'frente' }[p.zona] || 'medio') : 'medio';
  return { x: 50, b: BASE[plano] };
}

/** Número de cada especie de atrás hacia adelante (para la leyenda). */
export function numerar(objetos) {
  const orden = [];
  const prof = o => bEfectiva(o, objetos); // lo unido a una roca cuenta con la profundidad de la roca
  for (const o of [...objetos].sort((a, b) => prof(a) - prof(b) || a.x - b.x)) if (o.planta && !orden.includes(o.planta)) orden.push(o.planta);
  return Object.fromEntries(orden.map((id, i) => [id, i + 1]));
}

/** Avisos de diseño: altura según dónde quedó cada planta. */
export function avisosDiseno(objetos, catalogo, alto) {
  const avisos = new Set();
  for (const o of objetos) {
    const p = catalogo.find(x => x.id === o.planta); if (!p) continue;
    const plano = o.sobre ? 'medio' : planoDe(o.b);
    if (plano === 'frente' && p.altura[1] > alto * 0.35) avisos.add(`${p.nombre} crece hasta ${p.altura[1]} cm: al frente va a tapar lo de atrás.`);
    if (plano === 'fondo' && p.altura[1] <= 5) avisos.add(`${p.nombre} es muy baja para el fondo: no se va a ver.`);
    if (p.zona === 'epifita' && !soporteDe(o, objetos)) avisos.add(`${p.nombre} se amarra a roca o tronco: elígela y toca "Unir a roca o tronco".`);
  }
  return [...avisos];
}

/**
 * Consejos de composición: avisos suaves (no errores), solo cuando aplican. Cada uno: { texto, guia } (guia: ofrece la guía de tercios).
 */
export function consejosComposicion(objetos, catalogo, largo = 100) {
  const consejos = [];
  const piezas = objetos.filter(o => o.paisaje && PAISAJE.some(x => x.id === o.paisaje));
  if (piezas.length === 1 && largo > 60)
    consejos.push({ texto: `Una sola roca o tronco en un acuario de más de 60 cm: prueba 3 o 5, de tamaños distintos, en triángulo.` });
  const tamano = o => { const pa = PAISAJE.find(x => x.id === o.paisaje); return pa.ancho * pa.alto * (o.escala || 1) ** 2; };
  const principal = piezas.reduce((a, o) => !a || tamano(o) > tamano(a) ? o : a, null);
  if (principal && Math.abs(principal.x - 50) < 10)
    consejos.push({ texto: 'Tu pieza principal está al centro: muévela a un tercio del largo para un paisaje más natural.', guia: true });
  const de = o => catalogo.find(x => x.id === o.planta);
  const rojas = new Set(objetos.filter(o => de(o)?.rojo).map(o => o.planta));
  if (rojas.size > 3)
    consejos.push({ texto: `Muchas plantas rojas distintas juntas (${rojas.size}): deja 2 o 3 y pon verdes entre ellas para que resalten.` });
  // Esquinas: qué hay en el cuarto izquierdo y en el derecho (especies, rocas y troncos). Si es casi lo mismo, se ve simétrico.
  const esquina = f => new Set(objetos.filter(o => f(o.sobre ? objetos.find(r => r.id === o.sobre.id)?.x ?? o.x : o.x)).map(o => o.planta || o.paisaje.split('-')[0]));
  const izq = esquina(x => x < 25), der = esquina(x => x > 75);
  const comunes = [...izq].filter(k => der.has(k)).length, todas = new Set([...izq, ...der]).size;
  if (izq.size >= 2 && der.size >= 2 && comunes / todas >= 0.75)
    consejos.push({ texto: 'Las dos esquinas son casi iguales: cambia una para que no se vea simétrico.' });
  const pelonas = new Set(objetos.filter(o => tallosPelones(o, de(o), objetos, catalogo)).map(o => de(o).nombre));
  for (const n of pelonas) consejos.push({ texto: `${n} deja ver abajo sus tallos sin hojas: pon delante una planta media (Alternanthera, Cryptocoryne…) o una roca.` });
  return consejos;
}

/**
 * ¿Una planta de tallo del fondo deja ver sus tallos pelones? Sí, si nada más adelante (planta media o de fondo,
 * epífita, roca o tronco) la tapa abajo: a menos de ~14 % del largo de lado y al menos un poco más al frente.
 */
export function tallosPelones(o, p, objetos, catalogo) {
  if (!p?.tallo || o.sobre || planoDe(o.b) !== 'fondo') return false;
  const d = profundidad(o.b);
  const xDe = q => { const r = q.sobre && objetos.find(z => z.id === q.sobre.id); return r ? r.x : q.x; };
  return !objetos.some(q => {
    if (q === o) return false;
    const r = q.sobre && objetos.find(z => z.id === q.sobre.id);
    if (profundidad((r || q).b) < d + 0.08 || Math.abs(xDe(q) - o.x) > 14) return false;
    if (q.paisaje) return true;
    const pq = catalogo.find(x => x.id === q.planta);
    return !!pq && !esAlfombra(pq) && pq.altura[1] >= 8;
  });
}

/** Color de la luz en el agua a partir de los 4 canales (solo visual). */
export function colorDeLuz([r, g, b, u]) {
  const c = v => Math.min(255, Math.round(v));
  return `rgb(${c(r * 2.3 + u * 0.6 + 25)}, ${c(g * 2.3 + 25)}, ${c(b * 2.3 + u * 1.2 + 25)})`;
}

/*
 * Luz realista: cada LED ilumina con su color real (rojo ~630 nm, verde ~520 nm, azul ~450 nm, UV ~400 nm) y cada
 * canal de la imagen se multiplica por la luz que le llega, como el color de una hoja bajo esa lámpara:
 * sin rojo, las plantas rojas se apagan; con mucho azul, todo azulado. El UV agrega algo de violeta y realza rojos y rosas.
 */
const LED = [[1, 0.1, 0.02], [0.1, 1, 0.3], [0.04, 0.25, 1], [0.22, 0, 0.42]]; // cuánto da cada LED en R, G, B de la imagen (UV es tenue)
const luzDe = cs => [0, 1, 2].map(k => cs.reduce((t, v, i) => t + v * LED[i][k], 0));
const forma = l => l.map(v => v / l[1]);
// Blanco de referencia: entre "Crecimiento" (80/70/60/30) y los cuatro parejos, para que los dos se vean neutros.
const BLANCO = (() => { const a = forma(luzDe([0.8, 0.7, 0.6, 0.3])), b = forma(luzDe([1, 1, 1, 1])); return a.map((v, k) => Math.sqrt(v * b[k])); })();
const NOCHE = [0.45, 0.6, 1];                     // con la lámpara apagada: luz de luna azulada y tenue

/**
 * Matriz de feColorMatrix (4×5, 20 números) para la luz de la lámpara con los canales [rojo, verde, azul, UV] en %.
 * Brillo total según el canal más alto (como antes); en 0 % queda de noche, no negro.
 */
export function matrizLuz(colores) {
  const cs = [0, 1, 2, 3].map(i => Math.max(0, Math.min(100, colores[i] || 0)) / 100);
  const intensidad = Math.max(...cs);
  const brillo = 0.22 + 0.85 * Math.min(1, intensidad * 1.3);
  const l = luzDe(cs).map((v, k) => v / BLANCO[k]), alto = Math.max(...l) || 1;
  // El ojo (y la cámara) se acostumbra al color de la lámpara: con luz que trae de todos los colores solo queda un tinte leve.
  // Si de verdad falta un color (solo azul, sin rojo), no hay a qué acostumbrarse y ese color se apaga.
  const t = l.map(v => v / alto), falta = Math.min(1, Math.max(0, 1 - Math.min(...t) / 0.35));
  const adapta = t.map(v => v ** (0.3 + 0.7 * falta));
  const w = Math.min(1, intensidad / 0.15);         // poca luz: se va mezclando con la de noche
  const g = adapta.map((v, k) => +(brillo * (w * v + (1 - w) * NOCHE[k])).toFixed(3));
  const uv = +(cs[3] * 0.03).toFixed(3);              // un velo violeta muy leve
  return [g[0], 0, 0, 0, uv, 0, g[1], 0, 0, 0, 0, 0, g[2], 0, uv, 0, 0, 0, 1, 0];
}

/** Aplica la matriz de luz a los píxeles (para "Guardar imagen", igual que el filtro de la pantalla). */
export function aplicarMatriz(px, m) {
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2], a = px[i + 3] / 255;
    px[i] = m[0] * r + m[1] * g + m[2] * b + m[4] * 255;
    px[i + 1] = m[5] * r + m[6] * g + m[7] * b + m[9] * 255;
    px[i + 2] = m[10] * r + m[11] * g + m[12] * b + m[14] * 255;
    px[i + 3] = (m[18] * a + m[19]) * 255;
  }
  return px;
}
let luzN = 0; const LUZ_ID = `luz-${Math.random().toString(36).slice(2, 7)}`; // único aunque haya varias vistas en la página

// Azar fijo: el mismo diseño se ve siempre igual, pero cada mata distinta.
function azar(semilla) {
  let s = [...semilla].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/**
 * Varias copias de la misma imagen para que una mata se vea tupida y natural, no como una fila de matas iguales:
 * alturas distintas, algunas en espejo, desplazadas y encimadas. Las más altas van atrás.
 * Las alfombras se reparten a lo ancho para cubrir sin huecos.
 */
export function copiasVariadas(planta, plano, semilla, centro, anchoSec, cuantas) {
  const r = azar(semilla + planta.id);
  const tapiz = esTapiz(planta), alfombra = tapiz || planta.zona === 'flotante', mata = planta.forma === 'mata';
  const n = cuantas || (alfombra || mata ? 3 : plano === 'fondo' ? 4 : 3); // el usuario puede elegir de 1 a 8
  const copias = Array.from({ length: n }, (_, k) => {
    if (planta.zona === 'epifita' && !esMusgo(planta)) return { // racimo: encimadas sobre el mismo rizoma, cada hoja con su giro y altura
      dx: anchoSec * (r() - 0.5) * 0.3, w: anchoSec * (0.75 + r() * 0.2), f: 0.85 + r() * 0.2, espejo: r() < 0.5, rot: Math.round((r() - 0.5) * 24) };
    if (mata) return { // grupito: plantas más angostas, poco separadas, cada una se distingue
      dx: anchoSec * ((k - (n - 1) / 2) * 0.5 + (r() - 0.5) * 0.06), w: anchoSec * (0.55 + r() * 0.15), f: 0.8 + r() * 0.25, espejo: r() < 0.5 };
    const dx = tapiz
      ? anchoSec * ((k - (n - 1) / 2) * 0.34 + (r() - 0.5) * 0.1)  // alfombra: bien encimadas, que no se vea la repetición
      : alfombra
      ? anchoSec * ((k - (n - 1) / 2) * 0.42 + (r() - 0.5) * 0.08)
      : anchoSec * ((k - (n - 1) / 2) * 0.27 + (r() - 0.5) * 0.16);
    const c = {
      dx,
      // Las del fondo se enciman con la zona vecina: así crecen más altas y forman un macizo como en un acuario real.
      w: anchoSec * (alfombra ? 0.8 + r() * 0.15 : plano === 'fondo' ? 0.95 + r() * 0.45 : 0.7 + r() * 0.35),
      f: tapiz ? 0.8 + r() * 0.3 : alfombra ? 1 : 0.78 + r() * 0.27, // alfombra 80–110 %; matas 78–105 % de la altura de la especie
      espejo: r() < 0.5,
    };
    if (tapiz) { c.ola = Math.floor(r() * OLAS.length); c.dy = r() * 0.5; } // forma del borde de arriba y un poco más abajo o arriba
    return c;
  });
  return copias.sort((a, b) => b.f - a.f);           // más alta primero = queda atrás
}

/**
 * Borde de arriba de las alfombras: ondulado, irregular y difuminado (máscara). Tres formas distintas para que no se repita.
 * En pantalla van como mask-image (variables --ola0…) y en "Guardar imagen" se aplican igual en el canvas.
 */
export const OLAS = [0, 1, 2].map(k => {
  const r = azar(`ola${k}`), pts = [];
  for (let x = 0; x <= 100; x += 7 + r() * 6) pts.push([x, 3 + r() * 11]);
  pts.push([100, 3 + r() * 11]);
  let d = `M0 100L0 ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) { // curvas suaves por los puntos medios
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    d += `Q${x0.toFixed(1)} ${y0.toFixed(1)} ${((x0 + x1) / 2).toFixed(1)} ${((y0 + y1) / 2).toFixed(1)}`;
  }
  d += `L100 ${pts.at(-1)[1].toFixed(1)}L100 100Z`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="15">` +
    `<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff"/></linearGradient></defs><path d="${d}" fill="url(#g)"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
});

function imagen(ruta, nombre, color, estilo, id, ola, extra = '') {
  // Si falta el PNG se muestra un marcador con el nombre: así se sabe qué imagen falta.
  const alf = ola === undefined ? extra : ` class="alf" data-ola="${ola}"`;
  return `<img src="${ruta}" alt="" loading="lazy" draggable="false"${alf} style="${estilo}" data-o="${id}" data-nombre="${escapar(nombre)}" data-color="${color}"
    onerror="const d=document.createElement('div');d.className='falta-img';d.textContent=this.dataset.nombre;d.setAttribute('style',this.getAttribute('style')+';--c:'+this.dataset.color);d.dataset.o=this.dataset.o;this.replaceWith(d)">`;
}

/**
 * Color de cada cosa como filtro CSS: lo que el usuario eligió (Color = saturación 50–150 %, Brillo 60–120 %, Tono −20° a +20°)
 * y, si la profundidad está encendida, lo de atrás un poco más oscuro y menos saturado (hasta −12 % brillo y −15 % color al fondo).
 * d: 0 = atrás, 1 = frente. Devuelve '' si no cambia nada.
 */
export function filtroColor(color, d, conProfundidad = true) {
  const atras = conProfundidad ? 1 - limitar(d, 0, 1) : 0;
  const sat = limitar(color?.sat ?? 100, 50, 150) / 100 * (1 - 0.15 * atras);
  const brillo = limitar(color?.brillo ?? 100, 60, 120) / 100 * (1 - 0.12 * atras);
  const tono = limitar(color?.tono ?? 0, -20, 20);
  const f = [];
  if (Math.abs(sat - 1) > 0.004) f.push(`saturate(${sat.toFixed(3)})`);
  if (Math.abs(brillo - 1) > 0.004) f.push(`brightness(${brillo.toFixed(3)})`);
  if (tono) f.push(`hue-rotate(${tono}deg)`);
  return f.join(' ');
}
const conFiltro = (estilo, f) => f ? `${estilo};--f:${f}` : estilo;

/** Alfombras: profundidades extra (hacia el frente) donde se repiten sus copias para cubrir el piso. */
const FILAS_ALFOMBRA = [0, 0.06, 0.12];
/** Pegada al vidrio del frente, la alfombra cubre el corte del sustrato: de su altura ahí solo se ve esta parte (una línea delgada). */
export const TIERRA_AL_FRENTE = 0.35;
/** Orden de dibujo: lo de más adelante va delante. A la misma profundidad: plantas detrás, rocas y troncos delante, alfombras delante de la base de la roca. */
const capa = (b, extra = 0) => Math.max(3, 10 + Math.round(profundidad(b) * 1000) + extra);

/** Giro y volteo como CSS: el giro es alrededor de la base (la planta o el tronco "pivotean" en la arena). */
const giro = (rot, espejo) => (rot ? `;rotate:${rot}deg;transform-origin:50% 100%` : '') + (espejo ? ';transform:scaleX(-1)' : '');
/** Sombra suave en la base (y = dónde apoya, % desde arriba): integra lo que está sobre la arena. */
const sombra = (x, w, y, z, id) =>
  `<div class="sombra" data-s="${id}" style="left:${x - w / 2}%;width:${w}%;bottom:${100 - y - 1.4}%;height:3%;z-index:${z - 1}"></div>`;

// ---------- Forma del sustrato: malla de alturas en cm ----------
/** Atajos que llenan la malla. "plano" es la pendiente pareja de atrás hacia adelante (id de los diseños guardados). */
export const PERFILES = [
  { id: 'parejo', nombre: 'Parejo' },
  { id: 'plano', nombre: 'Pendiente' },
  { id: 'izquierda', nombre: 'Sube a la izquierda' },
  { id: 'derecha', nombre: 'Sube a la derecha' },
  { id: 'centro', nombre: 'Montículo al centro' },
  { id: 'valle', nombre: 'Valle al centro' },
];
/** Cuánto más alto está el sustrato en x según el perfil (1 = la altura elegida). */
const perfil = (id, x) => id === 'izquierda' ? 1.6 - 1.2 * x / 100 : id === 'derecha' ? 0.4 + 1.2 * x / 100
  : id === 'centro' ? 0.3 + 1.1 * (1 - Math.abs(x - 50) / 50) : id === 'valle' ? 0.3 + 1.1 * Math.abs(x - 50) / 50
  : id === 'parejo' ? 0 : 1;
/** Malla: 12 puntos a lo largo × 6 de fondo (fila 0 = atrás). Mínimo 2 cm; máximo 60 % del alto del acuario. */
export const MALLA = { cols: 12, filas: 6 };
export const ALTO_MIN = 2;
export const altoMax = (alto = 45) => Math.round(alto * 0.6);
export const ALTO_AVISO = 15; // más alto que esto se compacta
const redondear1 = v => Math.round(v * 10) / 10;
/** Llena la malla desde un atajo: altura al frente, cuánto más alto atrás y forma a lo largo. */
export function mallaDesde({ frente = 3, atras = 0, perfil: id = 'plano' } = {}, alto = 45) {
  const { cols, filas } = MALLA, cm = [];
  for (let f = 0; f < filas; f++) for (let c = 0; c < cols; c++)
    cm.push(redondear1(limitar(frente + atras * perfil(id, c / (cols - 1) * 100) * (1 - f / (filas - 1)), ALTO_MIN, altoMax(alto))));
  return { cols, filas, cm };
}
/** Suaviza la malla (promedio con los vecinos) en los puntos dados (todos si no se dan): sin escalones. */
export function suavizar(malla, puntos) {
  const { cols, filas, cm } = malla, nuevo = [...cm];
  for (const i of puntos?.length ? puntos : cm.map((_, k) => k)) {
    const f = Math.floor(i / cols), c = i % cols; let s = 0, n = 0;
    for (let df = -1; df <= 1; df++) for (let dc = -1; dc <= 1; dc++) {
      const ff = f + df, cc = c + dc; if (ff < 0 || ff >= filas || cc < 0 || cc >= cols) continue;
      const peso = df || dc ? 1 : 2; s += cm[ff * cols + cc] * peso; n += peso;
    }
    nuevo[i] = redondear1(s / n);
  }
  return { ...malla, cm: nuevo };
}
/** Lo más alto del sustrato (cm). */
export const sustratoMasAlto = s => s?.malla ? Math.max(...s.malla.cm)
  : Math.max(...Array.from({ length: 21 }, (_, i) => alturaSustrato(s, i * 5, 0)));
/** Altura en pantalla (% desde arriba) donde apoya algo que está en x a la profundidad b: la superficie real de la arena. */
export const yArena = (sustrato, x, b, alto = 45) => b - alturaSustrato(sustrato, x, profundidad(b)) / alto * 100;
/** Borde de arriba de la arena vista de frente (lo más alto en cada x), como puntos [x, y] en % de la vista. */
export function bordeSustrato(sustrato, alto = 45) {
  return Array.from({ length: 41 }, (_, i) => {
    const x = i * 2.5; let y = 100;
    for (let k = 0; k <= 20; k++) y = Math.min(y, yArena(sustrato, x, bDe(k / 20), alto));
    return [x, Math.round(Math.max(2, y) * 100) / 100];
  });
}

// ---------- Tipo de sustrato: color en el dibujo y cuánto comprar ----------
/**
 * Cada tipo: nombre, colores de la arena (arriba, medio, abajo) y granitos que se ven encima
 * ([color, radio px, cuántos por cada cuadro de 40×40 px]). Un solo lugar para la pantalla y "Guardar imagen".
 * textura: foto del sustrato (mosaico sin costura que representa TEXTURA_CM de alto) que cubre la arena; si no carga, se ven el degradado y los granitos.
 */
export const SUSTRATOS = {
  aquasoil: { nombre: 'Aquasoil', largo: 'Granulado nutritivo (aquasoil)', colores: ['#1C1713', '#271F19', '#120E0B'],
    granos: [['rgba(120,96,72,.55)', 0.8, 70], ['rgba(0,0,0,.6)', 0.9, 45]], kgPorLitro: 0, textura: 'img/sustrato/aquasoil.jpg' },
  silice: { nombre: 'Arena sílice', largo: 'Arena sílice', colores: ['#D6C8AA', '#C9B996', '#A99779'],
    granos: [['rgba(255,250,235,.3)', 0.5, 40], ['rgba(110,90,60,.2)', 0.5, 30]], kgPorLitro: 1.5, textura: 'img/sustrato/silice.jpg' },
  gravilla: { nombre: 'Gravilla', largo: 'Gravilla', colores: ['#6B6157', '#5A5148', '#3F3832'],
    granos: [['rgba(190,180,165,.6)', 1.9, 9], ['rgba(28,24,20,.6)', 1.7, 9], ['rgba(145,122,98,.65)', 1.5, 11]], kgPorLitro: 1.6, textura: 'img/sustrato/gravilla.jpg' },
};
/** Tipo de sustrato del acuario; si no lo tiene guardado: aquasoil en plantados, gravilla en "solo peces". */
/** Alto real que representa el mosaico de la textura: así los granos miden lo mismo con o sin pendiente. */
export const TEXTURA_CM = 7.5; // alto real que representa la foto (140 px de la franja central)
export const tipoSustrato = acuario => SUSTRATOS[acuario?.sustrato] ? acuario.sustrato : acuario?.tipo === 'peces' ? 'gravilla' : 'aquasoil';
/** Granitos al azar (semilla fija: siempre igual) en un cuadro de ancho × alto px: [x, y, radio, color]. */
export function granos(tipo, ancho = 40, alto = 40, semilla = 7) {
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  return (SUSTRATOS[tipo] || SUSTRATOS.aquasoil).granos.flatMap(([color, r, n]) =>
    Array.from({ length: Math.round(n * ancho * alto / 1600) }, () => [azar() * ancho, azar() * alto, r * (0.6 + azar() * 0.8), color]));
}
const mosaicos = {};
/**
 * Fondo CSS de la arena: la foto del tipo (granos a escala real según el alto del acuario, más oscura hacia el frente)
 * o, sin foto, un mosaico de granitos (SVG); debajo, el degradado de colores.
 */
export function fondoArena(tipo, tope = 78, alto = 45) {
  const t = SUSTRATOS[tipo] || SUSTRATOS.aquasoil, [a, b, c] = t.colores;
  const degradado = `linear-gradient(${a} ${tope}%,${b} ${tope + (100 - tope) * 0.35}%,${c} 100%)`;
  if (t.textura) return `linear-gradient(transparent ${tope}%,rgba(0,0,0,.35) 100%),url('${t.textura}') left bottom/auto ${(TEXTURA_CM / alto * 100).toFixed(1)}% repeat,${degradado}`;
  mosaicos[tipo] ??= "url('data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40">${
    granos(tipo).map(([x, y, r, col]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="${col}"/>`).join('')}</svg>`) + "')";
  return `${mosaicos[tipo]} 0 0/40px 40px,${degradado}`;
}

/** Altura del sustrato en cm en x (0–100 % del largo) y profundidad d (0 = atrás, 1 = vidrio del frente). */
// Con malla: interpolación entre sus 4 puntos vecinos. Sin malla (diseños viejos, pruebas): frente + pendiente según el perfil.
export function alturaSustrato(sustrato, x, d) {
  const m = sustrato?.malla;
  if (m && m.cm?.length === m.cols * m.filas) {
    const u = limitar(x, 0, 100) / 100 * (m.cols - 1), v = limitar(d, 0, 1) * (m.filas - 1);
    const c0 = Math.min(m.cols - 2, Math.floor(u)), f0 = Math.min(m.filas - 2, Math.floor(v)), tu = u - c0, tv = v - f0;
    const h = (f, c) => m.cm[f * m.cols + c];
    return (h(f0, c0) * (1 - tu) + h(f0, c0 + 1) * tu) * (1 - tv) + (h(f0 + 1, c0) * (1 - tu) + h(f0 + 1, c0 + 1) * tu) * tv;
  }
  const frente = sustrato?.frente ?? 3;
  return frente + (sustrato?.atras || 0) * perfil(sustrato?.perfil, x) * (1 - d);
}
const BOLSA_KG = 5;
/**
 * Cuánto sustrato comprar: volumen promediando una cuadrícula de 10×10 puntos (sirve con pendiente y cualquier perfil),
 * más 10 % (se asienta y se pierde al acomodar). Las rocas no se descuentan.
 * Aquasoil se vende en bolsas de 3 y 9 L (la combinación que sobre menos y con menos bolsas); sílice y gravilla por kg, en bolsas de 5 kg.
 */
export function sustratoAComprar(acuario, sustrato) {
  const { largo = 100, ancho = 35 } = acuario || {}, N = 10;
  let suma = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) suma += alturaSustrato(sustrato, (i + 0.5) * 100 / N, (j + 0.5) / N);
  const promedio = suma / (N * N);
  const neto = largo * ancho * promedio / 1000, litros = Math.round(neto * 1.1 * 10) / 10;
  const tipo = tipoSustrato(acuario), t = SUSTRATOS[tipo];
  const frente = Math.round(alturaSustrato(sustrato, 50, 1));
  const atras = Math.round(Math.max(...Array.from({ length: 21 }, (_, i) => alturaSustrato(sustrato, i * 5, 0))));
  let bolsas, kg = null;
  if (tipo === 'aquasoil') {
    const de3 = Math.max(1, Math.ceil(litros / 3)), n9 = Math.floor(de3 / 3), n3 = de3 - n9 * 3;
    bolsas = [n9 && `${n9} bolsa${n9 > 1 ? 's' : ''} de 9 L`, n3 && `${n3}${n9 ? '' : ` bolsa${n3 > 1 ? 's' : ''}`} de 3 L`]
      .filter(Boolean).join(' + ') + ` (${de3 * 3} L)`;
  } else {
    kg = Math.round(litros * t.kgPorLitro * 10) / 10;
    const n = Math.max(1, Math.ceil(kg / BOLSA_KG));
    bolsas = `${n} bolsa${n > 1 ? 's' : ''} de ${BOLSA_KG} kg (${n * BOLSA_KG} kg)`;
  }
  const alturas = atras > frente ? `${frente} cm al frente, ${atras} cm atrás` : `${frente} cm parejo`;
  const cantidad = `~${Math.round(litros)} L${kg ? ` (≈${Math.round(kg)} kg)` : ''}`;
  return { tipo, nombre: t.nombre, neto: Math.round(neto * 10) / 10, litros, kg, bolsas, frente, atras,
    texto: `Sustrato · ${t.nombre}: ${cantidad} → ${bolsas} (${alturas})` };
}

/**
 * Dónde va la base de un objeto en la vista: x e y (% de la vista), escala por perspectiva y capa.
 * Sobre la arena: apoyado en la altura real del sustrato en su punto. Unido a una roca o tronco: pegado a ella,
 * siguiendo su posición, giro, volteo y tamaño.
 */
export function apoyo(o, ctx) {
  const { largo = 100, alto = 45, sustrato, objetos = [] } = ctx;
  const r = soporteDe(o, objetos);
  if (!r) return { x: o.x, y: yArena(sustrato, o.x, o.b, alto), esc: perspectiva(o.b), z: capa(o.b), unido: false };
  const m = marcoPieza(r, ctx), lx = o.sobre.x / 100 * m.wCm;
  const v = aVista(m, lx, o.sobre.y / 100 * altoSuperficie(m, lx), largo, alto);
  return { ...v, esc: m.base.esc, z: m.zRoca + ((o.sobre.z || 0) < 0 ? -2 : 2 + Math.max(0, o.sobre.z || 0)), unido: true };
}

/**
 * Silueta de cada imagen de roca o tronco (ruta → { a: ancho/alto, top: [fracción desde arriba del primer píxel opaco, por columna] }).
 * La llena la app al cargar las imágenes (ponerSilueta); sin ella, la superficie es el borde de arriba de la caja.
 */
const SILUETAS = new Map();
export const ponerSilueta = (ruta, sil) => SILUETAS.set(ruta, sil);
/** Silueta desde los píxeles RGBA (alfa > 40 = opaco), en n columnas. Cada columna toma la más alta de sus vecinas (sin huecos). */
export function siluetaDesdeAlfa(px, w, h, n = 48) {
  const col = Array.from({ length: n }, (_, i) => {
    const x0 = Math.floor(i * w / n), x1 = Math.max(x0 + 1, Math.floor((i + 1) * w / n));
    for (let y = 0; y < h; y++) for (let x = x0; x < x1; x++) if (px[(y * w + x) * 4 + 3] > 40) return y / h;
    return 1;
  });
  return { a: w / h, top: col.map((t, i) => Math.min(t, col[i - 1] ?? 1, col[i + 1] ?? 1)) };
}
/** Medidas de una roca o tronco en cm (caja y la imagen dentro, apoyada abajo y centrada) y su silueta. */
function marcoPieza(r, ctx) {
  const { alto = 45 } = ctx;
  const pa = PAISAJE.find(z => z.id === r.paisaje), arena = apoyo(r, ctx), e = r.escala || 1;
  const wCm = 20 * pa.ancho * e, hCm = Math.min(80, pa.alto / alto * 100 * arena.esc * e) / 100 * alto;
  const sil = SILUETAS.get(archivoPaisaje(pa, r.v || 0));
  const dw = sil ? Math.min(wCm, hCm * sil.a) : wCm, dh = sil ? dw / sil.a : hCm;
  // Enterrada: la pieza baja ese % de su alto (el de la imagen, no el de la caja); su base queda bajo la arena.
  const hundido = dh * limitar(r.enterrar || 0, 0, 60) / 100;
  const base = hundido ? { ...arena, y: arena.y + hundido / alto * 100 } : arena;
  return { r, pa, base, wCm, hCm, dw, dh, sil, hundido, zRoca: base.z + 1 + (r.orden || 0) * 30 };
}
/** Altura (cm, desde la base) de la superficie de la pieza en lx (cm desde su centro, sin volteo). */
function altoSuperficie(m, lx) {
  if (!m.sil) return m.hCm;
  const t = m.sil.top, u = limitar(lx / m.dw + 0.5, 0, 1) * (t.length - 1), i = Math.floor(u), f = u - i;
  return Math.max(0.3, m.dh * (1 - (t[i] * (1 - f) + (t[Math.min(i + 1, t.length - 1)] * f))));
}
/** Punto de la pieza (lx a lo largo, ly hacia arriba, en cm, sin volteo) en la vista (%), con su posición, giro y volteo. */
function aVista(m, lx, ly, largo, alto) {
  if (m.r.espejo) lx = -lx;
  const a = (m.r.rot || 0) * Math.PI / 180;
  const dx = lx * Math.cos(a) + ly * Math.sin(a), dy = lx * Math.sin(a) - ly * Math.cos(a);
  return { x: m.r.x + dx / largo * 100, y: m.base.y + dy / alto * 100 };
}

/** Al revés que apoyo: un punto de la vista (x, y en %) en coordenadas de la roca (x: −50 a 50 % del ancho, y: 0 base a 100 su superficie ahí). */
export function sobreDesdePunto(r, px, py, ctx) {
  const { largo = 100, alto = 45 } = ctx;
  const m = marcoPieza(r, ctx);
  const dx = (px - m.base.x) / 100 * largo, dy = (py - m.base.y) / 100 * alto, a = -(r.rot || 0) * Math.PI / 180;
  let lx = dx * Math.cos(a) - dy * Math.sin(a); const ly = dx * Math.sin(a) + dy * Math.cos(a);
  if (r.espejo) lx = -lx;
  return { x: lx / m.wCm * 100, y: -ly / altoSuperficie(m, lx) * 100 };
}

/**
 * Musgo unido: cojines anchos y bajos a lo largo de la pieza, cada uno hundido en su superficie y recortado con la silueta
 * de la roca o tronco (máscara con su imagen, en el marco de la pieza: mismo giro y volteo), con bordes difuminados.
 * data-mi / data-mk llevan la máscara para "Guardar imagen".
 */
function musgoEnPieza(o, p, ctx, filtro, color) {
  const { largo = 100, alto = 45, objetos = [] } = ctx, m = marcoPieza(soporteDe(o, objetos), ctx), r = azar(o.id + 'musgo');
  const n = o.copias || 2, e = o.escala || 1, prop = p.proporcion || 0.45;
  const ruta = archivoPaisaje(m.pa, m.r.v || 0), lx0 = o.sobre.x / 100 * m.wCm;
  return Array.from({ length: n }, (_, k) => {
    const wm = 22 * e * (0.85 + r() * 0.3), hm = wm * prop * 0.6;     // más ancho que alto
    const lx = limitar(lx0 + (k - (n - 1) / 2) * 22 * e * 0.5 + (r() - 0.5) * 3, -m.dw / 2, m.dw / 2);
    const ly = Math.min(1, o.sobre.y / 100) * altoSuperficie(m, lx) - hm * 0.45;  // hundido: lo de arriba sigue el contorno
    const v = aVista(m, lx, ly, largo, alto);
    // Máscara en el marco del cojín: la imagen de la pieza ocupa [−dw/2, dw/2] × [0, dh], subida un poco (sube) para que el
    // cojín sobresalga de la superficie con grosor, siguiendo su contorno.
    const sube = hm * 0.4, sw = m.dw / wm, sh = m.dh / hm, ox = (-m.dw / 2 - (lx - wm / 2)) / wm, oy = (ly + hm - m.dh - sube) / hm;
    const pos = (o, s) => Math.abs(1 - s) < 1e-3 ? 0 : o / (1 - s) * 100;   // mask-position en % (alinea o con su caja)
    const w = wm / largo * 100, h = hm / alto * 100;
    return imagen(p.src || `img/plantas/${p.img || p.id}.png`, k ? '' : p.nombre, color,
      conFiltro(`left:${v.x - w / 2}%;width:${w}%;bottom:${100 - v.y}%;height:${h}%;z-index:${m.zRoca + 2 + Math.max(0, o.sobre.z || 0) + (o.orden || 0) * 30}` +
      `;--mi:url(${ruta});--ms:${(sw * 100).toFixed(2)}% ${(sh * 100).toFixed(2)}%;--mp:${pos(ox, sw).toFixed(2)}% ${pos(oy, sh).toFixed(2)}%` +
      giro(m.r.rot, m.r.espejo), filtro), o.id, undefined,
      ` class="musgo" data-mi="${ruta}" data-mk="${[sw, sh, ox, oy].map(x => x.toFixed(4)).join(' ')}"`);
  }).join('');
}

/** HTML de un objeto (una roca, o varias copias de una planta). ctx: { largo, alto, catalogo, sustrato, objetos }. */
export function dibujarObjeto(o, ctx) {
  const { largo, alto, catalogo } = ctx;
  const anchoSec = 2000 / largo; // una mata ocupa ~20 cm de ancho
  const ap = apoyo(o, ctx);
  const esc = ap.esc * (o.escala || 1);
  const voltear = o.espejo ? -1 : 1;
  const orden = (o.orden || 0) * 30; // "Al frente"/"Atrás": salta unos 3 % de profundidad por toque
  const abajo = 100 - ap.y;
  if (o.paisaje) {
    const pa = PAISAJE.find(x => x.id === o.paisaje); if (!pa) return '';
    const h = Math.min(80, pa.alto / alto * 100 * esc), w = anchoSec * pa.ancho * (o.escala || 1);
    const z = ap.z + 1 + orden;
    // Enterrada: la imagen baja y lo que queda bajo la arena se recorta (clip-path; data-ent para "Guardar imagen").
    const { hundido, hCm } = o.enterrar ? marcoPieza(o, ctx) : { hundido: 0, hCm: 1 }, corte = hundido / hCm;
    const enterrada = corte ? `;clip-path:inset(0 0 ${(corte * 100).toFixed(2)}% 0)` : '';
    // Sombras: suave sobre lo que está justo detrás (volumen), la de la base y una de contacto más marcada.
    const detras = `<div class="sombra" data-s="${o.id}" style="left:${o.x - w * 0.65}%;width:${w * 1.3}%;bottom:${abajo - 1.5}%;height:${h * 1.1}%;z-index:${z - 1};opacity:.55"></div>`;
    const contacto = `<div class="sombra" data-s="${o.id}" style="left:${o.x - w * 0.36}%;width:${w * 0.72}%;bottom:${abajo - 0.7}%;height:1.8%;z-index:${z - 1};opacity:.85"></div>`;
    return detras + sombra(o.x, w * 0.9, ap.y, z, o.id) + contacto + imagen(archivoPaisaje(pa, o.v || 0), pa.nombre, '#7A6A5A',
      conFiltro(`left:${o.x - w / 2}%;width:${w}%;bottom:${abajo - hundido / alto * 100}%;height:${h}%;z-index:${z}` + enterrada + giro(o.rot, voltear < 0), filtroColor(o.color, profundidad(o.b), ctx.profundidad !== false)), o.id,
      undefined, corte ? ` data-ent="${corte.toFixed(4)}"` : '');
  }
  const p = catalogo.find(x => x.id === o.planta); if (!p) return '';
  // Alfombras: manda el ancho (cubrir sin islitas); la altura sale de la proporción de la imagen.
  const alfombra = esAlfombra(p), plana = esTapiz(p) || p.zona === 'flotante'; // plana: la altura sale de su imagen
  const h = plana ? 40 : Math.min(85, Math.max(7, p.altura[1] / alto * 100)) * esc;
  const color = p.rojo ? '#C4553F' : '#3E9B58';
  const z = ap.z + (alfombra && !ap.unido ? 2 : 0) + orden;
  if (esTapiz(p) && !ap.unido) {
    // Alfombra o pasto: cada copia apoya en la altura del sustrato en su punto (malla), alto según la proporción de su imagen,
    // con el borde de arriba ondulado y difuminado y los lados suaves (clase "alf"). Una alfombra cubre el piso: se dibuja
    // en tres filas hacia el frente (hasta ~5 cm más adelante), así no queda una franja de tierra entre alfombras.
    const prop = p.proporcion || 0.2, d0 = profundidad(o.b);
    const copias = copiasVariadas(p, 'frente', o.id, ap.x, anchoSec * (o.escala || 1), o.copias);
    // Cerca del vidrio (la última fila llega hasta él) la alfombra cuelga sobre el corte del sustrato: queda una línea de tierra.
    // Cuelga en dos filas (media y completa): así la parte baja (más oscura) de cada imagen queda tapada y no se ven franjas.
    const filas = FILAS_ALFOMBRA.map(fd => [d0 + fd, 0]).filter(([d]) => d < 0.999);
    if (d0 + FILAS_ALFOMBRA.at(-1) >= 0.9) filas.push([1, 0.5], [1, 1]);
    return filas.flatMap(([d, cuelga], i) => copias.map(({ dx, w, f, espejo, ola, dy }, n) => {
      const b = bDe(Math.min(1, d)), xc = ap.x + (dx + i % 2 * anchoSec * 0.17) * voltear, xa = limitar(xc, 0, 100);
      const colgar = cuelga * alturaSustrato(ctx.sustrato, xa, 1) * (1 - TIERRA_AL_FRENTE) / alto * 100;
      // Cada copia un poco más arriba o abajo (hasta ~2 %; menos en las del vidrio): los bordes de las filas no forman franjas.
      const yc = Math.min(100, yArena(ctx.sustrato, xa, b, alto) + dy * (cuelga ? 1 : 4) + colgar), fc = f * (1 - 0.07 * Math.min(i, 2));
      return imagen(p.src || `img/plantas/${p.img || p.id}.png`, i || n ? '' : p.nombre, color,
        conFiltro(`left:${xc - w / 2}%;width:${w}%;bottom:${100 - yc}%;height:${w * prop * largo / alto * fc}%;z-index:${capa(b, 2) + orden};--m:var(--ola${(ola + i) % OLAS.length})` +
        giro(o.rot, (espejo !== (i % 2 === 1)) !== (voltear < 0)), filtroColor(o.color, profundidad(b), ctx.profundidad !== false)), o.id, (ola + i) % OLAS.length);
    })).join('');
  }
  const filtro = filtroColor(o.color, profundidad((soporteDe(o, ctx.objetos || []) || o).b), ctx.profundidad !== false); // unida: la profundidad de su roca
  if (esMusgo(p) && ap.unido) return musgoEnPieza(o, p, ctx, filtro, color);
  return (plana || ap.unido ? '' : sombra(ap.x, anchoSec * (o.escala || 1) * 1.1, ap.y, z, o.id)) +
    copiasVariadas(p, ap.unido ? 'medio' : planoDe(o.b), o.id, ap.x, anchoSec * (o.escala || 1), o.copias).map(({ dx, w, f, espejo, rot = 0 }, n) =>
      imagen(p.src || `img/plantas/${p.img || p.id}.png`, n ? '' : p.nombre, color,
        conFiltro(`left:${ap.x + dx * voltear - w / 2}%;width:${w}%;bottom:${abajo}%;height:${h * f}%;z-index:${z}` +
        giro((o.rot || 0) + rot, espejo !== (voltear < 0)), filtro), o.id)).join('');
}

/**
 * Deshacer / rehacer: guarda copias (texto JSON) del diseño antes de cada cambio que se guarda, hasta max.
 * inicio(s): empieza de cero con el diseño actual. cambio(s): anota el diseño nuevo (si cambió). deshacer()/rehacer(): el diseño al que volver, o null.
 */
export function historial(max = 30) {
  let atras = [], adelante = [], actual = null;
  return {
    inicio(s) { atras = []; adelante = []; actual = s; },
    cambio(s) {
      if (s === actual) return false;
      if (actual !== null) { atras.push(actual); if (atras.length > max) atras.shift(); }
      adelante = []; actual = s; return true;
    },
    deshacer() { if (!atras.length) return null; adelante.push(actual); return actual = atras.pop(); },
    rehacer() { if (!adelante.length) return null; atras.push(actual); return actual = adelante.pop(); },
    get puede() { return { deshacer: atras.length > 0, rehacer: adelante.length > 0 }; },
  };
}

/**
 * "Cambiar por…": la misma cosa con otra planta, roca o tronco. Conserva lugar, tamaño, giro, color, plantas en la mata,
 * unión y bloqueo. Una roca o tronco nuevo empieza en su primera forma; una planta que pasa a ser roca deja su mata y unión.
 */
export function sustituir(o, item) {
  const n = { ...o };
  if (item.planta) { n.planta = item.planta; delete n.paisaje; delete n.v; }
  else { n.paisaje = item.paisaje; n.v = 0; delete n.planta; delete n.copias; delete n.sobre; }
  return n;
}

/** Profundidad (0 atrás … 1 frente) que corresponde a tocar el dibujo en (x, y) (en % de la vista): donde la arena está a esa altura. */
export function profundidadDesdeToque(sustrato, x, y, alto = 45) {
  let mejor = 0, dist = Infinity;
  for (let i = 0; i <= 100; i++) {
    const d = i / 100, e = Math.abs(yArena(sustrato, limitar(x, 0, 100), bDe(d), alto) - y);
    if (e < dist) { dist = e; mejor = d; }
  }
  return mejor;
}

/**
 * Pantalla completa: de qué lado va la tarjeta de edición para no tapar lo elegido (en px de la pantalla).
 * Si caben dos tarjetas de ancho, al lado contrario (izq/der); si no, arriba o abajo.
 */
export function ladoTarjeta(px, py, ancho, alto, tarjeta = 300) {
  if (ancho >= tarjeta * 1.8) return px > ancho / 2 ? 'izq' : 'der';
  return py > alto / 2 ? 'arriba' : 'abajo';
}

/**
 * Flechas del teclado (PC): cuánto se mueve lo elegido. dx en % del largo; dd en profundidad (abajo = más al frente);
 * dy en % del alto (lo unido a una roca sube o baja sobre ella). Con Shift, más. null si la tecla no mueve.
 */
export function pasoTecla(tecla, shift = false) {
  const k = shift ? 5 : 1;
  return { ArrowLeft: { dx: -0.5 * k }, ArrowRight: { dx: 0.5 * k }, ArrowUp: { dd: -0.01 * k, dy: -0.8 * k }, ArrowDown: { dd: 0.01 * k, dy: 0.8 * k } }[tecla] || null;
}

/** "Agregar → Ver todas": el catálogo agrupado por tipo (solo los grupos que tienen algo). */
export function gruposAgregar(catalogo, paisaje = PAISAJE) {
  const zonas = [['Alfombras', 'primer'], ['Medio', 'medio'], ['Fondo', 'fondo'], ['Sobre rocas', 'epifita'], ['Flotantes', 'flotante']];
  return [
    ...zonas.map(([nombre, z]) => ({ nombre, items: catalogo.filter(p => p.zona === z).map(p => ({ planta: p.id, texto: p.nombre })) })),
    { nombre: 'Rocas', items: paisaje.filter(x => !x.id.startsWith('tronco')).map(x => ({ paisaje: x.id, texto: x.nombre })) },
    { nombre: 'Troncos', items: paisaje.filter(x => x.id.startsWith('tronco')).map(x => ({ paisaje: x.id, texto: x.nombre })) },
  ].filter(g => g.items.length);
}

/** Título de la lista de compras plegada: "Lista de compras · 14 plantas · 33 L de aquasoil". */
export function resumenCompras(compras, sustrato) {
  const n = compras.plantas.reduce((t, x) => t + x.cantidad, 0);
  return ['Lista de compras', n ? `${n} planta${n > 1 ? 's' : ''}` : '', sustrato ? `${Math.round(sustrato.litros)} L de ${sustrato.nombre.toLowerCase()}` : '']
    .filter(Boolean).join(' · ');
}

/** Brillo dorado en lo elegido (uno o varios). */
const resaltar = sel => {
  const ids = [].concat(sel || []);
  return ids.length ? `<style>${ids.map(id => `.vista-frontal [data-o="${id}"]`).join(',')}{filter:var(--f,) drop-shadow(0 0 1.5px #fff) drop-shadow(0 0 3px #F2B544)}</style>` : '';
};

/**
 * La lámpara sobre el acuario: barra negra con sus LED encendidos según cada canal (rojo, verde, azul, UV/blanco)
 * y patas hasta el vidrio. Los LED apagados se ven grises.
 */
function lampara(colores) {
  const [r, g, b, u] = colores.map(v => Math.max(0, Math.min(100, v)) / 100);
  const led = (color, v) => `<i style="background:${v > 0.02 ? color : '#3A3F44'};opacity:${(0.35 + 0.65 * v).toFixed(2)};box-shadow:0 0 ${(2 + 6 * v).toFixed(1)}px ${v > 0.02 ? color : 'transparent'}"></i>`;
  const grupo = [led('#FF4A3D', r), led('#5CFF7A', g), led('#4A7DFF', b), led('#C9A8FF', u), led('#FFFFFF', Math.max(r, g, b) * 0.9)];
  return `<div class="lampara" aria-hidden="true"><div class="barra">${Array.from({ length: 6 }, () => grupo.join('')).join('<b></b>')}</div></div>`;
}

/**
 * Cómo cae la luz de la lámpara: fuerte arriba y al centro, más tenue hacia el fondo y los lados, con rayos que bajan abriéndose
 * y el reflejo ondulado de la superficie. Dos capas SVG: la sombra se multiplica y los rayos se suman (screen).
 * "Guardar imagen" dibuja estas mismas capas, así sale igual que la pantalla.
 */
export function capasLuz(brillo, id) {
  const r = azar('rayos');
  const rayos = Array.from({ length: 9 }, (_, i) => {
    const x = 7 + i * 10.8 + (r() - 0.5) * 6, w = 1.5 + r() * 3.5, abre = 3 + r() * 5, inclina = (x - 50) * 0.14;
    const f = n => n.toFixed(1);
    return `<polygon points="${f(x - w / 2)},0 ${f(x + w / 2)},0 ${f(x + w / 2 + abre + inclina)},100 ${f(x - w / 2 - abre + inclina)},100" opacity="${(0.35 + r() * 0.65).toFixed(2)}"/>`;
  }).join('');
  const sombra = `<svg class="luz-sombra" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs>
    <linearGradient id="${id}-v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#f0f0f0"/><stop offset="1" stop-color="#b8b8b8"/></linearGradient>
    <radialGradient id="${id}-l" cx=".5" cy="0" r="1"><stop offset=".55" stop-opacity="0"/><stop offset="1" stop-opacity=".38"/></radialGradient></defs>
    <rect width="100" height="100" fill="url(#${id}-v)"/><rect width="100" height="100" fill="url(#${id}-l)"/></svg>`;
  const rayosSvg = `<svg class="luz-rayos" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style="opacity:${(brillo * 0.6).toFixed(2)}"><defs>
    <linearGradient id="${id}-r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6E6" stop-opacity=".6"/><stop offset=".9" stop-color="#FFF6E6" stop-opacity="0"/></linearGradient>
    <radialGradient id="${id}-t" cx=".5" cy="0" r=".75"><stop offset="0" stop-color="#FFF6E6" stop-opacity=".42"/><stop offset="1" stop-color="#FFF6E6" stop-opacity="0"/></radialGradient>
    <linearGradient id="${id}-cm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <mask id="${id}-m"><rect width="100" height="100" fill="url(#${id}-cm)"/></mask>
    <filter id="${id}-b" x="-20%" width="140%"><feGaussianBlur stdDeviation="1.4 0"/></filter>
    <filter id="${id}-c" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".09 .22" numOctaves="2" seed="4"/>
      <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 .97  0 0 0 0 .9  0 0 0 -2.6 1.45"/></filter></defs>
    <rect width="100" height="100" fill="url(#${id}-t)"/>
    <g fill="url(#${id}-r)" filter="url(#${id}-b)">${rayos}</g>
    <rect width="100" height="100" filter="url(#${id}-c)" mask="url(#${id}-m)" opacity=".4"/></svg>`;
  return sombra + rayosSvg;
}

/** Vista frontal: lámpara, aire bajo el vidrio y el acuario con imágenes por capas, iluminado con los colores de la lámpara. */
const CANDADO = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
/**
 * Habitantes con foto: los peces nadan en grupo y los de fondo, camarones y caracoles van sobre la arena. Siempre en el mismo
 * lugar (semilla = especie), salvo los que la persona movió: lugares = { 'neon.3': { x (centro), y (base) en %, rot (grados), esp (mira a la izquierda), z (capa: entre qué plantas está) } }, todo opcional. Tamaño real según el largo.
 * fauna: [{ id, src, p (alto/ancho), cm, tipo, n }]; las fotos miran a la derecha.
 */
export const MAX_POR_ESPECIE = 15;
export function dibujarFauna(fauna, { largo, alto, sustrato, lugares = {}, profundidad: conProfundidad = true }) {
  let grupo = 0, abajo = 0;
  return fauna.map(({ id, src, p = 0.45, cm = 4, tipo, n }) => {
    const r = azar(`fauna-${id}`); for (let i = 0; i < 5; i++) r(); // los primeros valores de semillas parecidas se parecen
    const nada = tipo === 'pez', g = nada ? grupo++ : 0, cx = 22 + (0.75 + g * 0.618) % 1 * 56, cy = 24 + (0.5 + g * 0.414) % 1 * 28, // cada especie en su zona, sin encimarse
      espejo = r() < 0.5, cuantos = Math.min(n, MAX_POR_ESPECIE);
    // shortcut: en las fotos de camarón el cuerpo ocupa ~81 % del ancho y el resto son antenas; medir cada foto si alguna sale muy distinta.
    const ancho = cm / (tipo === 'camaron' ? 0.81 : 1) / largo * 100, abre = Math.min(38, ancho * (1 + Math.sqrt(cuantos)) * 0.9);
    return Array.from({ length: cuantos }, (_, i) => {
      const k = nada ? 0 : abajo++;                                            // los de abajo se reparten entre todas las especies, sin amontonarse
      const d = nada ? 0.5 + r() * 0.45 : 0.52 + (0.3 + k * 0.755) % 1 * 0.45;                    // qué tan al frente (los peces, delante de troncos y tallos)
      const lugar = lugares[`${id}.${i}`] || {}, movido = lugar.x !== undefined, puesto = lugar.z !== undefined, dv = puesto ? limitar((lugar.z - 10) / 1000, 0, 1) : d; // más atrás, más chico y apagado
      const w = ancho * (0.9 + r() * 0.2) * (0.8 + dv * 0.2), h = w * p * largo / alto, b = bDe(d);
      const gira = r() < (nada ? 0.12 : 0.5), a = i * 2.4 + r(), radio = Math.sqrt((i + 0.3) / cuantos);   // espiral: cardumen parejo, sin encimarse
      const x = limitar(movido ? lugar.x : nada ? cx + Math.cos(a) * radio * abre : 5 + (0.5 + k * 0.618) % 1 * 90, w / 2 + 1, 99 - w / 2);
      const base = movido ? limitar(lugar.y, h, 100) : nada ? limitar(cy + Math.sin(a) * radio * abre * 0.55 + h / 2, 8 + h, 70) : yArena(sustrato, x, b, alto) + h * 0.06;
      const auto = nada ? Math.round((r() - 0.5) * 12) : 0, rot = lugar.rot ?? auto, esp = lugar.esp ?? (espejo !== gira);
      return `<img class="pez" data-pez="${id}.${i}" data-x="${x.toFixed(2)}" data-y="${base.toFixed(2)}" data-rot="${rot}" data-esp="${esp ? 1 : 0}" src="${src}" alt="" draggable="false" style="left:${(x - w / 2).toFixed(2)}%;width:${w.toFixed(2)}%;bottom:${(100 - base).toFixed(2)}%;height:${h.toFixed(2)}%;z-index:${puesto ? lugar.z : capa(movido && !nada ? bDe(1) : b, nada ? 4 : 250)}` + // los de abajo, encima de la alfombra (miden 2–6 cm) y, si los movieron, de rocas y troncos
        `${giro(rot, esp)}${puesto ? conFiltro('', filtroColor(null, dv, conProfundidad)) : ''}">`;
    }).join('');
  }).join('');
}

/**
 * Recorrido de un habitante al animarlo: empieza y termina donde está puesto, mirando hacia donde mira, y nunca sale del agua.
 * x, y, w, h en % del acuario (y = su base, desde arriba). Devuelve cuadros para Element.animate y cuánto dura la vuelta.
 * shortcut: los de abajo dan pasos cortos en línea recta; si algún día caminan más, deben seguir el relieve del sustrato.
 */
export function nado({ clave, x, y, w, h, rot, esp, tipo }) {
  const r = azar(`nado-${clave}`); for (let i = 0; i < 5; i++) r();
  const nada = tipo === 'pez', dir = esp ? -1 : 1, cuadros = [], lado = d => limitar(d, Math.min(0, w / 2 + 1 - x), Math.max(0, 99 - w / 2 - x));
  let t = 0, dx = 0, dy = 0, mira = dir;
  const cuadro = (giro = rot) => cuadros.push({ t, dx, dy, mira, giro });
  const ir = (a, b, giro) => { const largo = Math.abs(a - dx) / w; dx = a; dy = b; t += nada ? 500 + largo * 1100 : 400 + largo * (tipo === 'caracol' ? 16000 : 2200); cuadro(giro); };
  const voltear = () => { mira = -mira; t += nada ? 450 : 300; cuadro(nada ? 0 : rot); };
  const pausa = () => { t += 800 + r() * 2600; cuadro(); };
  cuadro();
  if (nada) {
    const vuelo = () => limitar((r() - 0.5) * 9, Math.min(0, h + 6 - y), Math.max(0, 76 - y)), inclina = a => mira * limitar((a - dy) * 2, -8, 8);
    const lejos = lado(dir * (9 + r() * 11)), atras = lado(-dir * (7 + r() * 11));
    const tramo = (a, b) => { const m = dx + (a - dx) * (0.4 + r() * 0.2), v = vuelo(); ir(m, v, inclina(v)); ir(a, b, 0); };
    tramo(lejos, vuelo()); voltear(); tramo(atras, vuelo()); voltear();
    ir(0, 0, rot);
  } else {
    const a = lado(dir * w * (0.4 + r() * 0.5));
    pausa(); ir(a * 0.5, 0); pausa(); ir(a, 0); pausa(); voltear(); ir(a * 0.4, 0); pausa(); ir(0, 0); voltear(); pausa();
  }
  return { ms: Math.round(t), cuadros: cuadros.map(c => ({ offset: c.t / t, easing: 'ease-in-out', rotate: `${c.giro.toFixed(1)}deg`,
    translate: `${(c.dx / w * 100).toFixed(1)}% ${(c.dy / h * 100).toFixed(1)}%`, transform: `scaleX(${c.mira})` })) };
}

/**
 * Nueva capa de un habitante al pasarlo atrás (hacia = -1) o adelante (1): al otro lado de lo más cercano que se le encima.
 * encima: [{ id, z }], las imágenes que tocan su silueta. null = ya no hay nada más hacia allá.
 */
export function pasarCapa(z, encima, hacia) {
  const lado = encima.filter(e => hacia < 0 ? e.z <= z : e.z > z).sort((a, b) => (a.z - b.z) * hacia); if (!lado.length) return null;
  const zs = lado.filter(e => e.id === lado[0].id).map(e => e.z); // una planta son varias imágenes: se cruza entera
  return hacia < 0 ? Math.max(2, Math.min(...zs) - 1) : Math.max(...zs) + 1;
}

/** Vista frontal. candados: en el diseñador, lo bloqueado lleva un candado chico en su base (no sale en la imagen guardada). */
export function vistaFrontal({ acuario, diseno, catalogo, colores, seleccion, candados = false, fauna = [] }) {
  const { largo = 100, alto = 45 } = acuario || {};
  const objetos = objetosDe(diseno, catalogo, alto, largo);
  const sustrato = diseno?.sustrato;
  const brillo = Math.max(...colores) / 100;
  const ctx = { largo, alto, catalogo, sustrato, objetos, profundidad: diseno?.profundidad !== false };
  const capas = objetos.map(o => dibujarObjeto(o, ctx)).join('') + (candados ? objetos.filter(o => o.bloqueado).map(o => {
    const ap = apoyo(o, ctx);
    return `<div class="candado" data-candado="${o.id}" style="left:${ap.x}%;bottom:${100 - ap.y + 0.5}%" title="Bloqueado: toca para desbloquear">${CANDADO}</div>`;
  }).join('') : '');
  const matriz = matrizLuz(colores), idLuz = `${LUZ_ID}-${++luzN}`;
  const borde = bordeSustrato(sustrato, alto);
  const tope = Math.min(...borde.map(p => p[1]));
  const tipo = tipoSustrato(acuario);
  const arena = `clip-path:polygon(${borde.map(([x, y]) => `${x}% ${y}%`).join(',')},100% 100%,0% 100%);z-index:1;` +
    `background:${fondoArena(tipo, tope, alto)}`;
  return `<div class="tanque" style="--prop:${(alto / largo * 1.09).toFixed(3)}">
    ${lampara(colores)}
    <div class="aire" style="aspect-ratio:${largo}/${(alto * 0.09).toFixed(1)}"></div>
    <svg class="filtro-luz" width="0" height="0" aria-hidden="true"><filter id="${idLuz}" color-interpolation-filters="sRGB">
      <feColorMatrix type="matrix" values="${matriz.join(' ')}"/></filter></svg>
    <div class="vista-frontal" style="aspect-ratio:${largo}/${alto};filter:url(#${idLuz})" data-luz="${matriz.join(' ')}"
      role="img" aria-label="Vista frontal del acuario">
    <div class="agua"></div>
    <div class="sustrato" style="${arena}" data-tipo="${tipo}" data-alto="${alto}" data-borde="${borde.map(p => p.join(' ')).join(',')}"></div>
    <style>.vista-frontal{${OLAS.map((u, k) => `--ola${k}:url("${u}")`).join(';')}}</style>
    ${capas}${dibujarFauna(fauna, { ...ctx, lugares: diseno?.fauna })}
    ${resaltar(seleccion)}
    ${capasLuz(brillo, idLuz)}
    <div class="barra-luz" style="opacity:${(brillo * 0.9).toFixed(2)}"></div>
    ${objetos.length ? '' : '<div class="vacio">Toca "Editar diseño" para acomodar tus plantas</div>'}
  </div></div>`;
}

/** Plantas unidas a una roca o tronco: se mueven, giran y crecen con él. */
export const montados = (objetos, base) => objetos.filter(o => o.sobre?.id === base.id).map(o => o.id);

// ---------- Plantillas de estilo: un punto de partida que luego se mueve libremente ----------
export const PLANTILLAS = [
  { id: 'iwagumi', nombre: 'Iwagumi', nota: 'Rocas protagonistas, alfombra y pocas plantas' },
  { id: 'nature', nombre: 'Nature', nota: 'Tronco en diagonal, rocas, epífitas y masas de tallo' },
  { id: 'holandes', nombre: 'Holandés', nota: 'Grupos de tallos con contraste de color, sin piedras' },
  { id: 'jungla', nombre: 'Jungla', nota: 'Troncos, epífitas y vegetación densa' },
  { id: 'natural', nombre: 'Natural con tronco', nota: 'Tronco oscuro en diagonal con helechos, rocas negras planas con musgo, tallos naranjas y rojos atrás, arbustos rojos y alfombra' },
];

/**
 * Arma un diseño con el estilo elegido usando las plantas del acuario (por zona). Las epífitas quedan unidas a su roca o tronco.
 * "Natural con tronco" necesita ciertos papeles (tallos rojos, verdes, arbustos rojos, helechos, alfombra): si tus plantas no
 * cubren alguno, usa una del catálogo (catalogo) para ese papel.
 */
export function plantilla(estilo, plantas, { largo = 100, alto = 45 } = {}, catalogo = []) {
  const r = azar(estilo);
  const zona = z => plantas.filter(p => p.zona === z);
  const tallos = zona('fondo'), medios = zona('medio'), alfombras = plantas.filter(esAlfombra), epifitas = zona('epifita');
  // Tallos ordenados por color: alterna rojos y verdes para que haya contraste entre grupos vecinos.
  const contraste = [...tallos.filter(p => p.rojo), ...tallos.filter(p => !p.rojo)];
  const alternados = contraste.length ? contraste.map((_, i) => contraste[i % 2 ? contraste.length - 1 - (i >> 1) : i >> 1]) : [];
  const obj = (o) => ({ id: nuevoId(), escala: 1, espejo: r() < 0.4, ...o });
  const out = [];
  const fila = (lista, desde, hasta, b, n, extra = {}) => {
    if (!lista.length) return;
    for (let k = 0; k < n; k++) {
      const x = desde + (hasta - desde) * (n === 1 ? 0.5 : k / (n - 1)) + (r() - 0.5) * 4;
      out.push(obj({ planta: lista[k % lista.length].id, x, b: b + (r() - 0.5) * 2, ...extra }));
    }
  };
  const roca = (id, x, b, escala, v = 0, rot = 0) => out.push(obj({ paisaje: id, x, b, escala, v, rot }));
  const n = Math.max(3, Math.round(largo / 20));
  const unida = (base, p, x, extra = {}) => p && out.push(obj({ planta: p.id, x: base.x, b: base.b, escala: 1, espejo: false, sobre: { id: base.id, x, y: 100, z: 0 }, ...extra }));
  // Alfombra continua: dos filas al frente, alrededor de cada roca (detrás y delante) y subiendo hacia el medio.
  const cubrir = tapiz => {
    fila(tapiz, 4, 96, 92.5, n + 1);
    fila(tapiz, 8, 92, 90, n, { escala: 0.9 });
    if (tapiz[0]) for (const o of out.filter(z => z.paisaje?.startsWith('roca'))) {
      const anchoR = 20 * PAISAJE.find(z => z.id === o.paisaje).ancho * o.escala / largo * 100;
      for (const k of anchoR > 20 ? [-0.25, 0.25] : [0]) out.push(obj({ planta: tapiz[0].id, x: o.x + anchoR * k, b: o.b - 2, escala: 0.85 }));
      out.push(obj({ planta: tapiz[0].id, x: o.x + anchoR * 0.3, b: o.b + 1.2, escala: 0.65 }));
    }
    fila(tapiz, 12, 88, 87.5, Math.max(2, n - 1), { escala: 0.85 });
  };
  // Tallos de atrás en grupos (no planta por planta): cada especie ocupa un tramo, vecinos de distinto color, y las
  // alturas forman un monte con la cima en "cumbre" (% del largo) en lugar de una pared pareja.
  const fondoEnGrupos = (lista, cumbre, desde = 3, hasta = 97) => {
    if (!lista.length) return;
    const g = Math.min(6, lista.length + 1), paso = (hasta - desde) / g;
    for (let i = 0; i < g; i++) {
      const p = lista[i % lista.length], centro = desde + paso * (i + 0.5);
      const monte = 0.8 + 0.45 * Math.exp(-(((centro - cumbre) / 26) ** 2));
      for (const d of [-0.22, 0.22]) out.push(obj({ planta: p.id, x: centro + d * paso + (r() - 0.5) * 3, b: 79.5 + r() * 2,
        escala: +(monte * (0.92 + r() * 0.16)).toFixed(2), copias: 3 }));
    }
  };
  // Matas sueltas en puntos [x, b, escala] dispares: la misma especie va de a dos juntas (una grande y una chica).
  const matas = (lista, puntos) => lista.length && puntos.forEach(([x, b, escala], i) =>
    out.push(obj({ planta: lista[(i >> 1) % lista.length].id, x: x + (r() - 0.5) * 2, b, escala, copias: 1 + (i % 2 ? 0 : 1) })));
  // Epífitas repartidas sobre sus piezas (cada una en otro punto, no apiladas) y musgo en la base de cada pieza.
  const montar = (piezas, lista) => {
    const hojas = lista.filter(p => !esMusgo(p)), musgo = lista.filter(esMusgo), cuenta = new Map();
    hojas.forEach((p, i) => {
      const base = piezas[i % piezas.length], m = cuenta.get(base) || 0; cuenta.set(base, m + 1);
      unida(base, p, [-6, 22, -26, 8][m % 4], { copias: m ? 1 : 2, escala: 0.9 });
    });
    // Musgo en cojín sobre las rocas; sin rocas, uno solo al centro del tronco (en la punta de las ramas se ve como columna).
    const unicas = [...new Set(piezas)], rocas = unicas.filter(z => z.paisaje.startsWith('roca'));
    if (musgo.length) (rocas.length ? rocas : unicas).forEach((base, j) => unida(base, musgo[j % musgo.length], rocas.length ? -30 : 0, { copias: rocas.length ? 2 : 1 }));
  };
  // Sin plantas de tapiz, las de primer plano en matas (Staurogyne, pelo de ángel) cubren el frente; si hay tapiz, acentúan.
  const tapices = alfombras.filter(esTapiz), bajas = plantas.filter(p => p.zona === 'primer' && !esTapiz(p));
  const frente = (puntos) => { if (tapices.length) { cubrir(tapices); matas(bajas, puntos.map(([x, b, e]) => [x, b + 1.8, e * 2.4])); } // más al frente y más grandes: si no, el tapiz las tapa
    else matas(bajas, [...puntos, [6, 92.5, 0.8], [14, 92, 0.65], [36, 92.5, 0.75], [48, 92.5, 0.8], [55, 92, 0.6], [66, 92.5, 0.7], [90, 92.5, 0.8], [96, 92, 0.6]]
      .map(([x, b, e]) => [x, b, e * 1.6])); };
  if (estilo === 'iwagumi') {
    // Piedra principal fuera del centro (regla de tercios) y dos acompañantes más chicas, todas inclinadas igual.
    roca('roca-seiryu', 38, 86, 1.7, 0, -4);
    roca('roca-seiryu', 62, 88, 1.15, 1, -4);
    roca('roca-seiryu', 20, 90, 0.75, 2, -4);
    // Tallos verdes solo como fondo suave a los lados, más bajos que la piedra principal.
    const verdes = tallos.filter(p => !p.rojo).concat(tallos.filter(p => p.rojo));
    if (verdes.length) [[5, 80, 0.95], [13, 81, 0.75], [86, 80.5, 0.85], [95, 80, 1]].forEach(([x, b, escala], i) =>
      out.push(obj({ planta: verdes[(i >> 1) % verdes.length].id, x: x + (r() - 0.5) * 2, b, escala, copias: 3 })));
    frente([[27, 89, 0.75], [31, 90, 0.55], [52, 89.5, 0.7], [56, 90.5, 0.5], [73, 90.5, 0.7], [77, 91.5, 0.5]]);
  } else if (estilo === 'nature') {
    const tronco = obj({ paisaje: 'tronco-dragon', x: 46, b: 85, escala: 1.25, rot: -8 }); out.push(tronco);
    const izq = obj({ paisaje: 'roca-negra', x: 22, b: 89, escala: 1.1, v: 0 }); out.push(izq);
    const der = obj({ paisaje: 'roca-negra', x: 74, b: 90, escala: 0.9, v: 1 }); out.push(der);
    fondoEnGrupos(alternados, 30);
    matas(medios, [[10, 87, 1], [15, 88.5, 0.75], [58, 87.5, 1.05], [63, 89, 0.8], [87, 87, 0.95], [92, 88.5, 0.7]]);
    montar([tronco, izq, tronco, der], epifitas);
    frente([[33, 90.5, 0.7], [37, 91.5, 0.5], [82, 91, 0.7]]);
  } else if (estilo === 'holandes') {
    // Calles de tallos escalonadas: altas atrás, medianas delante, sin piedras ni troncos.
    fila(alternados, 6, 94, 80, n + 1, { escala: 1.1 });
    fila(alternados.slice().reverse(), 14, 86, 84, n - 1, { escala: 0.75 });
    fila(medios, 10, 90, 88, n);
    fila(alfombras, 4, 96, 93, n + 1);
  } else if (estilo === 'natural') {
    // Guía: un paisaje natural de referencia. Tronco oscuro en diagonal que sube hacia la derecha (base ~45 %, punta ~70 %)
    // con helechos y musgo en su base; rocas negras planas grandes a los lados (Anubias y Bucephalandra con musgo) y una
    // chica al centro; atrás Rotala naranja, Ludwigia roja, Rotala Blood Red viva y verde entre ellos; matas grandes de
    // Alternanthera al medio; Rotala verde oscura al medio derecho; alfombra al frente.
    const papel = (mias, ids) => mias.length ? mias : ids.map(id => catalogo.find(p => p.id === id)).filter(Boolean);
    const rojos = papel(tallos.filter(p => p.rojo), ['rotala-hra', 'ludwigia-super-red', 'rotala-blood-red']);
    const verdes = papel(tallos.filter(p => !p.rojo && p.tallo), ['rotala-green']);
    const arbustos = papel(medios.filter(p => p.rojo), ['alternanthera']);
    const helechos = papel(epifitas.filter(p => p.id.startsWith('helecho')), ['helecho-java', 'helecho-narrow']);
    const musgos = papel(epifitas.filter(esMusgo), ['musgo-java']);
    const chicas = epifitas.filter(p => !p.id.startsWith('helecho') && !esMusgo(p));
    const anubias = papel(chicas.filter(p => p.id.startsWith('anubia')).concat(chicas.filter(p => !p.id.startsWith('anubia'))), ['anubia-oscura']);
    const bucefalandras = papel(chicas.filter(p => p.id.startsWith('bucephalandra')).concat(chicas.filter(p => !p.id.startsWith('bucephalandra'))), ['bucephalandra-cafe']);
    const tapiz = papel(alfombras.filter(esTapiz), ['hc-cuba']);
    const tronco = obj({ paisaje: 'tronco-oscuro', x: 63, b: 84, escala: 1.4, espejo: false, rot: -15, v: 0 }); out.push(tronco);
    const izq = obj({ paisaje: 'roca-negra', x: 15, b: 90.5, escala: 1.55, espejo: false, v: 3 }); out.push(izq);    // forma 4
    const der = obj({ paisaje: 'roca-negra', x: 73, b: 90, escala: 1.3, espejo: false, v: 4 }); out.push(der);      // forma 5
    roca('roca-negra', 34, 92, 0.5, 1);
    // Atrás: [x, papel] 0 = naranja, 1 = rojo de la izquierda, 2 = rojo de la derecha (más vivo), -1 = verde entre ellos.
    const atras = [[5, 0], [14, 0], [24, 0], [33, 1], [42, 1], [51, -1], [60, -1], [69, -1], [80, 2], [91, 2], [98, 2]]; // verde detrás del tronco
    for (const [x, k] of atras) {
      const p = k < 0 ? verdes[0] : rojos[k % rojos.length];
      if (p) out.push(obj({ planta: p.id, x: x + (r() - 0.5) * 3, b: 80 + r() * 1.5, escala: 1.15, copias: 4, ...(k === 2 ? { color: { sat: 145 } } : {}) }));
    }
    // Rotala verde al medio derecho, más oscura.
    if (verdes[0]) [[84, 86, 0.95], [95, 86.5, 0.85]].forEach(([x, b, escala]) => out.push(obj({ planta: verdes[0].id, x, b, escala, color: { brillo: 85 } })));
    // Tres matas de Alternanthera separadas (cada una se distingue), no una fila de bolitas.
    if (arbustos[0]) [[33, 88.5, 1.05], [48, 89, 1.1], [62, 90.8, 1]].forEach(([x, b, escala]) => out.push(obj({ planta: arbustos[0].id, x, b, escala, copias: 1 })));
    // Sobre el tronco: Helecho Narrow en la parte gruesa (no en la punta de la rama partida), el otro helecho hacia la base
    // y musgo en la base.
    const narrow = helechos.find(p => p.id === 'helecho-narrow') || helechos[0], otro = helechos.find(p => p !== narrow) || narrow;
    unida(tronco, narrow, -2, { copias: 2, escala: 0.9 });
    unida(tronco, otro, -24, { copias: 1, escala: 1.1 });
    unida(tronco, musgos[0], -38, { copias: 2 });
    // Musgo grueso sobre las rocas: cojines más grandes.
    unida(izq, musgos[0], -18, { copias: 2, escala: 1.15 }); unida(izq, anubias[0], 14, { copias: 2 });
    unida(der, musgos[0], 0, { copias: 1, escala: 1.1 }); unida(der, bucefalandras[0], 26, { copias: 1 });
    cubrir(tapiz);
  } else { // jungla
    const t1 = obj({ paisaje: 'tronco-spider', x: 28, b: 86, escala: 1.2, rot: 6 }); out.push(t1);
    const t2 = obj({ paisaje: 'tronco-manzanita', x: 72, b: 87, escala: 1.1, rot: -6 }); out.push(t2);
    fondoEnGrupos(alternados, 66, 2, 98);
    // Matas tupidas que se pegan a los troncos y dejan un claro al centro, no una cerca pareja.
    matas(medios, [[9, 87.5, 1.1], [15, 89, 0.8], [39, 88, 1], [44, 89.5, 0.7], [58, 88.5, 1.1], [63, 90, 0.75], [88, 87.5, 1.05], [94, 89, 0.8]]);
    montar([t1, t2], epifitas);
    frente([[22, 91, 0.75], [26, 92, 0.55], [78, 91, 0.75], [83, 92, 0.55]]);
  }
  // Armado en unidades de la versión 2 (las mismas posiciones de siempre); lo unido toma la profundidad de su pieza.
  const v3 = aV3(out, { largo, alto });
  return v3.map(o => o.sobre ? { ...o, b: v3.find(z => z.id === o.sobre.id)?.b ?? o.b } : o);
}

// ---------- Etapa 3: vista desde arriba y lista de compras ----------
/** Profundidad en cm desde el vidrio de atrás (0) hasta el de adelante (ancho). */
export const profundidadCm = (b, ancho) => ancho * profundidad(b);

/** Color del mapa de alturas: más claro = más alto. */
const tonoAltura = (h, min, max) => {
  const t = max > min ? (h - min) / (max - min) : 0.5, c = (a, b) => Math.round(a + (b - a) * t);
  return `rgb(${c(48, 222)},${c(44, 206)},${c(40, 176)})`;
};

/** Vista de arriba: ancho (radio, en cm) desde el que una mancha lleva su número. */
const MANCHA_CON_NUMERO = 6.5;

/**
 * Vista desde arriba (SVG en cm): el fondo arriba, el frente abajo. Tocar una mancha elige el objeto.
 * Con malla = { elegidos }: se edita la forma del sustrato (mapa de alturas con sus puntos; los objetos quedan tenues).
 */
export function vistaSuperior({ acuario, objetos, catalogo, seleccion = [], sustrato, malla }) {
  const { largo = 100, ancho = 40, alto = 45 } = acuario || {};
  const numeros = numerar(objetos), elegidos = new Set([].concat(seleccion));
  const ctx = { largo, alto, sustrato, objetos };
  const prof = o => bEfectiva(o, objetos); // lo unido a una roca o tronco va a la profundidad de su soporte
  const orden = [...objetos].sort((a, b) => !!a.planta - !!b.planta || prof(a) - prof(b)); // primero rocas y troncos, luego plantas
  // Lo elegido (uno solo) lleva su nombre encima, para saber qué es sin abrir nada.
  let nombre = '';
  const rotular = (o, x, y, texto) => {
    if (elegidos.size !== 1 || !elegidos.has(o.id)) return;
    nombre = `<text class="rotulo" x="${limitar(x, 12, largo - 12)}" y="${Math.max(2.5, y)}" font-size="3.4" text-anchor="middle" fill="#fff" stroke="#0E1114" stroke-width=".9" paint-order="stroke" style="pointer-events:none">${escapar(texto)}</text>`;
  };
  const formas = orden.map(o => {
    const x = (o.sobre ? apoyo(o, ctx).x : o.x) / 100 * largo, y = profundidadCm(prof(o), ancho), e = o.escala || 1;
    // Elegido: borde dorado; bloqueado: borde punteado.
    const borde = elegidos.has(o.id) ? ' stroke="#F2B544" stroke-width="1.2"'
      : o.bloqueado ? ' stroke="#F1E3C0" stroke-width=".6" stroke-dasharray="1.4 1"' : ' stroke="rgba(0,0,0,.35)" stroke-width=".4"';
    if (o.paisaje) {
      const pa = PAISAJE.find(z => z.id === o.paisaje); if (!pa) return '';
      const L = pa.ancho * 20 * e;
      rotular(o, x, y - L / 3.6 - 1.5, pa.nombre);
      if (pa.id.startsWith('tronco')) // un tronco desde arriba: una barra larga, girada como en el frente
        return `<rect data-o="${o.id}" x="${x - L / 2}" y="${y - 2.5}" width="${L}" height="5" rx="2.5" fill="#6B4A32" transform="rotate(${o.rot || 0} ${x} ${y})"${borde}><title>${escapar(pa.nombre)}</title></rect>`;
      return `<ellipse data-o="${o.id}" cx="${x}" cy="${y}" rx="${L / 2.4}" ry="${L / 3.6}" fill="${pa.id === 'roca-dragon' ? '#9A7B52' : pa.id === 'roca-negra' ? '#3B3E42' : '#7C858C'}"${borde}><title>${escapar(pa.nombre)}</title></ellipse>`;
    }
    const p = catalogo.find(z => z.id === o.planta); if (!p) return '';
    const rx = 10 * e * (esAlfombra(p) ? 1 : 0.8) * (o.sobre ? 0.6 : 1), ry = (esAlfombra(p) ? 5 : 4.5) * e * (o.sobre ? 0.6 : 1);
    const color = p.rojo ? '#B5483A' : esAlfombra(p) ? '#7CC46A' : '#4E9B4F';
    rotular(o, x, y - ry - 1.2, p.nombre);
    // El número solo en las manchas grandes; en las chicas, un punto (con muchas plantas los números se enciman).
    const marca = rx >= MANCHA_CON_NUMERO
      ? `<text x="${x}" y="${y + 1.4}" font-size="4" text-anchor="middle" fill="#fff" style="pointer-events:none">${numeros[p.id]}</text>`
      : `<circle cx="${x}" cy="${y}" r=".8" fill="#fff" style="pointer-events:none"/>`;
    return `<g data-o="${o.id}"><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}" fill-opacity=".85"${borde}/>${marca}<title>${escapar(p.nombre)}</title></g>`;
  }).join('') + nombre;
  let mapa = '', puntos = '';
  if (malla) {
    const m = sustrato?.malla || mallaDesde(sustrato, alto), min = Math.min(...m.cm), max = Math.max(...m.cm);
    const N = 24, F = 12, w = largo / N, h = ancho / F; // celdas finas: se ve la forma suave
    for (let f = 0; f < F; f++) for (let c = 0; c < N; c++)
      mapa += `<rect x="${(c * w).toFixed(2)}" y="${(f * h).toFixed(2)}" width="${(w + 0.05).toFixed(2)}" height="${(h + 0.05).toFixed(2)}" fill="${tonoAltura(alturaSustrato({ malla: m }, (c + 0.5) / N * 100, (f + 0.5) / F), min, max)}"/>`;
    const sel = new Set(malla.elegidos || []);
    puntos = m.cm.map((cm, i) => {
      const px = (i % m.cols) / (m.cols - 1) * largo, py = Math.floor(i / m.cols) / (m.filas - 1) * ancho, si = sel.has(i);
      return `<circle data-m="${i}" cx="${px}" cy="${py}" r="${si ? 1.6 : 1.1}" fill="${si ? '#F2B544' : 'rgba(255,255,255,.75)'}" stroke="rgba(0,0,0,.5)" stroke-width=".3"/>` +
        (si ? `<text x="${px}" y="${py - 2.2}" font-size="2.8" text-anchor="middle" fill="#fff" style="pointer-events:none">${Math.round(cm)}</text>` : '');
    }).join('');
  }
  return `<svg class="vista-superior${malla ? ' editando' : ''}" viewBox="-2 -2 ${largo + 4} ${ancho + 4}" role="img" aria-label="Vista del acuario desde arriba">
    <rect x="0" y="0" width="${largo}" height="${ancho}" rx="2" fill="${SUSTRATOS[tipoSustrato(acuario)].colores[1]}" stroke="#5A6470" stroke-width=".6"/>
    <text x="${largo / 2}" y="-0.4" font-size="2.6" text-anchor="middle" fill="#8B96A0">fondo</text>
    <text x="${largo / 2}" y="${ancho + 1.9}" font-size="2.6" text-anchor="middle" fill="#8B96A0">frente</text>
    ${malla ? `${mapa}<g style="opacity:.22;pointer-events:none">${formas}</g>${puntos}` : formas}</svg>`;
}


/**
 * Lista de compras aproximada. Cada mata ocupa ~20 cm × escala de ancho:
 *  tallos: 1 maceta (~8 tallos) por cada ~10×10 cm (las matas se enciman); arbustos: 1 maceta por mata; alfombras: 1 vasito in vitro por ~12×12 cm;
 *  epífitas: 1 porción por mata; flotantes: 1 porción en total. Rocas y troncos: una pieza de ~alto × escala cm.
 */
const PLURAL = { maceta: 'macetas', 'vasito in vitro': 'vasitos in vitro', 'porción': 'porciones' };
export function listaCompras(objetos, catalogo) {
  const plantas = {}, piezas = {};
  for (const o of objetos) {
    const e = o.escala || 1;
    if (o.paisaje) {
      const pa = PAISAJE.find(z => z.id === o.paisaje); if (!pa) continue;
      (piezas[pa.id] ??= { nombre: pa.nombre, tamanos: [] }).tamanos.push(Math.round(pa.alto * e));
      continue;
    }
    const p = catalogo.find(z => z.id === o.planta); if (!p) continue;
    const ancho = 20 * e, x = (plantas[p.id] ??= { nombre: p.nombre, matas: 0, cm2: 0, zona: p.zona });
    // Más plantas en la mata = más que comprar (3 es lo normal).
    x.matas++; x.cm2 += ancho * (esAlfombra(p) ? 10 : 8) * (o.copias || 3) / 3;
    x.porMata = (x.porMata || 0) + (o.copias || 3) / 3;
  }
  const lineas = Object.values(plantas).map(x => {
    const [cantidad, unidad] =
      x.zona === 'fondo' ? [Math.ceil(x.cm2 / 100), 'maceta'] :
      x.zona === 'primer' ? [Math.ceil(x.cm2 / 150), 'vasito in vitro'] :
      x.zona === 'flotante' ? [1, 'porción'] :
      x.zona === 'epifita' ? [Math.ceil(x.porMata), 'porción'] : [Math.ceil(x.porMata), 'maceta'];
    return { nombre: x.nombre, matas: x.matas, cantidad, unidad: cantidad > 1 ? PLURAL[unidad] : unidad };
  });
  const hardscape = Object.values(piezas).map(x => ({ nombre: x.nombre, cantidad: x.tamanos.length,
    unidad: x.tamanos.length > 1 ? 'piezas' : 'pieza', detalle: `de ~${x.tamanos.sort((a, b) => b - a).join(', ')} cm de alto` }));
  return { plantas: lineas, hardscape };
}
