/* ------------------------------------------------------------------
   Ventas → Tablero del año (23 dic 2026)
   Decisiones de Carlos («Voy con las 6»):
     · Meta de ventas por año, repartida en meses y editable.
     · Comparar con el año pasado y, si se elige, con el antepasado.
     · El tablero va primero en Ventas.
   El resumen viene del SQL 80 (años completos, del lado del servidor). Sin el
   SQL 80, o sin nube, se arma con las ventas cargadas en el aparato.
   Aquí no hay estado global: index.html pasa datos y callbacks.
   ------------------------------------------------------------------ */
(function () {
  "use strict";
  const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const MES_L = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const COLOR = { a0: "#3f8fd0", a1: "#9b98c2", a2: "#cfcde3", meta: "#f5a524" };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (x) => { const n = Number(x); return isFinite(n) ? n : 0; };
  const mx = (n) => "$" + Math.round(num(n)).toLocaleString("es-MX");
  const corto = (n) => { n = num(n); const a = Math.abs(n);
    return a >= 1e6 ? "$" + (n / 1e6).toLocaleString("es-MX", { maximumFractionDigits: 1 }) + " M" : a >= 1e4 ? "$" + Math.round(n / 1e3).toLocaleString("es-MX") + " mil" : mx(n); };
  const pct = (a, b) => (b > 0 ? Math.round((a / b - 1) * 100) : null);

  /* ---------- con las ventas cargadas (sin SQL 80) ----------
     Mismo formato que regresa nuvoor_ventas_tablero. */
  function agrega(ventas, anio, hoyISO, util) {
    const hoyMD = Number(anio) === Number(String(hoyISO).slice(0, 4)) ? String(hoyISO).slice(5, 10) : "12-31";
    const meses = {}, alDia = {}, primera = {}, vend = {};
    (ventas || []).forEach((v) => {
      if (!v || v.abonoDe || v.esAbono) return;
      const f = String(v.fecha || ""); if (!/^\d{4}-\d{2}-\d{2}/.test(f)) return;
      const y = Number(f.slice(0, 4)), k = f.slice(0, 7);
      if (v.clienteId) { if (!primera[v.clienteId] || f < primera[v.clienteId]) primera[v.clienteId] = f; }
      if (y < anio - 2 || y > anio) return;
      const m = meses[k] || (meses[k] = { k, total: 0, n: 0, piezas: 0, util: 0 });
      m.total += num(v.total); m.n += 1; m.piezas += num(v.piezas); m.util += num(v.utilidad);
      if (f.slice(5, 10) <= hoyMD) { const a = alDia[y] || (alDia[y] = { total: 0, n: 0 }); a.total += num(v.total); a.n += 1; }
      if (y === anio) { const nom = (v.vendedor && v.vendedor.nombre) || "Sin asignar";
        const x = vend[nom] || (vend[nom] = { nombre: nom, total: 0, n: 0 }); x.total += num(v.total); x.n += 1; }
    });
    const nuevos = {};
    Object.values(primera).forEach((f) => { const y = Number(f.slice(0, 4)); if (y >= anio - 2 && y <= anio && f.slice(5, 10) <= hoyMD) nuevos[y] = (nuevos[y] || 0) + 1; });
    return { anio, hoy: hoyMD, utilidad: !!util,
      meses: Object.values(meses).sort((a, b) => (a.k < b.k ? -1 : 1)).map((m) => (util ? m : Object.assign({}, m, { util: null }))),
      al_dia: alDia, nuevos,
      vendedores: Object.values(vend).sort((a, b) => b.total - a.total).slice(0, 12) };
  }

  /* ---------- números del tablero ---------- */
  function datos(r, meta, hoyISO) {
    const anio = Number(r.anio);
    const porMes = (y) => { const a = new Array(12).fill(0); (r.meses || []).forEach((m) => { if (Number(m.k.slice(0, 4)) === y) a[Number(m.k.slice(5, 7)) - 1] = num(m.total); }); return a; };
    const series = [anio, anio - 1, anio - 2].map((y) => ({ y, meses: porMes(y) }));
    const acum = (a) => { let s = 0; return a.map((x) => (s += x)); };
    const esActual = anio === Number(String(hoyISO).slice(0, 4));
    const mesHoy = esActual ? Number(String(hoyISO).slice(5, 7)) - 1 : 11;
    const diaHoy = esActual ? Number(String(hoyISO).slice(8, 10)) : 31;
    const ad = (y) => (r.al_dia && (r.al_dia[y] || r.al_dia[String(y)])) || { total: 0, n: 0 };
    const nv = (y) => num(r.nuevos && (r.nuevos[y] != null ? r.nuevos[y] : r.nuevos[String(y)]));
    const ya = ad(anio), antes = ad(anio - 1);
    const total = series[0].meses.reduce((s, x) => s + x, 0);
    let m = null;
    if (meta && num(meta.total) > 0) {
      const meses = Array.isArray(meta.meses) && meta.meses.length === 12 ? meta.meses.map(num) : new Array(12).fill(num(meta.total) / 12);
      const diasMes = new Date(anio, mesHoy + 1, 0).getDate();
      const esperado = meses.slice(0, mesHoy).reduce((s, x) => s + x, 0) + meses[mesHoy] * Math.min(1, diaHoy / diasMes);
      m = { total: num(meta.total), meses, llevas: total, pct: Math.round(total / num(meta.total) * 100), esperadoPct: Math.round(esperado / num(meta.total) * 100),
            faltan: Math.max(0, num(meta.total) - total), acum: acum(meses) };
    }
    return { anio, esActual, mesHoy, series, acum: series.map((s) => acum(s.meses)), total,
      kpi: { ventas: ya.total, ventasPrev: antes.total, delta: pct(ya.total, antes.total),
             ticket: ya.n ? ya.total / ya.n : 0, ticketPrev: antes.n ? antes.total / antes.n : 0,
             nuevos: nv(anio), nuevosPrev: nv(anio - 1), n: ya.n },
      meta: m, vendedores: r.vendedores || [], hayPrev: series[1].meses.some((x) => x > 0), hayAnte: series[2].meses.some((x) => x > 0) };
  }

  // Reparte una meta anual en 12 meses: como se vendió el año pasado, o parejo.
  function reparte(total, comoAnio) {
    total = num(total);
    const base = (comoAnio || []).map(num), s = base.reduce((a, b) => a + b, 0);
    const crudo = s > 0 ? base.map((x) => total * x / s) : new Array(12).fill(total / 12);
    const r = crudo.map((x) => Math.round(x / 100) * 100);
    r[11] += Math.round(total - r.reduce((a, b) => a + b, 0));
    return r;
  }

  /* ---------- dibujo ---------- */
  const delta = (d, txt) => d == null ? `<em>${esc(txt)}</em>` : `<em class="${d >= 0 ? "vt-sube" : "vt-baja"}">${d >= 0 ? "+" : "−"}${Math.abs(d)}% ${esc(txt)}</em>`;

  function medidor(m) {
    const p = Math.max(0, Math.min(1, m.pct / 100)), e = Math.max(0, Math.min(1, m.esperadoPct / 100));
    const pt = (f) => { const a = Math.PI * (1 - f); return [130 + 100 * Math.cos(a), 130 - 100 * Math.sin(a)]; };
    const [x, y] = pt(p), [ex, ey] = pt(e), [ix, iy] = [130 + 84 * Math.cos(Math.PI * (1 - e)), 130 - 84 * Math.sin(Math.PI * (1 - e))];
    return `<svg viewBox="0 0 260 172" class="vt-medidor" role="img" aria-label="Llevas ${m.pct}% de la meta del año">
      <path d="M30 130 A100 100 0 0 1 230 130" fill="none" stroke="var(--vt-linea)" stroke-width="22" stroke-linecap="round"/>
      ${p > 0 ? `<path d="M30 130 A100 100 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="url(#vtG)" stroke-width="22" stroke-linecap="round"/>` : ""}
      <line x1="${ix.toFixed(1)}" y1="${iy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="${COLOR.meta}" stroke-width="4" stroke-linecap="round"/>
      <defs><linearGradient id="vtG" x1="0" x2="1"><stop offset="0" stop-color="#4c4780"/><stop offset="1" stop-color="#3f8fd0"/></linearGradient></defs>
      <text x="130" y="112" text-anchor="middle" class="vt-grande">${m.pct}%</text>
      <text x="130" y="164" text-anchor="middle">La raya naranja: a esta fecha deberías ir en ${m.esperadoPct}%</text></svg>`;
  }

  function lineas(d, conAnte) {
    const W = 640, H = 220, x0 = 52, x1 = W - 14, y0 = 18, y1 = H - 30;
    const listas = [d.acum[0].slice(0, d.mesHoy + 1), d.acum[1]].concat(conAnte ? [d.acum[2]] : []);
    if (d.meta) listas.push(d.meta.acum);
    const max = Math.max(1, ...listas.flat());
    const X = (i) => x0 + (x1 - x0) * i / 11, Y = (v) => y1 - (y1 - y0) * v / max;
    const pl = (a, color, extra) => `<polyline fill="none" stroke="${color}" ${extra} points="${a.map((v, i) => X(i).toFixed(1) + "," + Y(v).toFixed(1)).join(" ")}"/>`;
    const guias = [0, 0.5, 1].map((f) => `<line x1="${x0}" y1="${Y(max * f).toFixed(1)}" x2="${x1}" y2="${Y(max * f).toFixed(1)}" stroke="var(--vt-linea)"/><text x="${x0 - 6}" y="${(Y(max * f) + 4).toFixed(1)}" text-anchor="end">${corto(max * f)}</text>`).join("");
    const ult = d.acum[0][d.mesHoy];
    return `<svg viewBox="0 0 ${W} ${H}" class="vt-svg" role="img" aria-label="Ventas acumuladas de ${d.anio} contra ${d.anio - 1}">${guias}
      ${d.meta ? pl(d.meta.acum, COLOR.meta, 'stroke-width="2.5" stroke-dasharray="2 6" stroke-linecap="round"') : ""}
      ${conAnte ? pl(d.acum[2], COLOR.a2, 'stroke-width="2.5"') : ""}
      ${pl(d.acum[1], COLOR.a1, 'stroke-width="3" stroke-dasharray="7 5"')}
      ${pl(d.acum[0].slice(0, d.mesHoy + 1), COLOR.a0, 'stroke-width="4" stroke-linejoin="round" stroke-linecap="round"')}
      <circle cx="${X(d.mesHoy).toFixed(1)}" cy="${Y(ult).toFixed(1)}" r="5.5" fill="${COLOR.a0}"/>
      ${MES.map((m, i) => `<text x="${X(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${m}</text>`).join("")}</svg>`;
  }

  function barras(d, conAnte, util) {
    const ys = conAnte ? [2, 1, 0] : [1, 0];
    const max = Math.max(1, ...ys.flatMap((i) => d.series[i].meses));
    const col = { 0: COLOR.a0, 1: COLOR.a1, 2: COLOR.a2 };
    return `<div class="vt-barras" role="img" aria-label="Ventas por mes de ${ys.map((i) => d.series[i].y).join(", ")}">${MES.map((m, k) => `<div class="vt-mes${k === d.mesHoy && d.esActual ? " hoy" : ""}">
        <div class="vt-col">${ys.map((i) => { const v = d.series[i].meses[k];
          return `<i style="height:${Math.max(v > 0 ? 2 : 0, v / max * 100).toFixed(1)}%;background:${col[i]}" title="${esc(MES_L[k] + " " + d.series[i].y + ": " + mx(v))}"></i>`; }).join("")}</div>
        <span>${m}</span></div>`).join("")}</div>`;
  }

  function vendedores(d) {
    const v = d.vendedores; if (!v.length) return `<div class="vt-vacio">Todavía no hay ventas con vendedor en ${d.anio}.</div>`;
    const max = Math.max(1, ...v.map((x) => num(x.total)));
    return `<div class="vt-filas">${v.map((x) => `<div class="vt-fila"><span>${esc(x.nombre)}</span><i style="width:${(num(x.total) / max * 100).toFixed(1)}%"></i><b>${mx(x.total)}</b><small>${num(x.n).toLocaleString("es-MX")} ${num(x.n) === 1 ? "venta" : "ventas"}</small></div>`).join("")}</div>`;
  }

  function formaMeta(d, meta) {
    const total = meta && num(meta.total) > 0 ? num(meta.total) : Math.round((d.series[1].meses.reduce((a, b) => a + b, 0) || d.total) * 1.1 / 1000) * 1000;
    const meses = meta && Array.isArray(meta.meses) && meta.meses.length === 12 ? meta.meses.map(num) : reparte(total, d.hayPrev ? d.series[1].meses : null);
    return `<form class="vt-forma" data-vt="meta-forma">
      <label>Meta de ventas de ${d.anio}<input type="number" min="1" step="1000" inputmode="numeric" name="total" id="vtMetaTotal" value="${total}" required></label>
      <div class="vt-seg" role="group" aria-label="Cómo repartir la meta">
        <button type="button" data-vt="reparte-prev" ${d.hayPrev ? "" : "disabled"}>Como vendiste en ${d.anio - 1}</button>
        <button type="button" data-vt="reparte-parejo">Parejo cada mes</button></div>
      <details><summary>Ajustar por mes</summary><div class="vt-meses">${MES_L.map((m, i) => `<label>${m}<input type="number" min="0" step="100" inputmode="numeric" name="m${i}" id="vtMetaM${i}" value="${Math.round(meses[i])}"></label>`).join("")}</div></details>
      <div class="vt-acc"><button class="btn primary" type="submit">Guardar meta</button><button class="btn sm ghost" type="button" data-vt="meta-cancela">Cancelar</button></div></form>`;
  }

  // el: contenedor. o: {resumen, meta, hoy, puedeMeta, conAnte, editaMeta, nota, util}
  function pinta(el, o) {
    const d = datos(o.resumen, o.meta, o.hoy);
    const k = d.kpi, prev = d.anio - 1;
    const hasta = d.esActual ? "hasta hoy" : "del año";
    const metaCaja = o.editaMeta ? formaMeta(d, o.meta)
      : d.meta ? medidor(d.meta) + `<div class="vt-meta-pie"><span>${mx(d.meta.llevas)} de ${mx(d.meta.total)}${d.meta.faltan ? " · faltan " + mx(d.meta.faltan) : " · meta cumplida"}</span>${o.puedeMeta ? '<button class="btn sm ghost" type="button" data-vt="meta-edita">Cambiar meta</button>' : ""}</div>`
      : `<div class="vt-vacio">Todavía no hay meta para ${d.anio}.${o.puedeMeta ? "" : " La pone el administrador."}</div><div class="vt-vacio">Con una meta verás cuánto llevas, cuánto falta y si vas a tiempo mes con mes.</div>${o.puedeMeta ? '<button class="btn primary" type="button" data-vt="meta-edita">Poner meta del año</button>' : ""}`;
    el.innerHTML = `<div class="vt">
      <div class="vt-top"><div class="vt-anio"><button class="btn sm" type="button" data-vt="anio" data-d="-1" aria-label="Año anterior">‹</button><b>${d.anio}</b>
        <button class="btn sm" type="button" data-vt="anio" data-d="1" aria-label="Año siguiente" ${d.esActual ? "disabled" : ""}>›</button></div>
        <button class="vt-chip" type="button" data-vt="ante" aria-pressed="${!!o.conAnte}">Comparar también con ${d.anio - 2}</button></div>
      ${o.nota ? `<div class="vt-nota">${esc(o.nota)}</div>` : ""}
      <div class="vt-kpis">
        <div class="vt-kpi lead"><small>Ventas ${d.anio} ${hasta}</small><b>${mx(k.ventas)}</b>${delta(k.delta, "contra " + prev)}</div>
        <div class="vt-kpi"><small>Meta ${d.anio}</small><b>${d.meta ? d.meta.pct + "%" : "Sin meta"}</b><em>${d.meta ? (d.meta.faltan ? "Faltan " + mx(d.meta.faltan) : "Cumplida") : o.puedeMeta ? "Ponla abajo" : "La pone el administrador"}</em></div>
        <div class="vt-kpi"><small>Ticket promedio</small><b>${mx(k.ticket)}</b>${delta(pct(k.ticket, k.ticketPrev), "contra " + prev)}</div>
        <div class="vt-kpi"><small>Clientes nuevos</small><b>${k.nuevos.toLocaleString("es-MX")}</b>${delta(pct(k.nuevos, k.nuevosPrev), "contra " + prev)}</div></div>
      <div class="vt-rejilla">
        <section class="vt-caja vt-c4"><h3>Meta del año</h3>${metaCaja}</section>
        <section class="vt-caja vt-c8"><h3>${d.anio} contra ${prev}</h3><div class="vt-sub">Ventas acumuladas mes a mes</div>${lineas(d, o.conAnte)}
          <div class="vt-ley"><span style="--c:${COLOR.a0}">${d.anio}</span><span style="--c:${COLOR.a1}">${prev}</span>${o.conAnte ? `<span style="--c:${COLOR.a2}">${d.anio - 2}</span>` : ""}${d.meta ? `<span style="--c:${COLOR.meta}">Meta</span>` : ""}</div>
          ${d.hayPrev ? "" : `<div class="vt-vacio">No hay ventas de ${prev} para comparar.</div>`}</section>
        <section class="vt-caja vt-c6"><h3>Ventas por mes</h3><div class="vt-sub">Pasa el dedo o el mouse por una barra para ver su total</div>${barras(d, o.conAnte)}
          <div class="vt-ley">${o.conAnte ? `<span style="--c:${COLOR.a2}">${d.anio - 2}</span>` : ""}<span style="--c:${COLOR.a1}">${prev}</span><span style="--c:${COLOR.a0}">${d.anio}</span></div></section>
        <section class="vt-caja vt-c6"><h3>Quién vende</h3><div class="vt-sub">${d.anio}, por quien cobró la venta</div>${vendedores(d)}</section>
      </div></div>`;
    return d;
  }

  window.NuvoorVentasTablero = { agrega, datos, reparte, pinta };
})();
