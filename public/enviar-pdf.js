/* Mandar la cotización, la nota de venta o la factura por WhatsApp como PDF · Nuvoor Imprenta (20 dic 2026)
   25 dic 2026: además, la nota de venta baja en PDF de un toque (al abrirla, al cobrar y en la lista de Ventas).
   Carlos: «Me gustaría que los usuarios de nuvoor puedan mandar la cotización, nota de venta o factura
   por WhatsApp como documento pdf desde el menú de cotizaciones».

   Antes, «Enviar la cotización» abría WhatsApp sólo con el texto y el PDF salía del diálogo de imprimir:
   había que guardarlo y adjuntarlo a mano. Ahora la ventana arma un PDF de verdad (un archivo) y:
   · En el teléfono (Safari, Chrome): abre el menú de compartir del teléfono con el PDF; se elige WhatsApp
     y el cliente, y el PDF llega como documento.
   · En la app de Nuvoor: la app recibe el PDF y lo pasa a WhatsApp (Android abre directo el chat del
     cliente si su teléfono está en la ficha). Una app vieja que todavía no sabe recibirlo lo guarda y
     abre WhatsApp, como en la computadora.
   · En la computadora: baja el PDF y abre WhatsApp (Web o de escritorio) con el cliente; se arrastra el
     PDF al chat. Ningún navegador de computadora deja que una página adjunte el archivo sola.
   El PDF se arma en este aparato con lo mismo que se ve en pantalla: la hoja de la cotización, la nota de
   venta o la factura que ya existe (la subida a mano o la timbrada). No se manda nada a ningún servidor
   nuevo. La factura de prueba no se ofrece: no tiene validez fiscal.

   Usa funciones del archivo principal (cotDeFolio, hoja, mensajeCotizacion, telWhats, ventas…), por eso
   se carga al final, después de nota-venta.js. */
