/* Nuvoor Imprenta · El arte de los servicios de impresión (lonas, tarjetas, vinil, copias…).
   Un servicio también pasa por Diseño: lleva el archivo del cliente, se analiza a la medida en que se imprime
   y se le hace su pre prensa antes de liberarlo a Producción.

   Dónde vive: en «apps» del concepto, igual que las ubicaciones de un artículo, con la seña «sv»
   (f = la pieza o su frente, v = la vuelta). La base ya deja a Diseño cambiar «apps» y nada más del pedido (SQL 120),
   y las cuentas no leen «apps» cuando el concepto es un servicio: el precio no cambia.

     { id, sv:'f'|'v', de, ubic, ancho, alto (cm), sinArmado:true, tecnicaId:'', art, no:true si no lleva diseño,
       pp:{ aj, giro, sang, marcas, espejo, en, cols, filas, por, hojas, art, quien, fecha } }

   Los pedidos de antes no traen esto. Mientras no hayan pasado de Diseño se les ofrece al vuelo («virtual»), sin escribir
   nada hasta que alguien sube un archivo o decide. Los que ya están en producción o listos se quedan como están.

   Usa funciones del cotizador (svProd, svCalc, svBaseDe…), por eso se carga después de él. */
(function(){'use strict';
const n = v => { const x = parseFloat(v); return isFinite(x) ? x : 0; }, r1 = v => Math.round(v*10)/10, r2 = v => Math.round(v*100)/100;
const CARAS = {f:"frente", v:"vuelta"};

/* ---------- qué servicio es y de qué tamaño sale ---------- */
const svcDe = it => it && it.modo === "impresion" && it.svc && it.svc.pid && it.svc.st ? it.svc : null;
const raiz = pid => { const p = svProd(pid); return p && p.propia ? p.base || "" : pid; };
/* de fábrica sólo las copias no llevan diseño; en cada concepto se puede cambiar */
const llevaSolo = pid => raiz(pid) !== "copias";
const caras = svc => { const pr = svProd(svc.pid), g = pr && svGruposVis(pr, svc.st).find(x=>x.id === "caras"); return g && String(svc.st.sel[g.id]) === "dos" ? ["f","v"] : ["f"]; };
const TAM = {c4:[10.8,14], c2:[14,21.6], c1:[21.6,27.9]};
const lee = t => { const m = String(t||"").match(/(\d+(?:\.\d+)?)\s*[×x]\s*(\d+(?:\.\d+)?)\s*(cm|m)\b/); return m ? [m[1]*(m[3] === "m" ? 100 : 1), m[2]*(m[3] === "m" ? 100 : 1)] : null; };
/* {w,h} en cm. fija: la escribió Ventas y de ahí salió el precio. libre: puede ir parada o acostada. largo: rollo, el alto lo da el archivo. */
function medida(svc){
  const pr = svProd(svc.pid), st = svc.st; if(!pr) return null;
  if(pr.medida){ const f = pr.medida === "m" ? 100 : 1; return n(st.w) > 0 && n(st.h) > 0 ? {w:r2(n(st.w)*f), h:r2(n(st.h)*f), fija:true} : null; }
  const b = svBaseDe(pr, st);
  if(st.arm && st.arm.on && svArmable(pr, b.base, b.cobro)) return n(st.arm.w) > 0 && n(st.arm.h) > 0 ? {w:n(st.arm.w), h:n(st.arm.h), fija:true, libre:true} : null;
  const sop = svSoporte(pr, b.base, b.cobro);
  if(sop && sop.h) return {w:sop.h[0], h:sop.h[1], fija:true, libre:true, hoja:true};
  if(sop && sop.r) return {w:r1(sop.r*100), h:0, fija:true, largo:true, cot:r1(n(st.q)*100)};
  if(raiz(svc.pid) === "tarjetas") return {w:9, h:5, libre:true};
  if(raiz(svc.pid) === "volantes"){ const t = TAM[st.sel.tam]; if(t) return {w:t[0], h:t[1], fija:true, libre:true}; }
  for(const g of svGruposVis(pr, st)){ const o = g.ops && (g.modo === "base" || g.id === "tam" || g.id === "est") && svOpsVis(g, st, pr).find(x=>String(x.id) === String(st.sel[g.id])), m = o && (lee(o.nom) || (SV_SOP[o.id]||{}).h); if(m) return {w:m[0], h:m[1], libre:!/^(rollup|hibRollup)$/.test(raiz(svc.pid)), fija:!/hasta/i.test(o.nom) && !!lee(o.nom)}; }
  return null;
}
/* cuántas piezas iguales salen */
function piezas(svc){ const pr = svProd(svc.pid), st = svc.st, b = svBaseDe(pr, st); if(st.arm && st.arm.on && svArmable(pr, b.base, b.cobro)) return Math.max(1, Math.round(n(st.arm.n))); const s = svSoporte(pr, b.base, b.cobro); return s && s.r ? 1 : Math.max(1, Math.round(n(st.q))); }

/* ---------- las piezas de arte de un pedido o cotización ---------- */
const items = g => (g && g.items && g.items.length ? g.items : g ? [{id:"", modo:g.modo, svc:g.svc, apps:g.apps}] : []);
const activo = (g, L) => { const i = L.findIndex(x=>x.id && x.id === g.itemId); return i >= 0 ? i : Math.min(Math.max(0, Math.round(n(g.iAct))), L.length - 1); };
const guardadasDe = (g, it, k, a) => (k === a && Array.isArray(g.apps) ? g.apps : it.apps) || [];
/* un pedido todavía le toca a Diseño: es cotización, o su orden no ha pasado de «En diseño» */
function vive(g){
  if(!g || !g.op) return true; if(g.op.diseno && g.op.diseno.liberado) return false;
  let e = g.op.estatus || "Pendiente"; if(e === "Detenida"){ const h = (g.op.historial||[]).filter(x=>x.estatus !== "Detenida"); e = h.length ? h[h.length-1].estatus : "Pendiente"; }
  return e === "Pendiente" || e === "En diseño";
}
function nombra(a, svc, cara, dos){
  const pr = svProd(svc.pid), nom = pr ? pr.nom : "Servicio", m = medida(svc);
  a.de = nom; a.ubic = nom + (dos ? ", " + CARAS[cara] : "");
  if(m){ const suya = a.med && (!m.fija || m.largo); if(m.largo){ a.ancho = m.w; a.alto = suya ? a.med.h : largoDe(a, m.w); } else if(suya){ a.ancho = a.med.w; a.alto = a.med.h; } else { a.ancho = m.w; a.alto = m.h; const F = m.libre && forma(a.art); if(F){ const [pw,ph] = F; if((pw > ph) !== (m.w > m.h) && pw !== ph && m.w !== m.h){ a.ancho = m.h; a.alto = m.w; } } } }
  else { a.ancho = a.med ? a.med.w : 0; a.alto = a.med ? a.med.h : 0; }
  return a;
}
/* proporción de la pieza que trae el archivo: en un PDF es su corte, sin el sangrado; de un archivo que no se abre no se sabe */
const forma = (art, px) => !art || art.cerrado ? null : art.pdf ? [art.pdf.w, art.pdf.h] : art.px || px || null;
const largoDe = (a, w) => { const f = forma(a.art); return f && f[0] ? r1(w*f[1]/f[0]) : 0; };
function virtual(it, k, cara, dos){
  const svc = it.svc, a = {id:"sv-" + (it.id || k) + "-" + cara, sv:cara, sinArmado:true, tecnicaId:"", art:null};
  if(!llevaSolo(svc.pid)) a.no = true;
  if(cara === "f" && svc.art && svc.art.url) a.art = Object.assign({}, svc.art, {ok:false});     /* la imagen de referencia que se guardaba antes */
  return nombra(a, svc, cara, dos);
}
/* todas, también las que no llevan diseño: [{it,k,a,svc,virt}] */
function lista(g){
  const L = items(g), act = activo(g, L), v = vive(g), S = [];
  L.forEach((it, k)=>{ const svc = svcDe(it), T = guardadasDe(g, it, k, act);
    if(!svc || !svProd(svc.pid)){ if(!svc) T.forEach(a=>{ if(!a.sv) S.push({it, k, a}); }); else T.filter(a=>a.sv).forEach(a=>S.push({it, k, a, svc})); return; }
    const M = T.filter(a=>a.sv), C = caras(svc);
    C.forEach(c=>{ const a = M.find(x=>x.sv === c); if(a) S.push({it, k, a, svc}); else if(v) S.push({it, k, a:virtual(it, k, c, C.length > 1), svc, virt:true}); }); });
  return S;
}
const apps = g => lista(g).map(x=>x.a).filter(a=>!a.no);
const hay = g => items(g).some(it=>!!svcDe(it));
const uno = (g, id) => lista(g).find(x=>x.a.id === id) || null;
/* escribe en el pedido lo que estaba al vuelo. En una cotización además pone al día nombre y medida, y suelta lo que ya no va. */
function materializa(g){
  const L = items(g), act = activo(g, L), nueva = !g.op, ap = lista(g);
  L.forEach((it, k)=>{ const T = guardadasDe(g, it, k, act), svc = svcDe(it); let R;
    if(!svc){ if(!nueva || !T.some(a=>a.sv)) return; R = T.filter(a=>!a.sv); }
    else { const mias = ap.filter(x=>x.k === k).map(x=>x.a); if(nueva) mias.forEach(a=>nombra(a, svc, a.sv, mias.length > 1)); R = T.filter(a=>!a.sv).concat(mias, nueva ? [] : T.filter(a=>a.sv && !mias.includes(a))); }
    if(g.items && g.items.length) it.apps = R; if(k === act || !(g.items && g.items.length)) g.apps = R; });
  return g;
}
/* mientras se cotiza: las del concepto que está abierto, ya puestas en la cotización */
function abierto(q){ const it = {id:q.itemId, modo:q.modo, svc:q.svc, apps:q.apps||[]}, svc = svcDe(it); if(!svc) return []; const C = caras(svc); q.apps = q.apps || [];
  return C.map(c=>{ let a = q.apps.find(x=>x.sv === c); if(!a){ a = virtual(it, 0, c, C.length > 1); q.apps.push(a); } return nombra(a, svc, c, C.length > 1); }); }
/* al escoger otro servicio: el archivo se queda, la decisión de «no lleva» vuelve a la del servicio nuevo */
function cambia(q){ (q.apps||[]).filter(a=>a.sv).forEach(a=>{ delete a.med; delete a.pp; if(llevaSolo(q.svc.pid) || a.art) delete a.no; else a.no = true; }); }

/* ---------- subir: la copia ligera para verla y el archivo como llegó para imprimirlo ---------- */
/* lo hace archivo-cliente.js: imagen, PDF, Illustrator o un archivo que sólo se guarda */
const sube = (file, o) => NuvoorArchivo.sube(file, o);
/* el archivo nuevo toma el lugar del anterior; si el anterior era el del cliente y no se podía abrir, se conserva para bajarlo */
function sigueDe(art, antes){ const c = antes && (antes.cerrado && antes.orig ? {id:antes.orig.id, url:antes.orig.url, tipo:antes.orig.tipo, kb:antes.orig.kb, nombre:antes.nombre} : antes.cliente); if(c && !art.cerrado) art.cliente = c; art.version = antes ? (antes.version || 1) + 1 : 1; return art; }

/* ---------- el análisis: qué tan nítido sale a su medida, si tiene la misma forma y si trae fondo ---------- */
const metas = (w, h) => { const m = Math.max(w, h); return m >= 100 ? [100, 60] : m >= 45 ? [150, 100] : [250, 150]; };
function analiza(a, o){
  o = o || {}; const art = a.art || null, D = art && art.pdf, px = forma(art, o.px), w = n(a.ancho), h = n(a.alto), V = [], pp = o.pp || a.pp || {};
  if(!art) return {est:"sin", V}; if(art.cerrado){ V.push({k:"pend", t:(art.porque || "Es un archivo " + art.cerrado) + ": aquí no se puede ver", s:"Ya está guardado como llegó. Diseño lo baja, lo abre en su programa y sube la versión lista"}); return {est:"cerrado", V}; }
  if(!px) return {est:"mide", V}; const mas = ()=>{ if(D && D.sinLetra) V.push({k:"pend", t:"Trae letras sin incluir", s:"Pueden cambiar al imprimir: pídelo con las letras en curvas"}); if(D && D.plano) V.push({k:"ok", t:"Viene protegido", s:"Se imprime como imagen a 300 puntos por pulgada"}); if(art.sinOrig) V.push({k:"pend", t:"Quedó sólo la copia ligera", s:"No había espacio para el original: pídelo otra vez antes de imprimir en grande"}); };
  if(!(w > 0 && h > 0)){ mas(); return {est:"medida", V, px}; }
  const gira = n(pp.giro) % 180 === 90, pw = gira ? px[1] : px[0], ph = gira ? px[0] : px[1], ll = (pp.aj || "llenar") === "llenar", k = ll ? Math.max(w/pw, h/ph) : Math.min(w/pw, h/ph), vector = !!(art.svg || (D && D.ppi === null)), ppp = vector ? 0 : Math.round(D ? D.ppi/k : 2.54/k), [bien, pasa] = metas(w, h), R = {px, w, h, ppp, bien, pasa, V, vector};
  R.nit = vector || ppp >= bien ? "ok" : ppp >= pasa ? "pend" : "no";
  if(vector) V.push({k:"ok", t:"Sale nítido a cualquier medida", s:"Es un dibujo de líneas, no una foto"});
  else if(D) V.push({k:R.nit, t:R.nit === "ok" ? "Sale nítido" : R.nit === "pend" ? "Pasa, pero conviene pedir fotos más grandes" : "Las fotos que trae se van a ver borrosas", s:"Sus fotos quedan a " + ppp + " puntos por pulgada a esta medida" + (R.nit === "ok" ? "; las letras y líneas salen perfectas" : "; lo ideal son " + bien)});
  else V.push({k:R.nit, t:R.nit === "ok" ? "Sale nítido" : R.nit === "pend" ? "Pasa, pero conviene pedir uno más grande" : "Se va a ver borroso", s:ppp + " puntos por pulgada a esta medida" + (R.nit === "ok" ? "" : "; lo ideal son " + bien + ": un archivo de " + Math.ceil(w/2.54*bien).toLocaleString("es-MX") + " × " + Math.ceil(h/2.54*bien).toLocaleString("es-MX") + " px")});
  const f = (pw/ph)/(w/h), dif = Math.abs(1 - Math.min(f, 1/f));
  R.forma = dif <= .025 ? "ok" : Math.abs(1 - Math.min((ph/pw)/(w/h), (w/h)/(ph/pw))) < dif - .05 ? "girar" : "otra"; R.corta = ll ? Math.round(dif*100) : 0;
  V.push(R.forma === "ok" ? {k:"ok", t:"Tiene la misma forma que la pieza", s:D ? "El archivo mide " + r1(D.w) + " × " + r1(D.h) + " cm" + (D.bl ? " y ya trae " + r1(D.bl*10) + " mm de sangrado" : "") : art.svg ? "Se acomoda a la medida pedida" : px[0].toLocaleString("es-MX") + " × " + px[1].toLocaleString("es-MX") + " px"} : R.forma === "girar" ? {k:"pend", t:"Viene al revés que la pieza", s:"Gíralo para que quede como se pidió"} : {k:"pend", t:"No tiene la misma forma que la pieza", s:ll ? "Al llenarla se recorta " + R.corta + "% del diseño" : "Sin recortar quedan orillas en blanco"});
  if(art.alfa) V.push({k:"ok", t:"Trae el fondo transparente", s:"Sólo se imprime el dibujo"}); mas();
  R.est = V.some(x=>x.k === "no") ? "no" : V.some(x=>x.k === "pend") ? "pend" : "ok"; return R;
}

/* ---------- la pre prensa: cómo se acomoda y qué lleva ---------- */
const HOJAS = [["carta","Carta",21.6,27.9],["t1117","28 × 43 cm",27.9,43.2],["t1218","30 × 46 cm",30.5,45.7],["t1319","33 × 48 cm",33,48.3]];
/* en dónde se puede acomodar esta pieza: sola, en hoja o en el rollo del servicio */
function lugares(svc, a){
  const pr = svProd(svc.pid), st = svc.st, b = svBaseDe(pr, st), sop = svSoporte(pr, b.base, b.cobro), m = medida(svc) || {}, w = n(a.ancho), h = n(a.alto), L = [["una", "Una por página"]], cab = (W, H) => (w <= W && h <= H) || (h <= W && w <= H);
  if(m.largo || m.hoja) return {L, d:"una"};
  if(sop && sop.h && cab(sop.h[0], sop.h[1])) return {L:L.concat([["sop", "En su hoja, " + r1(sop.h[0]) + " × " + r1(sop.h[1]) + " cm", sop.h[0], sop.h[1]]]), d:"sop"};
  let R = null; try{ R = svCalc(svc.pid, st); }catch(e){} const rollo = sop && sop.r ? sop.r*100 : R && R.acomodo && R.acomodo.rollo ? R.acomodo.rollo*100 : 0;
  if(rollo && w > 0 && Math.min(w, h) <= rollo) L.push(["rollo", "En el rollo de " + (rollo >= 100 ? r2(rollo/100) + " m" : r1(rollo) + " cm"), rollo, 0]);
  const lm = R && R.lamina; if(lm && lm.cabe && piezas(svc) > 1) L.push(["lamina", "En la hoja de " + r1(lm.HW*100) + " × " + r1(lm.HH*100) + " cm", lm.HW*100, lm.HH*100]);
  if(!rollo && !lm && w > 0 && h > 0) HOJAS.forEach(x=>{ if(cab(x[2] - 1, x[3] - 1) && Math.max(w, h) < x[3]*.75) L.push(x); });
  const chicas = piezas(svc) > 1 && ["tarjetas","volantes"].includes(raiz(svc.pid));
  return {L, d: piezas(svc) > 1 && L.some(x=>x[0] === "rollo") ? "rollo" : piezas(svc) > 1 && L.some(x=>x[0] === "lamina") ? "lamina" : chicas && L.length > 1 ? L[L.length-1][0] : "una"};
}
const SANG = a => Math.max(n(a.ancho), n(a.alto)) >= 45 ? [0, 10, 30, 50] : [0, 2, 3, 5];
/* lo que se propone al abrirla; si ya se había hecho, lo que se dejó */
function propone(svc, a){
  const A = analiza(Object.assign({}, a, {pp:null})), l = lugares(svc, a), sub = raiz(svc.pid), ch = SANG(a), m = medida(svc) || {}, corta = !m.hoja && ["tarjetas","volantes","etiquetas","cajaImp"].includes(sub);
  const p = {aj: m.largo ? "llenar" : A.forma === "otra" && A.corta > 12 ? "entero" : "llenar", giro: A.forma === "girar" ? 90 : 0, sang: corta ? ch[2] : 0, marcas: corta, espejo: sub === "subImp" || sub === "subPieza", en:l.d};
  if(a.pp && a.pp.en){ ["aj","giro","sang","marcas","espejo","en"].forEach(k=>{ if(a.pp[k] !== undefined) p[k] = a.pp[k]; }); if(!l.L.some(x=>x[0] === p.en)) p.en = l.d; }
  return p;
}
/* la hoja armada, en cm: cajas de cada pieza sin su sangrado */
function arma(svc, a, pp){
  const w = n(a.ancho), h = n(a.alto), sg = n(pp.sang)/10, l = lugares(svc, a).L.find(x=>x[0] === pp.en) || ["una"], N = piezas(svc), mg = pp.marcas ? .9 : 0; if(!(w > 0 && h > 0)) return null;
  if(l[0] === "una") return {W:w + 2*sg + 2*mg, H:h + 2*sg + 2*mg, C:[{x:sg + mg, y:sg + mg, w, h, r:0}], por:1, cols:1, filas:1, hojas:N, n:N, unaSola:true};
  const W = l[2], gap = sg > 0 ? 2*sg : pp.en === "rollo" || pp.en === "lamina" ? .5 : 0, or = Math.max(.5, mg + sg); let mejor = null;
  const prueba = (aw, ah, r, HH) => { const cols = Math.floor((W - 2*or + gap)/(aw + gap) + 1e-6); if(cols < 1) return null; if(!HH){ const filas = Math.ceil(N/cols); return {aw, ah, r, cols, filas, por:N, H:2*or + filas*(ah + gap) - gap}; } const filas = Math.floor((HH - 2*or + gap)/(ah + gap) + 1e-6); return filas < 1 ? null : {aw, ah, r, cols, filas, por:cols*filas, H:HH}; };
  [prueba(w, h, 0, l[3]), prueba(h, w, 1, l[3])].forEach(z=>{ if(z && (!mejor || (l[3] ? z.por > mejor.por : z.H < mejor.H - .01))) mejor = z; });
  if(!mejor) return {no:true, C:[], por:0};
  const z = mejor, usa = z.cols*(z.aw + gap) - gap, x0 = pp.en === "rollo" ? or : (W - usa)/2, y0 = l[3] ? (z.H - (z.filas*(z.ah + gap) - gap))/2 : or, C = [], tope = l[3] ? z.por : N;
  for(let i = 0; i < tope; i++) C.push({x:x0 + (i % z.cols)*(z.aw + gap), y:y0 + Math.floor(i/z.cols)*(z.ah + gap), w:z.aw, h:z.ah, r:z.r});
  return {W, H:z.H, C, por:z.por, cols:z.cols, filas:z.filas, gap, hojas:l[3] ? Math.ceil(N/z.por) : 1, n:N, rollo:!l[3], sobra:l[3] ? Math.ceil(N/z.por)*z.por - N : 0};
}
/* ajuste de la imagen dentro de una caja con su sangrado: medidas en cm desde el centro, antes de girar la pieza en la hoja */
function encaja(a, pp, px){
  const sg = n(pp.sang)/10, ll = pp.aj === "llenar", w0 = n(a.ancho), h0 = n(a.alto), w = w0 + (ll ? 2*sg : 0), h = h0 + (ll ? 2*sg : 0), g = n(pp.giro) % 180 === 90, D = a.art && a.art.pdf, bl = D ? n(D.bl) : 0, F = forma(a.art, px) || px, T = [F[0] + 2*bl, F[1] + 2*bl], ver = x=>g ? [x[1], x[0]] : x, [pw, ph] = ver(F), [tw, th] = ver(T);
  /* si el archivo ya trae su sangrado y alcanza, la pieza se queda a su tamaño y sólo se deja ver; si no, se agranda para cubrirlo */
  let k = ll ? Math.max(w0/pw, h0/ph) : Math.min(w0/pw, h0/ph); if(ll && sg && (tw*k < w - .02 || th*k < h - .02)) k = Math.max(w/tw, h/th);
  return {cw:w, ch:h, iw:T[0]*k, ih:T[1]*k, giro:n(pp.giro)};       /* iw,ih: el archivo completo sin girar */
}
/* marcas de corte: por fuera del sangrado, en la orilla de la rejilla */
function marcas(z, pp){
  if(!pp.marcas || !z.C.length) return []; const sg = n(pp.sang)/10, d = sg + .15, L = .5, xs = [...new Set(z.C.flatMap(c=>[r2(c.x), r2(c.x + c.w)]))], ys = [...new Set(z.C.flatMap(c=>[r2(c.y), r2(c.y + c.h)]))], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), M = [];
  xs.forEach(x=>{ M.push([x, y0 - d, x, y0 - d - L], [x, y1 + d, x, y1 + d + L]); }); ys.forEach(y=>{ M.push([x0 - d, y, x0 - d - L, y], [x1 + d, y, x1 + d + L, y]); }); return M;
}
function dice(a, pp, z){ pp = pp || a.pp || {}; const T = []; if(pp.directo) return "Se usa el archivo tal cual"; if(!z) return ""; T.push(z.unaSola ? (z.n > 1 ? "Una por página, " + z.n.toLocaleString("es-MX") + " copias" : "Una pieza a su tamaño") : z.rollo ? z.n + (z.n === 1 ? " pieza" : " piezas") + " en " + (z.H >= 100 ? r2(z.H/100) + " m" : r1(z.H) + " cm") + " de rollo" : z.por + " por hoja de " + r1(z.W) + " × " + r1(z.H) + " cm, " + z.hojas + (z.hojas === 1 ? " hoja" : " hojas")); if(n(pp.sang)) T.push("sangrado de " + (n(pp.sang) >= 10 ? n(pp.sang)/10 + " cm" : n(pp.sang) + " mm")); if(pp.marcas) T.push("marcas de corte"); if(pp.espejo) T.push("en espejo"); return T.join(" · "); }
/* lo que Diseño decidió usar como llegó (un bordado, un archivo de corte) no lleva PDF: se baja el archivo */
const conPdf = a => lista1(a) && !a.pp.directo;
const lista1 = a => !!(a && a.art && a.art.ok && a.pp && a.pp.art === a.art.id);

/* ---------- el PDF para imprimir: a su tamaño, con el archivo como llegó ---------- */
const PT = 72/2.54, TOPE = 14000;          /* un PDF llega a 5 m por lado: más grande va a escala 1:10 y el nombre lo dice */
/* las fotos de teléfono traen sus datos acostados y una seña (EXIF) que dice cómo enderezarlas: el PDF no la lee */
function acostada(b){ const v = new DataView(b.buffer); let i = 2; try{ while(i < Math.min(b.length, 200000)){ const m = v.getUint16(i), l = v.getUint16(i + 2); if(m === 0xFFE1 && v.getUint32(i + 4) === 0x45786966){ const t = i + 10, le = v.getUint16(t) === 0x4949, d = t + v.getUint32(t + 4, le), k = v.getUint16(d, le); for(let j = 0; j < k; j++) if(v.getUint16(d + 2 + j*12, le) === 0x112) return v.getUint16(d + 10 + j*12, le) !== 1; return false; } if((m & 0xFF00) !== 0xFF00 || m === 0xFFDA) return false; i += 2 + l; } }catch(e){} return false; }
async function trae(art){ const b = await NuvoorArchivo.baja(NuvoorArchivo.original(art)), by = new Uint8Array(await b.arrayBuffer()), t = by[0] === 0x89 && by[1] === 0x50 ? "png" : by[0] === 0xFF && by[1] === 0xD8 ? "jpg" : "otro";
  if(t !== "otro" && !(t === "jpg" && acostada(by))) return {t, by}; const im = await createImageBitmap(b); return enBytes(im, t === "jpg"); }
async function enBytes(im, jpg){ let c = im; if(!c.toBlob){ c = document.createElement("canvas"); c.width = im.width; c.height = im.height; c.getContext("2d").drawImage(im, 0, 0); } const p = await new Promise(k=>c.toBlob(k, jpg ? "image/jpeg" : "image/png", .95)); return {t:jpg ? "jpg" : "png", by:new Uint8Array(await p.arrayBuffer())}; }
/* mete el archivo al PDF y dice cómo dibujarlo ocupando un cuadro de 1 × 1. Un PDF entra como PDF: sus líneas, letras y colores no se tocan. */
async function mete(Q, D, a, e, caja){
  const art = a.art, d = art.pdf, O = Q;
  if(d && art.orig && !d.plano) try{ const k = art.orig.id, S = caja[k] || (caja[k] = await Q.PDFDocument.load(await NuvoorArchivo.bytes(art), {updateMetadata:false})), c = d.caja, w = c[2] - c[0], h = c[3] - c[1], im = await D.embedPage(S.getPage(d.pag - 1), {left:c[0], bottom:c[1], right:c[2], top:c[3]}), g = d.rot % 180 !== 0, t = -d.rot*Math.PI/180, W = g ? h : w, H = g ? w : h;
    return {im, ops:[O.concatTransformationMatrix(1/W, 0, 0, 1/H, 0, 0), O.concatTransformationMatrix(Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0), O.concatTransformationMatrix(1, 0, 0, 1, -w/2, -h/2)]}; }catch(x){ console.warn("pdf como imagen", x); }
  let f; if(art.orig && (d || art.svg)) f = await enBytes(await NuvoorArchivo.fuente(art, Math.max(e.iw, e.ih)/2.54*300), !art.alfa); else f = await trae(art);
  return {im: f.t === "png" ? await D.embedPng(f.by) : await D.embedJpg(f.by), ops:[O.concatTransformationMatrix(1, 0, 0, 1, -.5, -.5)]};
}
async function pdf(g, LL){
  const L = LL.filter(x=>x.svc && conPdf(x.a)); if(!L.length) return null; const Q = await NuvoorEnviar.pdfLib(), D = await Q.PDFDocument.create(), abiertos = {}; let esc = 1;
  const Z = L.map(x=>arma(x.svc, x.a, x.a.pp)); if(Z.some(z=>Math.max(z.W, z.H)*PT > TOPE)) esc = 10;
  for(let i = 0; i < L.length; i++){ const a = L[i].a, pp = a.pp, z = Z[i], e = encaja(a, pp, a.art.px), F = await mete(Q, D, a, e, abiertos), im = F.im, u = PT/esc, P = D.addPage([z.W*u, z.H*u]), ops = [];
    const nombre = P.node.newXObject("Arte", im.ref), O = Q;
    for(const c of z.C){ const cx = (c.x + c.w/2)*u, cy = (z.H - c.y - c.h/2)*u, W = e.cw*u, H = e.ch*u, m = pp.espejo ? -1 : 1, q = -Math.PI/2*c.r, t = -e.giro*Math.PI/180;
      ops.push(O.pushGraphicsState(), O.concatTransformationMatrix(m, 0, 0, 1, cx, cy), O.concatTransformationMatrix(Math.cos(q), Math.sin(q), -Math.sin(q), Math.cos(q), 0, 0), O.rectangle(-W/2, -H/2, W, H), O.clip(), O.endPath(), O.concatTransformationMatrix(Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0), O.concatTransformationMatrix(e.iw*u, 0, 0, e.ih*u, 0, 0), ...F.ops, O.drawObject(nombre), O.popGraphicsState()); }
    P.pushOperators(...ops);
    marcas(z, pp).forEach(k=>P.drawLine({start:{x:k[0]*u, y:(z.H - k[1])*u}, end:{x:k[2]*u, y:(z.H - k[3])*u}, thickness:Math.max(.12, .4/esc), color:Q.rgb(0, 0, 0)})); }
  D.setTitle((g.op ? g.op.folio : g.folio) + " para imprimir"); const by = await D.save(); return {blob:new Blob([by], {type:"application/pdf"}), esc, nombre:limpiaNombre("imprimir " + (g.op ? g.op.folio : g.folio) + (esc > 1 ? " escala 1 a 10" : "")) + ".pdf"};
}
/* «tarjetas (frente y vuelta) y lona» */
function junta(L){ const G = []; L.forEach(a=>{ const k = a.de || a.ubic, g = G.find(x=>x.k === k); if(g) g.c.push(CARAS[a.sv]); else G.push({k, u:a.ubic, c:[CARAS[a.sv]]}); }); const T = G.map(g=>(g.c.length > 1 ? g.k + " (" + [...new Set(g.c)].join(" y ") + ")" : g.u || "").toLowerCase()); return T.length > 1 ? T.slice(0, -1).join(", ") + " y " + T[T.length-1] : T[0] || ""; }
window.NuvoorArteSvc = {junta, svcDe, raiz, llevaSolo, caras, medida, piezas, vive, lista, apps, hay, uno, materializa, abierto, cambia, sube, analiza, metas, lugares, propone, SANG, arma, encaja, marcas, dice, hecha:lista1, conPdf, pdf, nombra, forma, sigueDe,
  otraPagina:(art, p)=>NuvoorArchivo.otraPagina(art, p), acepta:()=>NuvoorArchivo.ACEPTA, topeMb:()=>NuvoorArchivo.TOPE_MB,
  /* puntos por pulgada de un diseño a cierta medida: 0 = de líneas, nítido siempre; null = no se sabe */
  ppp(art, w, h){ if(!art || art.cerrado || !(w > 0 && h > 0)) return null; const D = art.pdf; if(art.svg || (D && D.ppi === null)) return 0; const f = forma(art); if(!f) return null; return Math.round(D ? D.ppi*Math.min(D.w/w, D.h/h) : Math.min(f[0]/(w/2.54), f[1]/(h/2.54))); }};
})();
