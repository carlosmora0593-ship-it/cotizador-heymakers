/* Nuvoor Imprenta · El arte de los servicios de impresión (lonas, tarjetas, vinil, copias…).
   Un servicio también pasa por Diseño: lleva el archivo del cliente, se analiza a la medida en que se imprime
   y se le hace su pre prensa antes de liberarlo a Producción.

   Dónde vive: en «apps» del concepto, igual que las ubicaciones de un artículo, con la seña «sv»
   (f = la pieza o su frente, v = la vuelta). La base ya deja a Diseño cambiar «apps» y nada más del pedido (SQL 120),
   y las cuentas no leen «apps» cuando el concepto es un servicio: el precio no cambia.

     { id, sv:'f'|'v', de, ubic, ancho, alto (cm), sinArmado:true, tecnicaId:'', art, no:true si no lleva diseño,
       pp:{ aj, giro, sang, marcas, espejo, en, cols, filas, por, hojas, art, quien, fecha,
            tipo (recto, figura, dobleces, cuadernillo o boletos; los de antes no lo traen y son recto),
            pz:{w,h} y nn: la pieza que se repite dentro de la hoja o el rollo del servicio, y cuántas,
            sil:{mm, bl, caja, pat, trz}: contorno de corte y base blanca; las líneas viven en su archivo (trz), aquí sólo la medida y el acomodo,
            dob: cuántos cuerpos, num:{…}: la numeración, cua:{jgo, gr}: juegos y papel del cuadernillo, prensa: cruces, barra de color y folio },
       ap:{ k:'pide'|'si'|'cambios'|'sin', f (con qué se aprobó), quien, medio, por, fecha, nota, ev } }   el visto bueno del cliente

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
function sigueDe(art, antes){
  /* lo que se limpió o se pasó a líneas aquí conserva siempre el del cliente, completo, para poder regresar */
  const c = antes && (antes.cliente || (antes.cerrado && antes.orig ? {id:antes.orig.id, url:antes.orig.url, tipo:antes.orig.tipo, kb:antes.orig.kb, nombre:antes.nombre} : art.hecho ? (x=>({id:x.id, url:x.url, tipo:x.tipo, kb:x.kb, nombre:antes.nombre, art:Object.assign({}, antes, {ok:false})}))(antes.orig || antes) : null));
  if(art.regresa) delete art.regresa; else if(c && !art.cerrado) art.cliente = c; art.version = antes ? (antes.version || 1) + 1 : 1; return art; }

/* ---------- el análisis: qué tan nítido sale a su medida, si tiene la misma forma y si trae fondo ---------- */
const metas = (w, h) => { const m = Math.max(w, h); return m >= 100 ? [100, 60] : m >= 45 ? [150, 100] : [250, 150]; };
function analiza(a, o){
  o = o || {}; a = conPz(a, o.pp || a.pp); const art = a.art || null, D = art && art.pdf, px = forma(art, o.px), w = n(a.ancho), h = n(a.alto), V = [], pp = o.pp || a.pp || {};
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
  V.push(tipoDe(o && o.pp) === "figura" && R.forma !== "ok" ? {k:"ok", t:"Se acomoda completo en su medida", s:"El corte sigue el dibujo, no el rectángulo"} : R.forma === "ok" ? {k:"ok", t:"Tiene la misma forma que la pieza", s:D ? "El archivo mide " + r1(D.w) + " × " + r1(D.h) + " cm" + (D.bl ? " y ya trae " + r1(D.bl*10) + " mm de sangrado" : "") : art.svg ? "Se acomoda a la medida pedida" : px[0].toLocaleString("es-MX") + " × " + px[1].toLocaleString("es-MX") + " px"} : R.forma === "girar" ? {k:"pend", t:"Viene al revés que la pieza", s:"Gíralo para que quede como se pidió"} : {k:"pend", t:"No tiene la misma forma que la pieza", s:ll ? "Al llenarla se recorta " + R.corta + "% del diseño" : "Sin recortar quedan orillas en blanco"});
  if(art.alfa) V.push({k:"ok", t:"Trae el fondo transparente", s:"Sólo se imprime el dibujo"}); mas();
  R.est = V.some(x=>x.k === "no") ? "no" : V.some(x=>x.k === "pend") ? "pend" : "ok"; return R;
}