(function(){'use strict';
if(typeof window === 'undefined' || typeof abreEnviar !== 'function' || typeof cotDeFolio !== 'function') return;

const BASE = (function(){ try{ return new URL('.', document.currentScript.src).href; }catch(e){ return new URL('.', location.href).href; } })();
const LIBS = {
  h2c: {src: BASE + 'vendor/html2canvas-1.4.1.min.js', sri: 'sha384-ZZ1pncU3bQe8y31yfZdMFdSpttDoPmOZg2wguVK9almUodir1PghgT0eY7Mrty8H', global: 'html2canvas'},
  pdf: {src: BASE + 'vendor/pdf-lib-1.17.1.min.js', sri: 'sha384-weMABwrltA6jWR8DDe9Jp5blk+tZQh7ugpCsF3JwSA53WZM9/14PjS5LAJNHNjAI', global: 'PDFLib'}
};
const cargando = {};
function carga(k){
  const L = LIBS[k];
  if(window[L.global]) return Promise.resolve(window[L.global]);
  if(cargando[k]) return cargando[k];
  cargando[k] = new Promise((ok, mal)=>{
    const s = document.createElement('script');
    s.src = L.src; s.integrity = L.sri; s.crossOrigin = 'anonymous'; s.async = true;
    s.onload = ()=> window[L.global] ? ok(window[L.global]) : mal(Error('No cargó la herramienta de PDF'));
    s.onerror = ()=>{ cargando[k] = null; s.remove(); mal(Error('No cargó la herramienta de PDF. Revisa tu internet')); };
    document.head.append(s);
  });
  return cargando[k];
}

/* ---------- de HTML a PDF ----------
   La hoja se pinta dentro de un marco escondido del ancho de una hoja carta (816 px = 8.5 in),
   con los mismos estilos de la app, se fotografía con html2canvas y se reparte en páginas carta
   cortando entre renglones, nunca a la mitad de uno si se puede. */
const ANCHO = 816, ALTO_CARTA = 1056, MARGEN_PT = 24;
const MARGEN_PX = MARGEN_PT * ANCHO / 612;
const ALTO_UTIL = ALTO_CARTA - 2 * MARGEN_PX;

function estilosDeLaApp(){
  let h = '';
  document.querySelectorAll('style, link[rel="stylesheet"]').forEach(n=>{ h += n.outerHTML; });
  return h + '<style>' +
    /* id docPaper: la hoja del cliente conserva su letra (nuvoor-letra.css) y html2canvas no sabe de cifras tabulares. */
    '#docPaper.nvPdfHoja,#docPaper.nvPdfHoja *{font-variant-numeric:normal!important;font-feature-settings:normal!important}' +
    'html,body{margin:0!important;padding:0!important;background:#fff!important;color:#111;width:' + ANCHO + 'px;overflow:hidden}' +
    'body{-webkit-text-size-adjust:100%}' +
    '.nvPdfHoja{box-sizing:border-box;width:' + ANCHO + 'px!important;max-width:none!important;margin:0!important;' +
      'padding:22px 44px 26px!important;border-radius:0!important;box-shadow:none!important;background:#fff!important;color:#111!important}' +
    '.nvPdfHoja .no-print,.nvPdfHoja button,.nvPdfHoja input,.nvPdfHoja select,.nvPdfHoja textarea{display:none!important}' +
    '</style>';
}
function limpiaHtml(html){
  const molde = document.createElement('div');
  molde.innerHTML = html;
  molde.querySelectorAll('button, input, select, textarea, .no-print, script').forEach(x=> x.remove());
  molde.querySelectorAll('[id]').forEach(x=> x.removeAttribute('id'));
  return molde.innerHTML;
}
function esperaImagenes(d){
  const imgs = Array.from(d.images || []);
  const una = img => img.complete ? Promise.resolve() : new Promise(ok=>{
    const fin = ()=> ok(); img.addEventListener('load', fin, {once:true}); img.addEventListener('error', fin, {once:true}); setTimeout(fin, 8000);
  });
  const fuentes = d.fonts && d.fonts.ready ? Promise.race([d.fonts.ready, new Promise(ok=>setTimeout(ok, 3000))]) : Promise.resolve();
  return Promise.all(imgs.map(una).concat([fuentes]));
}
function cortes(el){
  const arriba = el.getBoundingClientRect().top;
  const ys = new Set();
  el.querySelectorAll('tr, h1, h2, h3, p, table, li, .hoja-head, .tot, .op-card, .op-art, .op-grid, .recibo, .firma, [class^="nv"], [class*=" nv"], div')
    .forEach(n=>{ const r = n.getBoundingClientRect(); if(r.height > 0) ys.add(Math.round(r.top - arriba)); });
  return Array.from(ys).sort((a,b)=>a-b);
}
function paginas(alto, cand){
  const out = []; let y = 0;
  while(y < alto - 2){
    let fin = y + ALTO_UTIL;
    if(fin < alto){
      let mejor = 0;
      for(const c of cand){ if(c > y + ALTO_UTIL * 0.55 && c <= fin) mejor = c; }
      if(mejor) fin = mejor;
    } else fin = alto;
    if(fin <= y) fin = Math.min(alto, y + ALTO_UTIL);
    out.push([y, fin]); y = fin;
  }
  return out.length ? out : [[0, alto]];
}
const aBlob = (canvas, tipo, q) => new Promise((ok, mal)=> canvas.toBlob(b=> b ? ok(b) : mal(Error('No se pudo armar la imagen de la hoja')), tipo, q));

async function htmlAPdf(html, titulo){
  const [h2c, PDFLib] = await Promise.all([carga('h2c'), carga('pdf')]);
  const fr = document.createElement('iframe');
  fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1; fr.title = 'PDF';
  fr.style.cssText = 'position:fixed;left:-12000px;top:0;width:' + ANCHO + 'px;height:' + ALTO_CARTA + 'px;border:0;opacity:0;pointer-events:none';
  document.body.append(fr);
  try{
    const d = fr.contentDocument;
    d.open();
    d.write('<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><base href="' + esc(location.href) + '">' +
            estilosDeLaApp() + '</head><body><div class="paper nvPdfHoja" id="docPaper">' + limpiaHtml(html) + '</div></body></html>');
    d.close();
    await esperaImagenes(d);
    const el = d.querySelector('.nvPdfHoja');
    const alto = Math.ceil(el.scrollHeight);
    fr.style.height = alto + 'px';
    const cand = cortes(el);
    // Hasta 2x de nitidez, sin pasar de ~15 millones de puntos (el límite de Safari en iPhone es 16.7).
    const escala = Math.max(1, Math.min(2, Math.sqrt(15e6 / (ANCHO * Math.max(alto, 1)))));
    const opciones = {scale: escala, useCORS: true, backgroundColor: '#ffffff', logging: false,
                      width: ANCHO, height: alto, windowWidth: ANCHO, windowHeight: alto, imageTimeout: 9000, scrollX: 0, scrollY: 0};
    let lienzo = await h2c(el, opciones);
    try{ lienzo.getContext('2d').getImageData(0, 0, 1, 1); }
    catch(e){ // una imagen de otro sitio sin permiso «ensucia» la foto: se repite sin imágenes externas
      el.querySelectorAll('img').forEach(i=>{ if(!/^(data:|blob:)/.test(i.src) && new URL(i.src, location.href).origin !== location.origin) i.remove(); });
      lienzo = await h2c(el, opciones);
    }
    const pdf = await PDFLib.PDFDocument.create();
    pdf.setTitle(titulo); pdf.setCreator('Nuvoor · app.nuvoor.mx'); pdf.setProducer('Nuvoor');
    const cortesPag = paginas(alto, cand);
    const letra = cortesPag.length > 1 ? await pdf.embedFont(PDFLib.StandardFonts.Helvetica) : null;
    for(const [y0, y1] of cortesPag){
      const h = y1 - y0;
      const c = document.createElement('canvas');
      c.width = Math.round(ANCHO * escala); c.height = Math.max(1, Math.round(h * escala));
      const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
      cx.drawImage(lienzo, 0, Math.round(y0 * escala), c.width, c.height, 0, 0, c.width, c.height);
      const jpg = await pdf.embedJpg(await (await aBlob(c, 'image/jpeg', 0.9)).arrayBuffer());
      const pag = pdf.addPage([612, 792]);
      const hPt = h * 612 / ANCHO;
      pag.drawImage(jpg, {x: 0, y: 792 - MARGEN_PT - hPt, width: 612, height: hPt});
      if(letra){   // con varias hojas, cada una dice de qué documento es y cuál es
        let pie = titulo + ' · Hoja ' + pdf.getPageCount() + ' de ' + cortesPag.length;
        try{ letra.encodeText(pie); }catch(e){ pie = 'Hoja ' + pdf.getPageCount() + ' de ' + cortesPag.length; }
        const w = letra.widthOfTextAtSize(pie, 7.5);
        pag.drawText(pie, {x: 612 - 33 - w, y: 10, size: 7.5, font: letra, color: PDFLib.rgb(0.45, 0.5, 0.55)});
      }
    }
    return new Blob([await pdf.save()], {type: 'application/pdf'});
  } finally { fr.remove(); }
}

/* ---------- qué documentos tiene el pedido ---------- */
const ventaDe = folio => (typeof ventas !== 'undefined' ? ventas : []).find(v=> v && v.folio === folio) || null;
const esProduccion = () => { try{ return typeof rolActual === 'function' && rolActual() === 'produccion'; }catch(e){ return false; } };
const contexto = folio => ()=>({cliente: typeof SB !== 'undefined' ? SB : null,
                                cuenta: typeof CUENTA !== 'undefined' && CUENTA ? CUENTA.id : null,
                                sistema: 'taller', documento: folio});
/* El nombre del archivo sin acentos ni signos: algunos navegadores y teléfonos cambian «Café» por «download». */
function nombre(t){
  return (typeof nombreArchivo === 'function' ? nombreArchivo(t) : String(t||'documento'))
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ._()&,-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'documento';
}
function cliente(g){ return String((g && g.cliente) || '').trim(); }
function folioFactura(f){ return f ? String((f.serie || '') + (f.folio || '')).trim() : ''; }

function documentos(g){
  const v = ventaDe(g.folio), prod = esProduccion();
  const docs = {cot: {ok: true, det: g.folio}};
  if(!prod){
    if(v && v.nota && v.nota.folio) docs.nota = {ok: true, det: v.nota.folio};
    else docs.nota = {ok: false, det: v ? 'Sin folio todavía' : 'Sale con el anticipo'};
    const f = v && v.factura;
    if(f && f.pdf && f.pdf.url) docs.factura = {ok: true, det: folioFactura(f) || 'Con PDF', subida: true};
    else if(v && window.NuvoorFiscal && typeof NuvoorFiscal.estadoDe === 'function' && contexto(g.folio)().cliente && contexto(g.folio)().cuenta)
      docs.factura = {ok: false, buscando: true, det: 'Buscando…'};
    else docs.factura = {ok: false, det: 'Sin factura'};
  }
  return docs;
}

/* ---------- los mensajes ---------- */
function saludo(g){
  const emp = (P && P.empresa && P.empresa.nombre) || 'tu proveedor';
  const cli = typeof saludoDe === 'function' ? saludoDe(g) : cliente(g);
  return 'Hola' + (cli ? ' ' + cli : '') + ', le escribimos de ' + emp + '.\n';
}
function mensajeNota(g){
  const v = ventaDe(g.folio); if(!v) return '';
  if(v.cancelada) return saludo(g) + 'Le mandamos su nota de venta ' + v.nota.folio + ' del pedido ' + (g.op && g.op.folio ? g.op.folio : g.folio) + ', que quedó cancelada.\n' +
    (window.NuvoorCancela ? NuvoorCancela.dineroT(v) + '\n' : '') + '\nCualquier duda quedamos atentos. ¡Gracias!';
  const total = num(v.total), pagado = num(v.recibido);
  const saldo = typeof saldoDe === 'function' ? saldoDe(v) : Math.max(0, total - pagado);
  return saludo(g) +
    'Le mandamos su nota de venta ' + v.nota.folio + ' del pedido ' + (g.op && g.op.folio ? g.op.folio : g.folio) + '.\n\n' +
    'Total: ' + mx(total) + '\n' +
    'Pagado: ' + mx(pagado) + '\n' +
    (saldo > 0.004 ? 'Saldo pendiente: ' + mx(saldo) + '\n' : 'Queda pagada por completo.\n') +
    '\nCualquier duda quedamos atentos. ¡Gracias!';
}
function mensajeFactura(g, info){
  const v = ventaDe(g.folio) || {};
  const fol = (info && info.folio) || folioFactura(v.factura);
  const conXml = info && info.xml;
  return saludo(g) +
    'Le mandamos su factura' + (fol ? ' ' + fol : '') + ' del pedido ' + (g.op && g.op.folio ? g.op.folio : g.folio) +
    (num(v.total) > 0 ? ', por ' + mx(v.total) : '') + '.\n' +
    (conXml ? 'Va el PDF y el XML.\n' : 'Va el PDF; si necesita el XML, con gusto se lo mandamos.\n') +
    '\nCualquier duda quedamos atentos. ¡Gracias!';
}

/* ---------- los archivos de cada documento ---------- */
async function archivosCot(g){
  if(typeof hoja !== 'function') throw Error('No encuentro la hoja de la cotización');
  hoja(g);
  const html = document.getElementById('hoja').innerHTML;
  const base = nombre((g.estado === 'cancelada' ? 'CANCELADO ' : '') + 'Cotizacion ' + g.folio + (cliente(g) ? ' ' + cliente(g) : ''));
  return [new File([await htmlAPdf(html, 'Cotización ' + g.folio)], base + '.pdf', {type: 'application/pdf'})];
}
async function archivosNota(g){
  const v = ventaDe(g.folio);
  if(!v || !v.nota || !v.nota.folio || typeof window.nvDocumentoNota !== 'function') throw Error('Esta venta todavía no tiene nota de venta');
  const base = nombre((v.cancelada ? 'CANCELADA ' : '') + 'Nota de venta ' + v.nota.folio + (cliente(g) ? ' ' + cliente(g) : ''));
  return [new File([await htmlAPdf(window.nvDocumentoNota(v), 'Nota de venta ' + v.nota.folio)], base + '.pdf', {type: 'application/pdf'})];
}
async function bajaArchivo(f, tipo){
  const r = await fetch(f.url, {signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined});
  if(!r.ok) throw Error('No pude bajar la factura. Ábrela en Ventas y vuelve a intentar');
  return new Blob([await r.blob()], {type: tipo});
}
async function archivosFactura(g, info){
  const v = ventaDe(g.folio), f = v && v.factura;
  const base = nombre('Factura ' + (folioFactura(f) || g.folio) + (cliente(g) ? ' ' + cliente(g) : ''));
  if(f && f.pdf && f.pdf.url){
    const out = [new File([await bajaArchivo(f.pdf, 'application/pdf')], base + '.pdf', {type: 'application/pdf'})];
    if(f.xml && f.xml.url){ try{ out.push(new File([await bajaArchivo(f.xml, 'application/xml')], base + '.xml', {type: 'application/xml'})); info.xml = true; }catch(e){} }
    return out;
  }
  const o = await NuvoorFiscal.originales(contexto(g.folio));
  if(!o || !o.pdf) throw Error('No encontré el PDF de la factura');
  const b = nombre('Factura ' + g.folio + (cliente(g) ? ' ' + cliente(g) : ''));
  const out = [new File([o.pdf], b + '.pdf', {type: 'application/pdf'})];
  if(o.xml){ out.push(new File([o.xml], b + '.xml', {type: 'application/xml'})); info.xml = true; }
  return out;
}

/* ---------- la nota de venta en PDF, de un toque (25 dic 2026) ----------
   Carlos: «Sí, en una rama» a bajar la nota en PDF sin pasar por Imprimir. Mismo generador que Enviar.
   Se puede bajar al abrir la nota, al terminar de cobrar (aviso abajo) y en la lista de Ventas.
   Producción no ve dinero: no ve la nota ni su PDF. */
const cache = new Map();
function firmaNota(v){ return [v.folio, v.nota && v.nota.folio, num(v.total), num(v.recibido), (v.abonos||[]).length, (v.factura||{}).estado || '', v.cancelada ? 'c' : ''].join('|'); }
function pdfNota(folio){
  const v = ventaDe(folio);
  if(!v || !v.nota || !v.nota.folio) return Promise.reject(Error('Esta venta todavía no tiene nota de venta'));
  const k = 'nota|' + firmaNota(v);
  if(!cache.has(k)){
    const g = cotDeFolio(folio) || {folio, cliente: v.cliente};
    const p = archivosNota(Object.assign({}, g, {cliente: g.cliente || v.cliente}));
    p.catch(()=> cache.delete(k));
    cache.set(k, p);
  }
  return cache.get(k);
}
async function bajaNota(folio, boton){
  if(esProduccion()){ toast('La nota de venta la ven ventas y administración'); return; }
  if(window.__exigeVigenciaNuvoor && !window.__exigeVigenciaNuvoor()) return;
  const txt = boton ? boton.textContent : '';
  if(boton){ boton.disabled = true; boton.textContent = 'Armando…'; }
  try{ await bajaTodos(await pdfNota(folio)); }
  catch(e){ console.warn('PDF de la nota', e); toast((e && e.message) || 'No se pudo armar el PDF de la nota'); }
  finally{ if(boton){ boton.disabled = false; boton.textContent = txt; } }
}
/* El aviso de abajo al terminar de cobrar: la nota ya está lista para bajar o mandar. */
function ofreceNota(folio){
  if(window.NuvoorVista && NuvoorVista.abierta()) return;      // la vista nueva ya la ofrece en su pantalla
  if(esProduccion()) return;
  const v = ventaDe(folio); if(!v || !v.nota || !v.nota.folio) return;
  let bar = document.getElementById('nvNotaLista');
  if(!bar){ bar = document.createElement('div'); bar.id = 'nvNotaLista'; bar.setAttribute('role', 'status'); document.body.append(bar); }
  bar.innerHTML = '<div><b>Nota de venta ' + esc(v.nota.folio) + ' lista</b><small>' + esc(v.cliente || 'Sin cliente') + ' · ' + mx(v.total) +
    (typeof saldoDe === 'function' && saldoDe(v) > 0.004 ? ' · faltan ' + mx(saldoDe(v)) : ' · pagada') + '</small></div>' +
    '<button type="button" class="btn primary sm" data-nvpdf="' + esc(folio) + '">Descargar PDF</button>' +
    '<button type="button" class="btn sm" data-nvmanda="' + esc(folio) + '">WhatsApp</button>' +
    '<button type="button" class="btn sm ghost" data-nvcierra aria-label="Cerrar">✕</button>';
  bar.hidden = false;
  clearTimeout(bar._t); bar._t = setTimeout(()=>{ bar.hidden = true; }, 20000);
  pdfNota(folio).catch(()=>{});      // se arma de una vez: al tocar baja en el momento
}

/* ---------- cómo se comparte en este aparato ---------- */
function plataformaApp(){
  const a = window.NuvoorApp; if(!a) return '';
  try{ return String(typeof a.plataforma === 'function' ? a.plataforma() : (a.plataforma || '')); }catch(e){ return ''; }
}
const ua = navigator.userAgent || '';
const esApple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
function esTelefono(){
  return /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ||
         (window.matchMedia && matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches);
}
function puedeCompartirArchivos(){
  try{ return !!(navigator.canShare && navigator.canShare({files: [new File(['%PDF'], 'prueba.pdf', {type: 'application/pdf'})]})); }
  catch(e){ return false; }
}
function modo(){
  const app = plataformaApp();
  if(app === 'android') return window.NuvoorApp.shareFiles ? 'app' : 'baja-y-abre';
  if(app === 'ios') return window.NuvoorApp.compartirArchivos ? 'app' : 'baja';   // la app de iPhone abre su menú de compartir al bajar
  if(esTelefono() && puedeCompartirArchivos()) return 'menu';
  return 'baja-y-abre';
}
function ayuda(m, tieneTel){
  if(m === 'app' && plataformaApp() === 'android')
    return tieneTel ? 'Se abre WhatsApp en el chat del cliente con el PDF listo como documento. Sólo le das enviar.'
                    : 'Se abre el menú de compartir con el PDF: elige WhatsApp y luego al cliente.';
  if(m === 'app' || m === 'menu' || m === 'baja')
    return 'Se abre el menú de compartir de tu teléfono con el PDF: elige WhatsApp y luego al cliente. El PDF llega como documento.' +
           (esApple || m !== 'menu' ? ' El mensaje queda copiado: pégalo en el chat.' : '');
  return 'En la computadora: se baja el PDF y se abre WhatsApp' + (tieneTel ? ' con el cliente' : '') +
         '. Arrastra el PDF al chat y dale enviar. El mensaje ya va escrito.';
}
const aBase64 = b => new Promise((ok, mal)=>{
  const r = new FileReader();
  r.onload = ()=>{ const t = String(r.result || ''), i = t.indexOf(','); i > 0 ? ok(t.slice(i + 1)) : mal(Error('archivo')); };
  r.onerror = ()=> mal(Error('No se pudo leer el PDF'));
  r.readAsDataURL(b);
});
function copia(texto){ try{ if(navigator.clipboard && texto) navigator.clipboard.writeText(texto).catch(()=>{}); }catch(e){} }
async function bajaTodos(files){
  for(const f of files){
    if(typeof descargaBlob === 'function') await descargaBlob(f, f.name);
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href), 5000); }
  }
}
function abreChat(tel, texto){
  const url = 'https://wa.me/' + (tel || '') + '?text=' + encodeURIComponent(texto || '');
  const ok = typeof abreLink === 'function' ? abreLink(url) : !!window.open(url, '_blank', 'noopener');
  if(!ok) toast('El navegador bloqueó WhatsApp. El mensaje quedó copiado.');
}

