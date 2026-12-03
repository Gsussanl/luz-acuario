// Protocolo de la Week Aqua L900 Pro (familia 4, tipo 5746). Ver PROTOCOLO.md.
// Solo funciones puras: arman comandos hex de 8 bytes; no saben nada de Bluetooth.

export const MANUAL = 'FDF1555555555555';
export const TRAS_RELOJ = 'F955555555555555'; // la app oficial lo manda siempre después de poner la hora
export const CANALES = ['Rojo', 'Verde', 'Azul', 'UV'];

const hex2 = n => n.toString(16).toUpperCase().padStart(2, '0');
const dos = n => String(n).padStart(2, '0'); // horas en BCD: 14 -> "14"

/** 4 porcentajes (rojo, verde, azul, uv) -> FBF9. El 100 % de la lámpara es 0xEB (235), no 255. */
export function cmdColor(canales) {
  if (canales.length !== 4 || !canales.every(p => Number.isInteger(p) && p >= 0 && p <= 100)) {
    throw new Error('Los 4 canales van de 0 a 100');
  }
  return cmdCrudo(canales.map(p => Math.round(p * 2.35)));
}
const cmdCrudo = valores => 'FBF9' + valores.map(hex2).join('') + '5555';

/** Hora del celular -> reloj de la lámpara. */
export function cmdReloj(fecha) {
  return 'FF' + dos(fecha.getHours()) + dos(fecha.getMinutes()) + dos(fecha.getSeconds()) + '55555555';
}

/**
 * Horario diario: encender y apagar ("HH:MM") y duración del amanecer/atardecer en minutos (0–150, de 30 en 30).
 * shortcut: no sabemos si la rampa ocurre dentro o fuera de la ventana; la UI asume que empieza al encender. Confirmar observando la lámpara.
 */
export function cmdHorario({ encender, apagar, rampaMin }) {
  const hhmm = s => {
    const m = /^(\d{2}):(\d{2})$/.exec(s);
    if (!m || +m[1] > 24 || +m[2] > 59 || (+m[1] === 24 && +m[2] !== 0)) throw new Error(`Hora no válida: ${s}`);
    return m[1] + m[2];
  };
  const a = hhmm(encender), b = hhmm(apagar);
  if (b <= a) throw new Error('La hora de apagar debe ser después de la de encender');
  if (!Number.isInteger(rampaMin) || rampaMin < 0 || rampaMin > 150 || rampaMin % 30) throw new Error('El amanecer va de 0 a 2.5 h, en pasos de 30 min');
  return 'FEF9' + a + b + '00' + hex2(rampaMin / 30);
}

/** "Guardar en la lámpara": modo manual, color del día y horario. */
export function guardarHorario(horario, colores) {
  return [MANUAL, cmdColor(colores), cmdHorario(horario)];
}

/**
 * Poner la hora de la lámpara. Va SIEMPRE al final y por separado: tras F955 la lámpara parece reiniciarse
 * (se apaga unos segundos y corta el Bluetooth; probado el 18 nov 2026), así que lo que venga después se pierde.
 */
export function ponerHora(ahora = new Date()) {
  return [cmdReloj(ahora), TRAS_RELOJ];
}

/** ¿La hora "HH:MM" cae dentro de la ventana encender–apagar? */
export function dentroDeHorario({ encender, apagar }, hora) {
  return hora >= encender && hora < apagar;
}

/**
 * Encender fuera de horario: ventana 00:00–24:00 (es lo que hace la app oficial al "prender"). El color se repite al final:
 * si la lámpara estaba fuera de su ventana, el primero puede apagarse antes de que llegue la ventana nueva.
 */
export function encenderSiempre(colores) {
  return [MANUAL, cmdColor(colores), cmdHorario({ encender: '00:00', apagar: '24:00', rampaMin: 0 }), cmdColor(colores)];
}

/**
 * Apagado suave: todos los canales bajan juntos y en la misma proporción, así la mezcla conserva su tono hasta el final.
 * Pasos muy finos (la app oficial manda uno cada 17 ms al mover un control; con 8 y 15 pasos se notaban los saltos) y cada vez
 * más chicos, porque a poca luz el ojo nota más cada cambio. En valores de la lámpara (0–235): el redondeo a % daría tinte.
 * Los últimos comandos repiten el 0, por si alguno se pierde (la lámpara no confirma).
 * shortcut: 60 pasos de 100 ms sin probar en la lámpara; si vibra, probar más pasos con menos pausa.
 */
export const PAUSA_APAGADO = 100;
export function pasosApagado(colores, pasos = 60) {
  if (!colores.some(p => p > 0)) return [cmdColor([0, 0, 0, 0])];
  return Array.from({ length: pasos }, (_, i) => cmdCrudo(colores.map(p => Math.round(p * 2.35 * (1 - (i + 1) / pasos) ** 2))));
}

/** Horas de luz completa, descontando la rampa al inicio y al final. */
export function horasCompletas({ encender, apagar, rampaMin }) {
  const min = s => +s.slice(0, 2) * 60 + +s.slice(3);
  return Math.max(0, (min(apagar) - min(encender) - 2 * rampaMin) / 60);
}
