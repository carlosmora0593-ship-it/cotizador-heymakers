/* Compras de Restaurant: proveedores, insumos, lo que falta y pedidos (30 dic 2026).
   Aquí están las cuentas y el guardado; la pantalla está en compras.js.
   Se guarda aparte de las ventas, en la colección «abasto_v1»: las versiones anteriores de la app no la leen ni la borran.
   Cada cosa lleva su número de revisión: si dos equipos cambian lo mismo, se juntan los cambios y nadie encima al otro. */
(function (root) {
  'use strict';
  const COL = 'abasto_v1', COL_XML = 'abasto_xml_v1';
  const clon = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const canon = (v) => (v === undefined ? 'u' : v === null || typeof v !== 'object' ? JSON.stringify(v) : Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}');
  const num = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d || 0; };
  const r2 = (v) => Math.round((num(v) + 1e-9) * 100) / 100, r3 = (v) => Math.round((num(v) + 1e-9) * 1000) / 1000;
  const mas = (f, d) => { const z = new Date(f + 'T12:00:00Z'); z.setUTCDate(z.getUTCDate() + d); return z.toISOString().slice(0, 10); };
  const llano = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

  /* ---------- unidades y precios ---------- */
  const U = { kg: ['g', 1000], g: ['g', 1], L: ['ml', 1000], ml: ['ml', 1] };
  /* cuánto cuesta una unidad «a» si una unidad «de» cuesta «precio»; null si no se pueden comparar (kilos con piezas) */
  function convierte(precio, de, a) { if (de === a) return num(precio); const x = U[de], y = U[a]; return x && y && x[0] === y[0] ? num(precio) * y[1] / x[1] : null; }
  const trae = (i) => (i.compra && i.compra !== i.unidad ? num(i.trae, 1) || 1 : 1), comp = (i) => i.compra || i.unidad || 'pieza';
  const precio = (i, prov) => num(((i.provs || {})[prov] || {}).precio), unitario = (i, prov) => precio(i, prov) / trae(i);
  /* a quién se le compra: el de siempre; si no hay, el único o el más barato */
  function mejor(i, activos) { return Object.keys(i.provs || {}).filter((k) => precio(i, k) > 0 && (!activos || activos.has(k))).sort((a, b) => precio(i, a) - precio(i, b))[0] || ''; }
  const cambioPrecio = (i, prov) => { const p = (i.provs || {})[prov] || {}; return num(p.antes) > 0 && num(p.precio) > 0 ? (num(p.precio) / num(p.antes) - 1) * 100 : 0; };
  function ponPrecio(i, prov, nuevo, fecha) {
    nuevo = r2(nuevo); if (!(nuevo > 0) || !prov) return 0; const P = (i.provs = i.provs || {}), v = P[prov] || {}, antes = num(v.precio);
    if (antes === nuevo) { P[prov] = Object.assign({}, v, { fecha }); return 0; }
    P[prov] = { precio: nuevo, fecha, ...(antes > 0 ? { antes, antesFecha: v.fecha || '' } : {}) }; return antes > 0 ? (nuevo / antes - 1) * 100 : 0;
  }

  /* ---------- pedidos: el estado sale de lo que ha pasado, no se escribe a mano ---------- */
  const recibido = (p, id) => r3((p.recepciones || []).reduce((s, r) => s + num((r.lineas || {})[id]), 0));
  const falta = (p, l) => Math.max(0, r3(num(l.cant) - recibido(p, l.id))), faltantes = (p) => (p.partidas || []).filter((l) => falta(p, l) > 0);
  const total = (p) => r2((p.partidas || []).reduce((s, l) => s + num(l.cant) * num(l.costo), 0));
  const costoEn = (r, l) => (r.costos && r.costos[l.id] != null ? num(r.costos[l.id]) : num(l.costo));
  const importeDe = (p, r) => r2((p.partidas || []).reduce((s, l) => s + num((r.lineas || {})[l.id]) * costoEn(r, l), 0));
  const totalRecibido = (p) => r2((p.recepciones || []).reduce((s, r) => s + importeDe(p, r), 0));
  function estado(p) {
    if (p.cancela) return 'cancelado'; if (p.rechaza) return 'rechazado'; if (!p.autoriza) return 'porAutorizar';
    const R = (p.recepciones || []).length; if (!R) return p.enviado ? 'enviado' : 'autorizado';
    return faltantes(p).length && !p.cierra ? 'parcial' : 'recibido';
  }
  const ESTADO = { porAutorizar: ['Por autorizar', 'ojo'], autorizado: ['Listo para mandar', 'azul'], enviado: ['Con el proveedor', 'azul'], parcial: ['Llegó incompleto', 'ojo'], recibido: ['Recibido', 'bien'], cancelado: ['Cancelado', 'gris'], rechazado: ['No autorizado', 'mal'] };
  /* lo que se debe es lo que llegó; si la factura dice otro total, manda la factura */
  const debe = (p) => { const e = estado(p); if (e === 'rechazado' || !(p.recepciones || []).length) return 0; return r2((p.factura && num(p.factura.total)) || totalRecibido(p)); };
  const pagado = (p) => r2((p.pagos || []).reduce((s, x) => s + num(x.monto), 0)), saldo = (p) => Math.max(0, r2(debe(p) - pagado(p)));
  const vence = (p) => { const r = (p.recepciones || [])[0]; return r ? mas(r.fecha, num(p.credito)) : ''; };
  const abierto = (p) => ['porAutorizar', 'autorizado', 'enviado', 'parcial'].includes(estado(p));
  const editable = (p) => ['porAutorizar', 'autorizado', 'rechazado'].includes(estado(p));
  /* el siguiente día que entrega; sin días apuntados, mañana */
  function entrega(prov, hoy) { const D = (prov && prov.dias) || []; for (let i = 1; i <= 7; i++) { const f = mas(hoy, i); if (!D.length || D.includes(new Date(f + 'T12:00:00Z').getUTCDay())) return f; } return mas(hoy, 1); }

  /* ---------- la lista de lo que falta: se reparte en un pedido por proveedor ---------- */
  function reparte(lista, insumos, activos) {
    const G = new Map();
    Object.keys(lista || {}).forEach((id) => { const x = lista[id], i = insumos.get(id); if (!x || !i || !(num(x.pedir) > 0)) return; const k = x.prov || (i.provId && (!activos || activos.has(i.provId)) ? i.provId : mejor(i, activos)) || ''; if (!G.has(k)) G.set(k, []); G.get(k).push({ i, x, cant: num(x.pedir), costo: precio(i, k) }); });
    return [...G].map(([prov, L]) => ({ prov, L, total: r2(L.reduce((s, l) => s + l.cant * l.costo, 0)), sinPrecio: L.filter((l) => !l.costo).length }));
  }

  /* ---------- lo que se le manda al proveedor ---------- */
  const dia = (f) => { try { return new Date(f + 'T12:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }); } catch (_) { return f; } };
  const plural = (n, u) => (num(n) === 1 || /^(kg|g|L|ml)$/.test(u) ? u : /z$/.test(u) ? u.slice(0, -1) + 'ces' : /[aeo]$/.test(u) ? u + 's' : u + 'es');
  const cantU = (n, u) => r3(n).toLocaleString('es-MX', { maximumFractionDigits: 3 }) + ' ' + plural(n, u);
  function texto(p, prov, negocio) {
    return 'Hola' + (prov.contacto ? ' ' + String(prov.contacto).split(' ')[0] : '') + ', te escribo de ' + (negocio || 'nuestro restaurante') + '. Este es nuestro pedido ' + p.folio + ':\n\n' +
      p.partidas.map((l) => '• ' + cantU(l.cant, l.unidad) + ' de ' + l.nombre + (l.nota ? ' (' + l.nota + ')' : '')).join('\n') +
      (p.para ? '\n\nLo necesitamos para el ' + dia(p.para) + '.' : '') + (p.nota ? '\n' + p.nota : '') + '\n\n¿Nos confirmas, por favor? Gracias.';
  }
  function textoFalta(p, prov, negocio) { return 'Hola' + (prov.contacto ? ' ' + String(prov.contacto).split(' ')[0] : '') + ', te escribo de ' + (negocio || 'nuestro restaurante') + '. Del pedido ' + p.folio + ' nos falta:\n\n' + faltantes(p).map((l) => '• ' + cantU(falta(p, l), l.unidad) + ' de ' + l.nombre + ' (pedimos ' + cantU(l.cant, l.unidad) + ')').join('\n') + '\n\n¿Cuándo nos llega? Gracias.'; }
  function textoCancela(p, prov, negocio) { return 'Hola' + (prov.contacto ? ' ' + String(prov.contacto).split(' ')[0] : '') + ', te escribo de ' + (negocio || 'nuestro restaurante') + '. Cancelamos el pedido ' + p.folio + '. Si ya lo tenías en camino, avísanos por favor. Gracias.'; }
  const wa = (tel) => { const t = String(tel || '').replace(/\D/g, ''); return t.length === 10 ? '52' + t : t.length > 10 ? t : ''; };

  /* ---------- factura en XML (CFDI 4.0 y 3.3): se lee aquí mismo, sin mandarla a ningún lado ---------- */
  function leeXml(txt) {
    const d = new DOMParser().parseFromString(txt, 'application/xml'); if (d.querySelector('parsererror')) return null;
    const uno = (n) => [...d.getElementsByTagName('*')].find((e) => e.localName === n), c = uno('Comprobante'); if (!c) return null; const e = uno('Emisor'), t = uno('TimbreFiscalDigital'), a = (x, k) => (x && x.getAttribute(k)) || '';
    if (!t || !(num(a(c, 'Total')) > 0)) return null;
    return { uuid: a(t, 'UUID').toUpperCase(), folio: a(c, 'Serie') + a(c, 'Folio'), fecha: a(c, 'Fecha').slice(0, 10), total: r2(a(c, 'Total')), rfc: a(e, 'Rfc').toUpperCase(), emisor: a(e, 'Nombre'), tipo: a(c, 'TipoDeComprobante') };
  }

  /* ---------- juntar dos cambios a lo mismo ---------- */
  const DEL_OTRO = new Set(['autoriza', 'rechaza', 'enviado', 'cancela', 'cierra', 'factura', 'folio']);
  const conId = (a) => Array.isArray(a) && a.every((x) => x && typeof x === 'object' && x.id != null), obj = (o) => o && typeof o === 'object' && !Array.isArray(o);
  function mezcla(base, mio, suyo) {
    const out = {}, b = base || {};
    new Set([...Object.keys(mio), ...Object.keys(suyo)]).forEach((k) => {
      const B = b[k], M = mio[k], S = suyo[k]; let v;
      if (canon(M) === canon(B)) v = S; else if (canon(S) === canon(B) || canon(S) === canon(M)) v = M;
      else if (DEL_OTRO.has(k) && S !== undefined) v = S;
      else if (conId(M) && conId(S)) { const Z = new Map(S.map((x) => [x.id, x])), viejo = new Map((conId(B) ? B : []).map((x) => [x.id, x])); M.forEach((x) => { const o = viejo.get(x.id); if (!Z.has(x.id)) { if (!o) Z.set(x.id, x); } else if (o && canon(o) !== canon(x)) Z.set(x.id, mezcla(o, x, Z.get(x.id))); }); viejo.forEach((_, id) => { if (!M.some((x) => x.id === id)) Z.delete(id); }); v = [...Z.values()]; }
      else if (obj(M) && obj(S)) v = mezcla(obj(B) ? B : {}, M, S); else v = M;
      if (v !== undefined) out[k] = v;
    });
    return out;
  }

  /* ---------- guardado: primero en el aparato, luego en la nube ---------- */
  function almacen({ lee, guarda, red, alCambiar, aviso, hoy }) {
    const S = Object.assign({ docs: {}, base: {}, cursor: '', leido: false }, lee() || {}); let subiendo = null, reloj = null, intentos = 0, leyendo = null;
    const est = { error: '', sinSql: false }, pend = () => Object.keys(S.base).length;
    /* en el aparato se quedan los pedidos abiertos, los que se deben y los de los últimos 90 días; los demás están en la nube */
    const cabe = (id, d) => id in S.base || (/^(conteo|merma|base)$/.test(d.tipo) ? num(d.ts) > Date.now() - 90 * 864e5 : d.tipo !== 'pedido' || d.fecha >= mas(hoy(), -90) || abierto(d) || saldo(d) > 0);
    function escribe() { const docs = {}; Object.keys(S.docs).forEach((id) => { const d = S.docs[id]; if (cabe(id, d) && !(d._borrado && !(id in S.base))) docs[id] = d; }); est.lleno = guarda({ docs, base: S.base, cursor: S.cursor, leido: S.leido }) === false; }
    function llega(row) {
      const id = row.doc_id, c = row.cuerpo; if (!c) return false; const m = S.docs[id];
      if (id in S.base) {
        const b = S.base[id]; if (num(c.rev) <= num(b && b.rev)) return false;
        /* si los dos apuntaron que llegó el mismo pedido, vale lo que ya está en la nube: no se cuenta dos veces */
        const doble = m && (m.recepciones || []).length > ((b && b.recepciones) || []).length && (c.recepciones || []).length > ((b && b.recepciones) || []).length, mio = doble ? Object.assign({}, m, { recepciones: (b && b.recepciones) || [] }) : m;
        if (doble) aviso('Otro equipo ya había apuntado que llegó ' + (c.folio || 'ese pedido') + '. Se quedó lo suyo: revísalo.');
        const z = mezcla(b, mio, c); if (canon(sinRev(z)) === canon(sinRev(c))) { delete S.base[id]; S.docs[id] = clon(c); } else { S.docs[id] = z; S.base[id] = clon(c); } return true;
      }
      if (m && num(m.rev) >= num(c.rev)) return false; S.docs[id] = clon(c); return true;
    }
    const sinRev = (d) => { const z = Object.assign({}, d); delete z.rev; return z; };
    function cambia(id, fn) {
      const antes = S.docs[id], d = clon(antes) || {}; if (fn(d) === false || canon(d) === canon(antes)) return d; if (!(id in S.base)) S.base[id] = antes ? clon(antes) : null; S.docs[id] = d; escribe(); alCambiar(id); pronto(250); return d;
    }
    function pronto(ms) { if (!red()) return; clearTimeout(reloj); reloj = setTimeout(sube, ms); }
    function sube() { return subiendo || (subiendo = subeTodo().catch(() => {}).finally(() => { subiendo = null; if (pend() && red() && !est.sinSql) pronto(Math.min(60000, 1500 * Math.pow(2, Math.min(5, intentos)))); })); }
    async function subeTodo() {
      const R = red(); if (!R || !R.lista() || est.sinSql) return;
      for (const id of Object.keys(S.base)) for (let v = 0; v < 5 && id in S.base; v++) {
        const b = S.base[id], enviado = canon(S.docs[id]), cuerpo = Object.assign(clon(S.docs[id]), { rev: num(b && b.rev) + 1 }); let r;
        try { r = await R.guarda(id, cuerpo, num(b && b.rev)); } catch (e) {
          if (e && e.sinSql) { est.sinSql = true; alCambiar(''); return; }
          if (/^(42501|22023|23514|P0001)$/.test(String(e && e.code || '')) && !/SUSCRIPCION|SIN_PLAN|PIN/.test(String(e.message || '') + (e.hint || ''))) { if (b) S.docs[id] = clon(b); else delete S.docs[id]; delete S.base[id]; escribe(); aviso('No se guardó: ' + String(e.message || 'la nube no lo aceptó').slice(0, 140)); alCambiar(id); break; }
          intentos++; est.error = String(e && e.message || e || 'sin conexión').slice(0, 90); alCambiar(''); return;
        }
        intentos = 0; est.error = '';
        if (r.conflicto) { if (!llega(r.row)) { /* lo mismo que ya teníamos: se vuelve a intentar con su revisión */ S.base[id] = clon(r.row.cuerpo); } escribe(); continue; }
        if (canon(S.docs[id]) === enviado) { S.docs[id] = clon(r.row.cuerpo); delete S.base[id]; } else { S.docs[id] = mezcla(b, S.docs[id], r.row.cuerpo); S.base[id] = clon(r.row.cuerpo); }
        escribe(); alCambiar(id);
      }
    }
    function baja(todo) {
      return leyendo || (leyendo = (async () => {
        const R = red(); if (!R || !R.lista() || est.sinSql) return false; let L; try { L = await R.lee(todo || !S.leido ? '' : S.cursor); } catch (e) { if (e && e.sinSql) { est.sinSql = true; alCambiar(''); } else est.error = String(e && e.message || e).slice(0, 90); return false; }
        est.error = ''; let algo = !S.leido; L.forEach((r) => { if (llega(r)) algo = true; if (r.actualizado && r.actualizado > S.cursor) S.cursor = r.actualizado; }); S.leido = true; if (todo) est.todo = true; if (algo) { escribe(); alCambiar('*'); } if (pend()) pronto(50); return true;
      })().finally(() => { leyendo = null; }));
    }
    return { S, est, pend, cambia, llega: (row) => { if (llega(row)) { escribe(); alCambiar(row.doc_id); } }, sube, baja, toma: (id) => { const d = S.docs[id]; return d && !d._borrado ? d : null; },
      de: (tipo) => Object.values(S.docs).filter((d) => d.tipo === tipo && !d._borrado), listo: () => S.leido || !red() };
  }

  root.NuvoorComprasDatos = { COL, COL_XML, clon, canon, num, r2, r3, mas, llano, convierte, trae, comp, precio, unitario, mejor, cambioPrecio, ponPrecio, recibido, falta, faltantes, total, costoEn, importeDe, totalRecibido, estado, ESTADO, debe, pagado, saldo, vence, abierto, editable, entrega, reparte, dia, plural, cantU, texto, textoFalta, textoCancela, wa, leeXml, mezcla, almacen };
})(typeof window === 'undefined' ? globalThis : window);
