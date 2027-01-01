if (typeof window === "undefined") globalThis.window = globalThis;
/* Motor de costos: las mismas cuentas para los cuatro sistemas. Sin pantalla, para poder probarlo aparte.
   Regla de oro: todo se mide SIN IVA. El IVA que cobras no es tuyo y el que pagas lo recuperas,
   salvo cuando lo que vendes está exento: ahí el IVA de tus compras sí es costo.

   it.p     precio de lista. En Imprenta va sin IVA (se cotiza «más IVA»); en los demás ya lo trae.
   it.iva   0.16, 0 o "ex" (exento)
   it.mats  [{i: insumo, c: cuánto usas, m: % que se desperdicia}]
   it.quien / it.min     quién lo hace y minutos;  it.maq / it.mmin  máquina y minutos
   it.grupo              cuántas personas se reparten el costo (una clase)
   b.base.modo           cómo se reparte lo que pagas aunque no vendas: hora, peso o pieza */
window.NuvoorCostosMotor = (() => {
  "use strict";
  const n = (v) => { const x = Number(String(v ?? "").replace(/,/g, "")); return isFinite(x) ? x : 0; };
  const r2 = (v) => Math.round((v + (v < 0 ? -1e-9 : 1e-9)) * 100) / 100;
  const ex = (it) => it.iva === "ex", tasa = (it) => ex(it) ? 0 : n(it.iva);
  /* «más IVA» puede ser de todo el negocio (Imprenta) o de una sola cosa (un platillo) */
  const masIva = (b, it) => it.aparte ?? !!b.aparte;
  const neto = (b, it, p) => masIva(b, it) ? p : p / (1 + tasa(it));
  const publico = (b, it, N) => masIva(b, it) ? N : N * (1 + tasa(it));
  const cobrado = (b, it, p) => masIva(b, it) ? p * (1 + tasa(it)) : p;

  /* lo que cuesta una unidad del insumo: sin su IVA, o con él si lo que vendes es exento */
  function unidad(s, conIva) { const t = n(s.iva), base = n(s.paga) / (s.trae > 0 ? n(s.trae) : 1), sin = s.con ? base / (1 + t) : base; return conIva ? sin * (1 + t) : sin; }
  function linea(b, it, x, sube) { const s = b.ins[x.i], u = unidad(s, ex(it)) * (1 + n(sube) / 100), m = Math.min(95, Math.max(0, n(x.m))), usa = u * n(x.c), total = usa / (1 - m / 100); return { s, u, usa, merma: total - usa, total }; }
  const horaDe = (g) => g.hora != null ? n(g.hora) : n(g.mes) / Math.max(1, n(g.hrs));
  const suma = (L) => L.reduce((s, x) => s + n(x.m), 0);
  const gastos = (b) => suma(b.gastos), sueldos = (b) => suma(b.sueldos || []);
  /* donde el sueldo se reparte por minuto (Imprenta), la gente del taller también se paga completa cada mes */
  const taller = (b) => b.sueldos || b.pagaPorTrabajo ? 0 : Object.entries(b.gente || {}).reduce((s, [k, g]) => b.items.some((x) => x.quien === k) ? s + (g.mes != null ? n(g.mes) : n(g.hora) * n(b.base.hora)) : s, 0);

  /* qué parte de un gasto del mes le toca a uno de estos */
  function toca(b, it, total, N, grupo) { const B = b.base;
    if (!(n(B[B.modo]) > 0)) return 0;   /* sin saber cuánto se vende no se puede repartir: la pantalla lo pide */
    if (B.modo === "peso") return total / Math.max(1, n(B.peso)) * N;
    if (B.modo === "pieza") return total / Math.max(1, n(B.pieza));
    return total / Math.max(1, n(B.hora)) * n(it.min) / 60 / Math.max(1, grupo); }

  function cuenta(b, it, o = {}) {
    const p = n(o.p ?? it.p), grupo = Math.max(1, n(o.grupo ?? it.grupo) || 1), desc = n(o.desc), pv = p * (1 - desc / 100);
    const Nl = neto(b, it, p), N = r2(neto(b, it, pv)), cobra = r2(cobrado(b, it, pv)), iva = r2(cobra - N);
    const lin = it.mats.map((x) => { const L = linea(b, it, x, o.sube); return { x, ...L, total: r2(L.total) }; }), mat = r2(lin.reduce((s, L) => s + L.total, 0)), merma = r2(lin.reduce((s, L) => s + L.merma, 0));
    const G = it.quien ? b.gente[it.quien] : null, porHora = G ? r2(horaDe(G) * n(it.min) / 60 / grupo) : 0, rep = b.sueldos ? r2(toca(b, it, sueldos(b), Nl, grupo)) : 0, mo = r2(porHora + rep);
    const M = it.maq ? b.maqs[it.maq] : null, maq = M ? r2(n(M.hora) * n(it.mmin) / 60 / grupo) : 0;
    const fijo = r2(toca(b, it, gastos(b), Nl, grupo));
    const pct = o.pago === "efectivo" ? 0 : o.pago === "tarjeta" ? n(b.com) : o.pago === "app" ? n(b.app) : n(b.com) * n(b.tarj) / 10, com = r2(cobra * pct / 100 * (ex(it) ? 1.16 : 1));
    const cuesta = r2(mat + mo + maq + fijo + com), queda = r2(N - cuesta), directo = r2(mat + maq + com + (b.pagaPorTrabajo ? porHora : 0));
    return { p: pv, lista: p, N, cobra, iva, lin, mat, merma, mo, porHora, rep, maq, fijo, com, pctCom: pct, cuesta, queda, m: N > 0 ? queda / N * 100 : 0, sobreCosto: cuesta > 0 ? queda / cuesta * 100 : 0, directo, aporta: r2(N - directo), grupo, falta: !it.mats.length && !it.quien, resta: r2((masIva(b, it) ? N : cobra) - mat) };
  }

  /* precio para que quede cierto % de lo que cobras sin IVA. meta 0 = para no perder */
  function precioPara(b, it, meta, exacto) {
    const c = cuenta(b, it), B = b.base, t = tasa(it), pct = B.modo === "peso" && n(B.peso) > 0 ? (gastos(b) + (b.sueldos ? sueldos(b) : 0)) / Math.max(1, n(B.peso)) : 0;
    const com = n(b.com) * n(b.tarj) / 1000 * (1 + t) * (ex(it) ? 1.16 : 1), fijo = B.modo === "peso" ? 0 : c.fijo + c.rep, abajo = 1 - pct - com - n(meta) / 100;
    if (abajo <= .02) return null;
    const N = (c.mat + c.maq + c.porHora + fijo) / abajo, P = publico(b, it, N), paso = n(it.paso) || n(b.paso) || 1;
    return exacto ? P : Math.ceil(P / paso - 1e-6) * paso;
  }

  /* el mes día por día, con lo que de verdad se vendió: hasta qué día se trabajó para pagar gastos.
     D = {ult: último día del mes, hoy, dias: {día: {venta, aporta}}}. Lo que se vendió sin saber su costo no entra en «aporta». */
  function mes(b, D) {
    const pagar = gastos(b) + sueldos(b) + taller(b), L = []; let venta = 0, aporta = 0, k = 0, con = 0;
    for (let d = 1; d <= D.ult; d++) { const x = D.dias[d]; if (x) { venta += n(x.venta); aporta += n(x.aporta); if (n(x.venta) > 0) con++; if (!k && pagar > 0 && aporta >= pagar - .005) k = d; } L.push({ d, venta: x ? n(x.venta) : 0, est: d > D.hoy ? "f" : !x || !(n(x.venta) > 0) ? "no" : k === d ? "x" : k ? "t" : "g" }); }
    const cierra = D.hoy >= D.ult, paso = con >= 5 ? aporta / D.hoy : 0, alcanza = paso > 0 ? Math.ceil(pagar / paso) : 0;
    return { L, venta: r2(venta), aporta: r2(aporta), pagar: r2(pagar), utilidad: r2(aporta - pagar), k, con, cierra, avance: pagar > 0 ? aporta / pagar : 0, alcanza, faltara: paso > 0 ? r2(Math.max(0, pagar - paso * D.ult)) : 0 };
  }
  /* cuántas unidades cubren el mes si sólo vendieras de ésta, y cuántas compensan un cambio */
  const igual = (antes, despues, uds) => despues > 0 ? Math.ceil(antes * uds / despues - 1e-9) : Infinity;
  return { n, r2, ex, tasa, masIva, neto, publico, cobrado, unidad, linea, horaDe, gastos, sueldos, taller, toca, cuenta, precioPara, mes, igual };
})();
if (typeof module !== "undefined") module.exports = window.NuvoorCostosMotor;
