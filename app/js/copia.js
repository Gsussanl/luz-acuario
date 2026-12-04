// Copia del acuario en un archivo: para no perderlo si se borran los datos del navegador o se cambia de teléfono.
import { cmdColor, cmdHorario } from './protocolo.js';

export const armarCopia = (acuario, luz) => JSON.stringify({ app: 'luz-acuario', formato: 1, fecha: new Date().toISOString(), acuario, luz });

// El archivo puede venir de otra persona y sus textos acaban dentro del HTML de la app: sin estos signos no pueden volverse código.
const SIGNOS = { '<': '‹', '>': '›', '"': '”', "'": '’' };
const limpio = s => s.replace(/[<>"']/g, c => SIGNOS[c]);
const limpiar = v => typeof v === 'string' ? limpio(v) : Array.isArray(v) ? v.map(limpiar)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [limpio(k), limpiar(x)])) : v;

const FOTO = /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/]+=*$/;
const objeto = v => !!v && typeof v === 'object' && !Array.isArray(v);
const textos = (o, ...claves) => objeto(o) && claves.every(k => typeof o[k] === 'string');
const lista = (v, bien) => v === undefined || (Array.isArray(v) && v.every(bien));

function acuarioValido(d) {
  const a = d?.acuario, di = d?.diseno;
  return textos(a, 'nombre', 'tipo') && ['largo', 'ancho', 'alto'].every(k => a[k] > 0 && a[k] <= 1000 && typeof a[k] === 'number')
    && Array.isArray(d.plantas) && d.plantas.every(p => typeof p === 'string')
    && objeto(d.habitantes) && Object.values(d.habitantes).every(n => Number.isInteger(n) && n >= 0 && n <= 10000)
    && Array.isArray(d.bitacora) && d.bitacora.every(x => textos(x, 'tipo') && Number.isFinite(x.fecha))
    && lista(d.plantasPropias, x => textos(x, 'id', 'nombre', 'como')) && lista(d.habitantesPropios, x => textos(x, 'id', 'nombre'))
    && (di == null || (objeto(di) && lista(di.objetos, o => textos(o, 'id') && Number.isFinite(o.x) && Number.isFinite(o.b))
      && (!di.sustrato?.malla || lista(di.sustrato.malla.cm, Number.isFinite))));
}
function luzValida(l) {
  try {
    cmdColor(l.colores); cmdColor(l.horario.colores); cmdHorario(l.horario);
    return Array.isArray(l.mias) && l.mias.every(m => textos(m, 'id', 'nombre') && cmdColor(m.canales));
  } catch { return false; }
}

/** Texto del archivo -> { acuario, luz }. luz es null si no viene o no sirve (así nunca llega un horario raro a la lámpara). */
export function leerCopia(texto) {
  let c; try { c = JSON.parse(texto); } catch { /* se avisa abajo */ }
  if (c?.app !== 'luz-acuario') throw new Error('Ese archivo no es una copia de esta app.');
  if (c.formato !== 1) throw new Error('Esa copia es de una versión más nueva. Actualiza la app y vuelve a intentarlo.');
  const acuario = limpiar(c.acuario), luz = limpiar(c.luz);
  if (!acuarioValido(acuario)) throw new Error('La copia está incompleta o dañada. No se cambió nada.');
  if (acuario.fotos) acuario.fotos = Object.fromEntries(Object.entries(acuario.fotos).filter(([, f]) => FOTO.test(f?.url) && f.p > 0));
  return { acuario, luz: luzValida(luz) ? luz : null };
}
