// Módulo del acuario: registro, recomendación y bitácora. No sabe nada de Bluetooth;
// solo le pasa al módulo de luz "usa esta mezcla" o "usa estas horas" cuando el usuario lo pide.
import { recomendar, horasDeArranque, avisosDeGrupo } from '../../datos/recomendar.js';
import { MAX_POR_ESPECIE, nado, pasarCapa, colorMancha, PAISAJE, seccionesPara, autocompletar, celdasAObjetos, nuevoId, posicionInicial, numerar, avisosDiseno, vistaFrontal, plantilla, PLANTILLAS, vistaSuperior, listaCompras, esAlfombra, PERFILES, archivoPaisaje, SUSTRATOS, tipoSustrato, sustratoAComprar, granos, TEXTURA_CM, aplicarMatriz, OLAS,
  aV3, mallaDesde, suavizar, consejosComposicion, gruposAgregar, resumenCompras, historial, sustituir, profundidadDesdeToque, ladoTarjeta, pasoTecla, apoyo, sobreDesdePunto, dibujarObjeto, ponerSilueta, siluetaDesdeAlfa, esMusgo, soporteDe, bDe, profundidad, planoDe, MALLA, ALTO_MIN, ALTO_AVISO, altoMax, sustratoMasAlto } from './diseno.js';

const CLAVE = 'acuario';
const TIPOS = { co2: 'Plantado con CO₂', 'sin-co2': 'Plantado sin CO₂', peces: 'Solo peces' };
const BITACORA = [
  { id: 'agua', nombre: 'Cambio de agua', cada: 7 },
  { id: 'abono', nombre: 'Abono' },
  { id: 'poda', nombre: 'Poda', cada: 14 },
  { id: 'filtro', nombre: 'Filtro', cada: 30 },
  { id: 'parametros', nombre: 'Parámetros' },
  { id: 'nota', nombre: 'Nota' },
];
const DIA = 86400000;
const hoyISO = () => new Date().toLocaleDateString('en-CA'); // AAAA-MM-DD en hora local
const escapar = s => String(s).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);

import { leerPNG } from './foto.js';

