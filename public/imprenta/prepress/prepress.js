/* Nuvoor Pre-Press dentro de Diseño: limpiar el arte, contorno de corte, acomodo por forma y la hoja que autoriza el cliente.

   Se carga con el cotizador, después de arte-servicio.js. Las pantallas están en vista-imprenta/partes/4c-prepress.js.
   Todo se calcula en el aparato: ningún archivo sale a un servicio de fuera. Sólo se guarda en la cuenta lo que la persona acepta. */
(function(){'use strict';
const n = v => { const x = parseFloat(v); return isFinite(x) ? x : 0; }, r2 = v => Math.round(v*100)/100, r3 = v => Math.round(v*1000)/1000, AS = window.NuvoorArteSvc, AR = window.NuvoorArchivo;
const AQUI = (document.currentScript || {}).src || new URL("imprenta/prepress/prepress.js", document.baseURI).href, V = (AQUI.split("?")[1] || ""), ruta = x => new URL(x, AQUI).href + (V ? "?" + V : "");

/* ---------- pedirle algo al motor ---------- */
let W = null, sinW = false, id = 0, espera = {};
const suelta = e => { const L = espera; espera = {}; Object.values(L).forEach(x=>x.no(e)); };
function aparte(){ if(W || sinW) return W; try{ W = new Worker(ruta("trabajo.js")); W.onmessage = e=>{ const x = espera[e.data.id]; if(!x) return; delete espera[e.data.id]; e.data.error ? x.no(Error(e.data.error)) : x.ok(e.data.r); }; W.onerror = e=>{ try{ W.terminate(); }catch(_){} W = null; sinW = true; suelta(Error("sin trabajador")); }; }catch(e){ sinW = true; W = null; } return W; }
let enPagina = null; const carga = src => new Promise((ok, no)=>{ const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = ()=>no(Error("motor")); document.head.appendChild(s); });
const aqui = () => enPagina || (enPagina = (window.ClipperLib ? Promise.resolve() : carga(new URL("../../vendor/clipper-6.4.2.js", AQUI).href)).then(()=>carga(ruta("trazo.js"))).catch(e=>{ enPagina = null; throw e; }));
async function pide(hace, img, o){
  const w = aparte(), copia = img && {width:img.width, height:img.height, data:new Uint8ClampedArray(img.data)};
  if(w) try{ return await new Promise((ok, no)=>{ const k = ++id; espera[k] = {ok, no}; w.postMessage({id:k, hace, img:copia, o}, copia ? [copia.data.buffer] : []); }); }catch(e){ if(!sinW) throw e; }
  await aqui(); return window.NuvoorTrazo.hace(hace, img && {width:img.width, height:img.height, data:new Uint8ClampedArray(img.data)}, o);
}

/* ---------- puntos de una imagen ---------- */
const chico = () => Math.min(innerWidth, innerHeight) < 700 || (navigator.deviceMemory && navigator.deviceMemory <= 4), TOPE = () => chico() ? 9e6 : 16e6;
const lienzo = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
function puntos(im, w, h){ const c = lienzo(w, h), x = c.getContext("2d", {willReadFrequently:true}); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height); return {width:d.width, height:d.height, data:d.data}; }
function enLienzo(p){ const c = lienzo(p.width, p.height), x = c.getContext("2d"), d = x.createImageData(c.width, c.height); d.data.set(p.data); x.putImageData(d, 0, 0); return c; }
const enBlob = (c, t, q) => new Promise((ok, no)=>c.toBlob(b=>b ? ok(b) : no(Error("imagen")), t || "image/png", q));

/* ================= LIMPIAR EL ARTE =================
   Una sesión trae el archivo en chico para ir viendo, y al aceptar se hace otra vez con el archivo completo. */
async function abreLimpia(art){
  const im = await AR.fuente(art, 1100), k = Math.min(1, 1100/Math.max(im.width, im.height)), P = puntos(im, im.width*k, im.height*k), m = await pide("mira", P), lineas = !!(art.svg || (art.pdf && art.pdf.ppi === null));
  if(im.close) im.close(); return {art, P, w:P.width, h:P.height, fondo:m.fondo, colores:m.colores, yaLineas:lineas, antes:enLienzo(P).toDataURL("image/png")};
}
const colorEn = (S, fx, fy) => { const x = Math.min(S.w - 1, Math.max(0, Math.round(fx*S.w))), y = Math.min(S.h - 1, Math.max(0, Math.round(fy*S.h))), i = (y*S.w + x)*4, d = S.P.data; return d[i + 3] < 8 ? null : [d[i], d[i + 1], d[i + 2]]; };
/* Lo que se ve en la mesa. o: {quita:{tol,todo,refs,puntos,orilla}|null, lineas:{colores,suave,detalle,recta}|null}; aire: no recortar los márgenes.
   Regresa {url, svg, P, caja, quito, colores, nodos, formas}: P son los puntos ya limpios y caja, de dónde salieron en la muestra. */
let ultL = "", nS = 0;
async function mesa(S, o, aire){
  const kb = JSON.stringify([o.quita, !!aire]); let b = S.kb === kb ? S.b : null; S.n = S.n || ++nS;
  if(!b){ b = {P:S.P, caja:[0, 0, S.w, S.h]}; if(o.quita){ const r = await pide("quita", S.P, o.quita), m = aire ? null : marco(r.img); b = {P:m ? puntosDe(corta(r.img, m)) : r.img, caja:m || b.caja, quito:r.quito}; } S.b = b; S.kb = kb; }
  const R = {P:b.P, caja:b.caja, quito:b.quito};
  if(o.lineas){ const kl = JSON.stringify([S.n, kb, o.lineas.colores, o.lineas.detalle]), va = ultL === kl; ultL = kl; let r; try{ r = await pide("lineas", va ? null : b.P, o.lineas); }catch(e){ if(!va) throw e; r = await pide("lineas", b.P, o.lineas); } return Object.assign(R, {svg:r.svg, url:"data:image/svg+xml;charset=utf-8," + encodeURIComponent(r.svg), colores:r.colores, nodos:r.nodos, formas:r.formas}); }
  return Object.assign(R, {url:b.url || (b.url = b.P === S.P ? S.antes : enLienzo(b.P).toDataURL("image/png"))});
}
const base = t => String(t || "arte").replace(/\.[a-z0-9]{1,9}$/i, "").replace(/( sin fondo| en líneas)+$/i, "");
/* sin el aire de los lados: así el dibujo ocupa toda la medida que se pidió */
function marco(p){ const {width:w, height:h, data:d} = p; let a = w, b = h, c = -1, e = -1; for(let y = 0; y < h; y++) for(let x = 0; x < w; x++) if(d[(y*w + x)*4 + 3] > 24){ if(x < a) a = x; if(x > c) c = x; if(y < b) b = y; if(y > e) e = y; } if(c < a || (c - a + 1)*(e - b + 1) > w*h*.97) return null; a = Math.max(0, a - 1); b = Math.max(0, b - 1); c = Math.min(w - 1, c + 1); e = Math.min(h - 1, e + 1); return [a, b, c - a + 1, e - b + 1]; }
function corta(p, m){ const o = lienzo(m[2], m[3]); o.getContext("2d").drawImage(enLienzo(p), -m[0], -m[1]); return o; }
const puntosDe = c => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height); return {width:d.width, height:d.height, data:d.data}; }, recorta = p => { const m = marco(p); return m ? corta(p, m) : enLienzo(p); };
/* ya con el archivo completo: {art} listo para el pedido, o {error}. aire: true deja los márgenes (en una prenda la medida ya cuenta con ellos) */
async function termina(S, o, aire){
  try{
    const art = S.art, F = art.pdf ? [art.pdf.w/2.54*300, art.pdf.h/2.54*300] : art.px || [S.w, S.h], de = async k => { const im = await AR.fuente(art, k); return [im, Math.min(1, k/Math.max(im.width, im.height), Math.sqrt(TOPE()/(im.width*im.height)))]; }, sin = async (im, k) => { const r = await pide("quita", puntos(im, im.width*k, im.height*k), o.quita); return aire ? enLienzo(r.img) : recorta(r.img); }; let f;
    if(o.lineas){ const [im, k] = await de(2600), c = o.quita ? await sin(im, k) : im, z = 1700/Math.max(c.width, c.height), r = await pide("lineas", puntos(c, c.width*z, c.height*z), o.lineas); ultL = ""; f = new File([r.svg], base(art.nombre) + " en líneas.svg", {type:"image/svg+xml"}); }
    else { let [im, k] = await de(Math.min(8000, Math.max(...F, 1200))); for(let v = 0; v < 4; v++){ f = new File([await enBlob(await sin(im, k))], base(art.nombre) + " sin fondo.png", {type:"image/png"}); if(f.size < AR.TOPE_MB*1048576*.95) break; k *= .8; } }
    const s = await AR.sube(f); if(!s.art) return s; s.art.hecho = o.lineas ? "lineas" : "fondo"; if(!o.lineas) s.art.alfa = true; return s;
  }catch(e){ console.warn("limpiar", e); return {error:"No se pudo limpiar ese archivo en este aparato. Prueba en una computadora."}; }
}

