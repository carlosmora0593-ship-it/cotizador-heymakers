/* Inventario de Restaurant (29 dic 2026): las cuentas, sin pantalla.
   No hay un número que se vaya restando. Lo que queda se calcula siempre desde cero: último conteo + lo que llegó - lo que
   llevan los platillos vendidos - merma. Así dos equipos o una mala señal no descuentan dos veces. En la nube lo calcula el
   SQL 112 (y el 113, que agrega Rendimiento); aquí está la misma cuenta para el modo sin nube y para comprobar que las dos dan igual (tests/restaurant/inventario-cuentas.mjs). */
(function (root) {
  'use strict';
  const D = root.NuvoorComprasDatos, { num, llano } = D, DIA = 86400000, r4 = (v) => Math.round((num(v) + Number.EPSILON) * 10000) / 10000;
  /* cuántas unidades del insumo hay en una «de»; null si no se puede saber */
  function factor(de, i) {
    const u = i.unidad; if (!de || de === u) return 1; if ((de === 'g' && u === 'kg') || (de === 'ml' && u === 'L')) return .001; if ((de === 'kg' && u === 'g') || (de === 'L' && u === 'ml')) return 1000;
    if (de === i.compra && num(i.trae) > 0) return num(i.trae); if (i.equi && de === i.equi.u && num(i.equi.n) > 0) return num(i.equi.n); return null;
  }
  const neto = (g) => num(g.cant) / (1 - Math.min(95, Math.max(0, num(g.merma))) / 100);
  /* el insumo de un ingrediente: por su liga o, si no la tiene, por el nombre */
  function busca(L) { const id = new Map(L.map((i) => [i.id, i])), nom = new Map(); L.slice().sort((a, b) => (a.id < b.id ? -1 : 1)).forEach((i) => { const k = llano(i.nombre); if (!nom.has(k)) nom.set(k, i); }); return (g) => (g.insId && id.get(g.insId)) || nom.get(llano(g.nombre)) || null; }
  /* lo que lleva un platillo hoy, en la unidad de cada insumo */
  function lleva(ings, de) { const M = new Map(), mal = []; (ings || []).forEach((g) => { if (!(num(g.cant) > 0) || g.ren) return; /* lo que viene de Rendimiento ya bajó al entrar a cocinarse */ const i = de(g); if (!i) { mal.push({ g, que: 'liga' }); return; } const f = factor(g.unidad, i); if (f == null) { mal.push({ g, i, que: 'unidad' }); return; } M.set(i.id, (M.get(i.id) || 0) + neto(g) * f); }); return { M, mal }; }
  const fechaEn = (ts, zona) => new Intl.DateTimeFormat('en-CA', { timeZone: zona || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ts);
  const tsDe = (f, h) => new Date(f + 'T' + (h || '12:00').padStart(5, '0') + ':00').getTime();

  /* docs: lo de «abasto»; lineas: platillos con {platId,cant,mods,enviada,enviadaTs,ts,cancelada,cobrada}; cancela: {linId,cant,merma} */
  function calcula({ docs, lineas, cancela, dias, zona, ahora }) {
    const H = num(ahora) || Date.now(), A = docs.filter((d) => !d._borrado), I = A.filter((d) => d.tipo === 'insumo' && d.id), ins = new Map(I.map((i) => [i.id, i])), de = busca(I), ult = new Map();
    A.filter((d) => (d.tipo === 'conteo' || d.tipo === 'base') && num(d.ts) <= H).forEach((d) => Object.keys(d.items || {}).forEach((k) => { const i = ins.get(k), f = i && factor(d.items[k].u, i), v = ult.get(k); if (f == null || !Number.isFinite(parseFloat(d.items[k].n))) return; if (!v || d.ts > v.ts || (d.ts === v.ts && d._id > v._id)) ult.set(k, { ts: num(d.ts), n: num(d.items[k].n) * f, tipo: d.tipo, _id: d._id }); }));
    const V = H - Math.min(120, num(dias)) * DIA, rec = new Map(), opc = new Map(), usa = [];
    const ver = new Map(A.filter((d) => d.tipo === 'version').map((d) => [d.id, d.antes || []]));
    A.filter((d) => d.tipo === 'receta').forEach((d) => { const L = (ver.get(d.id) || []).map((x) => ({ h: num(x.hasta), M: lleva(x.ings, de).M })).sort((a, b) => a.h - b.h); L.push({ h: Infinity, M: lleva(d.ings, de).M }); rec.set(d.id, L); });
    A.filter((d) => d.tipo === 'opcion').forEach((d) => opc.set(d.id, { quita: new Set(d.quita || []), M: lleva((d.ings || []).filter((g) => ins.has(g.insId)).map((g) => Object.assign({}, g, { merma: 0 })), de).M }));
    const cuando = (l) => num(l.enviadaTs) || num(l.ts), por = new Map(lineas.map((l) => [l.id, l]));
    lineas.forEach((l) => { if (l.platId && !l.cancelada && (l.enviada || l.cobrada)) usa.push([l, num(l.cant), false]); });
    (cancela || []).forEach((x) => { const l = por.get(x.linId); if (x.merma && l && l.enviada) usa.push([l, num(x.cant), true]); });
    /* lo que se lleva por tanda (Rendimiento): baja una vez, con lo que entra a cocinarse, y ya no con la receta de cada platillo */
    const rin = A.filter((d) => d.tipo === 'rinde').map((d) => ({ plats: d.plats || {}, ins: new Set(d.ins || []), de: num(d.desde), a: num(d.baja) || Infinity })), porTanda = (p, k, ts) => rin.some((r) => ts >= r.de && ts < r.a && r.ins.has(k) && p in r.plats);
    const con = [], sin = new Map(); let primera = null;
    A.forEach((d) => { if (d.tipo === 'tanda') (d.entra || []).forEach((e) => Object.keys(e.ins || {}).forEach((k) => { const q = num(e.ins[k]), ts = num(e.ts); if (ins.has(k) && q > 0 && ts <= H) con.push([k, ts, false, q]); })); });
    usa.forEach(([l, n, cocina]) => { const ts = cuando(l); if (ts > H) return; if (ts >= V && (primera == null || ts < primera)) primera = ts; const R = rec.get(l.platId), O = (l.mods || []).map((m) => opc.get(m.opcionId)).filter(Boolean), v = R && R.find((x) => ts < x.h);
      if (!(R && R.some((x) => x.M.size)) && ts >= H - 28 * DIA && !rin.some((r) => r.a === Infinity && l.platId in r.plats)) sin.set(l.platId, (sin.get(l.platId) || 0) + n); if (v) v.M.forEach((q, k) => { if (!O.some((o) => o.quita.has(k)) && !porTanda(l.platId, k, ts)) con.push([k, ts, cocina, n * q]); }); O.forEach((o) => o.M.forEach((q, k) => { if (!porTanda(l.platId, k, ts)) con.push([k, ts, cocina, n * q]); })); });
    const lle = [], mer = [];
    A.forEach((d) => { if (d.tipo === 'pedido') (d.recepciones || []).forEach((r) => (d.partidas || []).forEach((p) => { const i = ins.get(p.ins), n = num((r.lineas || {})[p.id]); if (i && n > 0) lle.push([i.id, num(r.ts) || tsDe(r.fecha, r.hora), n * (num((r.trae || {})[p.id]) || factor(p.unidad, i) || 0)]); }));
      if (d.tipo === 'compra' && num(d.cant) > 0) { const i = de({ nombre: d.insumo }), f = i && factor(d.unidad, i); if (f != null) lle.push([i.id, num(d.ts) || tsDe(d.fecha), num(d.cant) * f]); }
      if (d.tipo === 'merma') { const i = ins.get(d.ins), f = i && factor(d.unidad, i); if (f != null) mer.push([i.id, num(d.ts), num(d.cant) * f]); } });
    const existe = {}, S = (L, k, d, fn) => L.reduce((s, x) => (x[0] === k && x[1] > d && x[1] <= H && (!fn || fn(x)) ? s + x[x.length - 1] : s), 0), porDia = new Map();
    ult.forEach((u, k) => { const venta = S(con, k, u.ts, (x) => !x[2]), cocina = S(con, k, u.ts, (x) => x[2]), llego = S(lle, k, u.ts), merma = S(mer, k, u.ts); existe[k] = { n: r4(u.n + llego - venta - cocina - merma), base: r4(u.n), ts: u.ts, tipo: u.tipo, llego: r4(llego), venta: r4(venta), cocina: r4(cocina), merma: r4(merma) }; });
    if (num(dias)) con.forEach(([k, ts, c, q]) => { if (ts < V) return; const f = fechaEn(ts, zona), K = f + '|' + k, x = porDia.get(K) || porDia.set(K, [k, f, 0, 0]).get(K); x[c ? 3 : 2] += q; });
    return { ahora: H, tandas: true, existe, dias: [...porDia].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([, x]) => [x[0], x[1], r4(x[2]), r4(x[3])]), sinReceta: num(dias) ? [...sin].sort((a, b) => b[1] - a[1]) : [], primera: num(dias) ? primera : null };
  }

  /* lo que se acaba de apuntar aquí y la nube todavía no contó */
  function alMomento(resp, docs, insumos) {
    const out = {}; const E = (resp && resp.existe) || {}; Object.keys(E).forEach((k) => (out[k] = Object.assign({}, E[k]))); if (!docs.length) return out; const de = new Map(insumos.map((i) => [i.id, i]));
    docs.slice().sort((a, b) => num(a.ts) - num(b.ts)).forEach((d) => {
      if (d.tipo === 'conteo') Object.keys(d.items || {}).forEach((k) => { const i = de.get(k), f = i && factor(d.items[k].u, i), v = out[k]; if (f == null || (v && v.ts > d.ts)) return; out[k] = { n: r4(num(d.items[k].n) * f), base: r4(num(d.items[k].n) * f), ts: d.ts, tipo: 'conteo', llego: 0, venta: 0, cocina: 0, merma: 0 }; });
      const suma = (k, q, c, ts) => { const v = out[k]; if (v && ts > v.ts) { v.n = r4(v.n + q); v[c] = r4(v[c] + Math.abs(q)); } };
      if (d.tipo === 'merma') { const i = de.get(d.ins), f = i && factor(d.unidad, i); if (f != null) suma(d.ins, -num(d.cant) * f, 'merma', num(d.ts)); }
      if (d.tipo === 'llego') suma(d.ins, d.q, 'llego', num(d.ts));
    }); return out;
  }
  /* ---------- pedido sugerido ---------- */
  const dow = (f) => new Date(f + 'T12:00:00Z').getUTCDay(), entre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DIA), MINIMO = 7;
  /* días completos de ventas que se pueden usar: no cuenta hoy ni el primer día, que empezó a medias */
  function historia(desde, hoy) { if (!desde) return { n: 0, de: hoy }; const de = [D.mas(desde, 1), D.mas(hoy, -55)].sort()[1]; return { n: Math.max(0, entre(de, hoy)), de }; }
  /* lo que se usa un día: el promedio de los últimos 4 de ese mismo día de la semana; con menos de dos semanas, el promedio de todos */
  function porDia(uso, desde, hoy) {
    const H = historia(desde, hoy), M = new Map(uso.map((x) => [x[0], num(x[1])])), todos = Array.from({ length: H.n }, (_, k) => D.mas(hoy, -1 - k)), prom = (L) => (L.length ? L.reduce((s, f) => s + num(M.get(f)), 0) / L.length : 0), g = prom(todos);
    return { n: H.n, hoy: num(M.get(hoy)), total: todos.reduce((s, f) => s + num(M.get(f)), 0), de: (w) => { if (H.n < 14) return g; return prom(todos.filter((f) => dow(f) === w).slice(0, 4)); } };
  }
  const redondo = (n, u) => (!(n > 1e-6) ? 0 : /^(kg|L)$/.test(u) && n < 10 ? Math.ceil(n * 2 - 1e-6) / 2 : Math.ceil(n - 1e-6));
  /* cuánto pedir de un insumo para que alcance hasta «hasta» (el día que ya llegó lo siguiente, ese no cuenta).
     modo: ventas (con lo que se vende), ideal (con lo que te gusta tener), cuenta (falta contarlo) o nada */
  function sugiere({ i, hay, uso, desde, hoy, llega, hasta, camino, ritmo }) {
    const P = porDia(uso || [], desde, hoy), t = D.trae(i), u = D.comp(i), ideal = num(i.ideal) * t, ven = P.n >= MINIMO && P.total > 0, base = { modo: 'nada', pedir: 0, unidad: u, camino: num(camino), llega, hasta, historia: P.n, faltan: Math.max(0, MINIMO - P.n) };
    if (hay == null) return Object.assign(base, { modo: ven || ideal ? 'cuenta' : 'nada' }); const H = Math.max(0, num(hay)); base.hay = H;
    if (!ven) { if (!ideal) return base; const f = Math.max(0, ideal - H - base.camino); return Object.assign(base, { modo: 'ideal', ideal, falta: r4(f), pedir: redondo(f / t, u) }); }
    /* lo que se cuenta por pieza se dice en piezas completas, para que la cuenta se pueda seguir */
    const ent = /pieza/.test(i.unidad) ? Math.round : (x) => x, r = num(ritmo) || 1, dias = []; for (let f = hoy; f < hasta && dias.length < 40; f = D.mas(f, 1)) { const q = P.de(dow(f)) * r; dias.push({ f, q: r4(ent(f === hoy ? Math.max(0, q - P.hoy) : q)), hoy: f === hoy }); }
    const usa = dias.reduce((s, x) => s + x.q, 0), colchon = ent(usa * .1), f = Math.max(0, usa + colchon - H - base.camino), antes = dias.filter((x) => x.f < llega).reduce((s, x) => s + x.q, 0); let corto = ''; let q = H; for (const x of dias) { q -= x.q; if (q < -1e-6 && x.f < llega) { corto = x.f; break; } }
    return Object.assign(base, { modo: 'ventas', dias, usa: r4(usa), colchon: r4(colchon), falta: r4(f), pedir: redondo(f / t, u), antes: r4(antes), corto, semanas: P.n >= 14 ? Math.min(4, Math.floor(P.n / 7)) : 0 });
  }
  root.NuvoorInventarioDatos = { sugiere, historia, porDia, redondo, MINIMO, dow, entre, factor, lleva, busca, calcula, alMomento, neto, fechaEn, tsDe, r4, DIA };
})(typeof window === 'undefined' ? globalThis : window);