/* ---------- la ventana ---------- */
const st = {g: null, doc: 'cot', docs: {}, archivos: {}, info: {}, gen: 0};
const $q = s => document.querySelector(s);

function pintaDocs(){
  const caja = $q('#envDocs'); if(!caja) return;
  const nombres = {cot: 'Cotización', nota: 'Nota de venta', factura: 'Factura'};
  caja.innerHTML = Object.keys(st.docs).map(k=>{
    const d = st.docs[k], sel = k === st.doc;
    return '<button type="button" class="envDoc' + (sel ? ' sel' : '') + '" role="radio" aria-checked="' + sel + '" data-envdoc="' + k + '"' +
      (d.ok ? '' : ' disabled') + '><b>' + nombres[k] + '</b><small>' + esc(d.det || '') + '</small></button>';
  }).join('');
  caja.hidden = Object.keys(st.docs).length < 2;
}
function pintaBotones(){
  const a = st.archivos[st.doc];
  const wa = $q('#envWA'), pdf = $q('#envPdf');
  const listo = a && a.files, error = a && a.error;
  if(wa){ wa.disabled = !listo; wa.textContent = listo ? 'Mandar PDF por WhatsApp' : error ? 'No se pudo armar el PDF' : 'Preparando el PDF…'; }
  if(pdf) pdf.disabled = !listo;
  const m = modo(), tel = $q('#envWA') ? $q('#envWA').dataset.tel : '';
  const ay = $q('#envAyuda');
  if(ay){
    if(error){ ay.textContent = error; ay.classList.add('envError'); }
    else { ay.classList.remove('envError'); ay.textContent = ayuda(m, !!tel) + ' Para el correo, baja el PDF y adjúntalo tú.'; }
  }
  const t = $q('#envTituloTxt');
  if(t) t.textContent = st.doc === 'nota' ? 'Enviar la nota de venta' : st.doc === 'factura' ? 'Enviar la factura' : 'Enviar la cotización';
}
function prepara(k){
  const g = st.g; if(!g) return;
  if(st.archivos[k] && (st.archivos[k].files || st.archivos[k].prom)) { pintaBotones(); return; }
  if(window.__exigeVigenciaNuvoor && !window.__exigeVigenciaNuvoor()){ st.archivos[k] = {error: 'Actualiza el pago de tu suscripción para mandar documentos.'}; pintaBotones(); return; }
  const gen = st.gen, info = st.info[k] || (st.info[k] = {});
  const hace = k === 'nota' ? archivosNota(g) : k === 'factura' ? archivosFactura(g, info) : archivosCot(g);
  st.archivos[k] = {prom: hace};
  pintaBotones();
  hace.then(files=>{
    if(gen !== st.gen) return;
    st.archivos[k] = {files};
    if(k === 'factura' && st.doc === 'factura' && info.xml) $q('#envTexto').value = mensajeFactura(g, info);
    pintaBotones();
  }).catch(e=>{
    if(gen !== st.gen) return;
    console.warn('PDF para WhatsApp', e);
    st.archivos[k] = {error: (e && e.message) || 'No se pudo armar el PDF'};
    pintaBotones();
  });
}
function elige(k){
  const d = st.docs[k]; if(!d || !d.ok || !st.g) return;
  st.doc = k;
  $q('#envTexto').value = k === 'nota' ? mensajeNota(st.g) : k === 'factura' ? mensajeFactura(st.g, st.info.factura) : mensajeCotizacion(st.g);
  pintaDocs(); prepara(k); pintaBotones();
}
function buscaFactura(g){
  const gen = st.gen;
  NuvoorFiscal.estadoDe(contexto(g.folio)).then(e=>{
    if(gen !== st.gen || !st.docs.factura) return;
    if(e && e.timbrada && e.real){ st.docs.factura = {ok: true, det: 'Timbrada · ' + String(e.uuid || '').slice(0, 8)}; }
    else if(e && e.timbrada) st.docs.factura = {ok: false, det: 'Sólo hay factura de prueba'};
    else st.docs.factura = {ok: false, det: 'Sin factura'};
    pintaDocs();
  }).catch(()=>{
    if(gen !== st.gen || !st.docs.factura) return;
    st.docs.factura = {ok: false, det: 'No pude revisarla'};
    pintaDocs();
  });
}

