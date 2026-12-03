// Fotos PNG que sube la persona (plantas y habitantes propios): quita el fondo liso si no es transparente, recorta y achica.

/**
 * Vuelve transparente el fondo conectado a los bordes: blanco, color liso o el cuadriculado gris que dibujan algunas IA.
 * Cambia los datos RGBA. Devuelve false si los bordes no son lisos (una foto con paisaje: no se puede separar).
 */
export function quitarFondo(d, w, h, tolerancia = 26) {
  const borde = [];
  for (let x = 0; x < w; x++) borde.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) borde.push(y * w, y * w + w - 1);
  const gris = i => Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 14 && Math.min(d[i], d[i + 1], d[i + 2]) > 185;
  const esquina = [d[0], d[1], d[2]], igual = p => [0, 1, 2].every(k => Math.abs(d[p * 4 + k] - esquina[k]) < tolerancia);
  const liso = tolerancia < 26 && borde.every(igual); // en habitantes: con fondo parejo solo se quita ese color, para no comerse las aletas claras
  const fondo = p => igual(p) || (!liso && gris(p * 4));
  const pila = borde.filter(fondo);
  if (pila.length < borde.length * 0.7) return false;
  const visto = new Uint8Array(w * h);
  while (pila.length) {
    const p = pila.pop();
    if (visto[p] || !fondo(p)) continue;
    visto[p] = 1; d[p * 4 + 3] = 0;
    const x = p % w;
    if (x) pila.push(p - 1);
    if (x < w - 1) pila.push(p + 1);
    if (p >= w) pila.push(p - w);
    if (p < w * (h - 1)) pila.push(p + w);
  }
  // El borde viene mezclado con el fondo: se le quita esa parte, o queda un filo blanco.
  for (let p = 0; p < w * h; p++) {
    const x = p % w;
    if (visto[p] || !((x && visto[p - 1]) || (x < w - 1 && visto[p + 1]) || visto[p - w] || visto[p + w])) continue;
    const i = p * 4, a = Math.min(1, Math.max(...esquina.map((f, k) => Math.abs(d[i + k] - f))) / 130);
    esquina.forEach((f, k) => { d[i + k] = (d[i + k] - f * (1 - a)) / (a || 1); }); // Uint8Clamped: se limita solo a 0–255
    d[i + 3] = a * 255;
  }
  return true;
}

/**
 * Aletas translúcidas: en una foto sobre blanco salen blancas y sólidas, y en el acuario parecen papel. Vuelve velo lo claro y sin
 * color que toca el contorno (los radios quedan más marcados) y deja el cuerpo igual. Un animal casi todo blanco no se toca.
 */