/* ================= CONTORNO DE CORTE Y BASE BLANCA ================= */
/* la pieza como va a quedar: el archivo puesto a su medida, girado y sin recortar */
async function pieza(a, pp, im0){ const w = n(a.ancho), h = n(a.alto), k = 1300/Math.max(w, h), im = im0 ? enLienzo(im0) : await AR.fuente(a.art, 1300), e = AS.encaja(a, Object.assign({}, pp, {sang:0}), [im.width, im.height]), c = lienzo(w*k, h*k), x = c.getContext("2d", {willReadFrequently:true}); x.imageSmoothingQuality = "high"; x.translate(c.width/2, c.height/2); x.rotate(e.giro*Math.PI/180); x.drawImage(im, -e.iw*k/2, -e.ih*k/2, e.iw*k, e.ih*k); return {P:puntosDe(c), k:k/10}; }
/* busca la figura una vez; mover la separación, unir partes o la base blanca usa la misma figura y por eso se ve al momento */
let ult = {f:"", k:"", r:null};
async function sigue(a, pp, im0, id){
  const S = pp.sil, f = JSON.stringify([id || a.art.id, a.ancho, a.alto, pp.giro, pp.aj]), k = f + JSON.stringify([S.mm, !!S.bl, !!S.una, S.ju, S.ch]), o = {mm:n(S.mm), suave:20, una:!!S.una, blanca:!!S.bl, junta:S.ju === undefined ? 1.5 : n(S.ju), adentro:S.ch === undefined ? .2 : n(S.ch)}; if(ult.k === k) return ult.r;
  let C = null; if(ult.f === f) try{ C = await pide("contorno", null, o); }catch(e){ C = null; }
  if(!C){ const q = await pieza(a, pp, im0); ult = {f, k:"", r:null}; C = await pide("contorno", q.P, Object.assign({k:q.k}, o)); } if(ult.f === f) ult = {f, k, r:C}; return C;
}
const VACIO = "El archivo se ve vacío: no hay dibujo que rodear.", cajaCm = C => [C.caja.x, C.caja.y, C.caja.w, C.caja.h].map(v=>r3(v/10));
/* el corte de lo que hay en la mesa, sin guardar nada todavía */
async function corteMesa(S, m, a, pp){ const o = m.P === S.P ? a : Object.assign({}, a, {art:{id:a.art.id, px:[m.P.width, m.P.height]}}), C = await sigue(o, pp, m.P, a.art.id + "|" + S.n + "|" + S.kb); if(C.vacio) return {error:VACIO}; return {caja:cajaCm(C), islas:C.islas, rect:C.rectangulo, nodos:C.nodos, largo:C.largo, lin:{corte:C.corte, blanca:C.blanca}}; }
/* calcula el corte y, si va en hoja o rollo, su acomodo. Regresa lo que se guarda en pp.sil, con las líneas en «lin» mientras no se acepte. */
async function contorno(svc, a0, pp){
  const a = AS.conPz(a0, pp), S = pp.sil, C = await sigue(a, pp);
  if(C.vacio) return {error:VACIO};
  const R = {mm:n(S.mm), sep:n(S.sep), bl:!!S.bl, una:!!S.una, caja:cajaCm(C), ar:r2(C.area/100), islas:C.islas, lin:{corte:C.corte, blanca:C.blanca}, rect:C.rectangulo, largo:Math.round(C.largo)}; ["ju", "ch"].forEach(k=>{ if(S[k] !== undefined) R[k] = n(S[k]); }); const c = AS.campo(svc, a0, Object.assign({}, pp, {sil:R}));
  if(c){ const p = await pide("acomoda", null, {polis:C.polis, W:c.W*10, H:c.H*10 || 0, sep:c.sep, n:c.n}); R.pat = p.no ? {k:c.k, no:true} : {k:c.k, f:p.f.map(f=>({r:f.r, w:r3(f.w/10), h:r3(f.h/10), dx:r3(f.dx/10), dy:r3(f.dy/10)})), ox:p.ox.map(v=>r3(v/10)), px:r3(p.px/10), py:p.py.map(v=>r3(v/10))}; }
  return R;
}
/* el archivo que abre el plóter o la mesa de corte: a su medida, con sus capas por nombre */
function svgCorte(sil, t, dib){ const [x, y, w, h] = sil.caja.map(v=>r2(v*10)), m = 1, C = nom => 'inkscape:groupmode="layer" inkscape:label="' + nom + '"', e = s=>String(s).replace(/[<>&"]/g, c=>({"<":"&lt;", ">":"&gt;", "&":"&amp;", '"':"&quot;"}[c])); return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" version="1.1" width="' + r2(w + 2*m) + 'mm" height="' + r2(h + 2*m) + 'mm" viewBox="' + [r2(x - m), r2(y - m), r2(w + 2*m), r2(h + 2*m)].join(" ") + '"><title>' + e(t) + '</title>' + (dib ? '<g ' + C("Arte_Vectorial") + '>' + dib + '</g>' : "") + (sil.lin.blanca ? '<g ' + C("White_Ink") + '><path id="White_Ink" fill="#c9d3e6" fill-rule="nonzero" d="' + sil.lin.blanca + '"/></g>' : "") + '<g ' + C("CutContour") + '><path id="CutContour" fill="none" stroke="#ec008c" stroke-width="0.09" d="' + sil.lin.corte + '"/></g></svg>\n'; }
/* el dibujo en su lugar, para bajarlo con sus tres capas: dibujo, corte y base blanca */
function dibujoCapa(m, a, pp){ const e = AS.encaja(Object.assign({}, a, {art:{px:[m.P.width, m.P.height]}}), Object.assign({}, pp, {sang:0}), [m.P.width, m.P.height]), w = r3(e.iw*10), h = r3(e.ih*10), g = '<g transform="rotate(' + e.giro + ') translate(' + r3(-w/2) + ' ' + r3(-h/2) + ')'; if(m.svg){ const v = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(m.svg); return g + ' scale(' + w/v[1] + ' ' + h/v[2] + ')">' + m.svg.replace(/^<svg[^>]*>|<\/svg>$/g, "") + '</g>'; } return g + '"><image width="' + w + '" height="' + h + '" preserveAspectRatio="none" href="' + m.url + '"/></g>'; }
function svgMesa(m, a, pp, corte, t){ const w = n(a.ancho)*10, h = n(a.alto)*10; return svgCorte(corte ? corte : {caja:[-w/20, -h/20, w/10, h/10], lin:{corte:""}}, t, dibujoCapa(m, a, pp)).replace(/<g [^>]*label="CutContour"><path[^>]* d=""\/><\/g>/, ""); }
/* al aprobar: las líneas se van a su archivo y al pedido sólo la medida y el acomodo */
async function guardaContorno(sil, t){
  if(!sil.lin) return sil; try{ const f = new File([svgCorte(sil, t)], "corte " + base(t) + ".svg", {type:"image/svg+xml"}), o = await AR.guarda(f); if(!o) return {error:"Ya no hay espacio para guardar el contorno. Avísale al administrador."}; const R = Object.assign({}, sil, {trz:{id:o.id, url:o.url}}); delete R.lin; delete R.rect; return R; }
  catch(e){ console.warn("contorno", e); return {error:navigator.onLine === false ? "Sin internet no se puede guardar el contorno" : "No se pudo guardar el contorno"}; }
}
/* para volver a ver un contorno que ya se había guardado */
const traeLineas = async sil => sil && sil.trz ? AS.lineasDe(await (await AR.baja(sil.trz)).text()) : null;

/* ================= LA HOJA QUE AUTORIZA EL CLIENTE ================= */
const winAnsi = t => String(t == null ? "" : t).replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "...").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "");
async function autorizacion(g){
  const L = AS.lista(g).filter(x=>!x.a.no && x.a.art && !x.a.art.cerrado); if(!L.length) return {error:"Todavía no hay diseño que enseñar"};
  const Q = await NuvoorEnviar.pdfLib(), D = await Q.PDFDocument.create(), N = await D.embedFont(Q.StandardFonts.Helvetica), B = await D.embedFont(Q.StandardFonts.HelveticaBold), tin = Q.rgb(.04, .055, .1), gris = Q.rgb(.33, .38, .49), azul = Q.rgb(.267, .345, .643), W = 612, H = 792, emp = (P.empresa || {}), folio = g.op ? g.op.folio : g.folio;
  for(let i = 0; i < L.length; i++){ const {a, svc} = L[i], pp = a.pp && a.pp.art === a.art.id ? a.pp : {aj:"entero", giro:0}, t = AS.tipoDe(pp), b = AS.conPz(a, pp), w = n(b.ancho) || 10, h = n(b.alto) || 10, pg = D.addPage([W, H]), T = (s, x, y, z, f, c)=>pg.drawText(winAnsi(s), {x, y, size:z, font:f || N, color:c || tin}), corta = (s, z, f, m)=>{ s = winAnsi(s); while(s.length > 4 && f.widthOfTextAtSize(s, z) > m) s = s.slice(0, -2); return s; };
    pg.drawRectangle({x:0, y:H - 8, width:W, height:8, color:azul}); T(corta(emp.nombre || "Tu imprenta", 17, B, 330), 40, H - 46, 17, B); T("Autorización de diseño", 40, H - 64, 11, N, gris); const fo = winAnsi(folio); T(fo, W - 40 - B.widthOfTextAtSize(fo, 13), H - 44, 13, B); const ho = L.length > 1 ? "Hoja " + (i + 1) + " de " + L.length : ""; T(ho, W - 40 - N.widthOfTextAtSize(ho, 10), H - 60, 10, N, gris);
    pg.drawLine({start:{x:40, y:H - 78}, end:{x:W - 40, y:H - 78}, thickness:.7, color:Q.rgb(.82, .86, .93)});
    /* el diseño, en su forma y con su corte */
    const li = t === "figura" && pp.sil ? (pp.sil.lin || await traeLineas(pp.sil).catch(()=>null)) : null, K = li ? pp.sil.caja : [-w/2, -h/2, w, h], cw = W - 80, ch = 372, k = Math.min((cw - 40)/K[2], (ch - 40)/K[3]), cx = W/2 - (K[0] + K[2]/2)*k, cy = H - 92 - ch/2 + (K[1] + K[3]/2)*k; pg.drawRectangle({x:40, y:H - 92 - ch, width:cw, height:ch, color:Q.rgb(.96, .97, .985)});
    const bl = await AR.baja(a.art), by = new Uint8Array(await bl.arrayBuffer()); let im = by[0] === 0x89 ? await D.embedPng(by) : by[0] === 0xFF ? await D.embedJpg(by) : null; if(!im){ const bm = await createImageBitmap(bl), c = lienzo(bm.width, bm.height); c.getContext("2d").drawImage(bm, 0, 0); im = await D.embedPng(new Uint8Array(await (await enBlob(c)).arrayBuffer())); }
    const e = AS.encaja(a, Object.assign({}, pp, {sang:0}), a.art.px || [im.width, im.height]), gi = -e.giro*Math.PI/180, nm = pg.node.newXObject("Arte", im.ref), O = Q;
    pg.pushOperators(O.pushGraphicsState(), O.concatTransformationMatrix(1, 0, 0, 1, cx, cy), O.rectangle(-w*k/2, -h*k/2, w*k, h*k), O.clip(), O.endPath(), O.concatTransformationMatrix(Math.cos(gi), Math.sin(gi), -Math.sin(gi), Math.cos(gi), 0, 0), O.concatTransformationMatrix(e.iw*k, 0, 0, e.ih*k, -e.iw*k/2, -e.ih*k/2), O.drawObject(nm), O.popGraphicsState());
    if(li) pg.drawSvgPath(li.corte.replace(/([MLCZ])/g, " $1 "), {x:cx, y:cy, scale:k/10, borderColor:Q.rgb(.93, 0, .55), borderWidth:1/(k/10)*.9}); else pg.drawRectangle({x:cx - w*k/2, y:cy - h*k/2, width:w*k, height:h*k, borderColor:Q.rgb(.55, .62, .76), borderWidth:.6});
    if(t === "dobleces") for(let j = 1; j < (pp.dob || 2); j++){ const v = w >= h, q = v ? cx - w*k/2 + w*k*j/pp.dob : cy - h*k/2 + h*k*j/pp.dob; pg.drawLine({start:v ? {x:q, y:cy - h*k/2 - 6} : {x:cx - w*k/2 - 6, y:q}, end:v ? {x:q, y:cy + h*k/2 + 6} : {x:cx + w*k/2 + 6, y:q}, thickness:.7, color:azul, dashArray:[4, 3]}); }
    const sello = "NO IMPRIMIR · SÓLO PARA AUTORIZAR", zs = 26; pg.drawText(winAnsi(sello), {x:W/2 - Math.cos(.42)*B.widthOfTextAtSize(winAnsi(sello), zs)/2, y:H - 92 - ch/2 - Math.sin(.42)*B.widthOfTextAtSize(winAnsi(sello), zs)/2, size:zs, font:B, color:Q.rgb(.35, .4, .55), rotate:Q.radians(.42), opacity:.24});
    const m = v=>v.toLocaleString("es-MX"), pz = svc ? AS.piezas(svc) : 0, z = svc && a.pp && AS.hecha(a) && !pp.directo ? AS.arma(svc, a, pp) : null, D2 = [["Trabajo", a.ubic || "Diseño"], ["Medida", m(r2(w)) + " × " + m(r2(h)) + " cm" + (li ? ", con su corte " + m(r2(K[2])) + " × " + m(r2(K[3])) + " cm" : "")], pz && ["Cantidad", m(pz) + (pz === 1 ? " pieza" : " piezas")], t !== "recto" && ["Terminado", AS.TIPOS[t] + (t === "boletos" && pp.num && z ? ", del " + AS.folioN(pp.num, n(pp.num.ini)) + " al " + AS.folioN(pp.num, n(pp.num.ini) + z.n - 1) : t === "dobleces" ? ", " + pp.dob + " cuerpos" : "") + (pp.sil && pp.sil.bl ? ", con base blanca" : "")], ["Archivo", a.art.nombre + ((a.art.version || 1) > 1 ? ", versión " + a.art.version : "")], ["Cliente", g.cliente || ""]].filter(Boolean);
    let y = H - 92 - ch - 22; D2.forEach(d=>{ T(d[0], 40, y, 9.5, N, gris); T(corta(d[1], 11, B, W - 180), 120, y, 11, B); y -= 17; });
    y -= 6; T("Revisa textos, teléfonos, colores y medidas. El color en pantalla puede variar un poco del impreso.", 40, y, 9, N, gris); y -= 30; pg.drawRectangle({x:40, y:y - 2, width:12, height:12, borderColor:tin, borderWidth:1}); T("Autorizo, está correcto", 58, y, 11, B); pg.drawRectangle({x:230, y:y - 2, width:12, height:12, borderColor:tin, borderWidth:1}); T("Necesita estos cambios:", 248, y, 11, B); pg.drawLine({start:{x:380, y:y - 2}, end:{x:W - 40, y:y - 2}, thickness:.6, color:gris});
    y = 58; [[40, 260, "Nombre y firma"], [320, W - 40, "Fecha"]].forEach(q=>{ pg.drawLine({start:{x:q[0], y}, end:{x:q[1], y}, thickness:.7, color:gris}); T(q[2], q[0], y - 13, 9, N, gris); }); }
  D.setTitle("Autorización " + folio); D.setCreator("Nuvoor Imprenta"); D.setProducer("Nuvoor Pre-Press"); return {blob:new Blob([await D.save()], {type:"application/pdf"}), nombre:limpiaNombre("autorizar " + folio + (g.cliente ? " " + g.cliente : "")) + ".pdf"};
}
window.NuvoorPrepress = {abreLimpia, mesa, corteMesa, svgMesa, termina, colorEn, contorno, guardaContorno, traeLineas, svgCorte, autorizacion, miniaturas:(art, L, k)=>AR.miniaturas(art, L, k), _pide:pide};
})();