export async function iniciarAcuario({ $, avisar, alUsarMezcla, alUsarHoras, alConectar, mostrarPestana, obtenerColores }) {
  const [P, H] = await Promise.all([
    fetch('../datos/plantas.json').then(r => r.json()),
    fetch('../datos/habitantes.json').then(r => r.json()),
  ]);
  const plantas = P.plantas, habitantes = H.habitantes;
  let datos = cargar();

  /** Catálogo más los que agregó la persona (se guardan con su acuario). */
  const especies = d => [...(d.habitantesPropios || []), ...habitantes];

  /** Plantas que agregó la persona ({ id, nombre, como }): entran al catálogo con los datos y el dibujo de la planta a la que se parecen. */
  const direcciones = new Map(); // foto guardada (texto) -> dirección corta: la misma imagen se repite muchas veces en el dibujo
  const direccion = url => {
    if (!direcciones.has(url)) direcciones.set(url, URL.createObjectURL(new Blob([Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0))], { type: url.slice(5, url.indexOf(';')) })));
    return direcciones.get(url);
  };
  /** Foto de un habitante: la que subió la persona o la de la app (app/img/fauna/<id>.png, si existe). */
  const faunaApp = new Map();
  const fotoDe = (d, id) => d.fotos?.[id] ? { src: direccion(d.fotos[id].url), p: d.fotos[id].p } : faunaApp.get(id);
  function ponerPropias(d) {
    const propias = (d.plantasPropias || []).map(x => {
      const base = plantas.find(p => p.id === x.como);
      return base && { ...base, id: x.id, nombre: x.nombre, cientifico: '', nota: '', img: base.id, propia: true, ...(d.fotos?.[x.id] && { src: direccion(d.fotos[x.id].url), proporcion: d.fotos[x.id].p }) };
    }).filter(Boolean);
    plantas.splice(0, plantas.length, ...propias, ...plantas.filter(p => !p.propia));
  }
  ponerPropias(datos);

  function cargar() {
    try { return { acuario: null, plantas: [], habitantes: {}, bitacora: [], ...JSON.parse(localStorage.getItem(CLAVE) || '{}') }; }
    catch { return { acuario: null, plantas: [], habitantes: {}, bitacora: [] }; }
  }
  function guardar() {
    let ok = true;
    try { localStorage.setItem(CLAVE, JSON.stringify(datos)); } catch { ok = false; avisar('No pude guardar: el navegador se quedó sin espacio. Si subiste muchas fotos, quita alguna; si cierras la app se pierde este cambio.', true); }
    if (!$('disenador').hidden) anotarCambio(); // deshacer: copia del diseño antes de cada cambio que se guarda
    return ok;
  }
  const hist = historial(30);

  // ---------- Primer uso / editar ----------
  let borrador = null;
  let solo = ''; // desde Acuario se abre solo una parte del paso 2: 'plantas' o 'habitantes'
  function abrirRegistro(paso = 1, parte = '') {
    solo = parte;
    document.querySelector('#registro .progreso').hidden = $('p2-titulo').hidden = $('p2-nota').hidden = !!solo;
    $('p2-plantas').hidden = solo === 'habitantes'; $('p2-habitantes').hidden = solo === 'plantas';
    $('volver-paso1').textContent = solo ? 'Cancelar' : 'Atrás'; $('ir-paso3').textContent = solo ? 'Guardar' : 'Siguiente';
    borrador = structuredClone(datos);
    borrador.acuario ??= { nombre: 'Mi acuario', largo: 100, ancho: 35, alto: 45, tipo: 'co2', fecha: hoyISO() };
    const a = borrador.acuario;
    $('a-nombre').value = a.nombre; $('a-largo').value = a.largo; $('a-ancho').value = a.ancho; $('a-alto').value = a.alto;
    document.querySelector(`input[name=tipo][value="${a.tipo}"]`).checked = true;
    document.querySelector(`input[name=sustrato][value="${tipoSustrato(a)}"]`).checked = true;
    sustratoElegido = !!a.sustrato;
    $('a-fecha').value = a.fecha === hoyISO() ? '' : a.fecha;
    $('a-montando').setAttribute('aria-pressed', a.fecha === hoyISO());
    $('buscar-planta').value = $('buscar-habitante').value = ''; habitantesTodos = registroCompleto = false; abrirForm('hab', false); abrirForm('pl', false);
    pintarLitros(); pintarSeleccion();
    $('registro').hidden = false; $('nav').hidden = true; $('bienvenida').hidden = true;
    document.querySelectorAll('main > section[id^="tab-"]').forEach(s => { s.hidden = true; });
    irAPaso(paso);
  }
  function irAPaso(n) {
    avisar('');
    [1, 2, 3].forEach(i => { $(`paso${i}`).hidden = i !== n; $(`pr${i}`).classList.toggle('hecho', i <= n); });
    scrollTo(0, 0);
  }
  function leerPaso1() {
    const a = borrador.acuario;
    a.nombre = $('a-nombre').value.trim() || 'Mi acuario';
    for (const k of ['largo', 'ancho', 'alto']) {
      const v = Math.round(+$(`a-${k}`).value);
      if (!(v >= 10 && v <= 400)) { avisar(`Revisa la medida "${k}": entre 10 y 400 cm.`, true); return false; }
      a[k] = v;
    }
    a.tipo = document.querySelector('input[name=tipo]:checked').value;
    a.sustrato = document.querySelector('input[name=sustrato]:checked').value;
    a.fecha = $('a-fecha').value || hoyISO();
    return true;
  }
  // Sustrato: sigue al tipo de acuario (aquasoil en plantados, gravilla en "solo peces") hasta que la persona elija uno.
  let sustratoElegido = false;
  document.querySelectorAll('input[name=tipo]').forEach(r => r.addEventListener('change', () => {
    if (!sustratoElegido) document.querySelector(`input[name=sustrato][value="${tipoSustrato({ tipo: r.value })}"]`).checked = true;
  }));
  document.querySelectorAll('input[name=sustrato]').forEach(r => r.addEventListener('change', () => { sustratoElegido = true; }));
  const litros = a => Math.round(a.largo * a.ancho * a.alto / 1000);
  function pintarLitros() {
    const a = { largo: +$('a-largo').value || 0, ancho: +$('a-ancho').value || 0, alto: +$('a-alto').value || 0 };
    $('a-litros').textContent = `${litros(a)} L`;
    document.querySelectorAll('#comunes .chip').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === [a.largo, a.ancho, a.alto].join()));
  }
  ['a-largo', 'a-ancho', 'a-alto'].forEach(id => $(id).addEventListener('input', pintarLitros));
  $('comunes').addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const [l, a, h] = b.dataset.m.split(','); $('a-largo').value = l; $('a-ancho').value = a; $('a-alto').value = h; pintarLitros();
  });
  $('a-montando').onclick = () => { $('a-fecha').value = ''; $('a-montando').setAttribute('aria-pressed', 'true'); };
  $('a-fecha').addEventListener('change', () => $('a-montando').setAttribute('aria-pressed', !$('a-fecha').value));

  function pintarSeleccion() {
    const filtro = $('buscar-planta').value.trim().toLowerCase();
    const elegida = p => borrador.plantas.includes(p.id);
    const visibles = plantas.filter(p => !filtro || (p.nombre + ' ' + p.cientifico).toLowerCase().includes(filtro))
      .sort((a, b) => elegida(b) - elegida(a));
    const pocas = Math.max(8, borrador.plantas.length), cortar = !filtro && !registroCompleto && visibles.length > pocas + 1;
    $('lista-plantas').innerHTML = (cortar ? visibles.slice(0, pocas) : visibles).map(p =>
      `<button type="button" class="chip planta" data-p="${p.id}" aria-pressed="${elegida(p)}">${escapar(p.nombre)}</button>`).join('')
      + (cortar ? `<button type="button" class="chip" data-todas>Ver todas (${visibles.length})…</button>` : '')
      || '<span class="sec">No está en la lista. Agrégala aquí abajo.</span>';
    $('n-plantas').textContent = `${borrador.plantas.length} elegida${borrador.plantas.length === 1 ? '' : 's'}`;
    pintarHabitantes();
  }
  const TIPO_HAB = { pez: 'Pez', 'pez-fondo': 'Pez de fondo', camaron: 'Camarón', caracol: 'Caracol', otro: 'Otro' };
  const normal = s => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let habitantesTodos = false;
  function pintarHabitantes() {
    const filtro = normal($('buscar-habitante').value), cuantos = h => borrador.habitantes[h.id] || 0;
    const propios = new Set((borrador.habitantesPropios || []).map(h => h.id));
    // Primero los que ya tenía al abrir (no los de ahora: la fila no debe moverse mientras se toca +).
    const lista = especies(borrador).filter(h => !filtro || normal(h.nombre).includes(filtro))
      .sort((a, b) => !!datos.habitantes[b.id] - !!datos.habitantes[a.id]);
    const cortar = !filtro && !habitantesTodos && lista.length > 7;
    const total = Object.values(borrador.habitantes).reduce((s, n) => s + n, 0);
    $('n-habitantes').textContent = `${total} en total`;
    $('lista-habitantes').innerHTML = (cortar ? lista.filter((h, i) => i < 6 || cuantos(h) || propios.has(h.id)) : lista).map(h => {
      const n = cuantos(h), nota = propios.has(h.id) && !n ? 'se quita de la lista al terminar' : h.grupo > 1 ? `grupo de ${h.grupo}+` : 'puede ir solo';
      const foto = fotoDe(borrador, h.id);
      return `<div><button type="button" class="foto" data-foto="${h.id}" aria-label="${foto ? 'Cambiar' : 'Subir'} foto PNG de ${escapar(h.nombre)}">${foto ? `<img src="${foto.src}" alt="">` : '<svg class="ico" aria-hidden="true"><use href="#i-foto"/></svg><span>PNG</span>'}</button>
        <div style="flex:1;min-width:0"><div>${escapar(h.nombre)}</div><div class="sec">${TIPO_HAB[h.tipo]} · ${nota}</div></div>
        <button type="button" class="paso" data-h="${h.id}" data-d="-1" aria-label="Quitar un ${escapar(h.nombre)}" ${n ? '' : 'disabled'}>−</button>
        <span style="width: 26px; text-align: center; font-weight: 600">${n}</span>
        <button type="button" class="paso" data-h="${h.id}" data-d="1" aria-label="Agregar un ${escapar(h.nombre)}">+</button></div>`;
    }).join('') + (cortar ? `<div><button type="button" class="chip" data-todos-hab>Ver todos (${lista.length})</button></div>` : '')
      || '<div class="sec">No está en la lista. Agrégalo aquí abajo.</div>';
  }
  $('buscar-habitante').addEventListener('input', pintarHabitantes);
  // Habitante que no está en el catálogo: se guarda con el acuario y cuenta para los avisos como cualquier otro.
  function abrirForm(k, si) { // k: 'hab' (habitante) o 'pl' (planta)
    const boton = $(k === 'hab' ? 'hab-nuevo' : 'pl-nueva');
    $(`form-${k}`).hidden = !si; boton.hidden = si; boton.setAttribute('aria-expanded', si);
    $(`form-${k}`).reset(); ponerFotoForm(k, null);
    if (si) { $(`${k}-nombre`).value = $(k === 'hab' ? 'buscar-habitante' : 'buscar-planta').value.trim(); $(`${k}-nombre`).focus(); }
  }
  // Foto PNG: en los dos formularios y en cada fila de habitantes.
  const fotoForm = { pl: null, hab: null };
  function ponerFotoForm(k, foto) { fotoForm[k] = foto; $(`${k}-previa`).hidden = !foto; if (foto) $(`${k}-previa`).src = foto.url; else $(`${k}-previa`).removeAttribute('src'); }
  for (const [k, max] of [['pl', 640], ['hab', 400]]) $(`${k}-foto`).onchange = async e => {
    const archivo = e.target.files[0], enviar = $(`form-${k}`).querySelector('[type=submit]');
    ponerFotoForm(k, null); if (!archivo) return;
    enviar.disabled = true; avisar('');
    try { ponerFotoForm(k, await leerPNG(archivo, max, k === 'hab' ? $('hab-tipo').value : undefined)); } catch (err) { e.target.value = ''; avisar(err.message, true); }
    enviar.disabled = false;
  };
  $('hab-tipo').onchange = () => $('hab-foto').onchange({ target: $('hab-foto') }); // las aletas solo se aclaran en peces
  let fotoPara = null;
  $('foto-fila').onchange = async e => {
    const archivo = e.target.files[0], id = fotoPara; e.target.value = ''; if (!archivo) return;
    try {
      const foto = await leerPNG(archivo, 400, especies(borrador).find(h => h.id === id).tipo);
      (borrador.fotos ??= {})[id] = foto; borrador.habitantes[id] ||= 1; pintarHabitantes();
      avisar('Foto lista. Toca "' + $('ir-paso3').textContent + '" para verla en el dibujo.');
    } catch (err) { avisar(err.message, true); }
  };
  $('hab-nuevo').onclick = () => abrirForm('hab', true);
  $('hab-cancelar').onclick = () => abrirForm('hab', false);
  $('pl-nueva').onclick = () => abrirForm('pl', true);
  $('pl-cancelar').onclick = () => abrirForm('pl', false);
  $('pl-como').innerHTML = '<option value="">Elige una planta</option>' + gruposAgregar(plantas.filter(p => !p.propia)).filter(g => g.items[0]?.planta).map(g =>
    `<optgroup label="${g.nombre}">${g.items.map(x => `<option value="${x.planta}">${escapar(x.texto)}</option>`).join('')}</optgroup>`).join('');
  $('form-pl').onsubmit = e => {
    e.preventDefault();
    const nombre = $('pl-nombre').value.trim();
    if (!nombre) return avisar('Escribe el nombre de la planta.', true);
    let p = plantas.find(x => normal(x.nombre) === normal(nombre));
    const repetida = !!p;
    if (!p) {
      p = { id: `mia-${Date.now().toString(36)}`, nombre, como: $('pl-como').value };
      if (fotoForm.pl) (borrador.fotos ??= {})[p.id] = fotoForm.pl;
      borrador.plantasPropias = [p, ...(borrador.plantasPropias || [])];
      ponerPropias(borrador);
    }
    if (!borrador.plantas.includes(p.id)) borrador.plantas.push(p.id);
    $('buscar-planta').value = ''; abrirForm('pl', false); pintarSeleccion();
    avisar(repetida ? `${p.nombre} ya estaba en la lista: quedó elegida.` : `${p.nombre} agregada.`);
    $('lista-plantas').querySelector(`[data-p="${p.id}"]`)?.focus();
  };
  $('form-hab').onsubmit = e => {
    e.preventDefault();
    const nombre = $('hab-nombre').value.trim(), tipo = $('hab-tipo').value;
    if (!nombre) return avisar('Escribe el nombre del habitante.', true);
    const grupo = Math.round(+$('hab-grupo').value);
    let h = especies(borrador).find(x => normal(x.nombre) === normal(nombre));
    const repetido = !!h;
    if (!h) {
      h = { id: `mio-${Date.now().toString(36)}`, nombre, tipo, grupo, cm: Math.round(+$('hab-cm').value), plantas: !$('hab-come').checked, sensible: tipo === 'camaron' || tipo === 'caracol' ? ['cobre'] : [] };
      borrador.habitantesPropios = [h, ...(borrador.habitantesPropios || [])];
    }
    if (fotoForm.hab) (borrador.fotos ??= {})[h.id] = fotoForm.hab;
    borrador.habitantes[h.id] ||= 1;
    $('buscar-habitante').value = ''; abrirForm('hab', false); pintarHabitantes();
    avisar(repetido ? `${h.nombre} ya estaba en la lista.` : `${h.nombre} agregado. Ajusta cuántos tienes con + y −.`);
    $('lista-habitantes').querySelector(`[data-h="${h.id}"][data-d="1"]`)?.focus();
  };
  $('buscar-planta').addEventListener('input', pintarSeleccion);
  let registroCompleto = false;
  $('lista-plantas').addEventListener('click', e => {
    if (e.target.closest('[data-todas]')) { registroCompleto = true; return pintarSeleccion(); }
    const b = e.target.closest('[data-p]'); if (!b) return;
    const id = b.dataset.p;
    borrador.plantas = borrador.plantas.includes(id) ? borrador.plantas.filter(x => x !== id) : [...borrador.plantas, id];
    pintarSeleccion();
  });
  $('lista-habitantes').addEventListener('click', e => {
    const f = e.target.closest('[data-foto]'); if (f) { fotoPara = f.dataset.foto; return $('foto-fila').click(); }
    if (e.target.closest('[data-todos-hab]')) { habitantesTodos = true; return pintarHabitantes(); }
    const b = e.target.closest('[data-h]'); if (!b) return;
    const n = Math.max(0, (borrador.habitantes[b.dataset.h] || 0) + +b.dataset.d);
    if (n) borrador.habitantes[b.dataset.h] = n; else delete borrador.habitantes[b.dataset.h];
    pintarHabitantes();
  });

  $('ir-paso2').onclick = () => { if (leerPaso1()) irAPaso(2); };
  $('volver-paso1').onclick = () => {
    if (!solo) return irAPaso(1);
    ponerPropias(datos); avisar(''); $('registro').hidden = true; $('nav').hidden = false; mostrarPestana('t-acuario');
  };
  $('ir-paso3').onclick = () => {
    if (solo) $('terminar').click(); else irAPaso(3);
  };
  $('volver-paso2').onclick = () => irAPaso(2);
  $('enlazar').onclick = alConectar;
  $('terminar').onclick = () => {
    const nuevo = !datos.acuario;
    borrador.habitantesPropios = (borrador.habitantesPropios || []).filter(h => borrador.habitantes[h.id]);
    // Las plantas propias que ya no se usan ni en la lista ni en el diseño se quitan.
    borrador.plantasPropias = (borrador.plantasPropias || []).filter(p => borrador.plantas.includes(p.id) || borrador.diseno?.objetos?.some(o => o.planta === p.id));
    const nuevas = borrador.plantas.filter(id => !datos.plantas.includes(id)).map(id => plantas.find(p => p.id === id)?.nombre).filter(Boolean);
    const conFoto = new Set([...Object.keys(borrador.habitantes), ...borrador.plantasPropias.map(p => p.id)]);
    borrador.fotos = Object.fromEntries(Object.entries(borrador.fotos || {}).filter(([id]) => conFoto.has(id)));
    datos = borrador; ponerPropias(datos);
    // Diseño inicial automático para que la vista no salga vacía; el usuario lo ajusta en el diseñador.
    if (nuevo || !diseno().objetos.length) diseno().objetos = automatico();
    const guardado = guardar();
    $('registro').hidden = true; $('nav').hidden = false;
    pintarAcuario(); mostrarPestana('t-acuario');
    if (guardado) avisar(!solo ? `Listo: ${datos.acuario.nombre} registrado. Toca el dibujo para acomodar tus plantas.`
      : nuevas.length ? `Guardado. Para poner ${nuevas.length > 2 ? 'las plantas nuevas' : nuevas.join(' y ')} en el dibujo, tócalo y búscala${nuevas.length > 1 ? 's' : ''} en "Agregar".` : 'Guardado.');
  };
  $('editar-acuario').onclick = () => abrirRegistro(1);
  $('ac-mas-plantas').onclick = () => abrirRegistro(2, 'plantas');
  $('ac-mas-habitantes').onclick = () => abrirRegistro(2, 'habitantes');

  // ---------- Pestaña Acuario ----------
  function seleccion() {
    return {
      selP: datos.plantas.map(id => plantas.find(p => p.id === id)).filter(Boolean),
      selH: Object.entries(datos.habitantes).map(([id, cantidad]) => ({ especie: especies(datos).find(h => h.id === id), cantidad })).filter(x => x.especie),
    };
  }
  /** Vista frontal del diseño en el contenedor, con los colores que tiene la lámpara. */
  function dibujar(idContenedor, colores, seleccion) {
    $(idContenedor).innerHTML = vistaFrontal({ acuario: datos.acuario, diseno: diseno(), catalogo: plantas, colores, seleccion, candados: idContenedor === 'di-vista',
      fauna: datos.acuario ? seccionFauna() : [] });
    if (idContenedor === 'ac-dibujo') nadar();
  }
  // ---------- Animar habitantes: solo en la pestaña Acuario; el diseñador y "Guardar imagen" siempre los muestran en su lugar ----------
  let nadoDesde = null; // cuándo empezó (reloj de animaciones); null = quietos
  function nadar() {
    const peces = [...$('ac-dibujo').querySelectorAll('.pez')], b = $('ac-animar');
    b.hidden = !peces.length; b.textContent = nadoDesde === null ? 'Animar' : 'Pausar';
    if (nadoDesde === null) return;
    const lista = especies(datos); // mismo inicio para todos: si el dibujo se rehace (cambió la luz), siguen donde iban
    for (const el of peces) {
      const p = el.dataset, tipo = lista.find(e => e.id === especieDe(p.pez))?.tipo, w = parseFloat(el.style.width);
      const { cuadros, ms } = nado({ clave: p.pez, x: +p.x, y: +p.y, w, h: parseFloat(el.style.height), rot: +p.rot, esp: p.esp === '1', tipo });
      el.animate(cuadros, { duration: ms, iterations: Infinity }).startTime = nadoDesde;
      if (tipo === 'pez') el.animate({ scale: ['1 1', '.92 1'] }, { duration: 240 + w * 18 + ms % 80, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }).startTime = nadoDesde; // coletazo
    }
  }
  $('ac-animar').onclick = () => {
    if (nadoDesde === null) { nadoDesde = document.timeline.currentTime; return nadar(); }
    nadoDesde = null; nadar();
    for (const el of $('ac-dibujo').querySelectorAll('.pez')) { // regresan a su lugar sin saltar
      const { translate, rotate, transform } = getComputedStyle(el);
      el.getAnimations().forEach(a => a.cancel());
      el.animate([{ translate, rotate, transform }, {}], { duration: 900, easing: 'ease-in-out' });
    }
  };
  const seccionFauna = () => seleccion().selH.map(({ especie: h, cantidad: n }) => ({ id: h.id, cm: h.cm, tipo: h.tipo, n, ...fotoDe(datos, h.id) })).filter(x => x.src);
  function automatico() {
    // El estilo Nature se ve mejor (grupos, alfombra sin huecos); si con muchas especies deja alguna fuera, se reparte por zonas.
    const { selP } = seleccion(), nature = selP.length ? plantilla('nature', selP, datos.acuario, plantas) : [];
    if (nature.length && selP.every(p => p.zona === 'flotante' || nature.some(o => o.planta === p.id))) return nature;
    const n = seccionesPara(datos.acuario?.largo || 100);
    return celdasAObjetos(autocompletar(selP, n), n, plantas, datos.acuario?.alto, datos.acuario?.largo);
  }
  /**
   * Diseño actual (objetos con posición libre). Los diseños viejos se convierten una vez y se guarda una copia:
   * por celdas (diseno_v1) y versión 2 (diseno_v2: otra escala de profundidad y plantas "encima" sin unir).
   */
  function diseno() {
    const medidas = { largo: datos.acuario?.largo || 100, alto: datos.acuario?.alto || 45 };
    if (datos.diseno?.celdas) {
      const viejo = datos.diseno;
      datos.diseno_v1 = viejo;
      datos.diseno = { version: 3, objetos: celdasAObjetos(viejo.celdas, viejo.secciones || seccionesPara(medidas.largo), plantas, medidas.alto, medidas.largo) };
      guardar();
    }
    datos.diseno ??= { version: 3, objetos: [] };
    if ((datos.diseno.version || 2) < 3) {
      datos.diseno_v2 = structuredClone(datos.diseno);
      datos.diseno.objetos = aV3(datos.diseno.objetos || [], medidas);
      datos.diseno.version = 3;
      guardar();
    }
    const s = datos.diseno.sustrato ??= { atras: 6, perfil: 'plano' }; // como se monta un plantado: más alto atrás
    s.frente ??= 3; // al frente, mínimo 3 cm
    s.malla ??= mallaDesde(s, medidas.alto);
    return datos.diseno;
  }

  // ---------- Diseñador: tocar para elegir, arrastrar para mover ----------
  let sel = null;            // id del objeto principal elegido (sus valores se ven en la barra)
  let grupo = new Set();     // todos los elegidos (incluye sel); con "Elegir varios" se suman con cada toque
  let varios = false;
  const elegido = () => diseno().objetos.find(o => o.id === sel);
  const elegidos = () => diseno().objetos.filter(o => grupo.has(o.id));
  // Celular acostado (no tablet): el diseñador va a pantalla completa (ver el CSS y pintarInmersivo).
  const acostado = matchMedia('(orientation: landscape) and (max-height: 500px)');
  const instalada = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
  let ultimoSel = null;      // para subir el panel flotante al elegir algo nuevo
  let uniendo = false;       // "Unir a roca o tronco": esperando que se toque la roca o tronco
  let cambiando = false;     // "Cambiar por…" abierto
  let poniendo = null;       // Agregar: lo elegido para poner, esperando el toque en el dibujo o en la vista de arriba
  let pez = null, pezGrupo = false;   // habitante elegido ('neon.3') y si se mueve con todos los de su especie
  const elegir = id => { pez = null; pezGrupo = false; sel = id; grupo = new Set(id ? [id] : []); uniendo = false; cambiando = false; };
  const colorVista = () => obtenerColores().some(v => v) ? obtenerColores() : [70, 70, 60, 20];
  const nombreDe = o => o.planta ? plantas.find(p => p.id === o.planta)?.nombre : PAISAJE.find(x => x.id === o.paisaje)?.nombre;

  function abrirDisenador() {
    avisar('');
    $('disenador').hidden = false; $('nav').hidden = true;
    document.querySelectorAll('main > section[id^="tab-"]').forEach(s => { s.hidden = true; });
    elegir(null); varios = false; editandoMalla = false; puntos = new Set(); poniendo = null; $('di-vista').classList.remove('tercios');
    panelInm = ''; cerrarMapa(); for (const k in posiciones) delete posiciones[k]; pintarInmersivo();
    diseno(); hist.inicio(estado()); pintarHistorial();
    pintarDisenador(); pintarPoniendo(); ponerZoom(1); scrollTo(0, 0);
  }
  // ---------- Deshacer / rehacer (~30 cambios, mientras el diseñador está abierto) ----------
  const estado = () => JSON.stringify({ diseno: datos.diseno, habitantes: datos.habitantes }); // también cuántos habitantes: se agregan y quitan aquí
  function anotarCambio() { hist.cambio(estado()); pintarHistorial(); }
  function pintarHistorial() { $('di-deshacer').disabled = !hist.puede.deshacer; $('di-rehacer').disabled = !hist.puede.rehacer; }
  function volverA(s) {
    if (s == null) return;
    Object.assign(datos, JSON.parse(s)); elegir(null); editandoMalla = false; puntos = new Set();
    guardar(); pintarDisenador();
  }
  $('di-deshacer').onclick = () => volverA(hist.deshacer());
  $('di-rehacer').onclick = () => volverA(hist.rehacer());
  /** Hace brillar un momento lo que tiene ese id en el dibujo (recién puesto, o buscado en "Bloqueados"). */
  function brillar(id) {
    $('di-vista').querySelectorAll(`[data-o="${id}"]`).forEach(el => { el.classList.remove('brilla'); void el.offsetWidth; el.classList.add('brilla'); });
  }
  /** Primer paso sobre el dibujo; se va al elegir algo y ya no vuelve en ese navegador. */
  let guiaVista = false; try { guiaVista = !!localStorage.getItem('guia-diseno'); } catch { /* sin almacenamiento: sale cada vez */ }
  function pintarGuia() {
    const hay = diseno().objetos.length;
    if ((sel || pez) && !guiaVista) { guiaVista = true; try { localStorage.setItem('guia-diseno', '1'); } catch { /* */ } }
    $('di-guia').hidden = !!hay && guiaVista || !!(sel || pez);
    $('di-guia').textContent = hay ? 'Toca una planta, roca o pez para moverlo' : 'Elige algo en "Agregar" y toca aquí para ponerlo';
  }
  function pintarDisenador() {
    const { objetos } = diseno(), { selP } = seleccion(), numeros = numerar(objetos);
    const a = datos.acuario;
    grupo = new Set([...grupo].filter(id => objetos.some(o => o.id === id)));
    if (!grupo.has(sel)) sel = [...grupo][0] || null;
    $('di-medidas').textContent = `${a.largo} × ${a.alto} cm · se guarda solo`;
    $('di-zoom-caja').style.setProperty('--prop', (a.alto / a.largo * 1.09).toFixed(3)); // alto/ancho del dibujo (acostado)
    dibujar('di-vista', colorVista(), [...grupo]); pintarPez();
    pintarArriba();
    pintarAtajos(); pintarMalla(); pintarBloqueados();
    const tipo = tipoSustrato(a);
    $('di-sustratos').innerHTML = Object.entries(SUSTRATOS).map(([id, x]) => `<button type="button" class="chip planta" data-sustrato="${id}" aria-pressed="${tipo === id}">${x.nombre}</button>`).join('');
    pintarBarra();
    pintarPaleta();
    $('di-profundidad').checked = diseno().profundidad !== false;
    pintarGuia();
    if (inmersivo() && sel && sel !== ultimoSel) $('di-panel').scrollTop = 0; // al elegir algo, sus controles arriba de la tarjeta
    ultimoSel = sel;

    // Lista de compras: especies numeradas (como en la vista desde arriba) con cantidades aproximadas.
    const compras = listaCompras(objetos, plantas);
    $('di-leyenda').innerHTML = [
      ...compras.plantas.sort((x, y) => (numeros[plantas.find(p => p.nombre === x.nombre)?.id] || 99) - (numeros[plantas.find(p => p.nombre === y.nombre)?.id] || 99)).map(x => {
        const id = plantas.find(p => p.nombre === x.nombre)?.id;
        return `<div><b style="width: 22px">${numeros[id] || ''}.</b><span style="flex: 1">${escapar(x.nombre)}<br><span class="sec">${x.matas} mata${x.matas > 1 ? 's' : ''} en el diseño</span></span><b class="num">${x.cantidad} ${x.unidad}</b></div>`;
      }),
      ...compras.hardscape.map(x => `<div><b style="width: 22px">·</b><span style="flex: 1">${escapar(x.nombre)}<br><span class="sec">${x.detalle}</span></span><b class="num">${x.cantidad} ${x.unidad}</b></div>`),
    ].join('') || '<div class="sec">Aún no hay nada en el diseño.</div>';
    pintarSustratoCompra();
    pintarAvisos();
    // Cuántas imágenes faltan (se sabe cuando el navegador intenta cargarlas).
    setTimeout(() => {
      const faltan = [...new Set([...$('di-vista').querySelectorAll('.falta-img')].map(x => x.textContent).filter(Boolean))];
      $('di-faltan').textContent = faltan.length
        ? `Faltan ${faltan.length} ${faltan.length > 1 ? 'imágenes' : 'imagen'} (${faltan.join(', ')}). Guárdalas en app/img/plantas/ y app/img/paisaje/ con el nombre de PROMPTS-IMAGENES.md.`
        : '';
    }, 700);
  }
  let verTodas = false; const gruposAbiertos = new Set();
  /**
   * Agregar compacto: el buscador (recorre todo el catálogo, rocas y troncos), una fila "En tu acuario" (máximo 6)
   * y "Ver todas": el catálogo agrupado por tipo, cada grupo plegado.
   */
  let tipoAgregar = 'planta';
  const TIPOS_AGREGAR = [['planta', 'Plantas'], ['paisaje', 'Rocas y troncos'], ['habitante', 'Peces y más']];
  function pintarPaleta() {
    const texto = $('di-buscar').value, buscando = !!texto.trim();
    $('di-tipos').hidden = buscando; // al buscar se recorre todo
    $('di-tipos').innerHTML = TIPOS_AGREGAR.map(([id, n]) => `<button type="button" data-tipo="${id}" aria-pressed="${tipoAgregar === id}">${n}</button>`).join('');
    if (!buscando) { $('di-paleta').innerHTML = tipoAgregar === 'habitante' ? htmlHabitantes('') : htmlPaleta('', verTodas, tipoAgregar); return; }
    const cosas = htmlPaleta(texto, verTodas), hab = htmlHabitantes(texto);
    $('di-paleta').innerHTML = (cosas.includes('data-agregar') || !hab ? cosas : '') + hab; // "Nada con ese nombre" solo si tampoco hay habitantes
  }
  $('di-tipos').addEventListener('click', e => { const b = e.target.closest('[data-tipo]'); if (b) { tipoAgregar = b.dataset.tipo; pintarPaleta(); } });
  /** Botón con su foto: se reconoce la planta, la roca o el pez sin saberse el nombre. */
  const conFoto = (src, atributos, html) => `<button type="button" class="chip planta${src ? ' con-foto' : ''}" ${atributos}>${src ? `<img src="${src}" alt="" loading="lazy" onerror="this.remove()">` : '+ '}<span>${html}</span></button>`;
  const fotoCosa = x => { const p = x.planta && plantas.find(z => z.id === x.planta); return p ? p.src || `img/plantas/${p.img || p.id}.png` : archivoPaisaje(PAISAJE.find(z => z.id === x.paisaje)); };
  let verHabitantes = false;
  /** Habitantes en "Agregar": los del acuario con su cantidad y, al abrir la lista o buscar, los demás (primero los que tienen foto). */
  function htmlHabitantes(texto) {
    const f = normal(texto), n = h => datos.habitantes[h.id] || 0, foto = h => !!fotoDe(datos, h.id);
    const lista = especies(datos).filter(h => f ? normal(h.nombre).includes(f) : verHabitantes || n(h)).sort((a, b) => !!n(b) - !!n(a) || foto(b) - foto(a));
    if (f && !lista.length) return '';
    return `<span class="sec">${f ? 'Habitantes' : n(lista[0] || {}) ? 'En tu acuario · toca para agregar otro' : 'Aún no tienes habitantes'}</span><div class="chips envolver">${lista.map(h => conFoto(fotoDe(datos, h.id)?.src, `data-habitante="${h.id}"`, escapar(h.nombre) + (n(h) ? ` <span class="sec num">${n(h)}</span>` : foto(h) ? '' : ' <span class="sec">(sin foto)</span>'))).join('')}
      ${f ? '' : `<button type="button" class="chip" data-ver-hab aria-expanded="${verHabitantes}">${verHabitantes ? 'Ocultar la lista' : 'Ver todos'}</button>`}<button type="button" class="chip" data-otro-hab>Otro o subir foto</button></div>`;
  }
  /** Chips de la paleta. tipo: 'planta' o 'paisaje' para mostrar solo eso (al cambiar una cosa por otra). */
  function htmlPaleta(texto, ver, tipo) {
    const { selP } = seleccion();
    const f = texto.trim().toLowerCase(), vale = x => !tipo || !!x[tipo];
    const chip = x => conFoto(fotoCosa(x), `data-agregar='${JSON.stringify({ planta: x.planta, paisaje: x.paisaje })}'`, escapar(x.texto) + (x.otra ? ' <span class="sec">(no está en tu lista)</span>' : ''));
    if (f) {
      const todo = [
        ...selP.map(p => ({ planta: p.id, texto: p.nombre, busca: p.nombre + ' ' + p.cientifico })),
        ...PAISAJE.map(x => ({ paisaje: x.id, texto: x.nombre, busca: x.nombre })),
        ...plantas.filter(p => !selP.includes(p)).map(p => ({ planta: p.id, texto: p.nombre, busca: p.nombre + ' ' + p.cientifico, otra: true })),
      ].filter(x => vale(x) && x.busca.toLowerCase().includes(f));
      return todo.length ? `<div class="chips envolver">${todo.map(chip).join('')}</div>` : '<span class="sec">Nada con ese nombre. Prueba con otra palabra.</span>';
    }
    const mias = tipo === 'paisaje' ? [] : selP.slice(0, 6).map(p => ({ planta: p.id, texto: p.nombre }));
    const grupos = gruposAgregar(plantas).map(g => ({ ...g, items: g.items.filter(vale) })).filter(g => g.items.length);
    if (tipo === 'paisaje') return grupos.map(g => `<span class="sec">${g.nombre}</span><div class="chips envolver">${g.items.map(chip).join('')}</div>`).join(''); // son pocas: todas a la vista
    return (mias.length ? `<span class="sec">En tu acuario</span><div class="chips envolver">${mias.map(chip).join('')}</div>` : '')
      + `<button type="button" class="chip" data-todas aria-expanded="${ver}" style="align-self: flex-start">${ver ? 'Ocultar la lista' : 'Ver todas las plantas'}</button>`
      + (ver ? `<div class="pila paleta-todas" style="gap: 2px">${grupos.map(g =>
        `<details class="plegable" data-grupo="${g.nombre}"${gruposAbiertos.has(g.nombre) ? ' open' : ''}><summary><span class="sec">${g.nombre} (${g.items.length})</span></summary>
          <div class="chips envolver" style="padding: 4px 0 8px">${g.items.map(chip).join('')}</div></details>`).join('')}</div>` : '');
  }
  // Recordar qué grupos de "Ver todas" están abiertos (el panel se vuelve a pintar con cada cambio).
  const recordarGrupo = e => { const g = e.target.dataset?.grupo; if (g) e.target.open ? gruposAbiertos.add(g) : gruposAbiertos.delete(g); };
  $('di-paleta').addEventListener('toggle', recordarGrupo, true);
  $('di-cambiar-lista').addEventListener('toggle', recordarGrupo, true);
  // ---------- "Cambiar por…": el mismo buscador; conserva lugar, tamaño, giro, color, mata, unión y bloqueo ----------
  let cambiarTodas = false;
  const tipoDe = o => o?.planta ? 'planta' : 'paisaje';
  function pintarCambiar() {
    $('di-cambiar').open = cambiando;
    if (cambiando) $('di-cambiar-lista').innerHTML = htmlPaleta($('di-cambiar-buscar').value, cambiarTodas, tipoDe(elegido()));
  }
  for (const d of $('di-ajustes').children) d.addEventListener('toggle', () => {
    if (d === $('di-cambiar') && d.open !== cambiando) { cambiando = d.open; $('di-cambiar-buscar').value = ''; pintarCambiar(); }
    if (d.open) for (const x of [d, d.firstElementChild]) x.scrollIntoView({ block: 'nearest' }); // a la vista lo que se abrió; si no cabe, al menos su título
  });
  $('di-cambiar-buscar').addEventListener('input', pintarCambiar);
  $('di-cambiar-lista').addEventListener('click', e => {
    if (e.target.closest('[data-todas]')) { cambiarTodas = !cambiarTodas; return pintarCambiar(); }
    const b = e.target.closest('[data-agregar]'); if (!b) return;
    const item = JSON.parse(b.dataset.agregar), tipo = tipoDe(elegido());
    const n = elegidos().filter(o => tipoDe(o) === tipo).length;
    cambiar(o => { if (tipoDe(o) !== tipo) return; const nuevo = sustituir(o, item); Object.keys(o).forEach(k => delete o[k]); Object.assign(o, nuevo); });
    cambiando = false; pintarCambiar();
    avisar(`${n > 1 ? `${n} cambiadas` : 'Cambiada'} por ${nombreDe(item)}: mismo lugar, tamaño y color.`);
  });
  $('di-buscar').addEventListener('input', pintarPaleta);

  /** Barra de lo elegido: tamaño, voltear, duplicar, borrar. */
  function pintarBarra() {
    const o = elegido();
    $('di-sel').hidden = !o;
    $('di-ayuda').hidden = !!o;
    $('di-general').classList.toggle('editando', !!o); // con algo elegido, solo su edición (y la vista de arriba)
    pintarCambiar();
    // Pantalla completa: tocar algo abre su tarjeta de edición; soltarlo la cierra.
    if (o && !poniendo) panelInm = 'editar'; else if (!o && panelInm === 'editar') panelInm = '';
    pintarPanelInm();
    $('di-varios').setAttribute('aria-pressed', varios);
    $('di-varios').textContent = varios ? 'Elegir varias: sí' : 'Elegir varias';
    // Sin nada elegido, deslizar sobre el dibujo desplaza la página (o el zoom); con algo elegido, lo mueve.
    $('di-arriba').style.touchAction = grupo.size ? 'none' : 'pan-y';
    tactil();
    if (!o) return;

    const pa = PAISAJE.find(z => z.id === o.paisaje);
    $('di-forma-fila').hidden = !(pa?.variantes > 1);
    if (pa) {
      const n = pa.variantes || 1;
      $('di-formas').innerHTML = Array.from({ length: n }, (_, i) =>
        `<button type="button" class="chip planta forma" data-forma="${i}" aria-pressed="${(o.v || 0) % n === i}"><img src="${archivoPaisaje(pa, i)}" alt="">${i + 1}</button>`).join('');
    }
    $('di-sel-nombre').textContent = grupo.size > 1 ? `${grupo.size} elegidos` : nombreDe(o) || '';
    $('di-tamano').value = Math.round((o.escala || 1) * 100);
    $('di-tamano-v').textContent = `${Math.round((o.escala || 1) * 100)} %`;
    const p = plantas.find(z => z.id === o.planta);
    $('di-copias-fila').hidden = !p;
    $('di-unir-fila').hidden = !p || grupo.size > 1;
    $('di-grupo').querySelector('summary span').textContent = $('di-unir-fila').hidden ? 'Elegir varias y bloquear' : 'Unir, elegir varias y bloquear';
    $('di-cambiar').querySelector('summary span').textContent = o.paisaje?.startsWith('tronco') ? 'Cambiar por otro' : 'Cambiar por otra';
    if (p && grupo.size === 1) pintarUnion(o);
    if (p) { const n = o.copias || (esMusgo(p) && o.sobre ? 2 : esAlfombra(p) ? 3 : !o.sobre && planoDe(o.b) === 'fondo' ? 4 : 3); $('di-copias').value = n; $('di-copias-v').textContent = n; }
    $('di-giro').value = o.rot || 0;
    $('di-giro-v').textContent = `${o.rot || 0}°`;
    $('di-enterrar-fila').hidden = !pa;
    $('di-enterrar').value = o.enterrar || 0;
    $('di-enterrar-v').textContent = `${o.enterrar || 0} %`;
    pintarColor(o);
  }
  const cambiar = fn => { const lista = elegidos(); if (!lista.length) return; lista.forEach(fn); guardar(); pintarDisenador(); };

  // ---------- Unir una planta a una roca o tronco (X: a lo largo, Y: altura, Z: delante o detrás) ----------
  const textoX = v => v < 0 ? `izq. ${-v} %` : v > 0 ? `der. ${v} %` : 'al centro';
  const textoY = v => v <= 0 ? 'en la base' : v >= 100 ? 'en la punta' : `${v} % de la altura`;
  const LADOS = [[-1, 'Detrás'], [0, 'Encima'], [1, 'Delante']];
  function pintarUnion(o) {
    const r = soporteDe(o, diseno().objetos);
    $('di-unir').hidden = !!r;
    $('di-unir').setAttribute('aria-pressed', uniendo);
    $('di-unir').textContent = uniendo ? 'Toca la roca o tronco… (toca aquí para cancelar)' : 'Unir a roca o tronco';
    $('di-unido').hidden = !r;
    if (!r) return;
    $('di-unido-a').textContent = `Unida a ${nombreDe(r)}: se mueve, gira y crece con ella.`;
    $('di-ux').value = o.sobre.x; $('di-ux-v').textContent = textoX(o.sobre.x);
    $('di-uy').value = o.sobre.y; $('di-uy-v').textContent = textoY(o.sobre.y);
    const z = Math.sign(o.sobre.z || 0);
    $('di-uz').innerHTML = LADOS.map(([v, n]) => `<button type="button" class="chip planta" data-uz="${v}" aria-pressed="${z === v}">${n}</button>`).join('');
  }
  /** Une la planta elegida a la roca o tronco r, en el punto l (coordenadas de la roca). */
  function unirA(r, l) {
    const o = elegido(); if (!o?.planta) return;
    o.sobre = { id: r.id, x: Math.round(Math.max(-50, Math.min(50, l.x))), y: pegado(o, l.y), z: 0 };
    uniendo = false; guardar(); pintarDisenador();
    avisar(`${nombreDe(o)} quedó unida a ${nombreDe(r)}. Ajusta el lugar con los controles o arrastrándola sobre ella.`);
  }
  $('di-unir').onclick = () => {
    uniendo = !uniendo; pintarBarra();
    if (uniendo) avisar('Toca en el dibujo la roca o tronco donde va (en el punto exacto), o su mancha en la vista de arriba.');
  };
  /** Cambia un eje de la unión; en vivo (sin guardar) mientras se desliza. */
  function ajustarUnion(eje, v) {
    const o = elegido(); if (!o?.sobre) return;
    v = Math.round(Math.max(eje === 'x' ? -50 : 0, Math.min(eje === 'x' ? 50 : 100, v)));
    o.sobre = { ...o.sobre, [eje]: v };
    $(`di-u${eje}`).value = v; $(`di-u${eje}-v`).textContent = (eje === 'x' ? textoX : textoY)(v);
    repintarEnVivo([o.id]);
  }
  $('di-ux').oninput = e => ajustarUnion('x', +e.target.value);
  $('di-uy').oninput = e => ajustarUnion('y', +e.target.value);
  $('di-ux').onchange = $('di-uy').onchange = () => { guardar(); pintarArriba(); };
  $('di-unido').addEventListener('click', e => {
    const b = e.target.closest('[data-eje]');
    if (b) { const o = elegido(); if (o?.sobre) { ajustarUnion(b.dataset.eje, o.sobre[b.dataset.eje] + +b.dataset.d); guardar(); } return; }
    const z = e.target.closest('[data-uz]');
    if (z) { const o = elegido(); if (o?.sobre) { o.sobre = { ...o.sobre, z: +z.dataset.uz }; guardar(); pintarDisenador(); } }
  });
  $('di-separar').onclick = () => {
    const o = elegido(), r = soporteDe(o, diseno().objetos); if (!r) return;
    const ap = apoyo(o, contexto());
    o.x = Math.min(100, Math.max(0, ap.x)); o.b = bDe(profundidad(r.b) + 0.06); delete o.sobre; // a la arena, justo delante
    guardar(); pintarDisenador();
    avisar(`${nombreDe(o)} volvió a la arena, delante de ${nombreDe(r)}.`);
  };

  $('di-paleta').addEventListener('click', e => {
    if (e.target.closest('[data-todas]')) { verTodas = !verTodas; return pintarPaleta(); }
    if (e.target.closest('[data-ver-hab]')) { verHabitantes = !verHabitantes; return pintarPaleta(); }
    if (e.target.closest('[data-otro-hab]')) { $('di-listo').click(); return abrirRegistro(2, 'habitantes'); }
    const hab = e.target.closest('[data-habitante]'); if (hab) return agregarHabitante(hab.dataset.habitante);
    const b = e.target.closest('[data-agregar]'); if (!b) return;
    poniendo = JSON.parse(b.dataset.agregar); panelInm = ''; pintarPoniendo(); pintarPanelInm();
    $('di-vista').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  /** Agregar donde tocas: aviso arriba del dibujo con Cancelar; en el celular acostado el panel se oculta mientras tanto. */
  function pintarPoniendo() {
    $('di-poner').hidden = !poniendo; $('disenador').classList.toggle('poniendo', !!poniendo);
    if (poniendo) $('di-poner-t').textContent = `Toca dónde poner ${nombreDe(poniendo)} (en el dibujo o en la vista de arriba)`;
  }
  $('di-poner-cancelar').onclick = () => { poniendo = null; pintarPoniendo(); };
  const esEpifita = item => plantas.find(p => p.id === item?.planta)?.zona === 'epifita';
  /** Altura de la unión: el musgo va pegado a la superficie de la pieza; lo demás donde se tocó. */
  const pegado = (item, y) => esMusgo(plantas.find(p => p.id === item?.planta)) ? 100 : Math.round(Math.max(0, Math.min(100, y)));
  /** Pone lo elegido a lo largo x (%) y a la profundidad d (0 atrás … 1 frente); una epífita tocada sobre una roca o tronco queda unida ahí. */
  function ponerEn(x, d, roca, punto) {
    const item = poniendo, objetos = diseno().objetos; poniendo = null;
    const o = { id: nuevoId(), ...item, x: Math.round(Math.min(100, Math.max(0, x)) * 10) / 10, b: bDe(d), escala: 1, espejo: false };
    if (item.paisaje) o.v = objetos.filter(z => z.paisaje === item.paisaje).length;
    if (roca && punto) o.sobre = { id: roca.id, x: Math.round(Math.max(-50, Math.min(50, punto.x))), y: pegado(item, punto.y), z: 0 };
    objetos.push(o); elegir(o.id); guardar(); pintarDisenador(); pintarPoniendo(); brillar(o.id);
    avisar(roca && punto ? `${nombreDe(o)} quedó unida a ${nombreDe(roca)}.` : `${nombreDe(o)} quedó donde tocaste y está elegida: arrástrala para afinar.`);
  }
  $('di-tamano').oninput = e => {
    if (!grupo.size) return;
    for (const o of elegidos()) o.escala = +e.target.value / 100;
    $('di-tamano-v').textContent = `${e.target.value} %`;
    dibujar('di-vista', colorVista(), [...grupo]);
  };
  $('di-tamano').onchange = () => { guardar(); pintarDisenador(); };
  $('di-giro').oninput = e => {
    if (!grupo.size) return;
    for (const o of elegidos()) o.rot = +e.target.value;
    $('di-giro-v').textContent = `${e.target.value}°`;
    dibujar('di-vista', colorVista(), [...grupo]);
  };
  $('di-giro').onchange = () => { guardar(); pintarDisenador(); };
  // ±1° para el ajuste fino (el control de 360° es muy sensible en el celular).
  for (const b of document.querySelectorAll('[data-giro]')) b.onclick = () => {
    const g = $('di-giro'); g.value = +g.value + +b.dataset.giro; // el control lo deja entre −180 y 180
    g.oninput({ target: g }); g.onchange();
  };
  $('di-enterrar').oninput = e => {
    if (!grupo.size) return;
    for (const o of elegidos()) if (o.paisaje) { if (+e.target.value) o.enterrar = +e.target.value; else delete o.enterrar; }
    $('di-enterrar-v').textContent = `${e.target.value} %`;
    dibujar('di-vista', colorVista(), [...grupo]);
  };
  $('di-enterrar').onchange = () => { guardar(); pintarDisenador(); };
  $('di-copias').oninput = e => {
    if (!grupo.size) return;
    for (const o of elegidos()) if (o.planta) o.copias = +e.target.value;
    $('di-copias-v').textContent = e.target.value;
    dibujar('di-vista', colorVista(), [...grupo]);
  };
  $('di-copias').onchange = () => { guardar(); pintarDisenador(); };
  // Color de lo elegido (uno, varios o toda la especie): Color = saturación, Brillo y Tono. Se guarda en o.color.
  const COLOR = { sat: [100, v => `${v} %`], brillo: [100, v => `${v} %`], tono: [0, v => `${v > 0 ? '+' : ''}${v}°`] };
  function pintarColor(o) {
    for (const [k, [base, texto]] of Object.entries(COLOR)) {
      const v = o.color?.[k] ?? base; $(`di-${k}`).value = v; $(`di-${k}-v`).textContent = texto(v);
    }
  }
  for (const [k, [base, texto]] of Object.entries(COLOR)) {
    $(`di-${k}`).oninput = e => {
      if (!grupo.size) return;
      const v = +e.target.value;
      for (const o of elegidos()) {
        o.color = { ...o.color, [k]: v };
        if (Object.entries(COLOR).every(([j, [b]]) => (o.color[j] ?? b) === b)) delete o.color; // de vuelta al original
      }
      $(`di-${k}-v`).textContent = texto(v);
      repintarEnVivo([...grupo]);
    };
    $(`di-${k}`).onchange = () => { guardar(); pintarDisenador(); };
  }
  $('di-color-0').onclick = () => cambiar(o => { delete o.color; });
  $('di-profundidad').onchange = () => {
    const d = diseno(); d.profundidad = d.profundidad === false; // undefined (encendida) ⇄ false
    if (d.profundidad) delete d.profundidad;
    guardar(); pintarDisenador();
    avisar(d.profundidad === false ? 'Profundidad apagada: todo con su color, atrás y adelante.' : 'Profundidad encendida: lo de atrás se ve un poco más oscuro, como en un acuario real.');
  };
  $('di-voltear').onclick = () => cambiar(o => { o.espejo = !o.espejo; });
  // Bloquear: lo bloqueado no se elige al tocarlo (el toque pasa a lo de atrás). Se dibuja igual; en el diseñador lleva un candado.
  $('di-bloquear').onclick = () => {
    const n = grupo.size; if (!n) return;
    for (const o of elegidos()) o.bloqueado = true;
    elegir(null); guardar(); pintarDisenador();
    avisar(`${n > 1 ? `${n} cosas bloqueadas` : 'Bloqueado'}: ya no se elige al tocarlo. Para soltarlo, usa el candado de abajo.`);
  };
  function pintarBloqueados() {
    const lista = diseno().objetos.filter(o => o.bloqueado);
    $('di-bloqueados').hidden = !lista.length;
    $('di-bloqueados-t').textContent = `Bloqueados (${lista.length})`;
    $('di-ver-candados').checked = verCandados;
    $('disenador').classList.toggle('ver-candados', verCandados);
    if (!lista.length) desbloqueando = false;
    $('di-candado').hidden = !lista.length; $('di-candado').setAttribute('aria-pressed', desbloqueando);
    $('disenador').classList.toggle('desbloqueando', desbloqueando);
    for (const o of lista) for (const el of $('di-vista').querySelectorAll(`[data-o="${o.id}"]`)) el.classList.add('bloq');
    $('di-bloqueados-lista').innerHTML = lista.map(o => `<div><button type="button" class="nombre-bloq" data-brillar="${o.id}">${escapar(nombreDe(o) || '')}</button>
      <button type="button" class="chip" data-desbloquear="${o.id}">Desbloquear</button></div>`).join('');
  }
  let verCandados = false, desbloqueando = false;
  // Candado de la barra: lo libre se apaga y lo bloqueado brilla; tocar uno lo desbloquea y lo elige.
  $('di-candado').onclick = () => {
    desbloqueando = !desbloqueando; pintarBloqueados();
    if (desbloqueando) avisar('Toca lo que quieres desbloquear. Toca el candado otra vez para salir.');
  };
  $('di-ver-candados').onchange = e => { verCandados = e.target.checked; pintarBloqueados(); };
  function desbloquear(id) {
    const o = diseno().objetos.find(z => z.id === id); if (!o) return;
    desbloqueando = false; delete o.bloqueado; elegir(o.id); guardar(); pintarDisenador(); brillar(o.id);
    avisar(`${nombreDe(o)} desbloqueado y elegido.`);
  }
  $('di-bloqueados-lista').addEventListener('click', e => {
    const n = e.target.closest('[data-brillar]');
    if (n) { $('di-vista').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return brillar(n.dataset.brillar); }
    const b = e.target.closest('[data-desbloquear]'); if (!b) return;
    const o = diseno().objetos.find(z => z.id === b.dataset.desbloquear); if (!o) return;
    delete o.bloqueado; elegir(o.id); guardar(); pintarDisenador();
    avisar(`${nombreDe(o)} desbloqueado y elegido.`);
  });
  $('di-desbloquear-todos').onclick = () => {
    for (const o of diseno().objetos) delete o.bloqueado;
    guardar(); pintarDisenador(); avisar('Todo desbloqueado.');
  };
  $('di-formas').addEventListener('click', e => {
    const b = e.target.closest('[data-forma]'); if (!b) return;
    const tipo = elegido()?.paisaje;
    cambiar(o => { if (o.paisaje === tipo) o.v = +b.dataset.forma; });
  });
  $('di-frente').onclick = () => cambiar(o => { o.orden = (o.orden || 0) + 1; });
  $('di-atras').onclick = () => cambiar(o => { o.orden = (o.orden || 0) - 1; });
  $('di-duplicar').onclick = () => {
    const copias = elegidos().map(o => ({ ...o, id: nuevoId(), x: Math.min(98, o.x + 8), v: (o.v || 0) + 1,
      ...(o.sobre && { sobre: { ...o.sobre, x: o.sobre.x > 30 ? o.sobre.x - 15 : o.sobre.x + 15 } }) }));
    if (!copias.length) return;
    diseno().objetos.push(...copias);
    sel = copias[0].id; grupo = new Set(copias.map(o => o.id)); guardar(); pintarDisenador();
  };
  $('di-borrar').onclick = () => {
    if (!grupo.size) return;
    // Las plantas unidas a una roca o tronco que se borra bajan a la arena, donde estaban.
    const objs = diseno().objetos, ctx = contexto();
    for (const o of objs) {
      const r = soporteDe(o, objs);
      if (r && grupo.has(r.id) && !grupo.has(o.id)) { o.x = apoyo(o, ctx).x; o.b = r.b; delete o.sobre; }
    }
    diseno().objetos = objs.filter(z => !grupo.has(z.id)); elegir(null); guardar(); pintarDisenador();
  };
  $('di-soltar').onclick = () => { elegir(null); varios = false; pintarDisenador(); };
  $('di-varios').onclick = () => { varios = !varios; pintarBarra(); avisar(varios ? 'Toca cada cosa que quieras sumar o quitar del grupo. Arrastra una y se mueven todas.' : 'Elegir varias: apagado.'); };
  $('di-especie').onclick = () => { // todas las matas de la misma especie (o rocas del mismo tipo)
    const o = elegido(); if (!o) return;
    grupo = new Set(diseno().objetos.filter(z => !z.bloqueado && (o.planta ? z.planta === o.planta : z.paisaje === o.paisaje)).map(z => z.id));
    pintarDisenador();
  };
  // ---------- Tocar y arrastrar ----------
  // Primer toque: elige (la página sigue pudiendo desplazarse). Con algo elegido, arrastrarlo lo mueve.
  // Así no se mueven plantas sin querer al desplazar la página.
  const alfas = new Map();
  /** ¿Hay imagen visible (no transparente) en ese punto? Considera giro y volteo. */
  function opaco(img, x, y) {
    if (!img.naturalWidth) return true;
    let m = alfas.get(img.src);
    if (!m) {
      const k = Math.min(1, 200 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0, c.width, c.height);
      m = { ctx, w: c.width, h: c.height }; alfas.set(img.src, m);
    }
    // Caja sin giro (offset*: no la cambian las transformaciones); object-fit: contain, apoyada abajo y centrada.
    const c = img.offsetParent.getBoundingClientRect();
    const r = { left: c.left + img.offsetLeft, top: c.top + img.offsetTop, width: img.offsetWidth, height: img.offsetHeight };
    const rot = (parseFloat(img.style.rotate) || 0) * Math.PI / 180;
    if (rot) { // deshacer el giro alrededor del centro de la base
      const px = r.left + r.width / 2, py = r.top + r.height, dx = x - px, dy = y - py;
      x = px + dx * Math.cos(-rot) - dy * Math.sin(-rot); y = py + dx * Math.sin(-rot) + dy * Math.cos(-rot);
    }
    const s = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight), llena = img.classList.contains('alf') || img.classList.contains('musgo'); // alfombra y musgo: llenan su caja
    const w = llena ? r.width : img.naturalWidth * s, h = llena ? r.height : img.naturalHeight * s, izq = r.left + (r.width - w) / 2, arriba = r.top + r.height - h;
    let u = (x - izq) / w; const v = (y - arriba) / h;
    if (u < 0 || u > 1 || v < 0 || v > 1) return false;
    if (img.style.transform.includes('scaleX(-1)')) u = 1 - u;
    return m.ctx.getImageData(Math.min(m.w - 1, u * m.w | 0), Math.min(m.h - 1, v * m.h | 0), 1, 1).data[3] > 40;
  }
  /** ¿Se puede elegir tocándolo? Lo bloqueado no: el toque pasa a lo que está detrás. */
  const elegible = el => el.dataset?.o && $('di-vista').contains(el) && !diseno().objetos.find(z => z.id === el.dataset.o)?.bloqueado;
  /** Qué hay bajo el dedo: primero donde se ve exacto; si no, a unos píxeles (ramas finas del Manzanita o Spider). */
  function bajoElDedo(x, y) {
    const pilas = document.elementsFromPoint(x, y).filter(elegible);
    const exacto = pilas.find(el => el.tagName !== 'IMG' || opaco(el, x, y));
    if (exacto) return exacto.dataset.o;
    const R = 9, cerca = [[R, 0], [-R, 0], [0, R], [0, -R], [R, R], [-R, -R], [R, -R], [-R, R]];
    for (const [dx, dy] of cerca) {
      const el = document.elementsFromPoint(x + dx, y + dy).find(z => elegible(z) && (z.tagName !== 'IMG' || opaco(z, x + dx, y + dy)));
      if (el) return el.dataset.o;
    }
    return null;
  }
  /** Todo lo visible bajo el dedo, de adelante hacia atrás (para pasar al de atrás tocando otra vez). Con incluirBloqueados, también lo bloqueado. */
  function todosBajoElDedo(x, y, incluirBloqueados = false) {
    return [...new Set(document.elementsFromPoint(x, y)
      .filter(el => (incluirBloqueados ? el.dataset?.o && $('di-vista').contains(el) : elegible(el)) && (el.tagName !== 'IMG' || opaco(el, x, y)))
      .map(el => el.dataset.o))];
  }
  const contexto = () => ({ largo: datos.acuario.largo, alto: datos.acuario.alto, catalogo: plantas, sustrato: diseno().sustrato, objetos: diseno().objetos, profundidad: diseno().profundidad !== false });
  /** Lo que se mueve: lo elegido (lo unido a sus rocas o troncos va con ellas solo). */
  const quienesSeMueven = () => elegidos().map(o => o.id);
  /**
   * Aplica un desplazamiento: dx en % del largo, dd en profundidad (0 a 1 = de atrás al frente), dy en % del alto (solo
   * para lo unido a una roca: sube o baja sobre ella). Todo queda en la arena: nada flota. Cerca del vidrio o del fondo,
   * se pega al borde (imán).
   */
  function mover(ids, { dx = 0, dd = 0, dy = 0 }) {
    const objs = diseno().objetos, ctx = contexto(), mueven = new Set(ids);
    for (const o of objs.filter(z => mueven.has(z.id))) {
      const r = soporteDe(o, objs);
      if (r) {
        if (mueven.has(r.id)) continue; // va con su roca o tronco
        const ap = apoyo(o, ctx), l = sobreDesdePunto(r, ap.x + dx, ap.y + dy, ctx);
        if (Math.abs(l.x) <= 70 && l.y >= -25 && l.y <= 125) o.sobre = { ...o.sobre, x: Math.round(Math.max(-50, Math.min(50, l.x))), y: Math.round(Math.max(0, Math.min(100, l.y))) };
        else { delete o.sobre; o.x = Math.min(100, Math.max(0, ap.x + dx)); o.b = bDe(profundidad(r.b) + dd); } // arrastrada lejos: se separa
        continue;
      }
      o.x = Math.min(100, Math.max(0, o.x + dx));
      let d = profundidad(o.b) + dd; if (d < 0.03) d = 0; if (d > 0.97) d = 1; o.b = bDe(d);
    }
  }
  /**
   * Redibuja solo lo que se mueve (y lo unido a ello), cambiando el estilo de sus imágenes: rápido y sin parpadeo.
   * Si no se puede (cambió cuántas piezas tiene), redibuja toda la vista.
   */
  let cuadro = 0;
  function repintarEnVivo(ids) {
    cancelAnimationFrame(cuadro);
    cuadro = requestAnimationFrame(() => {
      const vista = $('di-vista'), ctx = contexto(), todos = new Set(ids);
      for (const o of ctx.objetos) if (o.sobre && todos.has(o.sobre.id)) todos.add(o.id);
      for (const id of todos) {
        const o = ctx.objetos.find(z => z.id === id); if (!o) continue;
        const t = document.createElement('template'); t.innerHTML = dibujarObjeto(o, ctx);
        const nuevos = [...t.content.children], viejos = [...vista.querySelectorAll(`[data-o="${id}"], [data-s="${id}"]`)];
        if (nuevos.length !== viejos.length) return dibujar('di-vista', colorVista(), [...grupo]);
        viejos.forEach((el, i) => {
          const c = el.style.getPropertyValue('--c'); // color del marcador de imagen que falta
          el.setAttribute('style', nuevos[i].getAttribute('style') + (c ? `;--c:${c}` : ''));
        });
      }
    });
  }
  /** Si una epífita se suelta con el dedo sobre una roca o tronco (donde se ve), queda unida en ese punto. */
  function unirSiCaeEnRoca(id, caja, px, py) {
    const objs = diseno().objetos, o = objs.find(z => z.id === id), p = plantas.find(z => z.id === o?.planta);
    if (!p || p.zona !== 'epifita' || o.sobre) return;
    const el = document.elementsFromPoint(px, py).find(z => z.tagName === 'IMG' && z.dataset.o !== id && objs.find(r => r.id === z.dataset.o)?.paisaje && opaco(z, px, py));
    const r = el && objs.find(z => z.id === el.dataset.o); if (!r) return;
    const l = sobreDesdePunto(r, (px - caja.left) / caja.width * 100, (py - caja.top) / caja.height * 100, contexto());
    o.sobre = { id: r.id, x: Math.round(Math.max(-50, Math.min(50, l.x))), y: pegado(o, l.y), z: 0 };
    avisar(`${p.nombre} quedó unida a ${nombreDe(r)}: se mueve con ella. Arrástrala lejos para separarla.`);
  }
  function elegirConToque(id) {
    if (varios) {
      if (grupo.has(id) && grupo.size > 1) { grupo.delete(id); sel = [...grupo][0]; } // tocar de nuevo = quitar
      else { grupo.add(id); sel = id; }
    } else elegir(id);
    pintarDisenador();
  }

  // ---------- Habitantes: tocar uno y arrastrarlo, solo o con todo su grupo ----------
  // Su lugar se guarda en diseno.fauna, así que deshacer y rehacer funcionan igual que con las plantas.
  let arrastrePez = null;
  const especieDe = clave => clave.slice(0, clave.lastIndexOf('.'));
  const pecesElegidos = () => pez ? [...$('di-vista').querySelectorAll('.pez')].filter(el => pezGrupo ? especieDe(el.dataset.pez) === especieDe(pez) : el.dataset.pez === pez) : [];
  function pintarPez() {
    const mueven = pecesElegidos(); if (!mueven.length) pez = null;
    for (const el of mueven) { // su silueta tenue por encima de todo: se ve dónde está aunque lo tape una planta
      const f = el.cloneNode(); f.className = 'fantasma'; f.style.zIndex = 1500; el.after(f); el.classList.add('elegido');
    }
    $('di-pez').hidden = !pez; if (!pez) return;
    ubicarTiraPez();
    const { especie, cantidad } = seleccion().selH.find(x => x.especie.id === especieDe(pez));
    const lo = pezGrupo ? 'los' : 'lo';
    $('di-pez-t').textContent = `${especie.nombre}: arrástra${lo} sobre una planta y pása${lo} detrás o delante`;
    $('di-pez-grupo').hidden = cantidad < 2; $('di-pez-grupo').setAttribute('aria-pressed', pezGrupo);
  }
  /** En PC y tableta acostada va arriba del panel, como los controles de las plantas: bajo el dibujo quedaba fuera de la pantalla. */
  const conPanel = matchMedia('(min-width: 768px) and (orientation: landscape) and (min-height: 521px)');
  function ubicarTiraPez() {
    const t = $('di-pez'), enPanel = conPanel.matches && !inmersivo();
    if (enPanel === (t.parentElement === $('di-panel'))) return;
    if (enPanel) $('di-panel').prepend(t); else $('di-faltan').before(t);
  }
  conPanel.addEventListener('change', ubicarTiraPez);
  /** Fija dónde está cada habitante: al agregar o quitar uno, los demás no se mueven. */
  function fijarPeces() {
    const lugares = diseno().fauna ??= {};
    for (const { dataset: p } of $('di-vista').querySelectorAll('.pez')) lugares[p.pez] = { ...lugares[p.pez], x: +p.x, y: +p.y, rot: +p.rot, esp: p.esp === '1' };
    return lugares;
  }
  function agregarHabitante(id) {
    const lugares = fijarPeces(), n = datos.habitantes[id] = (datos.habitantes[id] || 0) + 1, nombre = especies(datos).find(h => h.id === id).nombre;
    delete lugares[`${id}.${n - 1}`]; // el nuevo, en su lugar automático
    const foto = fotoDe(datos, id), seVe = foto && n <= MAX_POR_ESPECIE;
    poniendo = null; pintarPoniendo(); elegir(null); varios = false; if (seVe) pez = `${id}.${n - 1}`;
    const ok = guardar(); pintarDisenador();
    if (ok) avisar(seVe ? '' : !foto ? `${nombre}: ya tienes ${n}. No sale en el dibujo porque no tiene foto; súbela en "Otro o subir foto".` : `${nombre}: ya tienes ${n}. En el dibujo salen ${MAX_POR_ESPECIE} como máximo.`);
  }
  $('di-pez-quitar').onclick = () => {
    const id = especieDe(pez), lugares = fijarPeces(), n = datos.habitantes[id];
    if (pezGrupo || n < 2) { delete datos.habitantes[id]; for (const k of Object.keys(lugares)) if (especieDe(k) === id) delete lugares[k]; }
    else { // los que siguen toman su número, cada uno con su lugar
      for (let i = +pez.slice(id.length + 1); i < n; i++) { const sig = lugares[`${id}.${i + 1}`]; if (sig) lugares[`${id}.${i}`] = sig; else delete lugares[`${id}.${i}`]; }
      datos.habitantes[id] = n - 1;
    }
    elegir(null); guardar(); pintarDisenador();
  };
  /** Cambia hacia dónde van los elegidos: cambio(datos actuales) → { rot, esp }. */
  function orientar(cambio) {
    const lugares = diseno().fauna ??= {};
    for (const { dataset: p } of pecesElegidos()) lugares[p.pez] = { ...lugares[p.pez], ...cambio({ rot: +p.rot, esp: p.esp === '1' }) };
    guardar(); pintarDisenador();
  }
  $('di-pez-voltear').onclick = () => { // en grupo, todos quedan mirando al mismo lado
    const esp = $('di-vista').querySelector(`[data-pez="${pez}"]`).dataset.esp !== '1';
    orientar(p => ({ esp, rot: p.esp === esp ? p.rot : -p.rot }));
  };
  for (const [id, g] of [['di-pez-izq', -15], ['di-pez-der', 15]]) $(id).onclick = () => orientar(p => ({ rot: (p.rot + g + 540) % 360 - 180 }));
  /** Pasa a los elegidos detrás (-1) o delante (1) de lo primero que se les encima. El grupo cruza junto, como un solo cardumen. */
  function pasarPez(hacia) {
    const imgs = [...$('di-vista').querySelectorAll('img[data-o]')].map(el => ({ el, id: el.dataset.o, z: +el.style.zIndex, r: el.getBoundingClientRect() }));
    const peces = pecesElegidos().map(el => ({ el, k: el.dataset.pez, z: +el.style.zIndex })), encima = peces.flatMap(({ el, z }) => {
      const r = el.getBoundingClientRect(), puntos = [0.15, 0.4, 0.65, 0.85].flatMap(u => [0.3, 0.5, 0.7].map(v => [r.left + r.width * u, r.top + r.height * v]));
      return imgs.filter(i => (hacia < 0 ? i.z <= z : i.z > z) && i.r.left < r.right && i.r.right > r.left && i.r.top < r.bottom && i.r.bottom > r.top && puntos.some(([x, y]) => opaco(i.el, x, y)));
    });
    const extremo = hacia < 0 ? Math.max : Math.min, limite = hacia < 0 ? Math.min : Math.max, nueva = pasarCapa(extremo(...peces.map(p => p.z)), encima, hacia);
    if (nueva === null) return avisar(hacia < 0 ? 'Ahí ya no hay nada por cruzar. Arrástralo encima de la planta y toca "Detrás".' : 'Ahí ya está delante de todo.');
    avisar('');
    const lugares = fijarPeces(); for (const { k, z } of peces) lugares[k].z = limite(z, nueva);
    guardar(); pintarDisenador();
  }
  $('di-pez-atras').onclick = () => pasarPez(-1); $('di-pez-adelante').onclick = () => pasarPez(1);
  $('di-pez-grupo').onclick = () => { pezGrupo = !pezGrupo; pintarDisenador(); };
  $('di-pez-listo').onclick = () => { elegir(null); pintarDisenador(); };
  /** El habitante más cercano al dedo, con un margen para los muy chicos. Si uno elegido está ahí, gana. */
  function pezBajoElDedo(x, y) {
    const mueven = new Set(pecesElegidos());
    return [...$('di-vista').querySelectorAll('.pez')].map(el => {
      const r = el.getBoundingClientRect(), dx = Math.abs(x - r.left - r.width / 2), dy = Math.abs(y - r.top - r.height / 2);
      return { el, d: Math.hypot(dx, dy) - (mueven.has(el) ? 1000 : 0), dentro: dx <= Math.max(r.width / 2, 14) && dy <= Math.max(r.height / 2, 12) };
    }).filter(z => z.dentro).sort((a, b) => a.d - b.d)[0]?.el;
  }
  function moverPez(e) {
    const r = arrastrePez, lim = (v, a, b) => Math.min(Math.max(v, a), b);
    // El tope es para el grupo entero: en los bordes el cardumen se detiene sin aplastarse.
    const dx = lim((e.clientX - r.x0) / r.caja.width * 100, Math.max(...r.piezas.map(p => p.w / 2 - p.x)), Math.min(...r.piezas.map(p => 100 - p.w / 2 - p.x)));
    const dy = lim((e.clientY - r.y0) / r.caja.height * 100, Math.max(...r.piezas.map(p => p.h + 4 - p.y)), Math.min(...r.piezas.map(p => 99 - p.y)));
    for (const p of r.piezas) { p.el.style.left = `${p.x + dx - p.w / 2}%`; p.el.style.bottom = `${100 - p.y - dy}%`; }
    r.dx = dx; r.dy = dy;
  }
  function soltarPez(e) {
    const r = arrastrePez; arrastrePez = null;
    if (!r.movio) { // tocar otra vez sin arrastrar: elegir la planta, roca o tronco que está detrás
      const id = todosBajoElDedo(e.clientX, e.clientY)[0]; if (!id) return;
      elegir(id); return pintarDisenador();
    }
    const lugares = diseno().fauna ??= {}, red = v => Math.round(v * 10) / 10;
    for (const p of r.piezas) lugares[p.el.dataset.pez] = { ...lugares[p.el.dataset.pez], x: red(p.x + r.dx), y: red(p.y + r.dy) };
    guardar(); pintarDisenador();
  }

  let arrastre = null;
  $('di-vista').addEventListener('contextmenu', e => e.preventDefault()); // sin menú de copiar/descargar al mantener el dedo
  $('di-vista').addEventListener('pointerdown', e => {
    if (poniendo) {
      e.preventDefault();
      const caja = $('di-vista').querySelector('.vista-frontal').getBoundingClientRect();
      const x = (e.clientX - caja.left) / caja.width * 100, y = (e.clientY - caja.top) / caja.height * 100, objs = diseno().objetos;
      const rid = esEpifita(poniendo) && todosBajoElDedo(e.clientX, e.clientY, true).find(k => objs.find(z => z.id === k)?.paisaje);
      const r = rid && objs.find(z => z.id === rid);
      return ponerEn(x, profundidadDesdeToque(diseno().sustrato, x, y, datos.acuario.alto), r, r && sobreDesdePunto(r, x, y, contexto()));
    }
    const candado = e.target.closest?.('[data-candado]');
    if (candado) { e.preventDefault(); return desbloquear(candado.dataset.candado); }
    if (desbloqueando) { // solo lo bloqueado se puede tocar; fuera de eso, sale del modo
      e.preventDefault();
      const id = todosBajoElDedo(e.clientX, e.clientY, true).find(k => diseno().objetos.find(z => z.id === k)?.bloqueado);
      if (id) return desbloquear(id);
      desbloqueando = false; pintarBloqueados(); return avisar('Ahí no hay nada bloqueado.');
    }
    if (uniendo) { // tocar la roca o tronco donde va la planta, en el punto exacto
      e.preventDefault();
      const objs = diseno().objetos, esPaisaje = k => objs.find(z => z.id === k)?.paisaje;
      const id = todosBajoElDedo(e.clientX, e.clientY, true).find(esPaisaje) || [bajoElDedo(e.clientX, e.clientY)].find(esPaisaje);
      if (!id) return avisar('Ahí no hay roca ni tronco. Toca una roca o tronco, o cancela con el botón.');
      const r = objs.find(z => z.id === id), caja = $('di-vista').querySelector('.vista-frontal').getBoundingClientRect();
      return unirA(r, sobreDesdePunto(r, (e.clientX - caja.left) / caja.width * 100, (e.clientY - caja.top) / caja.height * 100, contexto()));
    }
    // Si lo elegido está bajo el dedo (aunque tenga algo encima), este toque es para él: arrastrar o pasar al de atrás.
    const pila = todosBajoElDedo(e.clientX, e.clientY);
    const elPez = !varios && !pila.includes(sel) && pezBajoElDedo(e.clientX, e.clientY);
    if (elPez) {
      const mueven = pecesElegidos();
      if (!mueven.includes(elPez)) { elegir(null); pez = elPez.dataset.pez; return pintarDisenador(); } // primer toque: solo elegir
      const num = (el, k) => parseFloat(el.style[k]);
      arrastrePez = { x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, movio: false, caja: $('di-vista').querySelector('.vista-frontal').getBoundingClientRect(),
        piezas: [...mueven, ...$('di-vista').querySelectorAll('.fantasma')].map(el => ({ el, x: +el.dataset.x, y: +el.dataset.y, w: num(el, 'width'), h: num(el, 'height') })) };
      try { $('di-vista').setPointerCapture(e.pointerId); } catch { /* puntero ya liberado */ }
      return e.preventDefault();
    }
    const id = !varios && pila.includes(sel) ? sel : pila[0] || bajoElDedo(e.clientX, e.clientY);
    if (!id) { if ((grupo.size || pez) && !varios) { elegir(null); pintarDisenador(); } return; }
    if (!grupo.has(id) || varios) return elegirConToque(id); // primer toque: solo elegir
    sel = id;
    const caja = $('di-vista').querySelector('.vista-frontal').getBoundingClientRect();
    arrastre = { ids: quienesSeMueven(), x0: e.clientX, y0: e.clientY, caja, movio: false, antes: structuredClone(diseno().objetos) };
    try { $('di-vista').setPointerCapture(e.pointerId); } catch { /* puntero ya liberado */ }
    e.preventDefault();
  });
  /**
   * Arrastre en vivo: se recalcula desde el inicio (sin errores acumulados) y se dibuja como quedará: lo que ves es lo que queda.
   * De lado sigue al dedo; hacia arriba/abajo, todo el alto de la vista equivale a ir del frente al fondo (suave).
   */
  const pasoFrente = e => {
    const r = arrastre, dx = e.clientX - r.x0, dy = e.clientY - r.y0;
    diseno().objetos = structuredClone(r.antes);
    mover(r.ids, { dx: dx / r.caja.width * 100, dd: dy / r.caja.height, dy: dy / r.caja.height * 100 });
  };
  $('di-vista').addEventListener('pointermove', e => {
    if (arrastrePez) {
      if (Math.abs(e.clientX - arrastrePez.x0) + Math.abs(e.clientY - arrastrePez.y0) > 4) arrastrePez.movio = true;
      return arrastrePez.movio && moverPez(e);
    }
    if (!arrastre) return;
    if (Math.abs(e.clientX - arrastre.x0) + Math.abs(e.clientY - arrastre.y0) > 4) arrastre.movio = true;
    if (!arrastre.movio) return;
    pasoFrente(e);
    repintarEnVivo(arrastre.ids);
  });
  const soltar = e => {
    if (arrastrePez) return soltarPez(e);
    if (!arrastre) return;
    const { ids, caja, movio, antes } = arrastre;
    if (!movio) { // tocar otra vez sin arrastrar: elegir lo que está detrás (p. ej. un tronco tapado por su helecho)
      arrastre = null; diseno().objetos = antes;
      const pila = todosBajoElDedo(e.clientX, e.clientY);
      if (!varios && pila.length > 1) { elegir(pila[(pila.indexOf(sel) + 1) % pila.length]); pintarDisenador(); avisar(`Elegido: ${nombreDe(elegido())}. Toca otra vez para pasar al de atrás.`); }
      return;
    }
    if (e.type === 'pointerup') pasoFrente(e);
    arrastre = null;
    cancelAnimationFrame(cuadro);
    if (ids.length === 1) unirSiCaeEnRoca(ids[0], caja, e.clientX, e.clientY);
    guardar(); pintarDisenador();
  };
  $('di-vista').addEventListener('pointerup', soltar);
  $('di-vista').addEventListener('pointercancel', soltar);

  // ---------- Zoom de la vista frontal (1× a 4×) ----------
  // La vista se hace más ancha dentro de una caja que se desplaza: tocar, elegir y arrastrar funcionan igual a cualquier zoom.
  // Un dedo: elegir y arrastrar. Dos dedos: pellizcar para acercar y mover para desplazarse. Se olvida al cerrar el diseñador.
  const ZOOM_MAX = 4, PASOS_ZOOM = [1, 1.5, 2, 3, 4];
  let zoom = 1;
  const cajaZoom = $('di-zoom-caja');
  /** Cambia el zoom dejando quieto el punto (px, py) de la pantalla (por defecto, el centro de la caja). */
  function ponerZoom(z, px, py) {
    const caja = cajaZoom.getBoundingClientRect(), vista = $('di-vista');
    z = Math.round(Math.min(ZOOM_MAX, Math.max(1, z)) * 100) / 100;
    if (z === zoom && z !== 1) return;
    px ??= caja.left + caja.width / 2; py ??= caja.top + caja.height / 2;
    // Punto del dibujo bajo (px, py), en px del dibujo a zoom 1 (el dibujo puede estar centrado en la caja).
    const antes = vista.getBoundingClientRect(), fx = (px - antes.left) / zoom, fy = (py - antes.top) / zoom;
    if (zoom === 1 && z > 1) cajaZoom.style.height = `${cajaZoom.offsetHeight}px`; // la ventana conserva el alto de 1×
    zoom = z;
    vista.style.setProperty('--zoom', z);
    if (z === 1) { cajaZoom.style.height = ''; cajaZoom.scrollTo(0, 0); }
    else { const d = vista.getBoundingClientRect(); cajaZoom.scrollLeft += d.left + fx * z - px; cajaZoom.scrollTop += d.top + fy * z - py; }
    $('di-zoom-v').textContent = `${Math.round(z * 10) / 10}×`.replace('.', ',');
    $('di-zoom-menos').disabled = z <= 1; $('di-zoom-mas').disabled = z >= ZOOM_MAX; $('di-zoom-ajustar').disabled = z === 1;
    tactil();
  }
  /** Gestos del navegador sobre el dibujo: con algo elegido, ninguno (el dedo lo mueve); si no, desplazar (y con zoom, también de lado). */
  function tactil() {
    $('di-vista').style.touchAction = grupo.size || pez ? 'none' : zoom > 1 ? 'pan-x pan-y' : 'pan-y';
  }
  $('di-zoom-mas').onclick = () => ponerZoom(PASOS_ZOOM.find(z => z > zoom + 0.01) || ZOOM_MAX);
  $('di-zoom-menos').onclick = () => ponerZoom([...PASOS_ZOOM].reverse().find(z => z < zoom - 0.01) || 1);
  $('di-zoom-ajustar').onclick = () => ponerZoom(1);
  // Pellizco: se escuchan los dedos antes que el arrastre (fase de captura); con dos dedos, el arrastre se cancela.
  const dedos = new Map();
  let pellizco = null, eleccionAntes = null; // lo elegido antes del primer dedo: un pellizco no elige nada

  const datosPellizco = () => {
    const [a, b] = [...dedos.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  cajaZoom.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    // Primer dedo de un toque nuevo: olvidar dedos cuyo "levantar" se perdió (p. ej. el dibujo se redibujó bajo el dedo); si no, un toque se toma por pellizco.
    if (e.isPrimary) { dedos.clear(); pellizco = null; }
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.size === 1) { eleccionAntes = { sel, grupo: new Set(grupo), pez, pezGrupo }; return; }
    e.stopPropagation(); e.preventDefault();
    if (arrastre) { diseno().objetos = arrastre.antes; arrastre = null; cancelAnimationFrame(cuadro); }
    arrastrePez = null;
    if (eleccionAntes && (eleccionAntes.sel !== sel || eleccionAntes.grupo.size !== grupo.size || eleccionAntes.pez !== pez)) ({ sel, grupo, pez, pezGrupo } = eleccionAntes);
    pintarDisenador();
    const p = datosPellizco();
    pellizco = { d0: p.d, z0: zoom, x: p.x, y: p.y };
    for (const id of dedos.keys()) try { cajaZoom.setPointerCapture(id); } catch { /* */ }
  }, true);
  cajaZoom.addEventListener('pointermove', e => {
    if (!dedos.has(e.pointerId)) return;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!pellizco || dedos.size < 2) return;
    e.stopPropagation();
    const p = datosPellizco();
    ponerZoom(pellizco.z0 * p.d / pellizco.d0, p.x, p.y);
    cajaZoom.scrollLeft -= p.x - pellizco.x; cajaZoom.scrollTop -= p.y - pellizco.y; // mover con los dos dedos
    pellizco.x = p.x; pellizco.y = p.y;
  }, true);
  const quitarDedo = e => {
    if (!dedos.delete(e.pointerId)) return;
    if (pellizco) { e.stopPropagation(); if (!dedos.size) pellizco = null; }
  };
  cajaZoom.addEventListener('pointerup', quitarDedo, true);
  cajaZoom.addEventListener('pointercancel', quitarDedo, true);
  // Rueda del mouse (o pellizco del trackpad) sobre el dibujo = zoom. De lado sigue desplazando; alejar a 1× deja bajar la página.
  cajaZoom.addEventListener('wheel', e => {
    if (!e.ctrlKey && (Math.abs(e.deltaX) > Math.abs(e.deltaY) || (zoom <= 1 && e.deltaY > 0))) return;
    e.preventDefault();
    ponerZoom(zoom * Math.exp(-e.deltaY / 200), e.clientX, e.clientY);
  }, { passive: false });
  // PC: al pasar el mouse sobre una planta, roca o tronco, su nombre.
  let cuadroNombre = 0;
  $('di-vista').addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons || arrastre || arrastrePez) { $('di-nombre').hidden = true; return; }
    cancelAnimationFrame(cuadroNombre);
    cuadroNombre = requestAnimationFrame(() => {
      const id = todosBajoElDedo(e.clientX, e.clientY, true)[0], o = id && diseno().objetos.find(z => z.id === id);
      $('di-nombre').hidden = !o;
      if (!o) return;
      $('di-nombre').textContent = nombreDe(o) + (o.bloqueado ? ' · bloqueada' : '');
      Object.assign($('di-nombre').style, { left: `${Math.min(e.clientX + 14, innerWidth - $('di-nombre').offsetWidth - 8)}px`, top: `${e.clientY + 16}px` });
    });
  });
  $('di-vista').addEventListener('pointerleave', () => { cancelAnimationFrame(cuadroNombre); $('di-nombre').hidden = true; });
  // PC: Supr = borrar, flechas = mover un poco (Shift = más), Ctrl+Z / Ctrl+Y = deshacer/rehacer, Esc = soltar.
  let teclaMovio = false;
  addEventListener('keydown', e => {
    if ($('disenador').hidden || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (ctrl && (k === 'z' || k === 'y')) { e.preventDefault(); return $(k === 'y' || e.shiftKey ? 'di-rehacer' : 'di-deshacer').click(); }
    if (ctrl || e.altKey) return;
    if (e.key === 'Escape') {
      if (poniendo) { poniendo = null; pintarPoniendo(); } else if (grupo.size || uniendo || pez) { elegir(null); pintarDisenador(); } else return;
      return e.preventDefault();
    }
    if (pez && (e.key === 'Delete' || e.key === 'Supr')) { e.preventDefault(); return $('di-pez-quitar').click(); }
    if (!grupo.size) return;
    if (e.key === 'Delete' || e.key === 'Supr') { e.preventDefault(); return $('di-borrar').click(); }
    const paso = pasoTecla(e.key, e.shiftKey); if (!paso) return;
    e.preventDefault();
    mover(quienesSeMueven(), paso); repintarEnVivo(quienesSeMueven()); teclaMovio = true;
  });
  addEventListener('keyup', e => {
    if (!teclaMovio || !pasoTecla(e.key)) return;
    teclaMovio = false; guardar(); pintarDisenador(); // se guarda al soltar la flecha: un solo paso para deshacer
  });
  // Al girar la pantalla (cambia el ancho, no solo la barra del navegador): se rehace la caja y se conserva el zoom y lo que se veía al centro.
  let anchoAntes = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth === anchoAntes) return;
    anchoAntes = innerWidth;
    if (zoom <= 1 || $('disenador').hidden) return;
    const z = zoom, v = $('di-vista').getBoundingClientRect(), c = cajaZoom.getBoundingClientRect();
    const fx = (c.left + c.width / 2 - v.left) / v.width, fy = (c.top + c.height / 2 - v.top) / v.height;
    ponerZoom(1);
    requestAnimationFrame(() => {
      ponerZoom(z);
      const v2 = $('di-vista').getBoundingClientRect(), c2 = cajaZoom.getBoundingClientRect();
      cajaZoom.scrollLeft += v2.left + fx * v2.width - (c2.left + c2.width / 2);
      cajaZoom.scrollTop += v2.top + fy * v2.height - (c2.top + c2.height / 2);
    });
  });

  // ---------- Pantalla completa (celular acostado o botón "Pantalla completa"): solo el dibujo y una barra flotante ----------
  // Agregar, la tarjeta de edición (al lado contrario de lo elegido) y la vista de arriba flotan y se mueven desde ⋮⋮.
  const inmersivo = () => acostado.matches || !!document.fullscreenElement;
  let panelInm = '', mapaAbierto = false;   // panelInm: '' | 'agregar' | 'editar' | 'mas'
  const posiciones = {};                     // dónde dejó el usuario la barra, la tarjeta y el mapa (mientras el diseñador está abierto)
  const lugarArriba = $('di-arriba').parentNode;
  function pintarInmersivo() {
    const si = inmersivo(), fs = !!document.fullscreenElement, puede = !instalada() && !!document.documentElement.requestFullscreen;
    document.documentElement.classList.toggle('inmersivo', si);
    $('di-completa').hidden = !puede || si;
    $('di-b-completa').hidden = !puede;
    $('di-b-completa').querySelector('use').setAttribute('href', fs ? '#i-reducir' : '#i-completa');
    $('di-b-completa').setAttribute('aria-label', fs ? 'Salir de pantalla completa' : 'Pantalla completa');
    if (!si) { panelInm = ''; cerrarMapa(); }
    for (const id of ['di-barra', 'di-panel', 'di-mapa']) colocar($(id), si);
    ubicarTiraPez(); pintarPanelInm();
  }
  function pintarPanelInm() {
    if (panelInm) $('disenador').dataset.panel = panelInm; else delete $('disenador').dataset.panel;
    for (const [id, k] of [['di-b-agregar', 'agregar'], ['di-b-editar', 'editar'], ['di-b-mas', 'mas']]) $(id).setAttribute('aria-pressed', panelInm === k);
    $('di-b-arriba').setAttribute('aria-pressed', mapaAbierto);
    ubicarTarjeta();
  }
  /** La tarjeta de edición va al lado contrario de lo elegido (si el usuario no la movió). */
  function ubicarTarjeta() {
    const t = $('di-panel'); t.classList.remove('izq', 'arriba', 'abajo');
    if (!inmersivo() || panelInm !== 'editar' || posiciones['di-panel']) return;
    const r = [...$('di-vista').querySelectorAll(`[data-o="${sel}"]`)].map(e => e.getBoundingClientRect()).filter(q => q.width);
    if (!r.length) return;
    const x = (Math.min(...r.map(q => q.left)) + Math.max(...r.map(q => q.right))) / 2, y = (Math.min(...r.map(q => q.top)) + Math.max(...r.map(q => q.bottom))) / 2;
    const lado = ladoTarjeta(x, y, innerWidth, innerHeight, Math.min(300, innerWidth * 0.42));
    if (lado !== 'der') t.classList.add(lado);
  }
  /** Pone el elemento donde lo dejó el usuario (o donde dice el CSS). */
  function colocar(el, si) {
    const p = si ? posiciones[el.id] : null;
    el.style.left = p?.x != null ? `${p.x}px` : ''; el.style.top = p?.y != null ? `${p.y}px` : '';
    el.style.right = el.style.bottom = p?.x != null ? 'auto' : '';
    el.style.width = p?.w ? `${p.w}px` : '';
  }
  /** Mover desde la agarradera (o agrandar desde la esquina, en el mapa). */
  function arrastrable(el, asa) {
    asa.addEventListener('pointerdown', e => {
      if (!inmersivo()) return;
      e.preventDefault(); e.stopPropagation();
      const r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top, redim = asa.classList.contains('redim');
      try { asa.setPointerCapture(e.pointerId); } catch { /* puntero ya liberado */ }
      const mover = ev => {
        const p = posiciones[el.id] = { x: r.left, y: r.top, ...posiciones[el.id] };
        if (redim) p.w = Math.round(Math.max(200, Math.min(innerWidth - p.x - 8, r.width + ev.clientX - e.clientX)));
        else { p.x = Math.round(Math.max(0, Math.min(innerWidth - r.width, ev.clientX - dx))); p.y = Math.round(Math.max(0, Math.min(innerHeight - r.height, ev.clientY - dy))); }
        el.classList.remove('izq', 'arriba', 'abajo');
        colocar(el, true);
      };
      const fin = () => { asa.removeEventListener('pointermove', mover); asa.removeEventListener('pointerup', fin); asa.removeEventListener('pointercancel', fin); };
      asa.addEventListener('pointermove', mover); asa.addEventListener('pointerup', fin); asa.addEventListener('pointercancel', fin);
    });
  }
  arrastrable($('di-barra'), $('di-barra').querySelector('.agarradera'));
  arrastrable($('di-panel'), $('di-panel').querySelector('.agarradera'));
  arrastrable($('di-mapa'), $('di-mapa').querySelector('.agarradera'));
  arrastrable($('di-mapa'), $('di-mapa').querySelector('.redim'));
  function abrirMapa() { mapaAbierto = true; $('di-mapa-cuerpo').append($('di-arriba')); $('di-mapa').hidden = false; colocar($('di-mapa'), true); pintarPanelInm(); }
  function cerrarMapa() { if (!mapaAbierto) return; mapaAbierto = false; lugarArriba.insertBefore($('di-arriba'), $('di-malla')); $('di-mapa').hidden = true; pintarPanelInm(); }
  const abrirPanel = k => { if (panelInm !== k) elegir(null); panelInm = panelInm === k ? '' : k; pintarDisenador(); };
  $('di-b-listo').onclick = () => $('di-listo').click();
  $('di-b-agregar').onclick = () => abrirPanel('agregar');
  $('di-b-mas').onclick = () => abrirPanel('mas');
  $('di-b-editar').onclick = () => {
    if (!grupo.size) return avisar('Toca una planta, roca o tronco para editarla.');
    panelInm = panelInm === 'editar' ? '' : 'editar'; pintarPanelInm();
  };
  $('di-b-arriba').onclick = () => mapaAbierto ? cerrarMapa() : abrirMapa();
  $('di-mapa-cerrar').onclick = cerrarMapa;
  $('di-panel-cerrar').onclick = () => { if (panelInm === 'editar') { panelInm = ''; elegir(null); pintarDisenador(); } else { panelInm = ''; pintarPanelInm(); } };
  const pantallaCompleta = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => avisar('El navegador no dejó usar pantalla completa.'));
  };
  $('di-completa').onclick = pantallaCompleta;
  $('di-b-completa').onclick = pantallaCompleta;
  acostado.addEventListener('change', pintarInmersivo);
  document.addEventListener('fullscreenchange', pintarInmersivo);
  pintarInmersivo();

  // Vista desde arriba: tocar elige; con algo elegido, arrastrar lo mueve (de lado y hacia adelante/atrás).
  let arrastreArriba = null;
  $('di-arriba').addEventListener('contextmenu', e => e.preventDefault());
  $('di-arriba').addEventListener('pointerdown', e => {
    if (!e.target.closest('svg')) return; // los letreros y la leyenda no son acuario
    if (editandoMalla) return pincelar(e, true);
    if (poniendo) {
      const objs = diseno().objetos, a = datos.acuario, ancho = a.ancho || 40, svg = $('di-arriba').querySelector('svg').getBoundingClientRect();
      const xCm = (e.clientX - svg.left) * (a.largo + 4) / svg.width - 2, yCm = (e.clientY - svg.top) * (ancho + 4) / svg.height - 2;
      const rid = esEpifita(poniendo) && document.elementsFromPoint(e.clientX, e.clientY).map(z => z.closest?.('[data-o]')?.dataset.o).find(k => objs.find(z => z.id === k)?.paisaje);
      const r = rid && objs.find(z => z.id === rid), pa = r && PAISAJE.find(z => z.id === r.paisaje);
      return ponerEn(xCm / a.largo * 100, Math.min(1, Math.max(0, yCm / ancho)), r,
        r && { x: (xCm - r.x / 100 * a.largo) / (20 * pa.ancho * (r.escala || 1)) * 100 * (r.espejo ? -1 : 1), y: 60 });
    }
    if (uniendo) { // desde arriba: la planta queda a lo largo donde se tocó, a media altura
      const objs = diseno().objetos;
      const id = document.elementsFromPoint(e.clientX, e.clientY).map(z => z.closest?.('[data-o]')?.dataset.o).find(k => objs.find(z => z.id === k)?.paisaje);
      if (!id) return avisar('Ahí no hay roca ni tronco. Toca una roca o tronco, o cancela con el botón.');
      const r = objs.find(z => z.id === id), pa = PAISAJE.find(z => z.id === r.paisaje), a = datos.acuario;
      const svg = $('di-arriba').querySelector('svg').getBoundingClientRect(), xCm = (e.clientX - svg.left) * (a.largo + 4) / svg.width - 2;
      return unirA(r, { x: (xCm - r.x / 100 * a.largo) / (20 * pa.ancho * (r.escala || 1)) * 100 * (r.espejo ? -1 : 1), y: 60 });
    }
    const pila = [...new Set(document.elementsFromPoint(e.clientX, e.clientY).map(z => z.closest?.('[data-o]')?.dataset.o)
      .filter(id => id && !diseno().objetos.find(z => z.id === id)?.bloqueado))];
    if (!pila.length) return;
    const id = !varios && pila.includes(sel) ? sel : pila[0];
    if (!grupo.has(id) || varios) return elegirConToque(id);
    sel = id;
    const svg = $('di-arriba').querySelector('svg').getBoundingClientRect();
    const a = datos.acuario;
    arrastreArriba = { ids: quienesSeMueven(), x0: e.clientX, y0: e.clientY, cm: (a.largo + 4) / svg.width, antes: structuredClone(diseno().objetos), pila };
    try { $('di-arriba').setPointerCapture(e.pointerId); } catch { /* puntero ya liberado */ }
    e.preventDefault();
  });
  const pasoArriba = e => {
    const r = arrastreArriba, a = datos.acuario;
    diseno().objetos = structuredClone(r.antes); // se recalcula desde el inicio del arrastre: sin errores acumulados
    const dxCm = (e.clientX - r.x0) * r.cm, dyCm = (e.clientY - r.y0) * r.cm;
    mover(r.ids, { dx: dxCm / a.largo * 100, dd: dyCm / a.ancho }); // lo unido a una roca solo se corre a lo largo de ella
  };
  $('di-arriba').addEventListener('pointermove', e => {
    if (editandoMalla) return pincelar(e, false);
    if (!arrastreArriba) return;
    pasoArriba(e);
    pintarArriba();
    repintarEnVivo(arrastreArriba.ids);
  });
  const soltarArriba = e => {
    pincel.activo = false;
    if (!arrastreArriba) return;
    const { x0, y0, pila } = arrastreArriba;
    if (Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) <= 4) { // tocar otra vez sin arrastrar: el de abajo
      diseno().objetos = arrastreArriba.antes; arrastreArriba = null;
      if (pila.length > 1) { elegir(pila[(pila.indexOf(sel) + 1) % pila.length]); avisar(`Elegido: ${nombreDe(elegido())}. Toca otra vez para pasar al de abajo.`); }
      return pintarDisenador();
    }
    pasoArriba(e); arrastreArriba = null;
    guardar(); pintarDisenador();
  };
  $('di-arriba').addEventListener('pointerup', soltarArriba);
  $('di-arriba').addEventListener('pointercancel', soltarArriba);

  function pintarAvisos() {
    const a = datos.acuario, avisos = avisosDiseno(diseno().objetos, plantas, a.alto);
    if (sustratoMasAlto(diseno().sustrato) > ALTO_AVISO)
      avisos.push(`El sustrato pasa de ${ALTO_AVISO} cm en una zona: ${tipoSustrato(a) === 'aquasoil' ? 'el aquasoil muy alto' : 'la arena muy alta'} se compacta; usa rocas o bolsas de malla para sostenerlo.`);
    $('di-avisos-lista').innerHTML = avisos.map(x => `<p>${escapar(x)}</p>`).join('');
    $('di-avisos-t').textContent = `Recomendaciones (${avisos.length})`;
    $('di-avisos').hidden = !avisos.length;
    // Consejos de composición (suaves). La guía de tercios se puede ver mientras haga falta o esté encendida.
    const consejos = consejosComposicion(diseno().objetos, plantas, a.largo), tercios = $('di-vista').classList.contains('tercios');
    const conGuia = consejos.some(c => c.guia) || tercios;
    $('di-consejos-t').textContent = `Consejos de composición (${consejos.length})`;
    $('di-consejos-lista').innerHTML = consejos.map(c => `<p>${escapar(c.texto)}</p>`).join('') +
      (conGuia ? `<button type="button" class="chip" id="di-tercios" aria-pressed="${tercios}">${tercios ? 'Ocultar guía de tercios' : 'Ver guía de tercios'}</button>` : '');
    $('di-consejos').hidden = !consejos.length && !tercios;
  }
  $('di-consejos').addEventListener('click', e => {
    if (!e.target.closest('#di-tercios')) return;
    $('di-vista').classList.toggle('tercios'); pintarAvisos();
  });
  // ---------- Forma del sustrato ----------
  function pintarArriba() {
    const numeros = Object.entries(numerar(diseno().objetos)).map(([id, n]) => ({ n, p: plantas.find(z => z.id === id) })).filter(x => x.p);
    $('di-arriba').innerHTML = '<div class="sec orilla">Fondo del acuario</div>' + vistaSuperior({ acuario: datos.acuario, objetos: diseno().objetos, catalogo: plantas, seleccion: [...grupo],
      sustrato: diseno().sustrato, malla: editandoMalla ? { elegidos: [...puntos] } : null }) + '<div class="sec orilla">Frente (donde lo miras)</div>'
      + (editandoMalla || !numeros.length ? '' : `<div class="leyenda-arriba sec">${numeros.map(({ n, p }) => `<span><b style="background:${colorMancha(p)}">${n}</b>${escapar(p.nombre)}</span>`).join('')}</div>`);
  }
  /** Controles de atajo: altura al frente, cuánto más alto atrás (con la altura total) y la forma. */
  function pintarAtajos() {
    const s = diseno().sustrato, frente = s.frente ?? 3, atras = s.perfil === 'parejo' ? 0 : s.atras || 0;
    $('di-frente-alto').value = frente; $('di-frente-alto-v').textContent = `${frente} cm`;
    $('di-pendiente').value = atras;
    $('di-pendiente-v').textContent = atras ? `atrás ${frente + atras} cm (${frente} al frente + ${atras})` : '0 cm (parejo)';
    $('di-perfiles').innerHTML = PERFILES.map(x => `<button type="button" class="chip planta" data-perfil="${x.id}" aria-pressed="${!s.malla?.editada && (s.perfil || 'plano') === x.id}">${x.nombre}</button>`).join('');
  }
  /** Rehace la malla desde los atajos. Si se le dio forma a mano, pregunta antes de reemplazarla. */
  function aplicarAtajo(cambios) {
    const s = diseno().sustrato;
    if (s.malla?.editada && !confirm('¿Reemplazar la forma que le diste a mano al sustrato?')) { pintarAtajos(); return false; }
    Object.assign(s, cambios);
    s.malla = mallaDesde(s, datos.acuario.alto);
    return true;
  }
  /** Cambio en la malla: redibuja frente, arriba y la compra. */
  function mallaCambio(guardarYa = true) {
    dibujar('di-vista', colorVista(), [...grupo]); pintarArriba(); pintarSustratoCompra(); pintarMalla(); pintarAtajos(); pintarAvisos();
    if (guardarYa) guardar();
  }
  let editandoMalla = false, puntos = new Set(), tamPincel = 1;
  const PINCELES = [['Chico', 0], ['Mediano', 1], ['Grande', 2]];
  const pincel = { activo: false };
  function pintarMalla() {
    $('di-malla').hidden = !editandoMalla;
    $('di-malla-editar').textContent = editandoMalla ? 'Dando forma: usa la vista de arriba' : 'Dar forma a mano (vista de arriba)';
    if (!editandoMalla) return;
    $('di-pincel').innerHTML = PINCELES.map(([n, r]) => `<button type="button" class="chip planta" data-pincel="${r}" aria-pressed="${tamPincel === r}">${n}</button>`).join('');
    const m = diseno().sustrato.malla, alts = [...puntos].map(i => m.cm[i]);
    const max = altoMax(datos.acuario.alto);
    $('di-malla-alto').max = max;
    for (const id of ['di-malla-bajar', 'di-malla-subir', 'di-malla-alto', 'di-malla-quitar']) $(id).disabled = !puntos.size;
    if (alts.length) {
      const prom = alts.reduce((a, b) => a + b, 0) / alts.length, lo = Math.min(...alts), hi = Math.max(...alts);
      $('di-malla-alto').value = prom;
      $('di-malla-alto-v').textContent = lo === hi ? `${lo} cm` : `${Math.round(lo)}–${Math.round(hi)} cm`;
      $('di-malla-info').textContent = `${puntos.size} punto${puntos.size > 1 ? 's' : ''} elegido${puntos.size > 1 ? 's' : ''}. Mínimo ${ALTO_MIN} cm, máximo ${max} cm.`;
    } else {
      $('di-malla-alto-v').textContent = '–';
      $('di-malla-info').textContent = 'Toca o pasa el dedo por los puntos para elegir una zona. Más claro = más alto.';
    }
  }
  /** Elige los puntos de la malla bajo el dedo (con el tamaño de pincel). */
  function pincelar(e, inicio) {
    if (inicio) { pincel.activo = true; try { $('di-arriba').setPointerCapture(e.pointerId); } catch { /* */ } e.preventDefault(); }
    if (!pincel.activo) return;
    const svg = $('di-arriba').querySelector('svg'), caja = svg.getBoundingClientRect(), a = datos.acuario;
    const k = (a.largo + 4) / caja.width, x = (e.clientX - caja.left) * k - 2, y = (e.clientY - caja.top) * k - 2;
    const { cols, filas } = MALLA, paso = Math.max(a.largo / (cols - 1), a.ancho / (filas - 1));
    const radio = [0.55, 1.1, 1.9][tamPincel] * paso;
    const antes = puntos.size;
    for (let i = 0; i < cols * filas; i++) {
      const px = (i % cols) / (cols - 1) * a.largo, py = Math.floor(i / cols) / (filas - 1) * a.ancho;
      if (Math.hypot(px - x, py - y) <= radio) puntos.add(i);
    }
    if (puntos.size !== antes) { pintarArriba(); pintarMalla(); }
  }
  const cambiarZona = fn => {
    if (!puntos.size) return;
    const s = diseno().sustrato, max = altoMax(datos.acuario.alto), cm = [...s.malla.cm];
    for (const i of puntos) cm[i] = Math.round(Math.max(ALTO_MIN, Math.min(max, fn(cm[i]))) * 10) / 10;
    s.malla = { ...s.malla, cm, editada: true };
    mallaCambio();
  };
  $('di-malla-editar').onclick = () => {
    editandoMalla = !editandoMalla; puntos = new Set();
    if (editandoMalla) { elegir(null); pintarDisenador(); $('di-arriba').scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    else pintarDisenador();
  };
  $('di-malla-listo').onclick = () => { editandoMalla = false; puntos = new Set(); pintarDisenador(); };
  $('di-pincel').addEventListener('click', e => { const b = e.target.closest('[data-pincel]'); if (b) { tamPincel = +b.dataset.pincel; pintarMalla(); } });
  $('di-malla-subir').onclick = () => cambiarZona(v => v + 1);
  $('di-malla-bajar').onclick = () => cambiarZona(v => v - 1);
  $('di-malla-alto').oninput = e => { const v = +e.target.value; const s = diseno().sustrato; s.malla = { ...s.malla, cm: s.malla.cm.map((x, i) => puntos.has(i) ? v : x), editada: true }; mallaCambio(false); };
  $('di-malla-alto').onchange = () => guardar();
  $('di-malla-suavizar').onclick = () => {
    const s = diseno().sustrato;
    s.malla = { ...suavizar(s.malla, [...puntos]), editada: true };
    mallaCambio();
    avisar(puntos.size ? 'Zona suavizada.' : 'Todo el sustrato suavizado.');
  };
  $('di-malla-quitar').onclick = () => { puntos = new Set(); pintarArriba(); pintarMalla(); };

  /** Línea del sustrato en la lista de compras (se actualiza al mover la pendiente). */
  function pintarSustratoCompra() {
    const c = sustratoAComprar(datos.acuario, diseno().sustrato);
    $('di-compras-t').textContent = resumenCompras(listaCompras(diseno().objetos, plantas), c);
    $('di-sustrato-compra').innerHTML = `<div><b style="width: 22px">·</b><span style="flex: 1">Sustrato · ${escapar(c.nombre)}<br><span class="sec">${c.frente === c.atras ? `${c.frente} cm parejo` : `${c.frente} cm al frente, ${c.atras} cm atrás`} · ~${Math.round(c.litros)} L${c.kg ? ` (≈${Math.round(c.kg)} kg)` : ''} con 10 % extra</span></span><b class="num" style="text-align: right">${escapar(c.bolsas)}</b></div>`;
  }
  $('di-sustratos').addEventListener('click', e => {
    const b = e.target.closest('[data-sustrato]'); if (!b) return;
    datos.acuario.sustrato = b.dataset.sustrato;
    guardar(); pintarDisenador();
  });
  // Atajos del sustrato: rehacen la malla. Las plantas y rocas se apoyan en la nueva altura.
  $('di-pendiente').oninput = e => {
    const s = diseno().sustrato, atras = +e.target.value;
    if (!aplicarAtajo({ atras, perfil: atras && s.perfil === 'parejo' ? 'plano' : !atras ? 'parejo' : s.perfil })) return;
    mallaCambio(false);
  };
  $('di-pendiente').onchange = () => { guardar(); pintarDisenador(); };
  $('di-frente-alto').oninput = e => {
    if (!aplicarAtajo({ frente: +e.target.value })) return;
    mallaCambio(false);
  };
  $('di-frente-alto').onchange = () => { guardar(); pintarDisenador(); };
  $('di-perfiles').addEventListener('click', e => {
    const b = e.target.closest('[data-perfil]'); if (!b) return;
    const s = diseno().sustrato, perfil = b.dataset.perfil;
    // Si estaba parejo, darle una forma visible.
    if (!aplicarAtajo({ perfil, atras: perfil === 'parejo' ? s.atras : s.atras || 6 })) return;
    guardar(); pintarDisenador();
  });
  $('di-plantillas').innerHTML = PLANTILLAS.map(x =>
    `<button type="button" class="chip planta" data-plantilla="${x.id}" title="${escapar(x.nota)}">${escapar(x.nombre)}</button>`).join('');
  $('di-plantillas').addEventListener('click', e => {
    const b = e.target.closest('[data-plantilla]'); if (!b) return;
    const d = diseno(), x = PLANTILLAS.find(z => z.id === b.dataset.plantilla);
    if (d.objetos.length && !confirm(`¿Reemplazar tu diseño por el estilo ${x.nombre}? (${x.nota})`)) return;
    d.objetos = plantilla(x.id, seleccion().selP, datos.acuario, plantas); elegir(null);
    // Natural con tronco: la alfombra sigue la pendiente (si el sustrato está plano y no se le dio forma a mano).
    if (x.id === 'natural' && !d.sustrato.malla?.editada && (d.sustrato.atras || 0) < 4) aplicarAtajo({ perfil: 'plano', atras: 6 });
    guardar(); pintarDisenador();
    const agregadas = [...new Set(d.objetos.filter(o => o.planta && !datos.plantas.includes(o.planta)).map(o => plantas.find(p => p.id === o.planta)?.nombre))].filter(Boolean);
    avisar(`Estilo ${x.nombre} aplicado con tus plantas. Muévelo a tu gusto.` +
      (agregadas.length ? ` Para lograrlo agregué ${agregadas.join(', ')}: cámbialas por las tuyas si no las tienes.` : ''));
  });
  $('di-auto').onclick = () => {
    const d = diseno();
    if (d.objetos.length && !confirm('¿Reemplazar tu diseño por uno automático con tus plantas?')) return;
    d.objetos = automatico(); elegir(null); guardar(); pintarDisenador();
  };
  $('di-vaciar').onclick = () => {
    if (!confirm('¿Quitar todas las plantas, rocas y troncos del diseño? Los habitantes se quedan.')) return;
    diseno().objetos = []; elegir(null); guardar(); pintarDisenador();
  };
  $('di-listo').onclick = () => {
    $('disenador').hidden = true; $('nav').hidden = false; elegir(null);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    avisar(''); pintarAcuario(); mostrarPestana('t-acuario');
  };
  $('di-copiar').onclick = async () => {
    const c = listaCompras(diseno().objetos, plantas), a = datos.acuario;
    const texto = [`Lista para ${a.nombre} (${a.largo}×${a.ancho}×${a.alto} cm) · cantidades aproximadas`,
      ...c.plantas.map(x => `- ${x.nombre}: ${x.cantidad} ${x.unidad}`),
      ...c.hardscape.map(x => `- ${x.nombre}: ${x.cantidad} ${x.unidad} ${x.detalle}`),
      `- ${sustratoAComprar(a, diseno().sustrato).texto}`].join('\n');
    try { await navigator.clipboard.writeText(texto); avisar('Lista copiada: pégala en WhatsApp o en tus notas.'); }
    catch { prompt('Copia la lista:', texto); }
  };
  $('di-imagen').onclick = async () => {
    try {
      dibujar('di-vista', colorVista()); // sin el brillo de selección
      const blob = await imagenDeVista($('di-vista').querySelector('.vista-frontal'));
      pintarDisenador();
      const archivo = new File([blob], `${(datos.acuario.nombre || 'acuario').replace(/[^\w-]+/g, '-')}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [archivo] })) await navigator.share({ files: [archivo], title: datos.acuario.nombre });
      else { const u = URL.createObjectURL(blob); Object.assign(document.createElement('a'), { href: u, download: archivo.name }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
    } catch (e) { pintarDisenador(); if (e.name !== 'AbortError') avisar('No pude crear la imagen: ' + e.message, true); }
  };
  $('disenar').onclick = abrirDisenador;
  // Tocar el dibujo también abre el diseñador (en Acuario y en Luz): es lo primero que uno intenta.
  for (const id of ['ac-dibujo', 'vista']) { $(id).onclick = abrirDisenador; $(id).style.cursor = 'pointer'; $(id).title = 'Toca para editar el diseño'; }

  function mostrarBienvenida() {
    $('bienvenida').hidden = false; $('nav').hidden = true;
    document.querySelectorAll('main > section[id^="tab-"]').forEach(s => { s.hidden = true; });
    pintarBienvenida();
  }
  /** El acuario de la bienvenida lo hace el mismo diseñador: un estilo con plantas del catálogo. */
  function pintarBienvenida() {
    const acuario = { largo: 90, ancho: 45, alto: 45 }, sustrato = { perfil: 'plano', atras: 6, frente: 3 };
    sustrato.malla = mallaDesde(sustrato, acuario.alto);
    const suyas = ['rotala-blood-red', 'rotala-green', 'alternanthera', 'helecho-narrow', 'musgo-java', 'anubia-oscura', 'hc-cuba'].map(id => plantas.find(p => p.id === id)).filter(Boolean);
    $('bv-dibujo').innerHTML = vistaFrontal({ acuario, diseno: { version: 3, objetos: plantilla('natural', suyas, acuario, plantas), sustrato }, catalogo: plantas, colores: [80, 70, 60, 30] });
  }
  $('empezar').onclick = () => abrirRegistro(1);
  function pintarAcuario() {
    const a = datos.acuario; if (!a) return;
    $('titulo').textContent = a.nombre;
    $('ac-medidas').textContent = `${a.largo} × ${a.ancho} × ${a.alto} cm · ${litros(a)} L`;
    $('ac-tipo').textContent = `${TIPOS[a.tipo]} · ${SUSTRATOS[tipoSustrato(a)].nombre}`;
    const dias = Math.floor((new Date(hoyISO()) - new Date(a.fecha)) / DIA);
    $('ac-montaje').textContent = dias <= 0 ? 'Montado hoy · semana 1 de arranque'
      : `Montado hace ${dias} días · semana ${Math.floor(dias / 7) + 1}`;

    const { selP, selH } = seleccion();
    dibujar('ac-dibujo', obtenerColores());
    $('ac-plantas').innerHTML = selP.map(p => `<span>${escapar(p.nombre)}</span>`).join('')
      || '<span class="sec">Sin plantas registradas.</span>';
    $('ac-habitantes').innerHTML = selH.map(x => `<span>${x.cantidad} ${escapar(x.especie.nombre)}</span>`).join('') || '<span class="sec">Ninguno registrado.</span>';

    const r = selP.length ? recomendar(selP, selH.map(x => x.especie), { co2: a.tipo === 'co2', nuevo: false, sustrato: tipoSustrato(a), dias }) : null;
    const objetivo = r ? r.luz.horas : 7;
    const horasHoy = horasDeArranque(objetivo, Math.max(0, dias));
    const canales = r ? [r.luz.canales.rojo, r.luz.canales.verde, r.luz.canales.azul, r.luz.canales.uv] : [60, 60, 60, 20];
    const avisos = [...(r?.avisos || []), ...avisosDeGrupo(selH)];
    const semanasFaltan = Math.ceil((objetivo - horasHoy) / 0.5);

    const abierto = $('ac-detalles')?.open ?? false;
    $('ac-recomendacion').innerHTML = `
      <details id="ac-detalles" class="tarjeta plegable" ${abierto ? 'open' : ''}>
      <summary><span><h2>Recomendaciones</h2>
        <span class="sec num">Luz ${r ? r.luz.nivel.toLowerCase() : 'para ver'}, ${horasHoy.toLocaleString('es-MX')} h${r?.co2 ? ` · CO₂ ${r.co2.objetivo}` : ''}${avisos.length ? ` · ${avisos.length} aviso${avisos.length > 1 ? 's' : ''}` : ''}</span></span></summary>
      <div class="pila" style="gap: 12px; margin-top: 12px">
      <div class="pila" style="gap: 12px">
        <h2>Luz recomendada</h2>
        <div class="datos num">
          <div><span>Nivel</span><b>${r ? r.luz.nivel : 'Para ver'}</b></div>
          <div><span>Hoy</span><b>${horasHoy.toLocaleString('es-MX')} h</b></div>
          <div><span>Mezcla</span><b style="font-size: 13px; line-height: 1.6">${canales.join('·')}</b></div>
        </div>
        <span class="sec">${horasHoy < objetivo ? `Arranque: subirá 30 min por semana hasta ${objetivo} h (en ${semanasFaltan} semanas).` : `Horas de luz completa al día: ${objetivo} h.`}${r ? '' : ' Sin plantas, la luz es para ver.'}</span>
        <div class="fila">
          <button type="button" class="btn" id="usar-mezcla">Usar mezcla</button>
          <button type="button" class="btn" id="usar-horas">Usar horas</button>
        </div>
      </div>
      ${r?.co2 ? `<div class="pila" style="gap: 6px; border-top: 1px solid var(--linea); padding-top: 12px"><h2>CO₂ · ${r.co2.objetivo}</h2>
        <span class="sec">Prender ${r.co2.inicio}; apagar ${r.co2.fin}. ${r.co2.control}.</span></div>` : ''}
      ${r ? `<div class="pila" style="gap: 6px; border-top: 1px solid var(--linea); padding-top: 12px"><h2>Abonado</h2>
        <span class="sec">${[r.abonado.metodo, `Cambio de agua: ${r.abonado.cambioAgua}`, r.abonado.sustrato, r.abonado.extra].filter(Boolean).map(escapar).join('<br>')}</span></div>` : ''}
      ${avisos.length ? `<div class="nota-aviso" role="note">${avisos.map(x => `<p>${escapar(x)}</p>`).join('')}</div>` : ''}
      <p class="sec" style="margin: 0">Valores de partida de la comunidad, no una receta. Ajusta según cómo respondan tus plantas.</p>
      </div></details>`;
    $('usar-mezcla').onclick = () => alUsarMezcla(canales);
    $('usar-horas').onclick = () => alUsarHoras(horasHoy);
  }

  // ---------- Bitácora ----------
  $('bi-tipos').innerHTML = BITACORA.map(t => `<button type="button" class="mezcla" data-t="${t.id}" style="align-items:center;text-align:center;min-height:56px;justify-content:center"><b>${t.nombre}</b></button>`).join('');
  $('bi-tipos').addEventListener('click', e => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    const tipo = BITACORA.find(t => t.id === b.dataset.t);
    if (['nota', 'parametros'].includes(tipo.id) && !$('bi-detalle').value.trim()) { $('bi-detalle').focus(); return avisar(`Escribe primero el detalle y luego toca "${tipo.nombre}".`, true); }
    datos.bitacora.unshift({ id: Date.now(), tipo: tipo.id, fecha: Date.now(), detalle: $('bi-detalle').value.trim() });
    $('bi-detalle').value = ''; guardar(); pintarBitacora();
    avisar(`Anotado: ${tipo.nombre}.`);
  });
  $('bi-historial').addEventListener('click', e => {
    const b = e.target.closest('[data-borrar]'); if (!b) return;
    if (!confirm('¿Borrar esta anotación?')) return;
    datos.bitacora = datos.bitacora.filter(x => x.id !== +b.dataset.borrar); guardar(); pintarBitacora();
  });
  function pintarBitacora() {
    const fmt = f => new Date(f).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
    $('bi-resumen').innerHTML = BITACORA.filter(t => t.cada).map(t => {
      const ultimo = datos.bitacora.find(x => x.tipo === t.id);
      const dias = ultimo ? Math.floor((Date.now() - ultimo.fecha) / DIA) : null;
      const estado = dias === null ? '<span class="sec">sin registro</span>'
        : dias >= t.cada ? `<b style="color: var(--sol)">toca hoy</b> <span class="sec">(hace ${dias} días)</span>`
        : `<span class="sec">${dias ? `hace ${dias} día${dias > 1 ? "s" : ""}` : "hoy"} · cada ${t.cada} días</span>`;
      return `<div style="display:flex;justify-content:space-between;padding:4px 0"><span>${t.nombre}</span><span>${estado}</span></div>`;
    }).join('');
    $('bi-historial').innerHTML = datos.bitacora.slice(0, 50).map(x => {
      const t = BITACORA.find(b => b.id === x.tipo);
      return `<div><div style="flex:1"><div>${t ? t.nombre : x.tipo}</div>${x.detalle ? `<div class="sec">${escapar(x.detalle)}</div>` : ''}</div>
        <span class="sec">${fmt(x.fecha)}</span>
        <button type="button" class="chip" data-borrar="${x.id}" aria-label="Borrar anotación">Borrar</button></div>`;
    }).join('') || '<div class="sec">Todavía no hay anotaciones.</div>';
  }

  // Datos guardados por la versión anterior (sin diseño): arrancar con el automático.
  if (datos.acuario && !datos.diseno) { diseno().objetos = automatico(); guardar(); }
  pintarAcuario(); pintarBitacora();
  cargarFauna(); detectarVariantes();

  /** Fotos de habitantes que trae la app: aparecen solas al guardarlas como app/img/fauna/<id>.png. */
  async function cargarFauna() {
    await Promise.all(habitantes.map(h => new Promise(ok => {
      const i = new Image(), src = `img/fauna/${h.id}.png`;
      i.onload = () => { faunaApp.set(h.id, { src, p: i.naturalHeight / i.naturalWidth }); ok(); }; i.onerror = ok; i.src = src;
    })));
    if (!faunaApp.size) return;
    pintarAcuario(); if (!$('disenador').hidden) pintarDisenador();
    if (!$('registro').hidden) pintarHabitantes();
  }

  /**
   * Formas de cada roca o tronco: busca roca-dragon-2.png, -3.png… en app/img/paisaje/.
   * Así una forma nueva aparece sola, sin tocar el código (solo hay que guardarla con ese nombre).
   */
  async function detectarVariantes() {
    const existe = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(true); i.onerror = () => ok(false); i.src = src; });
    let cambio = false;
    await Promise.all(PAISAJE.map(async pa => {
      let n = 1;
      while (n < 9 && await existe(`img/paisaje/${pa.id}-${n + 1}.png`)) n++;
      if (n !== (pa.variantes || 1)) { pa.variantes = n; cambio = true; }
    }));
    // Silueta de cada forma: lo unido se apoya en la superficie real de la pieza, no en el borde de su caja.
    await Promise.all(PAISAJE.flatMap(pa => Array.from({ length: pa.variantes || 1 }, async (_, v) => {
      const ruta = archivoPaisaje(pa, v), img = new Image(); img.src = ruta;
      try { await img.decode(); } catch { return; }
      const k = Math.min(1, 200 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(img.naturalWidth * k)), height: Math.max(1, Math.round(img.naturalHeight * k)) });
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, c.width, c.height);
      ponerSilueta(ruta, siluetaDesdeAlfa(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height));
      cambio = true;
    })));
    if (cambio) { pintarAcuario(); if (!$('bienvenida').hidden) pintarBienvenida(); if (!$('disenador').hidden) pintarDisenador(); }
  }
  return { registrado: () => !!datos.acuario, abrirRegistro, mostrarBienvenida, dibujar, anotar: texto => { datos.bitacora.unshift({ id: Date.now(), tipo: 'nota', fecha: Date.now(), detalle: texto }); guardar(); pintarBitacora(); } };
}

/**
 * Dibuja la vista frontal (ya armada en el DOM) en un PNG: fondo, arena, sombras e imágenes en su orden de capas,
 * con giro y volteo, y al final la luz de la lámpara. Lo que falta (marcadores) no se dibuja.
 */
const imagenes = new Map();
const cargarImagen = src => imagenes.get(src) || imagenes.set(src, new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; })).get(src);
async function imagenDeVista(vista) {
  const W = vista.clientWidth, H = vista.clientHeight, k = Math.min(8, Math.max(2, 2400 / W)); // ~2400 px de ancho aunque la pantalla sea chica
  const c = Object.assign(document.createElement('canvas'), { width: W * k, height: H * k });
  const ctx = c.getContext('2d'); ctx.scale(k, k); ctx.imageSmoothingQuality = 'high';
  let g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#16262C'); g.addColorStop(1, '#0D1A1F');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const arena = vista.querySelector('.sustrato'), za = +getComputedStyle(arena).zIndex;
  const piezas = [...vista.querySelectorAll('img[data-o], img.pez, .sombra')].map((el, i) => ({ el, i, z: +getComputedStyle(el).zIndex || 0 }));
  piezas.push({ arena: true, z: za, i: -1 });
  piezas.sort((a, b) => a.z - b.z || a.i - b.i);
  await Promise.all(piezas.filter(p => p.el?.tagName === 'IMG').map(p => p.el.decode().catch(() => {})));
  const olas = await Promise.all(OLAS.map(u => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = u; })));
  for (const p of piezas) {
    if (p.arena) {
      const borde = (arena.dataset.borde || '0 78.5,100 78.5').split(',').map(p => p.split(' ').map(Number));
      const top = Math.min(...borde.map(p => p[1])) / 100 * H;
      const t = SUSTRATOS[arena.dataset.tipo] || SUSTRATOS.aquasoil;
      g = ctx.createLinearGradient(0, top, 0, H); t.colores.forEach((col, i) => g.addColorStop([0, 0.35, 1][i], col));
      ctx.save(); ctx.beginPath(); borde.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x / 100 * W, y / 100 * H));
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fillStyle = g; ctx.fill(); ctx.clip();
      // La foto del sustrato (como en pantalla: alta como la franja, repetida a lo largo, más oscura al frente);
      // si no carga, los mismos granitos que en pantalla.
      const foto = t.textura && await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = t.textura; });
      if (foto) {
        const alto = TEXTURA_CM / (+arena.dataset.alto || 45) * H, ancho = foto.naturalWidth * alto / foto.naturalHeight;
        for (let y = H - alto; y > top - alto; y -= alto) for (let x = 0; x < W; x += ancho) ctx.drawImage(foto, x, y, ancho, alto);
        g = ctx.createLinearGradient(0, top, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)');
        ctx.fillStyle = g; ctx.fillRect(0, top, W, H - top);
      } else for (const [x, y, r, color] of granos(arena.dataset.tipo, W, H - top)) {
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, top + y, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore(); continue;
    }
    const el = p.el, x = el.offsetLeft, y = el.offsetTop, w = el.offsetWidth, h = el.offsetHeight;
    if (el.classList.contains('sombra')) {
      ctx.save(); ctx.globalAlpha = +(el.style.opacity || 1); ctx.translate(x + w / 2, y + h / 2); ctx.scale(w / 2, h / 2);
      g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill(); ctx.restore(); continue;
    }
    if (!el.naturalWidth) continue;
    const alf = el.classList.contains('alf'), musgo = el.classList.contains('musgo');
    const s = Math.min(w / el.naturalWidth, h / el.naturalHeight), dw = alf || musgo ? w : el.naturalWidth * s, dh = alf || musgo ? h : el.naturalHeight * s;
    let fuente = el;
    if (alf) { // alfombra: la misma máscara que en pantalla (borde ondulado arriba, lados suaves)
      fuente = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(dw * k)), height: Math.max(1, Math.round(dh * k)) });
      const m = fuente.getContext('2d'), { width: mw, height: mh } = fuente;
      m.drawImage(el, 0, 0, mw, mh);
      m.globalCompositeOperation = 'destination-in';
      if (olas[+el.dataset.ola]) m.drawImage(olas[+el.dataset.ola], 0, 0, mw, mh);
      const lados = m.createLinearGradient(0, 0, mw, 0);
      lados.addColorStop(0, 'rgba(0,0,0,0)'); lados.addColorStop(0.14, '#000'); lados.addColorStop(0.86, '#000'); lados.addColorStop(1, 'rgba(0,0,0,0)');
      m.fillStyle = lados; m.fillRect(0, 0, mw, mh);
    }
    if (musgo) { // recortado con la silueta de su roca o tronco y bordes difuminados, como la máscara de pantalla
      fuente = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(dw * k)), height: Math.max(1, Math.round(dh * k)) });
      const m = fuente.getContext('2d'), { width: mw, height: mh } = fuente, [sw, sh, ox, oy] = el.dataset.mk.split(' ').map(Number);
      m.drawImage(el, 0, 0, mw, mh);
      m.globalCompositeOperation = 'destination-in';
      const pieza = await cargarImagen(el.dataset.mi);
      if (pieza) m.drawImage(pieza, ox * mw, oy * mh, sw * mw, sh * mh);
      m.translate(mw / 2, mh / 2); m.scale(mw / 2, mh / 2);
      const borde = m.createRadialGradient(0, 0, 0, 0, 0, 1); borde.addColorStop(0.55, '#000'); borde.addColorStop(1, 'rgba(0,0,0,0)');
      m.fillStyle = borde; m.fillRect(-1, -1, 2, 2);
    }
    ctx.save();
    const filtro = el.style.getPropertyValue('--f').trim(); if (filtro) ctx.filter = filtro; // color de la planta y profundidad
    ctx.translate(x + w / 2, y + h);                                   // base de la imagen
    ctx.rotate((parseFloat(el.style.rotate) || 0) * Math.PI / 180);
    if (el.style.transform.includes('scaleX(-1)')) ctx.scale(-1, 1);
    const ent = +el.dataset.ent || 0; // enterrada: lo de bajo la arena no se dibuja (como el clip-path de pantalla)
    if (ent) { ctx.beginPath(); ctx.rect(-w / 2, -h, w, h * (1 - ent)); ctx.clip(); }
    ctx.drawImage(fuente, -dw / 2, -dh, dw, dh);
    ctx.restore();
  }
  // Cómo cae la luz (las mismas capas SVG de pantalla: sombra que multiplica y rayos que suman) y, al final,
  // el color de la lámpara: la misma matriz que el filtro de la pantalla.
  for (const [svg, modo] of [[vista.querySelector('.luz-sombra'), 'multiply'], [vista.querySelector('.luz-rayos'), 'screen']]) {
    if (!svg) continue;
    const copia = svg.cloneNode(true); copia.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    copia.setAttribute('width', Math.round(W * k)); copia.setAttribute('height', Math.round(H * k)); copia.removeAttribute('style');
    const img = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null);
      i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copia)); });
    if (!img) continue;
    ctx.globalCompositeOperation = modo; ctx.globalAlpha = +(svg.style.opacity || 1);
    ctx.drawImage(img, 0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  const final = c, f = ctx;
  const m = (vista.dataset.luz || '').split(' ').map(Number);
  if (m.length === 20) {
    f.setTransform(1, 0, 0, 1, 0, 0);
    const datosPx = f.getImageData(0, 0, c.width, c.height);
    aplicarMatriz(datosPx.data, m); f.putImageData(datosPx, 0, 0);
  }
  return new Promise((ok, mal) => final.toBlob(b => b ? ok(b) : mal(new Error('sin imagen')), 'image/png'));
}