/* ---------- la pre prensa: cómo se acomoda y qué lleva ---------- */
const HOJAS = [["carta","Carta",21.6,27.9],["t1117","28 × 43 cm",27.9,43.2],["t1218","30 × 46 cm",30.5,45.7],["t1319","33 × 48 cm",33,48.3]];
const TIPOS = {recto:"Corte derecho", figura:"Corte a la figura", dobleces:"Con dobleces", cuadernillo:"Cuadernillo engrapado", boletos:"Boletos numerados"};
const tipoDe = pp => (pp && pp.tipo) || "recto", entero = v => Math.max(0, Math.round(n(v)));
/* cuando el servicio vende la hoja o el metro (etiquetas, tabloides, DTF), el archivo puede ser la hoja completa o una pieza que se repite */
const conPz = (a, pp) => pp && pp.pz && n(pp.pz.w) > 0 && n(pp.pz.h) > 0 ? Object.assign({}, a, {ancho:n(pp.pz.w), alto:n(pp.pz.h)}) : a;
const seRepite = svc => { const m = medida(svc) || {}; return !!(m.hoja || m.largo); };
/* qué trabajos le quedan a este servicio y cuál se recomienda. txt: cómo se llama el pedido, por si dice «boletos» o «rifa» */
function tipos(svc, a, txt){
  const r = raiz(svc.pid), sel = (svc.st && svc.st.sel) || {}, D = a.art && a.art.pdf, dig = ["copias","tabloide","tarjetas","volantes"].includes(r) || (!r && svSecDe(svc.pid) === "digital"), L = ["recto"];
  if(!["copias","volantes","rollup","hibRollup"].includes(r)) L.push("figura"); if(dig) L.push("dobleces");
  if(dig && D && D.n >= 4 && !D.plano && a.art.orig && a.sv !== "v") L.push("cuadernillo"); if(dig) L.push("boletos");
  const rec = L.includes("cuadernillo") && D.n >= 8 && D.n % 4 === 0 ? "cuadernillo" : dig && /bolet|rifa|numerad|foliad/i.test(txt || "") ? "boletos" : dig && /tr[ií]ptico|d[ií]ptico/i.test(txt || "") ? "dobleces" : L.includes("figura") && ((/vinil/i.test(r) && sel.corte === "cont") || (r === "etiquetas" && sel.corte === "medio")) ? "figura" : "recto";
  return {L, rec};
}
/* en dónde se puede acomodar esta pieza: sola, en hoja o en el rollo del servicio */
/* pp.hoja: lo que Diseño ajusta del papel. {w,h,nom}: otra hoja o rollo (h 0); pi y la: pinza y su lado; mg: orillas sin imprimir, en mm (arriba, derecha, abajo, izquierda). pp.ori "h": la hoja acostada. */
function lugares(svc, a, pp){ const l = lugares0(svc, a, pp), h = pp && pp.hoja; if(h && n(h.w) > 0) l.L.push(["mia", (h.nom || (n(h.h) ? "Otra hoja" : "Otro rollo")) + ", " + r1(n(h.w)) + (n(h.h) ? " × " + r1(n(h.h)) : "") + " cm", n(h.w), n(h.h)]); return l; }
function lugares0(svc, a, pp){
  const pr = svProd(svc.pid), st = svc.st, b = svBaseDe(pr, st), sop = svSoporte(pr, b.base, b.cobro), m = medida(svc) || {}, t = tipoDe(pp), w = n(a.ancho)*(t === "cuadernillo" ? 2 : 1), h = n(a.alto), L = [["una", "Una por página"]], cab = (W, H) => (w <= W && h <= H) || (h <= W && w <= H);
  if(pp && pp.pz && (m.largo || m.hoja)){ const x = m.hoja ? ["hoja", "En su hoja, " + r1(m.w) + " × " + r1(m.h) + " cm", m.w, m.h] : ["rollo", "En el rollo de " + r1(m.w) + " cm", m.w, 0]; return {L:[x], d:x[0]}; }
  if(m.largo || m.hoja) return {L, d:"una"};
  if(sop && sop.h && cab(sop.h[0], sop.h[1])) return {L:L.concat([["sop", "En su hoja, " + r1(sop.h[0]) + " × " + r1(sop.h[1]) + " cm", sop.h[0], sop.h[1]]]), d:"sop"};
  let R = null; try{ R = svCalc(svc.pid, st); }catch(e){} const rollo = sop && sop.r ? sop.r*100 : R && R.acomodo && R.acomodo.rollo ? R.acomodo.rollo*100 : 0;
  if(rollo && w > 0 && Math.min(w, h) <= rollo) L.push(["rollo", "En el rollo de " + (rollo >= 100 ? r2(rollo/100) + " m" : r1(rollo) + " cm"), rollo, 0]);
  const lm = R && R.lamina; if(lm && lm.cabe && piezas(svc) > 1) L.push(["lamina", "En la hoja de " + r1(lm.HW*100) + " × " + r1(lm.HH*100) + " cm", lm.HW*100, lm.HH*100]);
  if(!rollo && !lm && w > 0 && h > 0) HOJAS.forEach(x=>{ if(t === "cuadernillo" ? cab(x[2], x[3]) : cab(x[2] - 1, x[3] - 1) && Math.max(w, h) < x[3]*.75) L.push(x); });
  const chicas = piezas(svc) > 1 && ["tarjetas","volantes"].includes(raiz(svc.pid));
  return {L, d: t === "cuadernillo" && L.length > 1 ? L[1][0] : piezas(svc) > 1 && L.some(x=>x[0] === "rollo") ? "rollo" : piezas(svc) > 1 && L.some(x=>x[0] === "lamina") ? "lamina" : chicas && L.length > 1 ? L[L.length-1][0] : "una"};
}
const SANG = a => Math.max(n(a.ancho), n(a.alto)) >= 45 ? [0, 10, 30, 50] : [0, 2, 3, 5];
/* qué tan lejos del dibujo va el corte, y cuánto hueco se deja entre pieza y pieza (mm) */
const CORTES = a => Math.max(n(a.ancho), n(a.alto)) >= 45 ? [0, 3, 5, 10] : [0, 1, 2, 3, 5];
const GUARDA = ["aj","giro","sang","marcas","espejo","en","tipo","pz","nn","dob","num","cua","prensa","sil","hoja","ori","rj","om","mk","tin","nom","logo"];
/* lo que se propone al abrirla; si ya se había hecho, lo que se dejó */
function propone(svc, a, tipo){
  const t = tipo || tipoDe(a.pp), hecho = a.pp && a.pp.en && tipoDe(a.pp) === t, p = {}; let pz = hecho ? a.pp.pz : null;
  if(!pz && seRepite(svc) && ["boletos","cuadernillo"].includes(t)) pz = piezaDe(svc, a, t); else if(!pz && !hecho && t === "figura" && seRepite(svc)) pz = piezaDe(svc, a, t);
  if(t === "cuadernillo" && !pz) pz = {w:n(a.ancho), h:n(a.alto)};
  const b = conPz(a, {pz}), A = analiza(Object.assign({}, b, {pp:null})), l = lugares(svc, b, {tipo:t, pz}), sub = raiz(svc.pid), ch = SANG(b), m = medida(svc) || {}, corta = pz ? t !== "cuadernillo" : !m.hoja && (["tarjetas","volantes","cajaImp"].includes(sub) || (sub === "etiquetas" && !m.hoja));
  Object.assign(p, {aj: m.largo && !pz ? "llenar" : A.forma === "otra" && A.corta > 12 ? "entero" : "llenar", giro: A.forma === "girar" ? 90 : 0, sang: corta ? ch[2] : 0, marcas: corta, espejo: sub === "subImp" || sub === "subPieza", en:l.d});
  if(t !== "recto") p.tipo = t; if(pz) p.pz = pz;
  if(t === "figura"){ p.aj = "entero"; p.sang = 0; p.marcas = false; p.sil = {mm: CORTES(b)[2], sep:3, bl:/dtf|uv/i.test(sub), una:true}; }
  if(t === "dobleces") p.dob = 3;
  if(t === "boletos") p.num = {ini:1, dig:4, pre:"", x:.86, y:.5, pt:Math.max(8, Math.min(18, Math.round(n(b.alto)*2.2))), rot:0, dos:false, col:"n"};
  if(t === "cuadernillo") p.cua = {jgo: seRepite(svc) ? Math.max(1, Math.floor(piezas(svc)/Math.ceil(a.art.pdf.n/4))) : piezas(svc), gr:"n"};
  if(hecho){ GUARDA.forEach(k=>{ if(a.pp[k] !== undefined) p[k] = JSON.parse(JSON.stringify(a.pp[k])); }); if(p.sil && a.pp.art !== (a.art||{}).id) ["caja","pat","trz"].forEach(k=>{ delete p.sil[k]; });  if(!lugares(svc, conPz(a, p), p).L.some(x=>x[0] === p.en)) p.en = l.d; }
  return p;
}
/* medida con la que empieza la pieza que se repite: la que trae el archivo si cabe; si no, una que quepa con su misma forma */
function piezaDe(svc, a, t){
  const m = medida(svc) || {w:21.6, h:27.9}, W = m.w, H = m.h || 1e4, D = a.art && a.art.pdf, f = forma(a.art) || (t === "boletos" ? [14, 5] : [5, 5]), k2 = t === "cuadernillo" ? 2 : 1, cab = (w, h) => (w*k2 <= W && h <= H) || (h <= W && w*k2 <= H);
  let w = 0, h = 0; if(D && cab(D.w, D.h) && !(k2 === 1 && D.w > W*.8 && D.h > H*.8)){ w = D.w; h = D.h; } else { const lado = t === "cuadernillo" ? Math.max(W, H)/2 : t === "boletos" ? 14 : Math.min(6, W/2), k = t === "cuadernillo" ? Math.min(Math.max(W, m.h||0)/2/f[0], Math.min(W, m.h||W)/f[1]) : lado/Math.max(f[0], f[1]); w = f[0]*k; h = f[1]*k; }
  return {w:r1(w), h:r1(h)};
}
/* ---------- la hoja armada, en cm ----------
   {W, H, C:[{x,y,w,h,r}], por, hojas, n, np, pg(i)}: C son las piezas de la primera página, sin su sangrado; r, cuartos de vuelta.
   np: cuántas páginas distintas lleva el PDF y pg(i) las piezas de cada una (los boletos y los cuadernillos no repiten página). */
