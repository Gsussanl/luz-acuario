// Capa Bluetooth común. La interfaz solo usa: enlazar, reconectar, escribir, desconectar, alCambiar.
// Esta es la versión Web Bluetooth (Chrome Android / TWA). Una versión nativa (Capacitor) implementaría lo mismo.

const ESCRITURA = ['0000fff2', '0000ffe3', '0000ffe1']; // en el orden que prefiere la app oficial
const CODIGO = 0x4657; // "Manufacturer data" de las lámparas que entienden estos comandos (tipo 5746, ver PROTOCOLO.md)
const VERIFICADAS = 'lamparas-verificadas'; // ids que ya pasaron la revisión del modelo
const verificadas = () => { try { return JSON.parse(localStorage.getItem(VERIFICADAS)) || []; } catch { return []; } };
const espera = ms => new Promise(r => setTimeout(r, ms));
const bytes = h => new Uint8Array(h.match(/../g).map(b => parseInt(b, 16)));

export function crearBluetooth() {
  let dispositivo = null, car = null, cerradoPorUsuario = false;
  let cola = Promise.resolve();
  const oyentes = new Set();
  const avisar = estado => oyentes.forEach(f => f(estado));

  async function abrir() {
    avisar({ tipo: 'conectando', nombre: dispositivo.name });
    const gatt = await dispositivo.gatt.connect();
    car = null;
    for (const s of await gatt.getPrimaryServices()) {
      for (const c of await s.getCharacteristics()) {
        const orden = ESCRITURA.findIndex(p => c.uuid.startsWith(p));
        if (orden >= 0 && (!car || orden < car.orden)) car = { c, orden };
      }
    }
    if (!car) throw new Error('Conecté, pero esta lámpara no tiene dónde escribir. Puede que no sea compatible.');
    avisar({ tipo: 'conectada', nombre: dispositivo.name });
  }

  async function alDesconectar() {
    car = null;
    if (cerradoPorUsuario) return avisar({ tipo: 'desconectada' });
    // Reintentos cortos: la lámpara se cae si el celular se aleja o si otra app se le conecta.
    for (let i = 1; i <= 3; i++) {
      avisar({ tipo: 'reconectando', intento: i });
      await espera(1500 * i);
      try { await abrir(); return; } catch { /* siguiente intento */ }
    }
    avisar({ tipo: 'perdida' });
  }

  function preparar(d) {
    dispositivo = d;
    cerradoPorUsuario = false;
    dispositivo.addEventListener('gattserverdisconnected', alDesconectar);
  }

  return {
    disponible: () => !!navigator.bluetooth,
    alCambiar(f) { oyentes.add(f); return () => oyentes.delete(f); },
    conectada: () => !!car,

    /** ¿El navegador sabe filtrar por el código de la lámpara? Chrome y Edge sí; Bluefy (iPhone) no es seguro. */
    compruebaModelo: () => !!navigator.userAgentData?.brands?.some(b => b.brand === 'Chromium' && +b.version >= 92),

    /**
     * Abre el selector del navegador; solo muestra lámparas con el código conocido. Debe llamarse desde un toque del usuario.
     * porNombre: para cuando la persona ya vio el código en otra app; entonces el nombre tiene que ser el de una L900 Pro.
     */
    async enlazar({ porNombre = false } = {}) {
      const d = await navigator.bluetooth.requestDevice({
        filters: [{ namePrefix: 'B3.0', ...(!porNombre && { manufacturerData: [{ companyIdentifier: CODIGO }] }) }],
        optionalServices: [0xfff0, 0xffe0],
      });
      if (porNombre && !/^B3\.0-L900\s?pro/i.test(d.name || '')) throw Object.assign(new Error('Tu modelo todavía no es compatible. No se le mandó nada a la lámpara.'), { name: 'ModeloDesconocido' });
      try { localStorage.setItem(VERIFICADAS, JSON.stringify([...new Set([...verificadas(), d.id])])); } catch { /* modo privado */ }
      preparar(d);
      await abrir();
    },

    /** Lámpara ya autorizada en una visita anterior, si Chrome lo permite (getDevices). */
    async recordada() {
      if (!navigator.bluetooth?.getDevices) return null;
      const lista = await navigator.bluetooth.getDevices();
      return lista.find(d => verificadas().includes(d.id)) || null;
    },

    /** Reconecta a una lámpara recordada. Tras recargar, Chrome a veces no la "ve" hasta oír su anuncio: se espera hasta 8 s. */
    async reconectar(d) {
      preparar(d);
      try { await abrir(); } catch (e) {
        if (!d.watchAdvertisements) throw e;
        await new Promise((ok, mal) => {
          const ac = new AbortController();
          const t = setTimeout(() => { ac.abort(); mal(new Error('La lámpara no respondió. ¿Está encendida y cerca?')); }, 8000);
          d.addEventListener('advertisementreceived', () => { clearTimeout(t); ac.abort(); ok(); }, { once: true });
          d.watchAdvertisements({ signal: ac.signal }).catch(err => { clearTimeout(t); mal(err); });
        });
        await abrir();
      }
    },
    /** Chrome puede recordar la lámpara entre visitas (getDevices). En Android suele venir apagado. */
    recuerda: () => !!navigator.bluetooth?.getDevices,

    /** Escribe comandos en orden, uno a la vez. pausa = ms entre comandos (la app oficial usa 300–500). */
    escribir(lista, { pausa = 300 } = {}) {
      const p = cola.then(async () => {
        for (const h of lista) {
          if (!car) throw new Error('La lámpara no está conectada.');
          await car.c.writeValueWithoutResponse(bytes(h));
          if (pausa) await espera(pausa);
        }
      });
      cola = p.catch(() => {}); // un error no bloquea los siguientes envíos
      return p;
    },

    desconectar() {
      cerradoPorUsuario = true;
      dispositivo?.gatt?.disconnect();
    },
  };
}
