/* Rendimiento de Restaurant (2 ene 2027): cuánto rinde lo que se cocina por tanda. Aquí están las cuentas, sin pantalla.
   Regla de oro: lo que entra = hueso + lo que se encoge + lo que sobra + lo que se tira + lo que se sirve.
   Nunca se inventa: lo que se encoge se mide una vez (con una pieza o con todo), o se usa lo que el negocio calcula por plato y se dice.
   Se guarda en «abasto_v1», junto a compras e inventario:
     ren_…  {tipo:"rinde", id, nombre, u:"kg"|"pieza", plats:{platillo:{v, fijo, ops:{opcion:v}}}, base, cuece, cruda, des, ins:[insumos], costo, tara, cub, tina, pruebas:[{id,f,a,b}], costea, desde, baja}
     tan_…  {tipo:"tanda", id, ren, ts, f, h, q, entra:[{id,ts,n,q,ins:{insumo:cantidad}}], ant:{n,uso}, pz:{a,b,todo}, desde, hasta, precio, ven:{llave:cuantos}, cierra:{ts,f,h,q,sobra,lee,tara,uso,no,des,desLee,cub,desNo,nocob}}
   v = lo que lleva cada uno, en kilos o en piezas. «fijo» = se pesa al venderlo; lo demás va al tanteo y se compara con el platillo base.
   Las versiones anteriores de la app no conocen estos datos: no los leen y no los borran. */