/* en cuál se acomoda, ya volteada si la pidieron acostada */
function lugarDe(svc, a, pp){ const L = lugares(svc, a, pp).L, l = L.find(x=>x[0] === pp.en) || L[0]; return pp.ori === "h" && l[3] && l[3] > l[2] || pp.ori === "v" && l[3] && l[3] < l[2] ? [l[0], l[1], l[3], l[2]] : l; }
/* lo que no se imprime de cada orilla, en cm: arriba, derecha, abajo, izquierda. La pinza es donde la máquina agarra la hoja. */
function orillas(pp, sg){ const h = pp.hoja || {}, m = MARGEN(pp) + sg, b = h.mg ? h.mg.map(v=>Math.max(n(v)/10, m)) : [0, 0, 0, 0].map(()=>Math.max(.5, m)), i = {ar:0, de:1, ab:2, iz:3}[h.la || "ar"]; if(n(h.pi) > 0) b[i] = Math.max(b[i], n(h.pi)/10 + m); return b; }
const MARGEN = pp => pp.prensa ? .95 : pp.marcas ? .9 : 0;
function arma(svc, a0, pp){
  const a = conPz(a0, pp), t = tipoDe(pp), w = n(a.ancho), h = n(a.alto); if(!(w > 0 && h > 0)) return null;
  const l = lugarDe(svc, a, pp), z = t === "figura" ? armaFigura(svc, a, pp, l) : t === "cuadernillo" ? armaCuaderno(svc, a, pp, l) : armaRejilla(svc, a, pp, l);
  if(!z || z.no || z.calc) return z; if(!z.pg){ z.np = 1; z.pg = () => ({C:z.C}); }
  if(t === "dobleces"){ z.D = z.C.flatMap(c=>dobleces(c, w, h, entero(pp.dob) || 2)); }
  if(t === "boletos" && pp.num){ const N = entero(pp.num.n) || z.n, S1 = Math.ceil(N/z.por), ini = entero(pp.num.ini), R = z.C; z.n = N; z.hojas = z.np = S1; z.sobra = S1*z.por - N; z.unaSola = z.unaSola && false; z.pilas = pp.num.or !== "f";
    /* pilas para guillotina: al cortar y encimar, cada montón queda en orden */
    z.pg = i => ({C:R.map((c, k)=>Object.assign({}, c, {nu:ini + (z.pilas ? k*S1 + i : i*z.por + k)})).filter(c=>c.nu - ini < N)}); z.C = z.pg(0).C; }
  return z;
}
function armaRejilla(svc, a, pp, l){
  const w = n(a.ancho), h = n(a.alto), sg = n(pp.sang)/10, Q = piezas(svc), pz = !!pp.pz, nn = entero(pp.nn), N = pz ? nn : Q, cot = ((medida(svc) || {}).cot) || 100, mg = MARGEN(pp);
  if(l[0] === "una") return {W:w + 2*sg + 2*mg, H:h + 2*sg + 2*mg, C:[{x:sg + mg, y:sg + mg, w, h, r:0}], por:1, cols:1, filas:1, hojas:N || 1, n:N || 1, unaSola:true};
  const q = pp.rj || {}, enRollo = pp.en === "rollo" || (pp.en === "mia" && !l[3]), W = l[2], gap = sg > 0 ? 2*sg : enRollo || pp.en === "lamina" ? .5 : 0, gx = q.sx === undefined ? gap : Math.max(2*sg, n(q.sx)/10), gy = q.sy === undefined ? gap : Math.max(2*sg, n(q.sy)/10), [oa, od, ob, oi] = orillas(pp, sg), qc = entero(q.c), qf = entero(q.f); let mejor = null, pasa = false;
  const prueba = (aw, ah, r, HH) => { let cols = Math.floor((W - oi - od + gx)/(aw + gx) + 1e-6); if(cols < 1) return null; if(qc){ if(qc > cols){ pasa = true; return null; } cols = qc; } if(!HH){ const filas = N ? Math.ceil(N/cols) : Math.floor((cot - oa - ob + gy)/(ah + gy) + 1e-6); return filas < 1 ? null : {aw, ah, r, cols, filas, por:N || cols*filas, H:oa + ob + filas*(ah + gy) - gy}; } let filas = Math.floor((HH - oa - ob + gy)/(ah + gy) + 1e-6); if(filas < 1) return null; if(qf){ if(qf > filas){ pasa = true; return null; } filas = qf; } return {aw, ah, r, cols, filas, por:cols*filas, H:HH}; };
  const g = q.g === undefined || q.g === null ? null : entero(q.g) % 4; (g === null ? [prueba(w, h, 0, l[3]), prueba(h, w, 1, l[3])] : [g % 2 ? prueba(h, w, g, l[3]) : prueba(w, h, g, l[3])]).forEach(z=>{ if(z && (!mejor || (l[3] || !N ? z.por > mejor.por : z.H < mejor.H - .01))) mejor = z; });
  if(!mejor) return {no:true, pasa, C:[], por:0};
  const z = mejor, usa = z.cols*(z.aw + gx) - gx, x0 = enRollo ? oi : oi + (W - oi - od - usa)/2, y0 = l[3] ? oa + (z.H - oa - ob - (z.filas*(z.ah + gy) - gy))/2 : oa, C = [], T = N || (l[3] ? z.por*Q : z.por), tope = l[3] ? z.por : T;
  /* v: una fila derecha y la siguiente de cabeza */
  for(let i = 0; i < tope; i++){ const f = Math.floor(i/z.cols); C.push({x:x0 + (i % z.cols)*(z.aw + gx), y:y0 + f*(z.ah + gy), w:z.aw, h:z.ah, r:q.v && f % 2 ? (z.r + 2) % 4 : z.r}); }
  return {W, H:z.H, C, por:z.por, cols:z.cols, filas:z.filas, gap:gx, hojas:l[3] ? Math.ceil(T/z.por) : 1, n:T, rollo:!l[3], sobra:l[3] ? Math.ceil(T/z.por)*z.por - T : 0};
}
/* el patrón que calculó el acomodo por forma (trazo.js), repetido hasta llenar la hoja o juntar las piezas */
function filasDe(p, W, H, tope){ const F = []; let y = 0, t = 0; for(let k = 0; k < 20000; k++){ const f = p.f[k % p.f.length]; if(H && y + f.h > H + 1e-6) break; const X = []; for(let x = p.ox[k % p.ox.length]; x + f.w <= W + 1e-6; x += p.px) X.push(x); if(!X.length) break; F.push({y, f, X}); t += X.length; if(tope && t >= tope) break; y += p.py[k % p.py.length]; } return {F, t}; }
/* lo que se le pide al acomodo: el espacio útil de la hoja o del rollo, y cuántas piezas */
function campo(svc, a0, pp){ const a = conPz(a0, pp), l = lugarDe(svc, a, pp); if(l[0] === "una") return null; const o = orillas(pp, 0), h2 = pp.hoja || {}, N = pp.pz ? entero(pp.nn) : piezas(svc), H = l[3] || (N ? 0 : ((medida(svc) || {}).cot) || 100); return {W:r2(l[2] - o[1] - o[3]), H:H ? r2(H - o[0] - o[2]) : 0, n:N || 1, sep:n((pp.sil || {}).sep), k:[l[0], l[2], H, N, MARGEN(pp), (pp.sil || {}).sep].concat(h2.mg || n(h2.pi) ? o.map(r2) : []).join("|")}; }
function armaFigura(svc, a, pp, l){
  const S = pp.sil || {}, K = S.caja, w = n(a.ancho), h = n(a.alto), mg = MARGEN(pp), Q = piezas(svc), nn = entero(pp.nn), N = pp.pz ? nn : Q; if(!K) return {calc:true, C:[], por:0};
  if(l[0] === "una") return {W:K[2] + 2*mg + .4, H:K[3] + 2*mg + .4, C:[{x:mg + .2 - K[0] - w/2, y:mg + .2 - K[1] - h/2, w, h, r:0}], por:1, cols:1, filas:1, hojas:N || 1, n:N || 1, unaSola:true, fig:true};
  const c = campo(svc, a, pp); if(!S.pat || S.pat.k !== c.k) return {calc:true, C:[], por:0}; if(S.pat.no) return {no:true, C:[], por:0};
  const o = orillas(pp, 0), R = filasDe(S.pat, c.W, c.H, l[3] ? 0 : N), C = []; let ax = 0, ay = 0; R.F.forEach(f=>f.X.forEach(x=>{ if(!l[3] && N && C.length >= N) return; const o = f.f.r % 2, pw = o ? h : w, ph = o ? w : h; C.push({x:x + f.f.dx - pw/2, y:f.y + f.f.dy - ph/2, w:pw, h:ph, r:f.f.r}); ax = Math.max(ax, x + f.f.w); ay = Math.max(ay, f.y + f.f.h); }));
  if(!C.length) return {no:true, C:[], por:0}; const H = l[3] || ay + o[0] + o[2], dx = l[3] ? o[3] + (l[2] - o[1] - o[3] - ax)/2 : o[3], dy = l[3] ? o[0] + (H - o[0] - o[2] - ay)/2 : o[0]; C.forEach(k=>{ k.x += dx; k.y += dy; }); const T = N || (l[3] ? C.length*Q : C.length);
  return {W:l[2], H, C, por:C.length, cols:0, filas:R.F.length, hojas:l[3] ? Math.ceil(T/C.length) : 1, n:T, rollo:!l[3], sobra:l[3] ? Math.ceil(T/C.length)*C.length - T : 0, fig:true};
}
/* cuadernillo engrapado al lomo: qué página va en cada lado de cada hoja. null = página en blanco */
function pliegosDe(t){ const P = Math.ceil(t/4)*4, v = k => k <= t ? k : null, S = []; for(let i = 0; i < P/4; i++) S.push([[v(P - 2*i), v(1 + 2*i)], [v(2 + 2*i), v(P - 1 - 2*i)]]); return S; }
function armaCuaderno(svc, a, pp, l){
  const D = a.art && a.art.pdf; if(!D || !(D.n >= 1)) return null; const w = n(a.ancho), h = n(a.alto), sg = n(pp.sang)/10, mg = MARGEN(pp), S = pliegosDe(D.n), J = Math.max(1, entero((pp.cua || {}).jgo)), gr = (pp.cua || {}).cr !== undefined ? n(pp.cua.cr)/10 : (pp.cua || {}).gr === "g" ? .025 : .012, rev = (pp.cua || {}).sen === "d";
  let W = 2*w + 2*(sg + mg), H = h + 2*(sg + mg); if(l[0] !== "una"){ const cab = (x, y) => W <= x + .02 && H <= y + .02; if(cab(l[2], l[3])){ W = l[2]; H = l[3]; } else if(cab(l[3], l[2])){ W = l[3]; H = l[2]; } else return {no:true, C:[], por:0}; }
  const x0 = W/2 - w, y0 = (H - h)/2, pg = i => { const s = i >> 1, sh = r2(gr*s*10)/10, p = rev ? S[s][i % 2].slice().reverse() : S[s][i % 2]; return {hoja:s + 1, lado:i % 2, C:[{x:x0, y:y0, w, h, r:0, p:p[0], ox:sh, lomo:1}, {x:x0 + w, y:y0, w, h, r:0, p:p[1], ox:-sh, lomo:-1}]}; };
  return {W, H, C:pg(0).C, pg, np:S.length*2, por:2, cols:2, filas:1, hojas:S.length*J, n:J, cua:S.length, blancas:S.length*4 - D.n, D:[[x0 + w, y0, x0 + w, y0 + h]]};
}
/* las líneas donde se dobla una pieza, a lo largo de su lado mayor */
function dobleces(c, w, h, k){ const L = [], cx = c.x + c.w/2, cy = c.y + c.h/2, g = (x, y) => { for(let i = 0; i < (c.r||0); i++) [x, y] = [-y, x]; return [r2(cx + x), r2(cy + y)]; }; for(let i = 1; i < k; i++){ const p = w >= h ? [[-w/2 + w*i/k, -h/2], [-w/2 + w*i/k, h/2]] : [[-w/2, -h/2 + h*i/k], [w/2, -h/2 + h*i/k]]; L.push([...g(...p[0]), ...g(...p[1])]); } return L; }
/* ajuste de la imagen dentro de una caja con su sangrado: medidas en cm desde el centro, antes de girar la pieza en la hoja */
function encaja(a, pp, px){ a = conPz(a, pp);
  const sg = n(pp.sang)/10, ll = pp.aj === "llenar", w0 = n(a.ancho), h0 = n(a.alto), w = w0 + (ll ? 2*sg : 0), h = h0 + (ll ? 2*sg : 0), ref = ll && sg > 0 && pp.om === "r", g = n(pp.giro) % 180 === 90, D = a.art && a.art.pdf, bl = D ? n(D.bl) : 0, F = forma(a.art, px) || px, T = [F[0] + 2*bl, F[1] + 2*bl], ver = x=>g ? [x[1], x[0]] : x, [pw, ph] = ver(F), [tw, th] = ver(T);
  /* si el archivo ya trae su sangrado y alcanza, la pieza se queda a su tamaño y sólo se deja ver; si no, se agranda para cubrirlo */
  let k = ll ? Math.max(w0/pw, h0/ph) : Math.min(w0/pw, h0/ph); const falta = ll && sg > 0 && (tw*k < w - .02 || th*k < h - .02); if(falta && !ref) k = Math.max(w/tw, h/th);
  return Object.assign({cw:w, ch:h, iw:T[0]*k, ih:T[1]*k, giro:n(pp.giro)}, ref && falta ? {ref:true, w0, h0} : {});       /* iw,ih: el archivo completo sin girar */
}
/* marcas de corte: por fuera del sangrado, en la orilla de la rejilla */
function marcas(z, pp){
  if(!pp.marcas || !z.C.length || z.fig) return []; const sg = n(pp.sang)/10, d = sg + .15, L = .5, xs = z.cua ? [r2(z.C[0].x), r2(z.C[1].x + z.C[1].w)] : [...new Set(z.C.flatMap(c=>[r2(c.x), r2(c.x + c.w)]))], ys = [...new Set(z.C.flatMap(c=>[r2(c.y), r2(c.y + c.h)]))], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), M = [];
  xs.forEach(x=>{ M.push([x, y0 - d, x, y0 - d - L], [x, y1 + d, x, y1 + d + L]); }); ys.forEach(y=>{ M.push([x0 - d, y, x0 - d - L, y], [x1 + d, y, x1 + d + L, y]); }); return M;
}
/* rayitas punteadas donde se dobla: por fuera de la pieza, para que no se vean en el trabajo terminado */
function marcasDoblez(z, pp){
  if(!z.D || !z.D.length) return []; const d = n(pp.sang)/10 + .15, L = .5, V = z.D.filter(k=>k[0] === k[2]), Hh = z.D.filter(k=>k[1] === k[3]), ys = z.C.flatMap(c=>[c.y, c.y + c.h]), xs = z.C.flatMap(c=>[c.x, c.x + c.w]), y0 = Math.min(...ys), y1 = Math.max(...ys), x0 = Math.min(...xs), x1 = Math.max(...xs), M = [];
  [...new Set(V.map(k=>k[0]))].forEach(x=>M.push([x, y0 - d, x, y0 - d - L], [x, y1 + d, x, y1 + d + L])); [...new Set(Hh.map(k=>k[1]))].forEach(y=>M.push([x0 - d, y, x0 - d - L, y], [x1 + d, y, x1 + d + L, y])); return M;
}
/* cruces de registro, barra de color y lugar del folio: en la orilla de la hoja */
function prensa(z, pp){ if(!pp.prensa) return null; const o = .42, k = pp.mk || {}; return {sinBarra:k.b === 0, sinTxt:k.t === 0, cruces:k.c === 0 ? [] : [[z.W/2, o], [z.W/2, z.H - o], [o, z.H/2], [z.W - o, z.H/2]], barra:{x:Math.max(o, z.W - 3.2), y:z.H - .58, s:.32}, txt:{x:.5, y:z.H - .3}}; }
const mmT = v => v >= 10 ? r1(v/10) + " cm" : v + " mm";
function dice(a, pp, z){ pp = pp || a.pp || {}; const T = [], t = tipoDe(pp), M = v => v.toLocaleString("es-MX"); if(pp.directo) return "Se usa el archivo tal cual"; if(!z || z.calc) return "";
  if(t === "cuadernillo") T.push("Cuadernillo de " + a.art.pdf.n + " páginas, " + z.cua + (z.cua === 1 ? " hoja" : " hojas") + " por las dos caras" + (z.n > 1 ? ", " + M(z.n) + " juegos" : ""));
  else { if(pp.pz) T.push("Pieza de " + r1(n(pp.pz.w)) + " × " + r1(n(pp.pz.h)) + " cm");
    T.push(z.unaSola ? (z.n > 1 ? "Una por página, " + M(z.n) + " copias" : "Una pieza a su tamaño") : z.rollo ? M(z.n) + (z.n === 1 ? " pieza" : " piezas") + " en " + (z.H >= 100 ? r2(z.H/100) + " m" : r1(z.H) + " cm") + " de rollo" : z.por + " por hoja de " + r1(z.W) + " × " + r1(z.H) + " cm, " + M(z.hojas) + (z.hojas === 1 ? " hoja" : " hojas")); }
  if(t === "figura" && pp.sil) T.push("corte a la figura" + (n(pp.sil.mm) ? " a " + mmT(n(pp.sil.mm)) + " del dibujo" : "") + (pp.sil.bl ? " y base blanca" : "")); if(t === "dobleces") T.push((pp.dob || 2) - 1 === 1 ? "un doblez" : pp.dob - 1 + " dobleces");
  if(t === "boletos" && pp.num) T.push("numerados del " + folioN(pp.num, entero(pp.num.ini)) + " al " + folioN(pp.num, entero(pp.num.ini) + z.n - 1));
  if(n(pp.sang)) T.push("sangrado de " + mmT(n(pp.sang)) + (pp.om === "r" ? " reflejado" : "")); if(pp.marcas && t !== "figura") T.push("marcas de corte"); if(pp.prensa) T.push("cruces y barra de color"); if(pp.espejo) T.push("en espejo"); return T.join(" · "); }
