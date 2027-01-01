/* Nuvoor Imprenta · Los archivos que manda el cliente: imagen, PDF, Illustrator y lo que no se abre en el navegador.

   De cada uno se guardan dos cosas: una copia ligera para verla en pantalla (art.url, siempre una imagen) y el archivo
   como llegó (art.orig), que es con el que se imprime. Los pedidos de antes no traen «orig» y se siguen leyendo igual.

     art.px     medida en píxeles del original
     art.pdf    {w,h (cm de la pieza), bl (cm de sangrado propio), n, pag, caja, rot, ppi (null = puro vector), sinLetra, libre}
     art.svg    true: dibujo vectorial
     art.cerrado "CDR": se guarda pero no se puede ver; art.url es una ficha con su nombre
     art.sinOrig true: ya no había espacio y sólo quedó la copia ligera

   El PDF lo abre pdf.js (sólo se carga cuando llega uno). No ejecuta nada de lo que venga adentro. */
(function(){'use strict';
const MB = 1048576, TOPE_MB = 20, LADO = 1600, r2 = v => Math.round(v*100)/100;
const ACEPTA = "image/png,image/jpeg,image/webp,application/pdf,.png,.jpg,.jpeg,.webp,.pdf,.ai,.svg,.eps,.psd,.cdr,.tif,.tiff,.indd,.dst,.emb,.pes,.plt,.dxf,.zip,.rar,.7z";
const CERRADOS = {eps:1, psd:1, psb:1, cdr:1, tif:1, tiff:1, indd:1, idml:1, afdesign:1, dst:1, emb:1, pes:1, jef:1, exp:1, plt:1, dxf:1, zip:1, rar:1, "7z":1, ai:1, heic:1, heif:1, avif:1, gif:1, bmp:1};
const ext = f => { const m = /\.([a-z0-9]{1,9})$/i.exec((f && f.name) || ""); return m ? m[1].toLowerCase() : ""; };
const ahora = () => hoyISO() + " " + horaAhora();

/* ---------- qué es: por lo que trae adentro, no por cómo se llama ---------- */
async function queEs(file){
  const b = new Uint8Array(await file.slice(0, 1024).arrayBuffer()), t = String.fromCharCode.apply(null, b), e = ext(file);
  if(b[0] === 0x89 && t.slice(1, 4) === "PNG") return "image/png";
  if(b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return "image/jpeg";
  if(t.slice(0, 4) === "RIFF" && t.slice(8, 12) === "WEBP") return "image/webp";
  if(t.indexOf("%PDF-") >= 0) return "pdf";
  if(e === "svg" || (/^\s*(<\?xml|<!--|<!DOCTYPE svg|<svg)/i.test(t.replace(/^\u00EF\u00BB\u00BF/, "")) && /<svg/i.test(t))) return "svg";
  return CERRADOS[e] ? "otro" : "";
}
/* null si se puede subir; si no, lo que hay que decirle a la persona */
function motivo(file, que){
  const nombre = (file && file.name) || "el archivo";
  if(!file.size) return nombre + " está vacío. Pídelo otra vez.";
  if(!que) return "Ese tipo de archivo no se puede subir. Manda PDF, Illustrator, PNG, JPG, SVG, PSD, EPS, CDR, TIFF o bordado.";
  if(file.size > TOPE_MB*MB) return nombre + " pesa " + (file.size/MB).toFixed(1) + " MB y el máximo son " + TOPE_MB + " MB. Guárdalo en PDF o pide una versión más ligera.";
  return null;
}

/* ---------- el espacio: cuánto queda para guardar originales ----------
   Con el SQL 122 lo dice la base (todos los negocios comparten el mismo espacio). Sin él se cuenta sólo la carpeta
   de este negocio, con un tope menor. Nunca se borra nada para hacer lugar: si no cabe, queda la copia ligera. */
let esp = null;
async function espacio(){
  if(esp && Date.now() - esp.ts < 60000) return esp;
  let r = null; try{ r = ASSETS && ASSETS.espacio ? await ASSETS.espacio() : null; }catch(e){}
  return esp = {ts:Date.now(), queda: r && isFinite(r.queda) ? Math.max(0, +r.queda) : null, usado: r ? +r.usado || 0 : 0};
}
const cabe = async size => { const e = await espacio(); return e.queda === null ? size <= 5*MB : size <= e.queda; };
const HASH = {};
async function guarda(file){                    /* el mismo archivo en frente y espalda se guarda una sola vez */
  let k = ""; try{ k = [...new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()))].map(x=>x.toString(16).padStart(2, "0")).join(""); }catch(e){}
  if(k && HASH[k]) return Object.assign({}, HASH[k]);
  if(!(await cabe(file.size))) return null;
  try{ const o = await ASSETS.upload(file), r = {id:o.id, url:o.url, tipo:file.type || "application/octet-stream", kb:Math.max(1, Math.round(file.size/1024))}; if(esp && esp.queda !== null) esp.queda = Math.max(0, esp.queda - file.size); if(k) HASH[k] = r; return Object.assign({}, r); }
  catch(e){ if(/size|exceed|quota|too large|413|402/i.test(String((e && (e.message || e.code)) || ""))) return null; throw e; }
}

/* ---------- imágenes ---------- */
const lienzo = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const aArchivo = (c, nombre, tipo, q) => new Promise((ok, no)=>c.toBlob(b=>b ? ok(new File([b], nombre, {type:tipo})) : no(Error("imagen")), tipo, q));
const abreImg = (blob, ms) => new Promise(ok=>{ const u = URL.createObjectURL(blob), im = new Image(), t = setTimeout(()=>fin(null), ms || 15000); let ya = false; const fin = r=>{ if(ya) return; ya = true; clearTimeout(t); ok(r); setTimeout(()=>URL.revokeObjectURL(u), 30000); }; im.onerror = ()=>fin(null); im.onload = ()=>fin(im); im.src = u; });
function hayAlfa(im){ try{ const c = lienzo(64, 64), x = c.getContext("2d"); x.drawImage(im, 0, 0, 64, 64); const d = x.getImageData(0, 0, 64, 64).data; let k = 0; for(let i = 3; i < d.length; i += 4) if(d[i] < 250) k++; return k > 20; }catch(e){ return false; } }
/* copia para verla: JPG si no tiene transparencia, que pesa mucho menos */
const copia = async (c, nombre) => hayAlfa(c) ? {f:await aArchivo(c, nombre + ".png", "image/png"), alfa:true} : {f:await aArchivo(c, nombre + ".jpg", "image/jpeg", .86)};
/* un SVG se dibuja al tamaño que se necesite. Dentro de una imagen no puede correr código ni pedir nada de fuera. */
async function abreSvg(blob){
  let t = await blob.text(); const d = new DOMParser().parseFromString(t, "image/svg+xml"), s = d.documentElement; if(!s || s.nodeName.toLowerCase() !== "svg") return null;
  const m = v => { const x = /^\s*([\d.]+)\s*(px|mm|cm|in|pt)?\s*$/i.exec(v || ""); return x ? +x[1]*({mm:96/25.4, cm:96/2.54, in:96, pt:96/72}[(x[2]||"px").toLowerCase()] || 1) : 0; }, vb = (s.getAttribute("viewBox")||"").split(/[\s,]+/).map(Number);
  let w = m(s.getAttribute("width")), h = m(s.getAttribute("height")); if(!(w > 0 && h > 0)){ if(!(vb[2] > 0 && vb[3] > 0)) return null; w = vb[2]; h = vb[3]; }
  if(!(vb[2] > 0)) s.setAttribute("viewBox", "0 0 " + w + " " + h);
  return {w, h, async pinta(px){ const k = px/Math.max(w, h), W = Math.round(w*k), H = Math.round(h*k); s.setAttribute("width", W); s.setAttribute("height", H); const im = await abreImg(new Blob([new XMLSerializer().serializeToString(d)], {type:"image/svg+xml"})); if(!im) throw Error("svg"); const c = lienzo(W, H); c.getContext("2d").drawImage(im, 0, 0, W, H); return c; }};
}

/* ---------- PDF e Illustrator ---------- */
let motor = null;
const pdfjs = () => motor || (motor = import(new URL("vendor/pdfjs-4.10.38.min.js", document.baseURI).href).then(m=>{ m.GlobalWorkerOptions.workerSrc = new URL("vendor/pdfjs-4.10.38.worker.min.js", document.baseURI).href; return m; }).catch(e=>{ motor = null; throw e; }));
const abreDoc = async bytes => (await pdfjs()).getDocument({data:bytes.slice(), isEvalSupported:false, enableXfa:false, stopAtErrors:false, verbosity:0}).promise;
const CM = 2.54/72;
const recorta = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
/* la pieza es el corte (TrimBox) si el archivo lo trae; el sangrado propio se conserva alrededor */
function cajas(pg, lib, i){
  const v = pg.view.slice(); let trim = v, bl = 0;
  if(lib) try{ const p = lib.getPage(i), q = b=>[b.x, b.y, b.x + b.width, b.y + b.height], t = recorta(q(p.getTrimBox()), v), s = recorta(q(p.getBleedBox()), v), m = Math.min(t[0] - v[0], t[1] - v[1], v[2] - t[2], v[3] - t[3]), W = t[2] - t[0], H = t[3] - t[1];
    if(W > 5 && H > 5 && (W < v[2] - v[0] - 1 || H < v[3] - v[1] - 1)){ trim = t; const suyo = Math.min(t[0] - s[0], t[1] - s[1], s[2] - t[2], s[3] - t[3]); bl = Math.max(0, Math.min(suyo, m)); if(bl < 1) bl = 0; } }catch(e){}
  return {trim, bl, caja:[trim[0] - bl, trim[1] - bl, trim[2] + bl, trim[3] + bl]};
}
async function dibuja(pg, caja, px){
  const s = px/Math.max(caja[2] - caja[0], caja[3] - caja[1])/(pg.userUnit || 1), v0 = pg.getViewport({scale:s}), q = v0.convertToViewportRectangle(caja), x = Math.min(q[0], q[2]), y = Math.min(q[1], q[3]), c = lienzo(Math.abs(q[2] - q[0]), Math.abs(q[3] - q[1]));
  await pg.render({canvasContext:c.getContext("2d"), viewport:pg.getViewport({scale:s, offsetX:-x, offsetY:-y}), background:"rgba(0,0,0,0)", intent:"print", annotationMode:0}).promise; return c;
}
/* recorre lo que dibuja la página: qué tan finas son las fotos que trae y si le faltan letras */
async function revisa(pg, area){
  const M = await pdfjs(), O = M.OPS, L = await pg.getOperatorList({intent:"print", annotationMode:0}), pila = [], por = (a, b)=>[a[0]*b[0] + a[2]*b[1], a[1]*b[0] + a[3]*b[1], a[0]*b[2] + a[2]*b[3], a[1]*b[2] + a[3]*b[3], a[0]*b[4] + a[2]*b[5] + a[4], a[1]*b[4] + a[3]*b[5] + a[5]]; let m = [1,0,0,1,0,0], ppi = null, sinLetra = false, falta = false;
  const foto = (w, h, k)=>{ const c = k ? por(m, k) : m, W = Math.hypot(c[0], c[1]), H = Math.hypot(c[2], c[3]); if(!(w > 1 && h > 1) || W*H < area*.03) return; const d = Math.min(w/W, h/H)*72; if(d > 0 && (ppi === null || d < ppi)) ppi = d; };
  L.fnArray.forEach((f, i)=>{ const a = L.argsArray[i];
    if(f === O.save) pila.push(m); else if(f === O.restore) m = pila.pop() || [1,0,0,1,0,0]; else if(f === O.transform) m = por(m, a);
    else if(f === O.paintFormXObjectBegin){ pila.push(m); if(a && a[0]) m = por(m, a[0]); } else if(f === O.paintFormXObjectEnd) m = pila.pop() || [1,0,0,1,0,0];
    else if(f === O.paintImageXObject) foto(a[1], a[2]); else if(f === O.paintInlineImageXObject) foto(a[0].width, a[0].height); else if(f === O.paintImageMaskXObject) foto(a[0].width, a[0].height);
    else if(f === O.paintImageXObjectRepeat) for(let k = 0; k < a[3].length; k += 2) foto(a[0].width || 0, a[0].height || 0, [a[1], 0, 0, a[2], a[3][k], a[3][k+1]]);
    else if(f === O.setFont){ try{ if(pg.commonObjs.has(a[0]) && pg.commonObjs.get(a[0]).missingFile) falta = true; else falta = false; }catch(e){} } else if(f === O.showText && falta) sinLetra = true; });
  return {ppi: ppi === null ? null : Math.round(ppi), sinLetra};
}
/* {doc, lib, n, plano}: abierto para leer. lib dice sus cajas de corte y sangrado; plano: viene protegido y sólo se puede imprimir como imagen */
async function abrePdf(by){
  const doc = await abreDoc(by); let lib = null, plano = false;
  try{ const Q = await NuvoorEnviar.pdfLib(); lib = await Q.PDFDocument.load(by, {updateMetadata:false, ignoreEncryption:true}); plano = lib.isEncrypted; if(lib.getPageCount() !== doc.numPages) lib = null; }catch(e){ lib = null; }
  return {doc, lib, n:doc.numPages, plano: plano || !lib};
}
async function pagina(D, p){
  const pg = await D.doc.getPage(p), C = cajas(pg, D.lib, p - 1), u = pg.userUnit || 1, g = pg.rotate % 180 !== 0, w = (C.trim[2] - C.trim[0])*CM*u, h = (C.trim[3] - C.trim[1])*CM*u;
  if(!(w > 0 && h > 0)) throw Error("pdf"); const R = await revisa(pg, (C.trim[2] - C.trim[0])*(C.trim[3] - C.trim[1]));
  const lado = Math.min(LADO, Math.max(900, Math.max(w, h)/2.54*300)), c = await dibuja(pg, C.caja, lado);
  const pdf = {w:r2(g ? h : w), h:r2(g ? w : h), bl:r2(C.bl*CM*u), n:D.n, pag:p, caja:C.caja.map(r2), rot:((pg.rotate % 360) + 360) % 360, ppi:R.ppi === null ? null : Math.round(R.ppi/u)};
  if(R.sinLetra) pdf.sinLetra = true; if(D.plano) pdf.plano = true; return {c, pdf};
}
const sinContenido = async doc => { try{ const t = (await (await doc.getPage(1)).getTextContent()).items.map(x=>x.str).join(" "); return /saved without PDF Content|se guard[oó] sin contenido PDF/i.test(t); }catch(e){ return false; } };

/* ---------- lo que no se abre aquí: se guarda y se ve una ficha con su nombre ---------- */
function ficha(tipo, nombre){
  const c = lienzo(960, 720), x = c.getContext("2d"); x.fillStyle = "#eef2f9"; x.fillRect(0, 0, 960, 720); x.fillStyle = "#fff"; x.strokeStyle = "#8595b8"; x.lineWidth = 6; x.lineJoin = "round";
  x.beginPath(); x.moveTo(330, 90); x.lineTo(560, 90); x.lineTo(650, 180); x.lineTo(650, 470); x.lineTo(330, 470); x.closePath(); x.fill(); x.stroke(); x.beginPath(); x.moveTo(560, 90); x.lineTo(560, 180); x.lineTo(650, 180); x.stroke();
  x.fillStyle = "#262b63"; x.textAlign = "center"; x.font = "700 " + (tipo.length > 4 ? 64 : 92) + "px Inter, Arial, sans-serif"; x.fillText(tipo, 490, 350); let t = nombre; x.font = "600 40px Inter, Arial, sans-serif"; while(t.length > 8 && x.measureText(t).width > 860) t = t.slice(0, -2); x.fillText(t === nombre ? t : t + "…", 480, 570);
  x.fillStyle = "#5a668a"; x.font = "34px Inter, Arial, sans-serif"; x.fillText("Guardado como llegó", 480, 630); return c;
}
const base = f => f.name.replace(/\.[a-z0-9]{1,9}$/i, "") || "archivo";
const pieza = (f, r, nombre) => ({id:r.id, url:r.url, nombre, tipo:f.type, kb:Math.max(1, Math.round(f.size/1024)), fecha:ahora(), version:1, por:usuarioActual().nombre||""});
const conTipo = (f, t) => f.type === t ? f : new File([f], f.name, {type:t});
async function cerrado(file, tipo, porque){
  const o = await guarda(conTipo(file, file.type || "application/octet-stream")); if(!o) return {error:"Ya no hay espacio para guardar archivos. Pide el diseño en PNG o JPG, o avísale al administrador."};
  const f = await aArchivo(ficha(tipo, file.name), base(file) + ".png", "image/png"), a = pieza(f, await ASSETS.upload(f), file.name); a.cerrado = tipo; if(porque) a.porque = porque; a.orig = o; a.px = [960, 720]; return {art:a};
}
async function deImagen(file, tipo){
  let f = conTipo(file, tipo), nombre = file.name; const im = await abreImg(f); if(!im || !im.naturalWidth) return {error:"Ese archivo no se pudo leer. Prueba con otro PNG, JPG o PDF."};
  if(!/^image\/(png|jpeg|webp)$/.test(tipo)){ const c = lienzo(im.naturalWidth, im.naturalHeight); c.getContext("2d").drawImage(im, 0, 0); f = hayAlfa(c) ? await aArchivo(c, base(file) + ".png", "image/png") : await aArchivo(c, base(file) + ".jpg", "image/jpeg", .95); nombre = f.name; }
  const v = await aligera(f), o = v !== f ? await guarda(f) : null, a = pieza(v, await ASSETS.upload(v), nombre); a.px = [im.naturalWidth, im.naturalHeight];
  if(f.type !== "image/jpeg" && hayAlfa(im)) a.alfa = true;
  if(v !== f){ if(o) a.orig = o; else { a.sinOrig = true; const w = await abreImg(v); if(w) a.px = [w.naturalWidth, w.naturalHeight]; if(v.type === "image/jpeg" && !/\.jpe?g$/i.test(nombre)) a.nombre = base(f) + ".jpg"; } }
  return {art:a};
}
async function deSvg(file){
  const s = await abreSvg(file); if(!s) return {error:"Ese SVG no se pudo leer. Pídelo en PDF."}; const c = await s.pinta(LADO), v = await copia(c, base(file)), o = await guarda(conTipo(file, "image/svg+xml")), a = pieza(v.f, await ASSETS.upload(v.f), o ? file.name : v.f.name);
  a.px = [c.width, c.height]; if(v.alfa) a.alfa = true; if(o){ a.orig = o; a.svg = true; } else a.sinOrig = true; return {art:a};
}
async function dePagina(D, p, nombre, o){
  const P = await pagina(D, p), v = await copia(P.c, nombre.replace(/\.[a-z0-9]{1,9}$/i, "")), a = pieza(v.f, await ASSETS.upload(v.f), o ? nombre : v.f.name); a.px = [P.c.width, P.c.height]; if(v.alfa) a.alfa = true; if(o){ a.orig = Object.assign({}, o); a.pdf = P.pdf; } else a.sinOrig = true; return a;
}
async function dePdf(file, dos){
  const by = new Uint8Array(await file.arrayBuffer()), ai = ext(file) === "ai"; let D;
  try{ D = await abrePdf(by); }catch(e){ if(e && e.name === "PasswordException") return cerrado(file, "PDF", "Tiene contraseña"); return cerrado(file, ai ? "AI" : "PDF", e && /Invalid|Missing|Unexpected|Format/.test(e.name || "") ? "No se pudo leer" : "No se pudo abrir en este aparato"); }
  try{ if(await sinContenido(D.doc)) return cerrado(file, "AI", "Se guardó sin su copia en PDF");
    const o = await guarda(conTipo(file, "application/pdf")), a = await dePagina(D, 1, file.name, o), r = {art:a}; if(dos && D.n > 1) r.vuelta = await dePagina(D, 2, file.name, o); return r;
  }finally{ try{ D.doc.destroy(); }catch(e){} }
}
/* sube lo que mandó el cliente. dos: si es un PDF de dos o más páginas, también regresa la segunda para la vuelta */
async function sube(file, o){
  if(!ASSETS) return {error:"La carga de archivos no está disponible en esta vista"};
  try{
    const q = await queEs(file), m = motivo(file, q); if(m) return {error:m}; let r;
    if(q === "pdf") r = await dePdf(file, o && o.dos); else if(q === "svg") r = await deSvg(file);
    else if(q === "otro"){ const e = ext(file), v = /^(heic|heif|avif|gif|bmp|tiff?)$/.test(e) ? await deImagen(file, file.type || "image/" + e) : null; r = v && v.art ? v : await cerrado(file, e.toUpperCase()); }
    else r = await deImagen(file, q);
    return r;
  }catch(e){ console.warn("archivo", e); const c = e && e.code; return {error: c === "not_granted" ? "Falta permiso para guardar archivos" : navigator.onLine === false ? "Sin internet no se puede subir el archivo" : /import|module|fetch/i.test(String(e && e.message)) ? "No se pudo abrir el archivo. Revisa tu internet y vuelve a intentarlo." : "No se pudo subir el archivo"}; }
}
/* otra página del mismo PDF: no se vuelve a subir el original */
async function otraPagina(art, p){
  if(!art || !art.pdf || !art.orig) return {error:"Ese archivo no tiene más páginas"}; try{ const D = await abrePdf(await bytes(art)); try{ return {art:await dePagina(D, Math.min(Math.max(1, Math.round(p)), D.n), art.nombre, art.orig)}; }finally{ try{ D.doc.destroy(); }catch(e){} } }catch(e){ console.warn(e); return {error:"No se pudo abrir esa página. Revisa tu internet."}; }
}

/* varias páginas en chiquito, para ver un cuadernillo armado. Nada de esto se guarda. */
async function miniaturas(art, L, lado){ const D = await abreDoc(await bytes(art)), R = {}; try{ for(const p of L){ if(p < 1 || p > D.numPages) continue; const pg = await D.getPage(p), v = pg.view, c = await dibuja(pg, [v[0], v[1], v[2], v[3]], lado || 260); R[p] = c.toDataURL("image/jpeg", .8); } }finally{ try{ D.destroy(); }catch(e){} } return R; }

/* ---------- traerlo para imprimir ---------- */
/* la liga guardada dura un año: si ya venció, se pide otra */
async function baja(x){ let r = null; try{ r = await fetch(x.url); }catch(e){} if(!r || !r.ok){ const u = ASSETS && ASSETS.url && x.id ? await ASSETS.url(x.id) : ""; if(u) r = await fetch(u); } if(!r || !r.ok) throw Error("archivo"); return r.blob(); }
const original = art => art.orig && !art.cerrado ? art.orig : art;
const bytes = async art => new Uint8Array(await (await baja(original(art))).arrayBuffer());
const PX_MAX = 48e6, topa = (px, w, h) => { const k = px/Math.max(w, h), a = w*k*h*k; return Math.min(12000, a > PX_MAX ? px*Math.sqrt(PX_MAX/a) : px); };
/* algo que se puede dibujar, con al menos px en su lado largo si el archivo da para eso (PDF y SVG se dibujan a la medida) */
async function fuente(art, px){
  px = Math.max(200, Math.round(px || 3000));
  if(art.pdf && art.orig){ const D = await abreDoc(await bytes(art)); try{ const c = art.pdf.caja; return await dibuja(await D.getPage(art.pdf.pag), c, topa(px, c[2] - c[0], c[3] - c[1])); }finally{ try{ D.destroy(); }catch(e){} } }
  const b = await baja(original(art)); if(art.svg && art.orig){ const s = await abreSvg(b); if(s) return s.pinta(topa(px, s.w, s.h)); }
  return createImageBitmap(b);
}
window.NuvoorArchivo = {ACEPTA, TOPE_MB, queEs, motivo, espacio, guarda, sube, miniaturas, otraPagina, bytes, baja, original, fuente, olvida(){ esp = null; }};
})();