/* Lo llama abreEnviar() del archivo principal al abrir la ventana. */
function abre(folio, cual){
  const g = cotDeFolio(folio); if(!g) return;
  st.gen++; st.g = g; st.archivos = {}; st.info = {}; st.docs = documentos(g);
  st.doc = cual && st.docs[cual] && st.docs[cual].ok ? cual : 'cot';
  if(st.doc !== 'cot') $q('#envTexto').value = st.doc === 'nota' ? mensajeNota(g) : mensajeFactura(g, st.info.factura);
  pintaDocs();
  if(st.docs.factura && st.docs.factura.buscando) buscaFactura(g);
  prepara(st.doc);
  pintaBotones();
}

async function whatsapp(){
  const a = st.archivos[st.doc]; if(!a || !a.files){ toast('Todavía preparo el PDF…'); return; }
  const files = a.files, texto = $q('#envTexto').value, tel = $q('#envWA').dataset.tel || '';
  const m = modo();
  copia(texto);
  if(m === 'menu'){
    // Sin «await» antes: Safari sólo abre el menú si viene directo del toque.
    const datos = esApple ? {files, title: files[0].name} : {files, text: texto, title: files[0].name};
    try{ await navigator.share(datos); }
    catch(e){
      if(e && e.name === 'AbortError') return;
      if(e && e.name === 'NotAllowedError'){ toast('Toca otra vez «Mandar PDF por WhatsApp»'); return; }
      await bajaTodos(files); abreChat(tel, texto);
    }
    return;
  }
  if(m === 'app'){
    const lista = [];
    for(const f of files) lista.push({nombre: f.name, mime: f.type, base64: await aBase64(f)});
    try{
      if(plataformaApp() === 'android') window.NuvoorApp.shareFiles(JSON.stringify({archivos: lista, texto, tel}));
      else window.NuvoorApp.compartirArchivos(lista, texto);
    }catch(e){ toast('La app no pudo pasar el PDF a WhatsApp'); }
    return;
  }
  await bajaTodos(files);
  if(m === 'baja-y-abre'){
    abreChat(tel, texto);
    toast('Se bajó ' + files[0].name + (files.length > 1 ? ' y su XML' : '') + '. Arrástralo al chat de WhatsApp.');
  }
}
async function descargar(){
  const a = st.archivos[st.doc]; if(!a || !a.files){ toast('Todavía preparo el PDF…'); return; }
  await bajaTodos(a.files);
}