export function suavizarAletas(d, w, h) {
  const n = w * h, R = Math.max(1, Math.round(Math.max(w, h) / 160));
  // Claridad (canal más bajo) promediada alrededor, sin contar lo transparente: así un radio oscuro no corta la aleta ni un brillo abre el cuerpo.
  const ancho = w + 1, suma = new Float64Array(ancho * (h + 1)), peso = new Float64Array(ancho * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, s = 0, q = 0; x < w; x++) {
    const i = (y * w + x) * 4, a = d[i + 3] / 255, j = (y + 1) * ancho + x + 1;
    s += Math.min(d[i], d[i + 1], d[i + 2]) * a; q += a;
    suma[j] = suma[j - ancho] + s; peso[j] = peso[j - ancho] + q;
  }
  const aleta = new Float32Array(n); let visibles = 0;
  for (let p = 0; p < n; p++) {
    if (d[p * 4 + 3] < 8) continue;
    visibles++;
    const x = p % w, y = (p - x) / w, x0 = Math.max(0, x - R), y0 = Math.max(0, y - R), x1 = Math.min(w, x + R + 1), y1 = Math.min(h, y + R + 1);
    const caja = t => t[y1 * ancho + x1] - t[y0 * ancho + x1] - t[y1 * ancho + x0] + t[y0 * ancho + x0];
    const t = Math.min(1, Math.max(0, (caja(suma) / caja(peso) - 180) / 35));
    aleta[p] = t * t * (3 - 2 * t);
  }
  const visto = new Uint8Array(n), pila = [], claros = [];
  const vecinos = p => [p % w ? p - 1 : -1, p % w < w - 1 ? p + 1 : -1, p - w, p + w < n ? p + w : -1];
  for (let p = 0; p < n; p++) if (aleta[p] && vecinos(p).some(v => v < 0 || d[v * 4 + 3] < 8)) pila.push(p);
  while (pila.length) {
    const p = pila.pop();
    if (visto[p]) continue;
    visto[p] = 1; claros.push(p);
    for (const v of vecinos(p)) if (v >= 0 && !visto[v] && aleta[v]) pila.push(v);
  }
  if (claros.length > visibles * 0.6) return;
  // Donde la aleta se une al cuerpo el promedio se oscurece y quedaría un filo blanco: ahí se mira cada punto por separado.
  let orilla = claros.filter(p => aleta[p] > 0.6);
  for (let paso = 0; paso < R * 1.5; paso++) {
    const sigue = [];
    for (const p of orilla) for (const v of vecinos(p)) if (v >= 0 && visto[v] < 2 && d[v * 4 + 3] >= 8) {
      const t = Math.min(1, Math.max(0, (Math.min(d[v * 4], d[v * 4 + 1], d[v * 4 + 2]) - 172) / 40));
      if (!t) continue;
      if (!visto[v]) claros.push(v);
      visto[v] = 2; aleta[v] = Math.max(aleta[v], t); sigue.push(v);
    }
    orilla = sigue;
  }
  for (const p of claros) {
    const i = p * 4, velo = Math.min(1, 0.14 + (255 - Math.min(d[i], d[i + 1], d[i + 2])) / 255 * 1.7);
    d[i + 3] *= 1 - aleta[p] * (1 - velo);
  }
}

/** Caja de lo que se ve (alfa > 16): [x, y, ancho, alto], o null si no hay nada. */
export function cajaVisible(d, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let p = 0; p < w * h; p++) if (d[p * 4 + 3] > 16) {
    const x = p % w, y = (p - x) / w;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

/** Archivo PNG → { url, p } (imagen chica lista para guardar y su proporción alto/ancho). Los errores traen el texto para mostrar. */
export async function leerPNG(archivo, max, tipo) { // tipo: el del habitante; sin él, es una planta
  const firma = new Uint8Array(await archivo.slice(0, 4).arrayBuffer());
  if (firma.join() !== '137,80,78,71') throw new Error('Tiene que ser un archivo PNG. Las fotos JPG o WebP no sirven aquí.');
  const img = new Image(), dir = URL.createObjectURL(archivo);
  try {
    img.src = dir;
    try { await img.decode(); } catch { throw new Error('No pude abrir ese PNG. Prueba con otro.'); }
    const lienzo = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
    const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight)); // primero a un tamaño manejable, para recortar con detalle
    const c = lienzo(img.naturalWidth * k, img.naturalHeight * k), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, c.width, c.height);
    const px = g.getImageData(0, 0, c.width, c.height);
    let transparente = false;
    for (let i = 3; i < px.data.length && !transparente; i += 4) transparente = px.data[i] < 128;
    if (!transparente && !quitarFondo(px.data, c.width, c.height, tipo ? 8 : undefined)) throw new Error('Ese PNG no tiene fondo transparente ni liso, así que se vería un recuadro. Usa uno con fondo transparente o blanco.');
    if (tipo?.startsWith('pez')) suavizarAletas(px.data, c.width, c.height);
    g.putImageData(px, 0, 0);
    const caja = cajaVisible(px.data, c.width, c.height);
    if (!caja || caja[2] < 8 || caja[3] < 8) throw new Error('Ese PNG se ve vacío. Prueba con otro.');
    const s = Math.min(1, max / Math.max(caja[2], caja[3])), f = lienzo(caja[2] * s, caja[3] * s), gf = f.getContext('2d');
    gf.imageSmoothingQuality = 'high'; gf.drawImage(c, ...caja, 0, 0, f.width, f.height);
    return { url: f.toDataURL('image/webp', 0.88), p: +(caja[3] / caja[2]).toFixed(3) }; // webp: conserva la transparencia y pesa mucho menos
  } finally { URL.revokeObjectURL(dir); }
}