const folioN = (q, v) => (q.pre || "") + String(v).padStart(entero(q.dig) || 1, "0");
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
  /* lo que se pasó a líneas aquí mismo entra como líneas, no como foto */
  if(art.svg && art.hecho === "lineas" && art.orig) try{ const f = meteLineas(Q, D, await (await NuvoorArchivo.baja(art.orig)).text()); if(f) return f; }catch(x){ console.warn("líneas como imagen", x); }
  if(d && art.orig && !d.plano) try{ const k = art.orig.id, S = caja[k] || (caja[k] = await Q.PDFDocument.load(await NuvoorArchivo.bytes(art), {updateMetadata:false})), c = d.caja, w = c[2] - c[0], h = c[3] - c[1], im = await D.embedPage(S.getPage(d.pag - 1), {left:c[0], bottom:c[1], right:c[2], top:c[3]}), g = d.rot % 180 !== 0, t = -d.rot*Math.PI/180, W = g ? h : w, H = g ? w : h;
    return {im, ops:[O.concatTransformationMatrix(1/W, 0, 0, 1/H, 0, 0), O.concatTransformationMatrix(Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0), O.concatTransformationMatrix(1, 0, 0, 1, -w/2, -h/2)]}; }catch(x){ console.warn("pdf como imagen", x); }
  let f; if(art.orig && (d || art.svg)) f = await enBytes(await NuvoorArchivo.fuente(art, Math.max(e.iw, e.ih)/2.54*300), !art.alfa); else f = await trae(art);
  return {im: f.t === "png" ? await D.embedPng(f.by) : await D.embedJpg(f.by), ops:[O.concatTransformationMatrix(1, 0, 0, 1, -.5, -.5)]};
}
/* trazos «M L C Z» a operadores del PDF */
const NUM = /[MLCZ]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi;
function trazos(Q, d){ const T = String(d).match(NUM) || [], O = []; let i = 0, c = ""; const v = () => +T[i++]; while(i < T.length){ if(/[MLCZ]/i.test(T[i])) c = T[i++].toUpperCase(); if(c === "Z"){ O.push(Q.closePath()); c = ""; } else if(c === "M"){ O.push(Q.moveTo(v(), v())); c = "L"; } else if(c === "L") O.push(Q.lineTo(v(), v())); else if(c === "C") O.push(Q.appendBezierCurve(v(), v(), v(), v(), v(), v())); else i++; } return O; }
const tinta = (Q, hex) => { const k = [1, 3, 5].map(i=>parseInt(hex.substr(i, 2), 16)/255), g = Math.max(...k) - Math.min(...k) < .02; return g ? [Q.setFillingCmykColor(0, 0, 0, 1 - k[0]), Q.setStrokingCmykColor(0, 0, 0, 1 - k[0])] : [Q.setFillingRgbColor(...k), Q.setStrokingRgbColor(...k)]; };
/* una hojita dentro del PDF que se dibuja una vez y se usa en todas las piezas: el archivo no crece con la cantidad */
const hojita = (D, ops, caja, res) => D.context.register(D.context.formXObject(ops, {BBox:D.context.obj(caja), Resources:D.context.obj(res || {})}));
function meteLineas(Q, D, t){
  const vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(t); if(!vb || !/data-nuvoor="lineas"/.test(t)) return null; const w = +vb[1], h = +vb[2], O = [], re = /<path fill="(#[0-9a-f]{6})"[^>]*?stroke-width="([\d.]+)"[^>]*? d="([^"]+)"/gi; let m;
  while((m = re.exec(t))) O.push(...tinta(Q, m[1]), Q.setLineWidth(+m[2]), Q.setLineJoin(1), ...trazos(Q, m[3]), Q.fillAndStroke()); if(!O.length) return null;
  return {im:{ref:hojita(D, O, [0, 0, w, h])}, ops:[Q.concatTransformationMatrix(1/w, 0, 0, -1/h, -.5, .5)]};
}
/* las tintas especiales: el equipo las separa por su nombre. CutContour corta, White_Ink pone el blanco abajo. */
const TINTAS = {CutContour:[0, 1, 0, 0], White_Ink:[.3, 0, .1, 0], All:[1, 1, 1, 1]};
function tintaPlana(P, D, nombre, de){ const c = D.context, f = c.register(c.obj({FunctionType:2, Domain:[0, 1], C0:[0, 0, 0, 0], C1:TINTAS[de || nombre], N:1})); return c.register(c.obj([P.PDFName.of("Separation"), P.PDFName.of(nombre), P.PDFName.of("DeviceCMYK"), f])); }
/* las líneas del contorno viven en su archivo: {corte, blanca} en milímetros desde el centro de la pieza */
const lineasDe = t => { const g = id => { const m = new RegExp('<path id="' + id + '"[^>]*? d="([^"]*)"').exec(t); return m ? m[1] : ""; }; return {corte:g("CutContour"), blanca:g("White_Ink")}; };
async function contornoDe(pp){ const S = pp && pp.sil; if(!S) return null; if(S.lin) return S.lin; if(!S.trz) return null; return lineasDe(await (await NuvoorArchivo.baja(S.trz)).text()); }
/* una página de un PDF, con su corte y su giro */
async function metePagina(Q, D, S, p){
  const pg = S.getPage(p - 1), m = pg.getMediaBox(), b0 = pg.getTrimBox() || m, dentro = b0.x >= m.x - 1 && b0.y >= m.y - 1 && b0.x + b0.width <= m.x + m.width + 1 && b0.y + b0.height <= m.y + m.height + 1, b = dentro ? b0 : pg.getCropBox() || m, rot = ((pg.getRotation().angle % 360) + 360) % 360, g = rot % 180 !== 0, t = -rot*Math.PI/180;
  let im; try{ im = await D.embedPage(pg, {left:m.x, bottom:m.y, right:m.x + m.width, top:m.y + m.height}); }catch(e){ return null; /* página sin nada adentro */ }
  return {im, w:g ? b.height : b.width, h:g ? b.width : b.height, ops:[Q.concatTransformationMatrix(Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0), Q.concatTransformationMatrix(1, 0, 0, 1, m.x - b.x - b.width/2, m.y - b.y - b.height/2)]};
}
async function pdf(g, LL){
  const L = LL.filter(x=>x.svc && conPdf(x.a)); if(!L.length) return null; const Q = await NuvoorEnviar.pdfLib(), D = await Q.PDFDocument.create(), abiertos = {}, O = Q, sep = {}; let esc = 1;
  const Z = L.map(x=>arma(x.svc, x.a, x.a.pp)); if(Z.some(z=>!z || z.no || z.calc)) throw Error("acomodo"); if(Z.some(z=>Math.max(z.W, z.H)*PT > TOPE)) esc = 10;
  const plana = (k, de) => sep[k] || (sep[k] = tintaPlana(Q, D, k, de)), encima = D.context.register(D.context.obj({Type:"ExtGState", OP:true, op:true, OPM:1})), nom = k => Q.PDFName.of(k), op = (k, ...a) => Q.PDFOperator.of(k, a), num = v => Q.PDFNumber.of(v); let letra = null;
  const folio = g.op ? g.op.folio : g.folio;
  for(let i = 0; i < L.length; i++){ const a = L[i].a, pp = a.pp, z = Z[i], b = conPz(a, pp), t = tipoDe(pp), u = PT/esc, sg = n(pp.sang)/10, cua = t === "cuadernillo", e = cua ? null : encaja(a, pp, a.art.px), F = cua ? null : await mete(Q, D, a, e, abiertos), M = marcas(z, pp), MD = pp.marcas || t === "dobleces" || cua ? marcasDoblez(z, pp) : [], Pr = prensa(z, pp);
    const li = t === "figura" ? await contornoDe(pp) : null, S = cua ? await Q.PDFDocument.load(await NuvoorArchivo.bytes(a.art), {updateMetadata:false}) : null, pags = {}, tn = pp.tin || {}, lg = pp.logo && pp.logo.url && !cua ? await logoPdf(D, pp.logo) : null, q3 = pp.num || {}, w0 = n(b.ancho), h0 = n(b.alto);
    if(t === "figura" && !(li && li.corte)) throw Error("contorno"); const K = z.fig ? pp.sil.caja : null, bb = K ? [K[0]*10 - 2, -(K[1] + K[3])*10 - 2, (K[0] + K[2])*10 + 2, -K[1]*10 + 2] : null, al = K ? [O.concatTransformationMatrix(1, 0, 0, -1, 0, 0)] : [];
    const corte = li && hojita(D, [...al, op("gs", nom("GSe")), op("CS", nom("Tin")), op("SCN", num(1)), O.setLineWidth(.25/72*25.4/(u/PT)), ...trazos(Q, li.corte), O.stroke()], bb, {ColorSpace:{Tin:plana(tn.c || "CutContour", "CutContour")}, ExtGState:{GSe:encima}}), blanca = li && li.blanca && pp.sil.bl ? hojita(D, [...al, op("gs", nom("GSe")), op("cs", nom("Tin")), op("scn", num(1)), ...trazos(Q, li.blanca), O.fill()], bb, {ColorSpace:{Tin:plana(tn.b || "White_Ink", "White_Ink")}, ExtGState:{GSe:encima}}) : null;
    for(let k = 0; k < z.np; k++){ const pg = z.pg(k), P = D.addPage([z.W*u, z.H*u]), ops = [], nA = F && P.node.newXObject("Arte", F.im.ref), nC = corte && P.node.newXObject("Corte", corte), nB = blanca && P.node.newXObject("Blanca", blanca), nL = lg && P.node.newXObject("Logo", lg.ref), textos = [];
      if(z.unaSola && !z.fig){ const c = z.C[0]; P.setTrimBox(c.x*u, (z.H - c.y - c.h)*u, c.w*u, c.h*u); P.setBleedBox((c.x - sg)*u, (z.H - c.y - c.h - sg)*u, (c.w + 2*sg)*u, (c.h + 2*sg)*u); }
      if(!(z.unaSola && !z.fig)){ const m = [0, 0, z.W*u, z.H*u]; P.setTrimBox(...m); P.setBleedBox(...m); }
      for(const c of pg.C){ const cx = (c.x + c.w/2)*u, cy = (z.H - c.y - c.h/2)*u, m = pp.espejo ? -1 : 1, q = -Math.PI/2*c.r;
        if(cua){ if(!c.p) continue; const X = pags[c.p] === undefined ? (pags[c.p] = await metePagina(Q, D, S, c.p)) : pags[c.p]; if(!X) continue; const nm = P.node.newXObject("Pag", X.im.ref), W = c.w*u, H = c.h*u, s = sg*u, j = Math.abs(1 - (X.w/X.h)/(W/H)) < .06 ? Math.max(W/X.w, H/X.h) : Math.min(W/X.w, H/X.h);
          /* cada página llega hasta el lomo y se pasa sólo por afuera */
          ops.push(O.pushGraphicsState(), O.concatTransformationMatrix(1, 0, 0, 1, cx, cy), O.rectangle(-W/2 - (c.lomo > 0 ? s : 0), -H/2 - s, W + s, H + 2*s), O.clip(), O.endPath(), O.concatTransformationMatrix(j, 0, 0, j, c.ox*u, 0), ...X.ops, O.drawObject(nm), O.popGraphicsState()); continue; }
        const W = e.cw*u, H = e.ch*u, gi = -e.giro*Math.PI/180; ops.push(O.pushGraphicsState(), O.concatTransformationMatrix(m, 0, 0, 1, cx, cy), O.concatTransformationMatrix(Math.cos(q), Math.sin(q), -Math.sin(q), Math.cos(q), 0, 0));
        if(nB) ops.push(O.pushGraphicsState(), O.concatTransformationMatrix(u/10, 0, 0, u/10, 0, 0), O.drawObject(nB), O.popGraphicsState());
        const arte = [O.concatTransformationMatrix(Math.cos(gi), Math.sin(gi), -Math.sin(gi), Math.cos(gi), 0, 0), O.concatTransformationMatrix(e.iw*u, 0, 0, e.ih*u, 0, 0), ...F.ops, O.drawObject(nA)];
        /* orilla reflejada: lo de adentro se repite como en un espejo, y así el dibujo no cambia de tamaño */
        espejos(e).forEach(t=>ops.push(O.pushGraphicsState(), O.rectangle(t.x*u, -(t.y + t.h)*u, t.w*u, t.h*u), O.clip(), O.endPath(), O.concatTransformationMatrix(t.sx, 0, 0, t.sy, t.dx*u, -t.dy*u), ...arte, O.popGraphicsState()));
        if(nL){ const lw = n(pp.logo.w)*w0*u, lh = lw*lg.height/lg.width, op2 = n(pp.logo.op) || 1; ops.push(O.pushGraphicsState(), ...(op2 < 1 ? [op("gs", P.node.newExtGState("Tenue", D.context.obj({Type:"ExtGState", ca:op2, CA:op2})))] : []), O.concatTransformationMatrix(lw, 0, 0, lh, (n(pp.logo.x) - .5)*w0*u - lw/2, (.5 - n(pp.logo.y))*h0*u - lh/2), O.drawObject(nL), O.popGraphicsState()); }
        if(nC) ops.push(O.pushGraphicsState(), O.concatTransformationMatrix(u/10, 0, 0, u/10, 0, 0), O.drawObject(nC), O.popGraphicsState());
        ops.push(O.popGraphicsState());
        if(c.nu !== undefined) lugaresNum(q3).forEach(p=>textos.push({c, q, x:(p.x - .5)*w0*u, y:(.5 - p.y)*h0*u, t:folioN(q3, c.nu)})); }
      P.pushOperators(...ops);
      if(textos.length){ letra = letra || await D.embedFont(Q.StandardFonts.HelveticaBold); const pt = n(q3.pt)/esc, R = Math.PI/2*(entero(q3.rot)/90), col = COLN[q3.col] || COLN.n; textos.forEach(k=>{ const an = letra.widthOfTextAtSize(k.t, pt), g0 = k.q + R, cx = (k.c.x + k.c.w/2)*u + Math.cos(k.q)*k.x - Math.sin(k.q)*k.y, cy = (z.H - k.c.y - k.c.h/2)*u + Math.sin(k.q)*k.x + Math.cos(k.q)*k.y; P.drawText(k.t, {x:cx - Math.cos(g0)*an/2 + Math.sin(g0)*pt*.36, y:cy - Math.sin(g0)*an/2 - Math.cos(g0)*pt*.36, size:pt, font:letra, color:Q.cmyk(...col), rotate:Q.radians(g0)}); }); }
      const raya = (k, d) => P.drawLine({start:{x:k[0]*u, y:(z.H - k[1])*u}, end:{x:k[2]*u, y:(z.H - k[3])*u}, thickness:Math.max(.12, .4/esc), color:Q.cmyk(0, 0, 0, 1), dashArray:d ? [2/esc, 2/esc] : undefined}); M.forEach(k=>raya(k)); MD.forEach(k=>raya(k, true));
      if(Pr){ letra = letra || await D.embedFont(Q.StandardFonts.HelveticaBold); const C = [], rs = P.node.normalizedEntries().Resources; let cs = rs.lookup(nom("ColorSpace")); if(!cs){ cs = D.context.obj({}); rs.set(nom("ColorSpace"), cs); } cs.set(nom("Reg"), plana("All"));
        C.push(O.pushGraphicsState(), op("CS", nom("Reg")), op("SCN", num(1)), O.setLineWidth(Math.max(.12, .3/esc))); Pr.cruces.forEach(([x, y])=>{ const X = x*u, Y = (z.H - y)*u, d = .26*u, o = .13*u, k = o*.5523; C.push(O.moveTo(X - d, Y), O.lineTo(X + d, Y), O.moveTo(X, Y - d), O.lineTo(X, Y + d), O.moveTo(X + o, Y), O.appendBezierCurve(X + o, Y + k, X + k, Y + o, X, Y + o), O.appendBezierCurve(X - k, Y + o, X - o, Y + k, X - o, Y), O.appendBezierCurve(X - o, Y - k, X - k, Y - o, X, Y - o), O.appendBezierCurve(X + k, Y - o, X + o, Y - k, X + o, Y), O.stroke()); }); C.push(O.popGraphicsState()); P.pushOperators(...C);
        (Pr.sinBarra ? [] : [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [.5, .4, .4, 0], [0, 0, 0, .5]]).forEach((k, j)=>{ const x = (Pr.barra.x + j*(Pr.barra.s + .04))*u; if(Pr.barra.x + j*.36 + .32 < z.W - .2) P.drawRectangle({x, y:(z.H - Pr.barra.y - Pr.barra.s)*u, width:Pr.barra.s*u, height:Pr.barra.s*u, color:Q.cmyk(...k)}); });
        const lim = s=>s.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, ""), T = lim(folio + "  ·  " + a.ubic + "  ·  " + (cua ? "hoja " + pg.hoja + " de " + z.cua + (pg.lado ? ", vuelta" : ", frente") : z.np > 1 ? "hoja " + (k + 1) + " de " + z.np : "imprimir " + z.hojas)); let pt = 6/esc; while(letra.widthOfTextAtSize(T, pt) > (Pr.barra.x - .8)*u && pt > 2) pt -= .5; if(!Pr.sinTxt) P.drawText(T, {x:Pr.txt.x*u, y:(z.H - Pr.txt.y)*u, size:pt, font:letra, color:Q.cmyk(0, 0, 0, 1)}); } } }
  D.setTitle(folio + " para imprimir"); D.setProducer("Nuvoor Pre-Press"); D.setCreator("Nuvoor Imprenta"); const by = await D.save(); return {blob:new Blob([by], {type:"application/pdf"}), esc, nombre:limpiaNombre((L.length === 1 && L[0].a.pp.nom || "imprimir " + folio) + (esc > 1 ? " escala 1 a 10" : "")) + ".pdf", paginas:D.getPageCount()};
}
/* las ventanas por donde se ve el arte: la pieza y, si la orilla va reflejada, sus lados y esquinas volteados. En cm desde el centro, y hacia abajo. */
function espejos(e){ if(!e.ref) return [{x:-e.cw/2, y:-e.ch/2, w:e.cw, h:e.ch, sx:1, sy:1, dx:0, dy:0}]; const L = [], sw = (e.cw - e.w0)/2, sh = (e.ch - e.h0)/2, m = .01; for(let j = -1; j <= 1; j++) for(let i = -1; i <= 1; i++) L.push({x:i < 0 ? -e.w0/2 - sw : i ? e.w0/2 - m : -e.w0/2, y:j < 0 ? -e.h0/2 - sh : j ? e.h0/2 - m : -e.h0/2, w:i ? sw + m : e.w0, h:j ? sh + m : e.h0, sx:i ? -1 : 1, sy:j ? -1 : 1, dx:i*e.w0, dy:j*e.h0}); /* la pieza va al final, encima: así no se ve la unión */ L.push(L.splice(4, 1)[0]); return L; }
async function logoPdf(D, l){ const by = new Uint8Array(await (await NuvoorArchivo.baja(l)).arrayBuffer()); if(by[0] === 0x89) return D.embedPng(by); if(by[0] === 0xFF && !acostada(by)) return D.embedJpg(by); const f = await enBytes(await createImageBitmap(new Blob([by])), false); return D.embedPng(f.by); }
/* qué tanto de la hoja o del rollo se aprovecha, en porcentaje */
function aprovecha(a, pp, z){ if(!z || z.no || z.calc || !z.C.length) return 0; const b = conPz(a, pp), u = z.fig && n((pp.sil || {}).ar) ? n(pp.sil.ar) : z.fig ? pp.sil.caja[2]*pp.sil.caja[3] : n(b.ancho)*n(b.alto); return Math.min(100, Math.round(z.C.length*u/(z.W*z.H)*100)); }
const COLN = {n:[0, 0, 0, 1], r:[0, 1, 1, .1], a:[1, .75, 0, .25]};
/* un boleto con talón lleva su número en los dos lados */
const lugaresNum = q => [{x:n(q.x), y:n(q.y)}].concat(q.dos ? [{x:q.x2 === undefined ? 1 - n(q.x) : n(q.x2), y:q.y2 === undefined ? n(q.y) : n(q.y2)}] : []);
/* los archivos de corte que se lleva Producción junto con el PDF */
const extras = g => lista(g).filter(x=>x.svc && !x.a.no && lista1(x.a) && x.a.pp.sil && x.a.pp.sil.trz).map(x=>({nombre:limpiaNombre("corte " + x.a.ubic) + ".svg", url:x.a.pp.sil.trz.url, id:x.a.pp.sil.trz.id}));