document.addEventListener('click', e=>{
  const b = e.target.closest('[data-envdoc]');
  if(b && !b.disabled){ e.preventDefault(); elige(b.dataset.envdoc); return; }
  const p = e.target.closest('[data-nvpdf]');
  if(p){ e.preventDefault(); e.stopPropagation(); bajaNota(p.dataset.nvpdf, p); return; }
  const m = e.target.closest('[data-nvmanda]');
  if(m){ e.preventDefault(); const f = m.dataset.nvmanda; const bar = document.getElementById('nvNotaLista'); if(bar) bar.hidden = true;
         abreEnviar(f); elige('nota'); return; }
  if(e.target.closest('[data-nvcierra]')){ const bar = document.getElementById('nvNotaLista'); if(bar) bar.hidden = true; return; }
  const d = e.target.closest('#docPdf');
  if(d && d.dataset.folio){ e.preventDefault(); bajaNota(d.dataset.folio, d); }
});

/* Al abrir un documento: si es una nota de venta, se enseña «Descargar PDF» junto a Imprimir. */
if(typeof window.muestraDoc === 'function'){
  const original = window.muestraDoc;
  window.muestraDoc = function(titulo, html){
    const r = original.apply(this, arguments);
    const btn = document.getElementById('docPdf');
    if(btn){
      const m = String(titulo || '').match(/^Nota de venta · (.+)$/);
      const v = m && (typeof ventas !== 'undefined' ? ventas : []).find(x=> x && x.nota && x.nota.folio === m[1]);
      btn.hidden = !v || esProduccion();
      btn.dataset.folio = v ? v.folio : '';
      if(v) pdfNota(v.folio).catch(()=>{});
    }
    return r;
  };
}
/* La nota sale al registrar el anticipo, el pago o el crédito: al terminar se ofrece bajarla. */
if(typeof window.nvEmiteNota === 'function'){
  const emite = window.nvEmiteNota;
  window.nvEmiteNota = async function(v, q){
    const r = await emite.apply(this, arguments);
    try{ if(v && v.nota && v.nota.folio) setTimeout(()=> ofreceNota(v.folio), 700); }catch(e){}
    return r;
  };
}