(function (root) {
  'use strict';
  const D = root.NuvoorComprasDatos, DIA = 86400000;
  /* «3,5» es tres y medio; «1,200» son mil doscientos */
  const n = (v) => { if (typeof v === 'number') return isFinite(v) ? v : 0; const t = String(v == null ? '' : v).replace(/\s/g, ''), x = Number(/^\d+,\d{1,2}$/.test(t) ? t.replace(',', '.') : t.replace(/,/g, '')); return isFinite(x) ? x : 0; };
  const sum = (L, f) => L.reduce((s, x) => s + n(f(x)), 0), r3 = (v) => Math.round((n(v) + 1e-9) * 1000) / 1000, r6 = (v) => Math.round(n(v) * 1e6) / 1e6;
  const llano = D.llano;

  /* ================= la cuenta de una tanda ================= */
  function pide(def, dia) {
    let fijo = 0, partes = 0;
    def.ventas.forEach((v) => { const q = n(dia.ven[v.id]); if (v.modo === 'fijo') fijo += q * n(v.v); else partes += q * n(v.v); });
    if (def.nocob) { const q = n(dia.nocob); if (def.nocob.modo === 'fijo') fijo += q * n(def.nocob.v); else partes += q * n(def.nocob.v); }
    return { fijo, partes };
  }
  /* dia: {E, pago, H, ant, sobra, tira, ven, nocob}; sup: {c: parte que se encoge} o {g: lo que lleva el platillo base}; Kant: lo que costó cada kilo de lo de ayer */
  function cuenta(def, dia, sup, Kant) {
    const E = n(dia.E), pago = n(dia.pago), H = def.des ? n(dia.H) : 0, A = n(dia.ant), Ad = A * n(Kant), S = n(dia.sobra), X = n(dia.tira), P = pide(def, dia), pag = pago + Ad;
    let C, M, V;
    if (def.cruda) { const usa = E + A - H - S - X; if (sup.c != null) { C = usa * n(sup.c); M = usa - C; } else { M = P.fijo + P.partes * n(sup.g); C = usa - M; } }
    else if (sup.c != null) { C = E * n(sup.c); M = E - H - C + A - S - X; }
    else { M = P.fijo + P.partes * n(sup.g); C = E - H + A - S - X - M; }
    V = M + S + X;
    const Kq = def.cruda ? pag / Math.max(1e-9, E + A - H) : V > 1e-9 ? pag / V : 0, sirvio = pag - Kq * S, K = M > 1e-9 ? sirvio / M : 0;
    const g = P.partes > 0 ? (M - P.fijo) / P.partes : null, falta = P.partes > 0 ? null : M - P.fijo;
    const mal = M < -1e-6 ? 'sobra' : C < -1e-6 ? 'cocer' : P.partes > 0 && g <= 1e-9 ? 'fijo' : P.partes === 0 && falta < -.02 * Math.max(1, P.fijo) ? 'demas' : null;
    return { E, A, H, C, S, X, D: M, V, pago, pag, Kq, K, sirvio, tirado: Kq * X, g, falta, fijo: P.fijo, partes: P.partes, crudo: E > 0 ? pago / E : 0, mal };
  }
  const buenas = (P) => (P || []).filter((x) => n(x.a) > 0 && n(x.b) > 0 && n(x.b) <= n(x.a));
  const pierde = (P) => { const L = buenas(P); return L.length ? sum(L, (x) => 1 - n(x.b) / n(x.a)) / L.length : null; };
  /* para cuántos platillos base daba la tanda, si cada uno llevara m */
  function alcanza(def, sup, r, m) { const k = def.cruda && sup.c != null ? 1 - n(sup.c) : 1, queda = r.S * k / m, tiro = r.X * k / m, sale = (r.D - r.fijo) / m; return { daba: sale + queda + tiro, partes: r.partes, queda, tiro, dif: sale - r.partes, rinde: rinde(def, sup, r) }; }
  /* de cada kilo que entró, cuánto quedó listo para servir */
  const rinde = (def, sup, r) => !(r.E > 0) ? null : def.cruda ? (1 - r.H / (r.E + r.A)) * (sup.c != null ? 1 - n(sup.c) : 1 - Math.max(0, r.C) / Math.max(1e-9, r.C + r.D)) : (r.E - r.H - r.C) / r.E;

  /* ================= de lo guardado a la cuenta ================= */
  const entro = (t) => r3(sum(t.entra || [], (x) => x.n)), cerrada = (t) => !!t.cierra, orden = (a, b) => n(a.ts) - n(b.ts) || (a.id < b.id ? -1 : 1);
  const llave = (p, o) => (o ? p + '|' + o : p);
  /* los platillos de una preparación, cada uno con su tamaño: «Menudo» con opción «Grande» y «Chico» son dos */
  function porciones(ren) { const L = []; Object.keys(ren.plats || {}).forEach((p) => { const x = ren.plats[p]; L.push({ id: p, plat: p, op: '', v: n(x.v), fijo: !!x.fijo }); Object.keys(x.ops || {}).forEach((o) => { if (n(x.ops[o]) > 0) L.push({ id: llave(p, o), plat: p, op: o, v: n(x.ops[o]), fijo: !!x.fijo }); }); }); return L.filter((x) => x.v > 0); }
  function base(ren) { const L = porciones(ren); return L.find((x) => x.id === ren.base && !x.fijo) || L.find((x) => !x.fijo) || null; }
  function def(ren) { const b = base(ren), L = porciones(ren); return { des: !!ren.des, cruda: !!ren.cruda, ventas: L.map((x) => ({ id: x.id, modo: x.fijo ? 'fijo' : 'parte', v: x.fijo ? x.v : x.v / b.v })), nocob: b ? { modo: 'parte', v: 1 } : { modo: 'fijo', v: L.length ? Math.min(...L.map((x) => x.v)) : 0 } }; }

  /* lo vendido de una preparación entre dos momentos. Cuenta al mandarse a cocina (o al cobrarse), igual que el inventario. */
  const cuando = (l) => n(l.enviadaTs) || n(l.ts);
  function lineasDe(ren, { lineas, cancela }) {
    const P = ren.plats || {}, por = new Map(), L = [];
    lineas.forEach((l) => { const x = P[l.platId]; if (!x) return; por.set(l.id, l); if (!l.cancelada && (l.enviada || l.cobrada)) L.push(una(x, l, n(l.cant == null ? 1 : l.cant))); });
    (cancela || []).forEach((c) => { const l = por.get(c.linId); if (c.merma && l && l.enviada) L.push(Object.assign(una(P[l.platId], l, n(c.cant)), { cocina: true })); });
    return L.sort((a, b) => a.ts - b.ts);
  }
  function una(x, l, q) { const o = x.ops && (l.mods || []).find((m) => n(x.ops[m.opcionId]) > 0); return { k: llave(l.platId, o && o.opcionId), ts: cuando(l), q }; }
  function junta(L, desde, hasta) { const v = {}; L.forEach((x) => { if (x.ts > desde && x.ts <= hasta) v[x.k] = r3(n(v[x.k]) + x.q); }); return v; }
  /* el hueco más largo entre ventas, ya que se empezó a vender: si pasó la noche, quizá la tanda era de ayer */
  function pausa(L, desde, hasta) { const V = L.filter((x) => x.ts > desde && x.ts <= hasta); let m = null; for (let i = 1; i < V.length; i++) { const h = V[i].ts - V[i - 1].ts; if (h >= 5 * 3600e3) { m = { antes: V[i - 1].ts, despues: V[i].ts }; break; } } if (!m && V.length && hasta - V[V.length - 1].ts >= 9 * 3600e3) m = { antes: V[V.length - 1].ts, despues: 0 }; return m; }

  /* toda la historia de una preparación en orden: el sobrante de cada tanda pasa a la siguiente con lo que costó.
     precio(t): a cuánto salió el kilo. lineas: lo de lineasDe. desdeQue: desde cuándo hay ventas en este aparato. */
  function cadena(ren, tandas, { precio, lineas, ahora, desdeQue }) {
    const F = def(ren), b = base(ren), cG = ren.cuece ? pierde(ren.pruebas) : 0, H = ahora || Date.now(), out = []; let k = 0, fin = null, ant = null;
    const costo = []; /* costumbre del hueso, sólo con lo que sí se pesó */
    tandas.filter((t) => !t._borrado).sort(orden).forEach((t) => {
      const c = t.cierra, E = entro(t), trae = ant && ant.t.cierra && ant.r && ant.r.S > 0 ? r3(ant.r.S) : 0;
      /* las ventas de una tanda empiezan donde cerró la anterior; si no hay, al pesar lo que entró */
      const desde = t.desde != null ? n(t.desde) : fin != null && (fin >= n(t.ts) || n(t.ts) - fin < 18 * 3600e3 || trae > 0) ? fin : n(t.ts) - 1, hasta = t.hasta != null ? n(t.hasta) : c ? n(c.ts) : H;
      const vivas = lineas && (desdeQue == null || desdeQue <= desde), hay = vivas ? junta(lineas, desde, hasta) : t.ven || {}, ven = c && !Object.keys(hay).length ? t.ven || {} : hay, /* si este aparato ya no guarda esas ventas, valen las que se anotaron al cerrar */ p = n(precio(t)), cr = costumbre(costo);
      const a = t.ant ? n(t.ant.n) : trae, ta = t.ant && t.ant.uso === 'tira' ? a : 0;
      const x = { t, desde, hasta, ven, trae, E, abierta: !c, sinCosto: !(p > 0) && E > 0 };
      const dia = { E, pago: E * p, ant: a, ven, nocob: c ? n(c.nocob) : 0, H: 0, sobra: 0, tira: ta };
      if (c) {
        if (ren.des) { dia.H = c.desNo ? (cr.n ? E * cr.prom / 100 : 0) : n(c.des); if (c.desNo) x.est = 'hueso'; else if (E > 0 && n(c.des) > 0) costo.push({ h: n(c.des), e: E }); }
        const own = t.pz && t.pz.todo && buenas([t.pz]).length ? pierde([t.pz]) : null, cz = ren.cuece ? own != null ? own : cG : 0; x.sup = cz != null ? { c: cz } : { g: b ? b.v : 0 }; x.medido = !ren.cuece || cz != null; x.propia = own != null;
        let s = n(c.sobra); if (c.no) { x.est = 'todo'; s = estima(F, dia, x.sup, tipica(out, b), k); } if (c.uso === 'tira') dia.tira += s; else dia.sobra = s;
        x.dia = dia; x.r = cuenta(F, dia, x.sup, k); x.vacia = !(x.r.fijo + x.r.partes > 0); x.cost = cr; x.pct = E > 0 && ren.des ? dia.H / E * 100 : 0; k = x.r.Kq; fin = hasta;
        /* lo que se anotó como de ayer y no venía de una tanda no tiene costo conocido */
        x.sinAnt = a > trae + .001 && !(ant && ant.r);
      } else { x.dia = dia; }
      out.push(x); ant = x;
    });
    return out;
  }
  const tipica = (L, b) => { const Z = L.filter((x) => sirve(x) && x.r.g != null).slice(-5); return Z.length ? sum(Z, (x) => x.r.g) / Z.length : b ? b.v : 0; };
  function estima(F, dia, sup, g) { if (sup.c == null) return 0; const P = pide(F, dia), r = cuenta(F, Object.assign({}, dia, { sobra: 0 }), sup, 0), M = P.fijo + P.partes * n(g); return Math.max(0, Math.round((F.cruda ? (r.D - M) / Math.max(1e-9, 1 - n(sup.c)) : r.D - M) * 20) / 20); }
  function costumbre(Z) { if (!Z.length) return { n: 0, prom: 0, min: 0, max: 0 }; const p = Z.map((x) => x.h / x.e * 100); return { n: Z.length, prom: sum(Z, (x) => x.h) / sum(Z, (x) => x.e) * 100, min: Math.min(...p), max: Math.max(...p) }; }
  /* fuera de lo normal: un punto más allá de lo más alto o lo más bajo que se ha visto, con al menos 5 tandas */
  const raro = (pct, c) => (c.n < 5 ? 0 : pct > c.max + 1 ? 1 : pct < c.min - 1 ? -1 : 0);
  /* las que cuentan para promedios: completas, sin nada estimado y que cuadran */
  const sirve = (x) => !!(x.r && !x.vacia && !x.est && !x.r.mal && x.r.D > 0 && !x.sinAnt);
  /* lo que se usa en los costos: el promedio de las últimas 5, para que no brinque cada día */
  function promedio(L) { const Z = L.filter((x) => sirve(x) && !x.sinCosto && x.r.K > 0).slice(-5); if (!Z.length) return null; const M = sum(Z, (x) => (x.r.falta != null ? x.r.D - x.r.falta : x.r.D)), G = Z.filter((x) => x.r.g != null), P = sum(G, (x) => x.r.partes); return { n: Z.length, K: sum(Z, (x) => x.r.sirvio) / (M || 1), g: P > 0 ? sum(G, (x) => x.r.g * x.r.partes) / P : null, medido: Z.every((x) => x.medido) }; }
  /* lo que costó lo que lleva cada platillo */
  const Kv = (r) => (r.falta != null && r.D - r.falta > 1e-6 ? r.sirvio / Math.max(1e-9, r.D - r.falta) : r.K);
  function lleva(ren, id, r) { const p = porciones(ren).find((x) => x.id === id), b = base(ren); if (!p) return 0; return p.fijo || r.g == null ? p.v : p.v / b.v * r.g; }

  /* ================= a cuánto sale el kilo crudo ================= */
  /* lo que llegó de un insumo en los últimos días, en kilos (o piezas) y pesos */
  function llegadas(ren, docs, desde, hasta) {
    const I = new Map(docs.filter((d) => d.tipo === 'insumo' && !d._borrado && (ren.ins || []).includes(d.id)).map((d) => [d.id, d])), nom = new Map([...I.values()].map((i) => [llano(i.nombre), i.id])), L = [], V = root.NuvoorInventarioDatos, aU = (q, u, i) => { const f = V.factor(u, i); if (f == null) return null; const z = D.convierte(1, i.unidad, ren.u); return z ? q * f / z : null; };
    docs.forEach((d) => { if (d._borrado) return;
      if (d.tipo === 'pedido') (d.recepciones || []).forEach((r) => (d.partidas || []).forEach((l) => { const i = I.get(l.ins), c = n((r.lineas || {})[l.id]); if (!i || !(c > 0)) return; const ts = n(r.ts) || V.tsDe(r.fecha, r.hora), q = aU(c, l.unidad, i), $ = c * D.costoEn(r, l); if (ts >= desde && ts <= hasta && q > 0 && $ > 0) L.push({ ins: i.id, q, $, ts }); }));
      if (d.tipo === 'compra') { const id = nom.get(llano(d.insumo)), i = I.get(id), q = i && aU(n(d.cant), d.unidad, i), ts = n(d.ts) || (d.fecha ? V.tsDe(d.fecha) : 0); if (q > 0 && n(d.importe) > 0 && ts >= desde && ts <= hasta) L.push({ ins: id, q, $: n(d.importe), ts }); } });
    return L;
  }
  function precioDe(ren, docs, hasta) {
    if (!(ren.ins || []).length) return { p: n(ren.costo), de: n(ren.costo) > 0 ? 'mano' : '' }; const h = hasta || Date.now(), L = llegadas(ren, docs, h - 30 * DIA, h), q = sum(L, (x) => x.q); if (q > 0) { /* lo de la última semana pesa como lo más parecido a lo que se está cocinando */ const S = L.filter((x) => x.ts >= h - 7 * DIA), Z = S.length ? S : L; return { p: sum(Z, (x) => x.$) / sum(Z, (x) => x.q), de: 'compras', kg: sum(Z, (x) => x.q) }; }
    const P = docs.filter((d) => d.tipo === 'insumo' && !d._borrado && ren.ins.includes(d.id)).map((i) => { const c = n(i.costo) || D.unitario(i, D.mejor(i)); return D.convierte(c, i.unidad, ren.u); }).filter((x) => x > 0); if (P.length) return { p: sum(P, (x) => x) / P.length, de: 'precio' };
    return { p: n(ren.costo), de: n(ren.costo) > 0 ? 'mano' : '' };
  }
  /* de qué insumos baja lo que entra. Si son varios (pierna y costilla) se reparte como se han comprado: nadie lo separa en la báscula. */
  function reparte(ren, docs, kg, ts) {
    const I = docs.filter((d) => d.tipo === 'insumo' && !d._borrado && (ren.ins || []).includes(d.id)).map((i) => ({ i, f: D.convierte(1, i.unidad, ren.u) })).filter((x) => x.f > 0); if (!I.length || !(kg > 0)) return null; const L = llegadas(ren, docs, ts - 15 * DIA, ts), T = sum(L, (x) => x.q), out = {}; let resto = kg;
    I.forEach((x, j) => { const q = j === I.length - 1 ? resto : r3(kg * (T > 0 ? sum(L.filter((y) => y.ins === x.i.id), (y) => y.q) / T : 1 / I.length)); resto = r3(resto - q); if (q > 0) out[x.i.id] = r6(q * x.f); }); return out;
  }

  /* ================= proponer a partir del menú ================= */
  /* des: lo que se tira · g: gramos de un taco o plato · dib: [lo que entra, lo que sobra, cocinándose] */
  const FAM = [
    { k: 'barbacoa', c: /pierna|costilla|borrego|chivo|\bres\b|pecho|falda|espaldilla|maciza|cachete|lengua|carne|cabeza/, n: 'Barbacoa', r: /barbaco|\bbirria/, des: 'hueso', cuece: true, g: 45 }, { k: 'menudo', c: /pancita|menudo|libro|callo|pata|cuajar|toalla/, n: 'Menudo', r: /\bmenudo|pancita|\bmondongo/, cuece: true, g: 250 }, { k: 'carnitas', c: /cerdo|puerco|pierna|costilla|maciza|cuerito|trompa|espaldilla|lomo|carne/, n: 'Carnitas', r: /carnitas/, des: 'hueso', cuece: true, g: 50 },
    { k: 'pastor', c: /cerdo|puerco|pierna|costilla|maciza|cuerito|trompa|espaldilla|lomo|carne/, n: 'Pastor', r: /pastor|trompo|adobada/, cuece: true, cruda: true, g: 38 }, { k: 'camaron', n: 'Camarón', r: /camaron|aguachile/, des: 'cáscara', cuece: true, g: 65 }, { k: 'pozole', c: /cerdo|puerco|pierna|costilla|maciza|cuerito|trompa|espaldilla|lomo|carne/, n: 'Pozole', r: /pozole/, des: 'hueso', cuece: true, g: 120 }, { k: 'cochinita', c: /cerdo|puerco|pierna|costilla|maciza|cuerito|trompa|espaldilla|lomo|carne/, n: 'Cochinita', r: /cochinita|pibil/, cuece: true, g: 45 },
    { k: 'asada', c: /arrachera|asada|suadero|bistec|\bres\b|diezmillo|sirloin|carne/, n: 'Carne asada', r: /asada|arrachera|suadero|bistec|sirloin/, cuece: true, cruda: true, g: 45 }, { k: 'pollo', n: 'Pollo', r: /\bpollo/, des: 'hueso', cuece: true, g: 120 }, { k: 'pescado', n: 'Pescado', r: /pescado|filete|tilapia|salmon|atun|ceviche/, cuece: true, cruda: true, g: 120 }, { k: 'elote', n: 'Elotes', r: /elote|esquite/, u: 'pieza', g: 1 },
    { k: 'curry', n: 'Curry', r: /curry|masala|tikka/, cuece: true, g: 320 }, { k: 'corte', c: /rib|new york|bone|bife|filete|lomo|\bres\b|corte/, n: 'Cortes', r: /rib ?eye|new york|t-?bone|\bbife|tomahawk|picana/, des: 'recorte', cruda: true, cuece: false, g: 350 }];
  const fam = (t) => { const z = llano(t); return FAM.find((f) => f.r.test(z)) || null; };
  /* lo que lleva cada uno, según su nombre. Es una propuesta: el negocio la corrige. */
  function gramos(nom, f, porKilo) {
    const z = llano(nom); let m; if (porKilo) return { v: 1, fijo: true }; if (f && f.u === 'pieza') return { v: /doble/.test(z) ? 2 : 1, fijo: !/esquite/.test(z) };
    if (/(1\/2|½|medio)\s*(kilo|kg)/.test(z)) return { v: .5, fijo: true }; if (/(1\/4|¼|cuarto)\s*(de\s*)?(kilo|kg)/.test(z)) return { v: .25, fijo: true }; if (/(3\/4|¾)\s*(de\s*)?(kilo|kg)/.test(z)) return { v: .75, fijo: true }; if ((m = /(\d+(?:\.\d+)?)\s*(kilos?|kgs?)\b/.exec(z))) return { v: n(m[1]), fijo: true }; if (/\b(kilo|kg)\b/.test(z)) return { v: 1, fijo: true };
    if ((m = /(\d{2,4})\s*(g|gr|grs|gramos)\b/.exec(z))) return { v: n(m[1]) / 1000, fijo: false };
    const g = (f ? f.g : 100) / 1000, taco = g <= .1 ? g : .045, uno = (q) => ({ v: r3(taco * q), fijo: false });
    if (/consome|caldo/.test(z) && !(f && f.g > 100)) return { v: .02, fijo: false }; if ((m = /(\d+)\s*(pz|pzas?|piezas|tacos|taquitos)/.exec(z)) || (m = /orden\s*(?:de\s*)?(\d+)/.exec(z))) return uno(n(m[1])); if (/orden|tacos\b/.test(z)) return uno(3); if (/\btaco|tostada|gordita|sope/.test(z)) return uno(1); if (/quesadilla|mulita|volcan/.test(z)) return uno(1.3); if (/gringa/.test(z)) return uno(2); if (/torta|burrito|hamburguesa|sandwich/.test(z)) return uno(2.5);
    const gr = g > .1 ? g : taco * 4; if (/grande|\bgde/.test(z)) return { v: gr, fijo: false }; if (/chic[oa]|\bch\b|infantil|nino/.test(z)) return { v: r3(gr * .56), fijo: false }; if (/median/.test(z)) return { v: r3(gr * .78), fijo: false }; return { v: gr > .1 ? gr : taco, fijo: false };
  }
  /* grupos del menú que parecen salir de lo mismo */
  function propone(plats, cats, usados) {
    const C = new Map((cats || []).map((c) => [c.id, c.nombre || ''])), G = new Map(), ya = usados || new Set();
    (plats || []).filter((p) => p.activo !== false && !ya.has(p.id)).forEach((p) => { const f = fam(p.nombre) || (!/refresco|agua|cerveza|bebida|postre|cafe|jugo/.test(llano(C.get(p.catId)) + ' ' + llano(p.nombre)) ? fam(C.get(p.catId)) : null); if (!f) return; if (!G.has(f.k)) G.set(f.k, { f, L: [] }); G.get(f.k).L.push(p); });
    return [...G.values()].sort((a, b) => FAM.indexOf(a.f) - FAM.indexOf(b.f));
  }

  root.NuvoorRendimientoDatos = { n, sum, r3, r6, pide, cuenta, pierde, buenas, alcanza, rinde, entro, cerrada, orden, llave, porciones, base, def, lineasDe, junta, pausa, cadena, costumbre, raro, sirve, promedio, Kv, lleva, llegadas, precioDe, reparte, FAM, fam, gramos, propone, DIA };
})(typeof window === 'undefined' ? globalThis : window);