/* ---------- el visto bueno del cliente ----------
   Se guarda con qué se aprobó: si después cambia el archivo, la medida, la cantidad o el corte, hay que enseñárselo otra vez. */
const firma = x => { const a = x.a, p = a.pp || {}, S = p.sil; return [a.art && a.art.id, r1(n(a.ancho)), r1(n(a.alto)), x.svc ? piezas(x.svc) : "", x.svc ? tipoDe(p) : "", p.pz ? p.pz.w + "x" + p.pz.h : "", n(p.giro), p.espejo ? 1 : "", S ? S.mm + (S.bl ? "b" : "") : "", p.dob || "", p.num ? folioN(p.num, p.num.ini) + ":" + (p.num.n || "") : ""].join("|") + (p.logo ? "|l" + p.logo.id : ""); };
const visto = x => { const v = x.a.ap; return !v ? "" : v.k === "sin" ? "sin" : v.f !== firma(x) ? (v.k === "si" ? "viejo" : "") : v.k; };
const faltaVisto = g => lista(g).filter(x=>!x.a.no && x.a.art && !["si", "sin"].includes(visto(x)));

/* «tarjetas (frente y vuelta) y lona» */
function junta(L){ const G = []; L.forEach(a=>{ const k = a.de || a.ubic, g = G.find(x=>x.k === k); if(g) g.c.push(CARAS[a.sv]); else G.push({k, u:a.ubic, c:[CARAS[a.sv]]}); }); const T = G.map(g=>(g.c.length > 1 ? g.k + " (" + [...new Set(g.c)].join(" y ") + ")" : g.u || "").toLowerCase()); return T.length > 1 ? T.slice(0, -1).join(", ") + " y " + T[T.length-1] : T[0] || ""; }
window.NuvoorArteSvc = {espejos, aprovecha, orillas, lugarDe, junta, svcDe, raiz, llevaSolo, caras, medida, piezas, vive, lista, apps, hay, uno, materializa, abierto, cambia, sube, analiza, metas, lugares, propone, SANG, arma, encaja, marcas, dice, hecha:lista1, conPdf, pdf, nombra, forma, sigueDe, TIPOS, tipoDe, tipos, seRepite, conPz, campo, CORTES, pliegosDe, marcasDoblez, prensa, folioN, lugaresNum, lineasDe, extras, firma, visto, faltaVisto,
  otraPagina:(art, p)=>NuvoorArchivo.otraPagina(art, p), acepta:()=>NuvoorArchivo.ACEPTA, topeMb:()=>NuvoorArchivo.TOPE_MB,
  /* puntos por pulgada de un diseño a cierta medida: 0 = de líneas, nítido siempre; null = no se sabe */
  ppp(art, w, h){ if(!art || art.cerrado || !(w > 0 && h > 0)) return null; const D = art.pdf; if(art.svg || (D && D.ppi === null)) return 0; const f = forma(art); if(!f) return null; return Math.round(D ? D.ppi*Math.min(D.w/w, D.h/h) : Math.min(f[0]/(w/2.54), f[1]/(h/2.54))); }};
})();