/* estilos de la ventana */
const css = document.createElement('style');
css.textContent =
  '.envDocs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:0 0 14px}' +
  '.envDoc{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:10px 12px;border-radius:12px;' +
    'border:1.5px solid var(--line,#d5dde4);background:var(--surface,#fff);color:var(--ink,#111);font:inherit;cursor:pointer;min-width:0}' +
  '.envDoc b{font-size:13.5px}.envDoc small{font-size:11.5px;color:var(--ink-3,#6b7680);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}' +
  '.envDoc.sel{border-color:var(--accent,#3b4fa0);box-shadow:0 0 0 3px var(--accent-soft,rgba(59,79,160,.15))}' +
  '.envDoc:disabled{opacity:.55;cursor:default}' +
  '#envAyuda.envError{color:var(--warn,#a15c00)}' +
  '.envAcc #envWA{flex:1 1 100%;font-size:15px;padding-top:13px;padding-bottom:13px}' +
  '#nvNotaLista{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(18px + env(safe-area-inset-bottom,0px));z-index:9000;' +
    'display:flex;align-items:center;gap:8px;width:min(600px,calc(100% - 24px));box-sizing:border-box;padding:12px 44px 12px 14px;border-radius:16px;' +
    'background:var(--surface,#fff);color:var(--ink,#111);border:1px solid var(--line,#d5dde4);box-shadow:0 18px 50px -18px rgba(0,0,0,.45)}' +
  '#nvNotaLista[hidden]{display:none}#nvNotaLista>div{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;line-height:1.3}' +
  '#nvNotaLista b{font-size:14px}#nvNotaLista small{color:var(--ink-3,#6b7680);font-size:12px}' +
  '#nvNotaLista [data-nvcierra]{position:absolute;top:8px;right:8px;width:30px;height:30px;padding:0;border-radius:50%}' +
  '@media (max-width:760px){#nvNotaLista{flex-wrap:wrap;bottom:calc(84px + env(safe-area-inset-bottom,0px))}' +
    '#nvNotaLista>div{flex:1 1 100%}#nvNotaLista [data-nvpdf],#nvNotaLista [data-nvmanda]{flex:1 1 0}}' +
  '.nvPdfBtn{margin-left:4px}' +
  '@media (max-width:560px){.envDocs{grid-template-columns:1fr 1fr 1fr;gap:6px}.envDoc{padding:8px 9px}.envDoc b{font-size:12.5px}.envDoc small{white-space:normal;overflow-wrap:anywhere;font-size:11px;line-height:1.3}}';
document.head.append(css);

window.NuvoorEnviar = {pdfLib: ()=>carga('pdf'), abre, elige, whatsapp, descargar, htmlAPdf, modo, bajaNota, ofreceNota, pdfNota};
})();
