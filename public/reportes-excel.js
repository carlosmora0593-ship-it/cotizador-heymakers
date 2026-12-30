/* Reportes en Excel · Nuvoor Imprenta (26 dic 2026)
   Carlos: «Cómo es el excel que da? Tiene que estar a la altura de los estándares nuvoor».

   Antes cada reporte era una tabla sin formato: SheetJS en su versión libre no escribe estilos. Ahora todos
   pasan por aquí y salen con la misma presentación (guía visual Nuvoor): logo o nombre del negocio, título,
   periodo y filtros, cifras principales, encabezado fijo con filtros, fechas y dinero como tales, totales con
   fórmula y hoja lista para imprimir. Los datos y las cuentas son los mismos de siempre.

   · ExcelJS (MIT, vendor/) se carga sólo al bajar un reporte. Importar artículos sigue con SheetJS.
   · Lo que escribe la gente se guarda siempre como texto: «=…», «+…», «-…» o «@…» nunca se vuelve fórmula.
     Las únicas fórmulas son los totales y el resumen, y ya traen su resultado calculado.
   · Usa funciones del archivo principal (ventas, compras(), rango…), por eso se carga al final.
   Pruebas: tests/reportes-excel.cjs */
(function(){'use strict';
if(typeof window === 'undefined' || typeof descargaBlob !== 'function') return;

const BASE = (function(){ try{ return new URL('.', document.currentScript.src).href; }catch(e){ return new URL('.', location.href).href; } })();
const LIB = {src: BASE + 'vendor/exceljs-4.4.0.min.js', sri: 'sha384-/SsRl/M35q4DHperkivepRgMP9R+KdTsULeQqoNt3UFFCaCIqaRs9LBnlvTVgcML'};
let cargando = null;
function carga(){
  if(window.ExcelJS) return Promise.resolve(window.ExcelJS);
  if(cargando) return cargando;
  cargando = new Promise((ok, mal)=>{
    const s = document.createElement('script');
    s.src = LIB.src; s.integrity = LIB.sri; s.crossOrigin = 'anonymous'; s.async = true;
    s.onload = ()=> window.ExcelJS ? ok(window.ExcelJS) : mal(Error('sin ExcelJS'));
    s.onerror = ()=>{ s.remove(); mal(Error('sin ExcelJS')); };
    document.head.append(s);
  }).catch(e=>{ cargando = null; e.sinHerramienta = true; throw e; });
  return cargando;
}

/* ============ LA PRESENTACIÓN (igual para todos) ============ */
const C = {marca:'FF4458A4', tinta:'FF111A2E', tinta2:'FF46536C', tinta3:'FF5D6A83', linea:'FFD5DCE8', linea2:'FFE6EBF3', panel:'FFF5F7FA', blanco:'FFFFFFFF'};
const TONO = {   // la seña va en el formato: se ve en la celda y en papel, pero el dato sigue siendo sólo la palabra
  rojo:  {tinta:'FF9B1C1C', fondo:'FFFBEAEA', fmt:'"▲ "@', fuerte:true},
  ambar: {tinta:'FF7A4B00', fondo:'FFFDF3DC', fmt:'"■ "@', fuerte:true},
  verde: {tinta:'FF1B6B43', fondo:'FFE8F5EE', fmt:'"● "@'},
  gris:  {tinta:C.tinta3},
  rojoTxt:{tinta:'FF9B1C1C', fuerte:true}
};
const LETRA = 'Arial';
/* El «_)_)» deja aire a la derecha de los números; con sangría normal LibreOffice los desalinea. */
const FMT = {dinero:'"$"#,##0.00_)_);[Red]\\-"$"#,##0.00_)_)', entero:'#,##0_)_)', decimal:'#,##0.00_)_)', porciento:'0.0%_)_)', avance:'0%_)_)',
  fecha:'[$-80A]dd mmm yyyy', fechahora:'[$-80A]dd mmm yyyy\\ hh:mm', mes:'[$-80A]mmmm\\ yyyy', hora:'hh:mm'};
const ANCHO = {dinero:[15.5,20], entero:[9,14], decimal:[10,14], porciento:[10,12], avance:[10,12], fecha:[13,20], fechahora:[18,20], mes:[17,20], hora:[9,11], estado:[13,24], texto:[9,34]};
const NUMERICO = {dinero:1, entero:1, decimal:1, porciento:1, avance:1};
const MES3 = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const dos = n => String(n).padStart(2, '0');
const limpia = v => String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/\r\n?/g, '\n').slice(0, 32000);
const letraCol = n => { let t = ''; while(n > 0){ const r = (n - 1) % 26; t = String.fromCharCode(65 + r) + t; n = (n - r - 1) / 26; } return t; };
const cap = t => { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); };
function ahoraTxt(){ const d = new Date(); return d.getDate() + ' ' + MES3[d.getMonth()] + ' ' + d.getFullYear() + ', ' + dos(d.getHours()) + ':' + dos(d.getMinutes()); }

/* Un dato de la app → el valor de la celda y su formato. Lo que no se reconoce se queda como texto. */
function celda(v, tipo){
  if(v === null || v === undefined || v === '') return {v:null};
  if(typeof v === 'number') return isFinite(v) ? {v, fmt: FMT[tipo] && NUMERICO[tipo] ? FMT[tipo] : undefined} : {v:null};
  const t = limpia(v);
  let m;
  if((tipo === 'fecha' || tipo === 'fechahora') && (m = /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d{1,2}):(\d\d)(?::\d\d)?)?$/.exec(t))){
    const d = new Date(Date.UTC(+m[1], m[2]-1, +m[3], +(m[4]||0), +(m[5]||0)));
    if(d.getUTCMonth() === m[2]-1 && d.getUTCDate() === +m[3]) return {v:d, fmt: m[4] ? FMT.fechahora : FMT.fecha};
  }
  if(tipo === 'mes' && (m = /^(\d{4})-(\d\d)$/.exec(t)) && +m[2] >= 1 && +m[2] <= 12) return {v:new Date(Date.UTC(+m[1], m[2]-1, 1)), fmt:FMT.mes};
  if(tipo === 'hora' && (m = /^(\d{1,2}):(\d\d)$/.exec(t)) && +m[1] < 24 && +m[2] < 60) return {v:(+m[1]*60 + +m[2])/1440, fmt:FMT.hora};
  return {v:t, texto:true};
}
/* Cómo se va a leer, para calcular anchos y alturas. */
function visto(c, tipo){
  if(c.v === null) return '';
  if(c.v instanceof Date) return c.fmt === FMT.mes ? 'septiembre 2026' : c.fmt === FMT.fechahora ? '25 dic 2026 18:00' : '25 dic 2026';
  if(typeof c.v === 'number'){
    if(tipo === 'hora') return '18:00';
    if(tipo === 'porciento') return (c.v*100).toFixed(1) + '%';
    const s = c.v.toLocaleString('en-US', {minimumFractionDigits: tipo === 'dinero' || tipo === 'decimal' ? 2 : 0, maximumFractionDigits: 2});
    return tipo === 'dinero' ? '$' + s : s;
  }
  return c.v;
}
/* Cuánto ocupa un texto en Arial 10, en unidades de ancho de columna. Medido por letra: así ni sobra renglón ni se corta. */
const ANCHO_LETRA = (()=>{ const m = {}, pon = (l, w)=>{ for(const x of l) m[x] = w; };
  pon("ijl'|", .222); pon(' .,:;/\\!ftI[]·', .278); pon('r()-*"`', .345); pon('ckszvxyJ', .5); pon('FTZL', .611); pon('ABEKPSVXYÁÉ&', .667);
  pon('CDHNRUwÑÚ', .722); pon('GOQÓ', .778); pon('mM', .833); pon('W%—@', 1); pon('+=<>~×', .584); return m; })();
const mide = (t, fuerte)=>{ let s = 0; for(const x of String(t)) s += ANCHO_LETRA[x] || (x.charCodeAt(0) > 0x2000 ? 1 : .556); return s*1.905*(fuerte ? 1.1 : 1.03); };
const largo = (t, fuerte) => String(t).split('\n').reduce((m, x)=>Math.max(m, mide(x, fuerte)), 0);
const AIRE = 2.3;   // sangría y bordes de la celda
function renglones(t, ancho, fuerte){   // cuántos renglones ocupa un texto en una columna de ese ancho, cortando entre palabras
  const cabe = Math.max(4, ancho - AIRE); let n = 0;
  String(t).split('\n').forEach(p=>{
    let r = 1, x = 0;
    p.split(/(?<=[\s-])/).forEach(w=>{
      const l = mide(w, fuerte), solo = mide(w.trimEnd(), fuerte);
      if(x > 0 && x + solo > cabe){ r++; x = 0; }
      if(solo > cabe){ r += Math.ceil(solo/(cabe*.92)) - 1; x = solo % cabe; } else x += l;
    });
    n += r;
  });
  return n;
}
const texto = (tam, color, fuerte) => ({name:LETRA, size:tam, color:{argb:color}, bold:!!fuerte});
const relleno = argb => ({type:'pattern', pattern:'solid', fgColor:{argb}});

/* El logo del negocio, como PNG chico. Si no hay o no se puede leer, el reporte sale con el nombre. */
async function logo(){
  const src = typeof logoSrc === 'function' ? logoSrc() : '';
  if(!src) return null;
  try{
    const corta = p => Promise.race([p, new Promise((_, no)=>setTimeout(()=>no(Error('tardó')), 6000))]);
    let datos = src;
    if(!/^data:/.test(src)){
      const r = await corta(fetch(src)); if(!r.ok) return null;
      const b = await corta(r.blob());
      datos = await new Promise((ok, no)=>{ const l = new FileReader(); l.onload = ()=>ok(l.result); l.onerror = no; l.readAsDataURL(b); });
    }
    const im = await corta(new Promise((ok, no)=>{ const i = new Image(); i.onload = ()=>ok(i); i.onerror = no; i.src = datos; }));
    const w = im.naturalWidth, h = im.naturalHeight; if(!w || !h) return null;
    const k = Math.min(1, 480 / Math.max(w, h)), cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w*k)); cv.height = Math.max(1, Math.round(h*k));
    cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
    return {png: cv.toDataURL('image/png'), prop: w / h};
  }catch(e){ return null; }
}

/* hoja: {nombre, titulo, periodo, notas[], cols:[{t, f, max, tot, tono}], filas, kpis:[{t, v, f, fx}], totTxt, vacio}
   · f: texto, estado, dinero, entero, decimal, porciento, avance, fecha, fechahora, mes, hora
   · tot: 'suma', o {v, fx}. En las fórmulas, {Título de columna} se cambia por su rango. */
const F_ENC = 5;
function pintaHoja(wb, h, ctx){
  const ws = wb.addWorksheet(h.nombre.slice(0, 31), {views:[{showGridLines:false, state:'frozen', ySplit:F_ENC, topLeftCell:'A'+(F_ENC+1), activeCell:'A'+(F_ENC+1)}],
    properties:{defaultRowHeight:19, tabColor:{argb: ctx.primera ? C.marca : C.linea}}});
  const nc = h.cols.length, n = h.filas.length, r1 = F_ENC + 1, rn = F_ENC + n;
  const datos = h.filas.map(f=>h.cols.map((c, j)=>celda(f[j], c.f || 'texto')));

  /* anchos: lo que pida el contenido, dentro de lo razonable; lo demás baja de renglón */
  const anchos = h.cols.map((c, j)=>{
    const lim = ANCHO[c.f || 'texto'], max = c.max || lim[1];
    const enc = c.t.split(/\s+/).reduce((m, w)=>Math.max(m, mide(w, true)), 0) + (NUMERICO[c.f] ? 6 : 4.6);   // cabe la palabra más larga y el botón de filtro
    let w = Math.max(c.min || lim[0], enc);
    const tope = Math.max(max, w), extra = AIRE + (c.f === 'estado' ? 2.4 : c.f === 'dinero' ? .8 : .2);
    for(let i = 0; i < n; i++) w = Math.max(w, Math.min(tope, largo(visto(datos[i][j], c.f), !!c.tono) + extra));
    if(c.tot && c.f === 'dinero'){ const t = c.tot === 'suma' ? datos.reduce((s, f)=>s + (typeof f[j].v === 'number' ? f[j].v : 0), 0) : c.tot.v; w = Math.max(w, largo(visto({v:t}, 'dinero'), true) + AIRE + 1); }
    return Math.round(w*10)/10;
  });
  h.cols.forEach((c, j)=>{ ws.getColumn(j+1).width = anchos[j]; });
  const rango = j => letraCol(j+1) + r1 + ':' + letraCol(j+1) + rn;
  const formula = fx => fx.replace(/\{([^}]+)\}/g, (_, t)=>{ const j = h.cols.findIndex(c=>c.t === t); if(j < 0) throw Error('columna ' + t); return rango(j); });

  /* ---- arriba: quién, qué y de cuándo ---- */
  ws.getRow(1).height = 25; ws.getRow(2).height = 23; ws.getRow(3).height = 18; ws.getRow(4).height = 7;
  let ini = 0;
  if(ctx.logo && ctx.idLogo !== undefined && h.kpis){
    const alto = 56, quiere = Math.min(190, alto*ctx.logo.prop);
    let px = 0; while(ini < nc - 2 && px < quiere + 14 && ini < 3){ px += anchos[ini]*7 + 5; ini++; }
    const w = Math.min(quiere, px - 12);
    ws.addImage(ctx.idLogo, {tl:{col:0.06, row:0.12}, ext:{width:Math.round(w), height:Math.round(w/ctx.logo.prop)}, editAs:'oneCell'});
  }
  let j = ini, suma = 0;
  const une = (f, a, b)=>{ if(b > a) ws.mergeCells(f, a+1, f, b+1); };
  const pon = (f, col, v, font, al)=>{ const c = ws.getCell(f, col+1); c.value = v; c.font = font; c.alignment = Object.assign({vertical:'middle'}, al); return c; };
  const sang = ini ? 0 : 1;   // sin logo, el nombre se alinea con la tabla
  /* Cifras principales a la derecha del título, sobre las columnas de la tabla. Si no caben todas, primero baja
     su letra y luego se angosta el espacio del nombre (que entonces se ajusta a su celda). */
  const pideTit = Math.max(30, mide(limpia(ctx.negocio), true)*1.5 + 3, mide(h.titulo, true)*1.2 + 3);
  const reparte = (tam, tit)=>{
    let j = ini, w = 0; while(j < nc && w < tit){ w += anchos[j]; j++; }
    const fin = Math.max(ini, j - 1), l = []; let k0 = fin + 1;
    for(const k of h.kpis || []){
      const pide = Math.max(11, mide(k.t)*.9 + 2.2, largo(visto({v:k.v}, k.f), true)*tam/10 + 2.6);
      let b = k0, a = 0; while(b < nc && a < pide){ a += anchos[b]; b++; }
      if(a < pide) break;
      l.push([k, k0, b-1]); k0 = b;
    }
    return {fin, l, tam, justo: tit < pideTit};
  };
  let caben = null;
  [[14,Math.min(60,pideTit)],[12,Math.min(60,pideTit)],[12,Math.min(38,pideTit)],[12,24]].forEach(([tam, tit])=>{ const p = reparte(tam, tit); if(!caben || p.l.length > caben.l.length) caben = p; });
  const kpis = caben.l, finTit = caben.fin;
  if((h.kpis || []).length > kpis.length) console.warn('Reporte ' + h.nombre + ': no cupieron todas las cifras de arriba');
  const finT = kpis.length ? finTit : nc - 1;
  une(1, ini, finT); une(2, ini, finT); une(3, ini, nc - 1);
  pon(1, ini, limpia(ctx.negocio), texto(15, C.tinta, true), {vertical:'bottom', horizontal:'left', indent:sang, shrinkToFit:caben.justo});
  pon(2, ini, h.titulo, texto(12, C.marca, true), {horizontal:'left', indent:sang});
  pon(3, ini, limpia([h.periodo].concat(h.notas || []).concat('Generado el ' + ctx.cuando).filter(Boolean).join('  ·  ')), texto(9, C.tinta3), {horizontal:'left', indent:sang});
  kpis.forEach(([k, a, b])=>{
    une(1, a, b); une(2, a, b);
    pon(1, a, k.t, texto(9, C.tinta3), {vertical:'bottom', horizontal:'left', indent:1});
    const c = pon(2, a, n && k.fx ? {formula: formula(k.fx), result: k.v} : k.v, texto(caben.tam, C.tinta, true), {horizontal:'left', indent:1});
    if(FMT[k.f]) c.numFmt = FMT[k.f];
    [1, 2].forEach(f=>{ ws.getCell(f, a+1).border = {left:{style:'medium', color:{argb:C.marca}}}; });
  });

  /* ---- encabezado de la tabla ---- */
  const enc = ws.getRow(F_ENC);
  enc.height = Math.max(26, 8 + 13*Math.max(...h.cols.map((c, j)=>renglones(c.t, anchos[j] - 2.2, true))));
  h.cols.forEach((c, j)=>{
    const x = enc.getCell(j+1); x.value = c.t; x.font = texto(9.5, C.blanco, true); x.fill = relleno(C.marca);
    x.alignment = NUMERICO[c.f] ? {vertical:'middle', horizontal:'right', indent:2, wrapText:true} : {vertical:'middle', horizontal:'left', indent:1, wrapText:true};
    x.border = {left:{style:'thin', color:{argb:'FF6A7BBD'}}};
  });

  /* ---- renglones ---- */
  const pie = {bottom:{style:'thin', color:{argb:C.linea2}}}, guardado = {};
  const estilo = (c, tono, cel)=>{   // un objeto por combinación: mismo resultado y mucho más rápido con miles de renglones
    const k = [c.f, tono, cel.fmt, typeof cel.v].join('|'); if(guardado[k]) return guardado[k];
    const T = TONO[tono], num_ = NUMERICO[c.f] && typeof cel.v === 'number', e = {};
    e.font = texto(10, T ? T.tinta : C.tinta, T && T.fuerte); e.border = pie;
    e.alignment = num_ ? {vertical:'middle', horizontal:'right'} : {vertical:'middle', horizontal:'left', indent:1, wrapText: cel.texto === true};
    if(T && T.fondo) e.fill = relleno(T.fondo);
    const fmt = cel.fmt || (cel.texto ? (T && T.fmt) || '@' : undefined); if(fmt) e.numFmt = fmt;
    return guardado[k] = e;
  };
  datos.forEach((f, i)=>{
    const fila = ws.getRow(r1 + i); let alto = 1;
    f.forEach((cel, j)=>{
      const c = h.cols[j], x = fila.getCell(j+1);
      const tono = c.tono && cel.v !== null ? (typeof c.tono === 'function' ? c.tono(h.filas[i][j], h.filas[i]) : c.tono) : '';
      x.value = cel.v; x.style = estilo(c, tono || '', cel);
      if(cel.texto) alto = Math.max(alto, renglones(cel.v, anchos[j] - (TONO[tono] && TONO[tono].fmt ? 2.2 : 0), !!(TONO[tono] && TONO[tono].fuerte)));
    });
    fila.height = Math.min(400, alto === 1 ? 19 : 7 + 13*alto);
  });
  if(!n){
    une(r1, 0, nc - 1); pon(r1, 0, h.vacio || 'No hay registros en este periodo.', texto(10, C.tinta3), {horizontal:'left', indent:1}); ws.getRow(r1).height = 26;
  }

  /* ---- totales ---- */
  let ult = Math.max(rn, r1);
  if(n && h.cols.some(c=>c.tot)){
    ult++; const ft = ws.getRow(ult); ft.height = 24;
    const primero = h.cols.findIndex(c=>c.tot), etiqueta = h.totTxt || 'Total';
    h.cols.forEach((c, j)=>{
      const x = ft.getCell(j+1); x.fill = relleno(C.panel); x.font = texto(10, C.tinta, true); x.border = {top:{style:'medium', color:{argb:C.marca}}};
      x.alignment = NUMERICO[c.f] ? {vertical:'middle', horizontal:'right'} : {vertical:'middle', horizontal:'left', indent:1};
      if(!c.tot) return;
      const v = c.tot === 'suma' ? Math.round(datos.reduce((s, f)=>s + (typeof f[j].v === 'number' ? f[j].v : 0), 0)*1e6)/1e6 : c.tot.v;
      x.value = {formula: c.tot === 'suma' ? 'SUBTOTAL(109,' + rango(j) + ')' : formula(c.tot.fx), result: v};
      x.numFmt = FMT[c.f] || FMT.entero;
    });
    if(primero > 0){ une(ult, 0, primero - 1); ft.getCell(1).value = etiqueta; }
  }
  ult += 2;
  une(ult, 0, nc - 1);
  pon(ult, 0, 'Hecho con Nuvoor Imprenta', texto(8, C.tinta3), {horizontal:'left', indent:1});

  /* ---- filtros e impresión ---- */
  if(n) ws.autoFilter = {from:{row:F_ENC, column:1}, to:{row:rn, column:nc}};
  const total = anchos.reduce((s, x)=>s + x, 0), am = t => limpia(t).replace(/\n/g, ' ').replace(/&/g, '&&').slice(0, 70);
  ws.pageSetup = {paperSize: total > 260 ? 5 : 1, orientation: total > 88 ? 'landscape' : 'portrait', fitToPage:true, fitToWidth:1, fitToHeight:0, horizontalCentered:true,
    printTitlesRow: F_ENC + ':' + F_ENC, margins:{left:0.4, right:0.4, top:0.45, bottom:0.6, header:0.25, footer:0.3}};
  ws.headerFooter = {oddFooter: '&L&"Arial,Regular"&8 ' + am(ctx.negocio) + ' · ' + am(h.titulo) + '&C&"Arial,Regular"&8 Página &P de &N&R&"Arial,Regular"&8 Nuvoor Imprenta'};
}

/* Excel pone un triángulo verde en cada teléfono, C.P. o régimen guardado como texto. Son texto a propósito. */
async function sinTriangulos(buf){
  if(typeof JSZip === 'undefined') return buf;
  try{
    const z = await JSZip.loadAsync(buf);
    for(const p of Object.keys(z.files).filter(p=>/^xl\/worksheets\/sheet\d+\.xml$/.test(p))){
      const x = await z.file(p).async('string'), pon = '<ignoredErrors><ignoredError sqref="A1:AZ20000" numberStoredAsText="1"/></ignoredErrors>';
      const i = x.search(/<drawing |<legacyDrawing |<tableParts |<extLst|<\/worksheet>/);
      z.file(p, x.slice(0, i) + pon + x.slice(i));
    }
    return await z.generateAsync({type:'uint8array', compression:'DEFLATE'});
  }catch(e){ return buf; }
}
async function arma(def){
  const X = await carga(), wb = new X.Workbook(), l = await logo();
  wb.creator = 'Nuvoor Imprenta'; wb.lastModifiedBy = 'Nuvoor Imprenta'; wb.created = wb.modified = new Date(); wb.title = def.hojas[0].titulo;
  const ctx = {negocio: String((P.empresa && P.empresa.nombre) || '').trim() || 'Mi negocio', cuando: ahoraTxt(), logo: l, primera: true};
  if(l) ctx.idLogo = wb.addImage({base64: l.png, extension:'png'});
  def.hojas.forEach((h, i)=>{ ctx.primera = i === 0; pintaHoja(wb, h, ctx); });
  return sinTriangulos(await wb.xlsx.writeBuffer());
}
const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/* ============ LOS REPORTES (los datos, tal cual se calculaban) ============ */
const suma = (l, f) => l.reduce((s, x)=>s + num(f(x)), 0);
const cuenta = (l, f) => l.filter(f).length;
const T = (t, o)=>Object.assign({t, f:'texto'}, o), E = (t, tono, o)=>Object.assign({t, f:'estado', tono}, o);
const $$ = (t, o)=>Object.assign({t, f:'dinero'}, o), N = (t, o)=>Object.assign({t, f:'entero'}, o), F = (t, o)=>Object.assign({t, f:'fecha'}, o);
const tonoReq = v => /cancelad|rechazad|borrador/i.test(v) ? 'gris' : /pagada|completa/i.test(v) && !/incompleta/i.test(v) ? 'verde' : 'ambar';
const tonoOp = v => v === 'Entregada' || v === 'Lista para entregar' ? 'verde' : v === 'Detenida' ? 'rojo' : v === 'Pendiente' ? 'ambar' : '';
const tonoFac = v => /^factur/i.test(v) ? 'verde' : /^(por facturar|pendiente)/i.test(v) ? 'ambar' : 'gris';
const siNo = v => /^no$/i.test(v) ? 'gris' : '';

const REPORTES = {
  compras(hoy){
    const rs = compras().slice().sort((a,b)=>a.fecha<b.fecha?-1:1), vivas = rs.filter(r=>!anulada(r));
    const porPv = {};
    vivas.forEach(r=>{ const k = (provDe(r.provId)||{}).nombre || "Sin proveedor";
      porPv[k] = porPv[k] || {n:0,t:0}; porPv[k].n++; porPv[k].t += totalReq(r); });
    const det = [];
    rs.forEach(r=>{ const pv = provDe(r.provId)||{};
      (r.partidas||[]).forEach(x=> det.push([r.folio, r.fecha, pv.nombre||"", x.desc, num(x.cant), num(x.recibido||0),
        faltaDe(x), num(x.costo), num(x.cant)*num(x.costo), x.artId ? "sí" : "no"])); });
    const total = suma(vivas, totalReq), sinCan = '{Estado},"<>Cancelada",{Estado},"<>Rechazada"';
    return {archivo:"compras-"+hoy, hojas:[
      {nombre:"Compras", titulo:"Reporte de compras", periodo:"Todas las requisiciones", vacio:"Todavía no hay requisiciones.",
       kpis:[{t:"Comprado", v:total, f:'dinero', fx:'SUMIFS({Total},'+sinCan+')'},
             {t:"Requisiciones", v:rs.length, f:'entero', fx:'COUNTA({Folio})'},
             {t:"Llegaron incompletas", v:cuenta(rs, r=>r.estado==="parcial"), f:'entero', fx:'COUNTIF({Estado},"Llegó incompleta")'},
             {t:"Sin factura en PDF", v:cuenta(vivas, r=>!(r.factura&&r.factura.pdf)), f:'entero', fx:'COUNTIFS({PDF},"no",'+sinCan+')'}],
       cols:[T("Folio"),F("Fecha"),T("Proveedor"),T("RFC"),T("La pidió"),N("Renglones"),
             $$("Total",{tot:{v:total, fx:'SUMIFS({Total},'+sinCan+')'}}),E("Estado",tonoReq),T("Autorizó"),F("Recibida"),
             T("Faltantes",{tono:(v,f)=>/incompleta/.test(f[7])?'rojoTxt':'',max:36}),T("Factura"),$$("Total facturado"),T("PDF",{tono:siNo}),T("XML",{tono:siNo}),F("Pagada")],
       totTxt:"Total sin canceladas ni rechazadas",
       filas: rs.map(r=>{ const pv = provDe(r.provId)||{};
        return [r.folio, r.fecha, pv.nombre||"", pv.rfc||"", r.solicita||"", (r.partidas||[]).length,
          totalReq(r), (ESTADO_REQ[r.estado]||{}).txt||r.estado,
          (r.autoriza&&r.autoriza.quien)||"", r.recibida||"",
          faltantesDe(r).map(x=>faltaDe(x)+" × "+x.desc).join("; "),
          (r.factura&&r.factura.folio)||"", num(r.factura&&r.factura.total),
          (r.factura&&r.factura.pdf)?"sí":"no", (r.factura&&r.factura.xml)?"sí":"no", r.pagada||""]; })},
      {nombre:"Renglones", titulo:"Compras, renglón por renglón", periodo:"Todas las requisiciones",
       cols:[T("Folio"),F("Fecha"),T("Proveedor"),T("Concepto"),N("Pedido"),N("Recibido"),N("Falta"),$$("Costo c/u"),$$("Importe",{tot:'suma'}),T("Entró al inventario",{tono:siNo,max:14})],
       totTxt:"Total, con canceladas y rechazadas", filas:det},
      {nombre:"Por proveedor", titulo:"Compras por proveedor", periodo:"Sin canceladas ni rechazadas",
       cols:[T("Proveedor",{min:28}),N("Requisiciones",{tot:'suma'}),$$("Total",{tot:'suma'})],
       filas:Object.keys(porPv).sort().map(k=>[k, porPv[k].n, porPv[k].t])},
      {nombre:"Proveedores", titulo:"Directorio de proveedores", vacio:"Todavía no hay proveedores.",
       cols:[T("Proveedor"),T("Contacto"),T("WhatsApp"),T("Correo"),T("RFC"),N("Días de crédito"),T("Qué le compras")],
       filas:proveedores().map(pv=>[pv.nombre, pv.contacto||"", pv.tel||"", pv.correo||"", pv.rfc||"", num(pv.credito), pv.notas||""])}
    ]};
  },

  nomina(hoy){
    const R = rangoNomina(nmPer, nmRef), rs = renglonesDelPeriodo(R), n = nominaCerradaDe(R);
    const det = [];
    rs.forEach(r=>{
      r.percep.filter(x=>num(x.monto)).forEach(x=> det.push([r.nombre,"Percepción", x.concepto||"", num(x.monto)]));
      r.deduc.filter(x=>num(x.monto)).forEach(x=> det.push([r.nombre,"Deducción",  x.concepto||"", num(x.monto)]));
    });
    const periodo = etiquetaNomina(nmPer, R), est = n ? n.folio + (n.pagada ? " · pagada " + n.pagada : " · sin pagar") : "Sin cerrar";
    return {archivo:"nomina-"+hoy, hojas:[
      {nombre:"Nómina", titulo:"Nómina", periodo, notas:[est],
       kpis:[{t:"Neto a pagar", v:suma(rs, r=>r.neto), f:'dinero', fx:'SUM({Neto})'}, {t:"Bruto", v:suma(rs, r=>r.bruto), f:'dinero', fx:'SUM({Bruto})'},
             {t:"Deducciones", v:suma(rs, r=>r.menos), f:'dinero', fx:'SUM({Deducciones})'}, {t:"Personas", v:rs.length, f:'entero', fx:'COUNTA({Persona})'}],
       cols:[T("Persona"),T("Puesto"),T("Cómo se paga"),N("Días checados"),T("Horas",{f:'decimal'}),$$("Sueldo del periodo"),$$("Horas extra"),$$("Percepciones extra"),
             $$("Bruto",{tot:'suma'}),$$("Deducciones",{tot:'suma'}),$$("Neto",{tot:'suma'})],
       filas:rs.map(r=>[r.nombre, r.puesto, MODOS_PAGO[r.modo]||"", r.trabajo.dias,
                 Math.round(r.trabajo.horas*100)/100, r.base, r.extra, r.extras, r.bruto, r.menos, r.neto])},
      {nombre:"Renglones", titulo:"Percepciones y deducciones", periodo, notas:[est],
       cols:[T("Persona",{min:24}),T("Tipo"),T("Concepto",{min:26}),$$("Monto")], filas:det},
      {nombre:"Cerradas", titulo:"Nóminas cerradas", periodo:"Todas", vacio:"Todavía no hay nóminas cerradas.",
       cols:[T("Folio"),T("Periodo"),F("Del"),F("Al"),N("Personas"),$$("Neto",{tot:'suma'}),F("Cerrada"),F("Pagada"),T("La cerró")],
       filas:nominas.slice().sort((a,b)=>a.ini<b.ini?-1:1).map(x=>[x.folio, x.etiqueta, x.ini, x.fin,
        x.renglones.length, x.renglones.reduce((s,r)=>s+r.neto,0), x.cerrada, x.pagada||"", x.cerroQuien||""])}
    ]};
  },

  asistencia(hoy){
    const R = rango(asPer, asRef), dias = diasDelRango(R), periodo = etiquetaRango(asPer, R);
    const evs = asistencias.filter(a=>a.fecha>=R.ini && a.fecha<=R.fin)
      .slice().sort((a,b)=> (a.fecha+a.hora) < (b.fecha+b.hora) ? -1 : 1);
    const gente = personasChecador(), res = [], turnos = [];
    gente.forEach(u=>{
      const porDia = dias.map(d=>horasDec(minutosDia(u.id, d)));
      const tot = porDia.reduce((s,x)=>s+x, 0);
      if(tot > 0) res.push([u.nombre||""].concat(porDia.map(h=>h||"")).concat([Math.round(tot*100)/100, porDia.filter(h=>h>0).length]));
    });
    gente.forEach(u=> dias.forEach(d=> turnosDe(u.id, d).forEach(t=>
      turnos.push([d, u.nombre||"", t.entrada.hora, t.salida ? t.salida.hora : "sin salida",
                   t.salida ? horasDec(minutosTurno(t)) : ""]))));
    const DS = ["dom","lun","mar","mié","jue","vie","sáb"], dia = d=>{ const x = dmy(d); return DS[x.getDay()]+" "+x.getDate()+" "+MES3[x.getMonth()]; };
    return {archivo:"asistencia-"+hoy, hojas:[
      {nombre:"Checadas", titulo:"Asistencia", periodo, vacio:"No hay checadas en este periodo.",
       kpis:[{t:"Horas trabajadas", v:suma(turnos, t=>t[4]), f:'decimal'}, {t:"Personas", v:new Set(evs.map(a=>a.nombre||"")).size, f:'entero'},
             {t:"Turnos sin salida", v:cuenta(turnos, t=>t[3]==="sin salida"), f:'entero'}],
       cols:[F("Fecha",{min:14}),T("Hora",{f:'hora',min:11}),T("Persona",{min:34}),T("Movimiento",{min:19}),T("Con foto",{min:15,tono:siNo}),T("Registrado desde",{min:26})],
       filas:evs.map(a=>[a.fecha, a.hora, a.nombre||"", a.tipo==="entrada"?"Entrada":"Salida",
                  (a.foto && (a.foto.url||a.foto.data)) ? "sí" : (a.foto && a.foto.vieja ? "se borró" : "no"),
                  (a.desde && a.desde.nombre) || ""])},
      {nombre:"Horas por día", titulo:"Horas trabajadas", periodo, notas:["En horas con decimales: 8.50 son 8 horas y media"],
       cols:[T("Persona",{min:24})].concat(dias.map(d=>T(dia(d),{f:'decimal'}))).concat([T("Total horas",{f:'decimal',tot:'suma'}),N("Días")]), filas:res},
      {nombre:"Turnos", titulo:"Turnos", periodo,
       cols:[F("Fecha",{min:14}),T("Persona",{min:26}),T("Entrada",{f:'hora',min:13}),T("Salida",{f:'hora',min:15,tono:v=>v==="sin salida"?'rojoTxt':''}),T("Horas",{f:'decimal',tot:'suma'})], filas:turnos}
    ]};
  },

  ventas(){
    const R = rango(venPer, venRef), periodo = etiquetaRango(venPer, R);
    const vs = ventas.filter(v=>v.fecha>=R.ini && v.fecha<=R.fin).sort((a,b)=>a.fecha<b.fecha?-1:1);
    const dias = {}; vs.forEach(v=>{ dias[v.fecha] = dias[v.fecha] || {t:0,u:0,n:0,p:0};
      dias[v.fecha].t += num(v.total); dias[v.fecha].u += num(v.utilidad); dias[v.fecha].n++; dias[v.fecha].p += num(v.piezas); });
    const pagos = {}; vs.forEach(v=>{ pagos[v.pago||"Otro"] = (pagos[v.pago||"Otro"]||0) + num(v.total); });
    const porCobrar = v=>Math.max(0,num(v.total)-num(v.recibido)), dev = v=>suma(v.devoluciones||[], d=>d.monto);
    /* lo que se regresó en estas fechas, aunque la venta sea de antes */
    const devs = []; ventas.forEach(v=> (v.devoluciones||[]).forEach(d=>{ if(d.fecha>=R.ini && d.fecha<=R.fin) devs.push([d.fecha, d.hora||"", v.folio, v.cliente||"", v.fecha, d.de||"", d.forma||"", num(d.monto), d.autorizo||""]); }));
    return {archivo:"Ventas_"+R.ini+"_a_"+R.fin, hojas:[
      {nombre:"Ventas", titulo:"Reporte de ventas", periodo, vacio:"No hay ventas en este periodo.",
       kpis:[{t:"Ventas", v:suma(vs, v=>v.total), f:'dinero', fx:'SUM({Total})'}, {t:"Utilidad", v:suma(vs, v=>v.utilidad), f:'dinero', fx:'SUM({Utilidad})'},
             {t:"Por cobrar", v:suma(vs, porCobrar), f:'dinero', fx:'SUM({Por cobrar})'}, {t:"Órdenes", v:vs.length, f:'entero', fx:'COUNTA({Folio})'}],
       cols:[T("Folio"),F("Fecha"),T("Cliente"),T("Artículo"),N("Piezas",{tot:'suma'}),$$("Total",{tot:'suma'}),$$("Costo",{tot:'suma'}),$$("Utilidad",{tot:'suma'}),
             T("Margen",{f:'porciento'}),T("Forma de pago"),E("Estado",v=>/^pagad/i.test(v)?'verde':v?'ambar':''),$$("Recibido",{tot:'suma'}),$$("Se regresó",{tot:'suma'}),$$("Por cobrar",{tot:'suma'}),E("Factura",tonoFac)],
       filas:vs.map(v=>[v.folio, v.fecha, v.cliente||"", v.articulo||"", num(v.piezas), num(v.total), num(v.costo),
        num(v.utilidad), num(v.total)? +(num(v.utilidad)/num(v.total)*100).toFixed(1)/100:0,
        v.pago||"", v.cancelada ? "Cancelada" : cap(v.estado), num(v.recibido), dev(v), porCobrar(v),
        v.factura&&v.factura.requiere ? (v.factura.estado==="facturada"?"Facturada":"Por facturar") : "No"])},
      {nombre:"Por día", titulo:"Ventas por día", periodo,
       cols:[F("Fecha",{min:18}),N("Órdenes",{tot:'suma',min:14}),N("Piezas",{tot:'suma',min:14}),$$("Ventas",{tot:'suma',min:18}),$$("Utilidad",{tot:'suma',min:18})],
       filas:Object.keys(dias).sort().map(k=>[k, dias[k].n, dias[k].p, dias[k].t, dias[k].u])},
      {nombre:"Formas de pago", titulo:"Ventas por forma de pago", periodo,
       cols:[T("Forma de pago",{min:34}),$$("Importe",{tot:'suma',min:20})], filas:Object.keys(pagos).map(k=>[k, pagos[k]])},
      {nombre:"Devoluciones", titulo:"Dinero regresado a clientes", periodo, vacio:"No se regresó dinero en este periodo.", notas:["Lo regresado ya está descontado de la venta, lo recibido y la utilidad de cada pedido"],
       cols:[F("Fecha"),T("Hora",{f:'hora'}),T("Pedido",{min:22}),T("Cliente",{min:26}),F("Fecha de la venta"),T("Cómo pagó"),T("Cómo se regresó"),$$("Monto",{tot:'suma'}),T("Autorizó",{min:22})], filas:devs.sort()}
    ]};
  },

  caja(hoy){
    const cs = cortes.filter(c=>c.cierre).sort((a,b)=>a.fecha<b.fecha?-1:1), movs = [];
    const filas = cs.map(c=>{
        const sale = m=>m.tipo==="salida" || m.tipo==="retiro", ent = suma((c.movs||[]).filter(m=>!sale(m)), m=>m.monto), sal = suma((c.movs||[]).filter(sale), m=>m.monto);
        const esp = num(c.fondo)+ent-sal;
        return [c.fecha, c.hora||"", c.cierre.hora||"", num(c.fondo), ent, sal, esp, num(c.cierre.contado),
                num(c.cierre.contado)-esp, c.cierre.nota||""];
      });
    cs.concat(Object.keys(cajas).map(k=>cajas[k]).filter(c=>c && !c.cierre)).forEach(c=>{
      (c.movs||[]).forEach(m=> movs.push([c.fecha, m.hora, m.dev?"Devolución":m.tipo==="salida"?"Salida":m.tipo==="retiro"?"Retiro":m.tipo==="venta"?"Venta":"Entrada",
        m.concepto, m.folio||"", (m.tipo==="salida"||m.tipo==="retiro"?-1:1)*num(m.monto)]));
    });
    return {archivo:"Caja_"+hoy, hojas:[
      {nombre:"Cortes", titulo:"Cortes de caja", periodo:"Todos los cortes", vacio:"Todavía no hay cortes de caja.",
       kpis:[{t:"Entradas", v:suma(filas, f=>f[4]), f:'dinero', fx:'SUM({Entradas})'}, {t:"Salidas", v:suma(filas, f=>f[5]), f:'dinero', fx:'SUM({Salidas})'},
             {t:"Diferencia", v:suma(filas, f=>f[8]), f:'dinero', fx:'SUM({Diferencia})'}, {t:"Cortes", v:filas.length, f:'entero', fx:'COUNT({Fecha})'}],
       cols:[F("Fecha"),T("Apertura",{f:'hora'}),T("Cierre",{f:'hora'}),$$("Fondo"),$$("Entradas",{tot:'suma'}),$$("Salidas",{tot:'suma'}),$$("Debe haber"),$$("Contado"),
             $$("Diferencia",{tot:'suma',tono:v=>Math.abs(num(v))>=0.005?'rojoTxt':''}),T("Nota",{min:28})], filas},
      {nombre:"Movimientos", titulo:"Movimientos de caja", periodo:"Todos los días, con la caja abierta",
       cols:[F("Fecha"),T("Hora",{f:'hora'}),T("Tipo"),T("Concepto",{min:30}),T("Folio"),$$("Monto",{tot:'suma'})], filas:movs.sort()}
    ]};
  },

  produccion(hoy){
    const ops = ordenesConfirmadas(), tallas = [], hist = [], notas = [];
    const filas = ops.map(o=>{
        const piezas = (o.tallas&&o.tallas.length)? sumaTallas(o) : Math.round(num(o.cantidad,1));
        const AP = appsDelPedido(o), apps = AP.map(a=>{ const t = cat.tecnicas.find(t=>t.id===a.tecnicaId);
          if(a.sv) return a.ubic + (num(a.ancho) > 0 ? ": "+red2(num(a.ancho))+"x"+red2(num(a.alto))+"cm" : "");
          return (a.ubic||"")+": "+(t?t.nombre:"")+(t&&t.modo==="area"? " "+num(a.ancho)+"x"+num(a.alto)+"cm":""); }).join(" | ");
        const listos = CHECKS.filter((c,i)=> o.checklist && o.checklist[i]).length;
        const f = faltaPara(o);
        const ad = adm(o);
        return [o.op.folio, o.folio, o.cliente||"", o.ref||"", o.op.fecha, o.entrega||"", o.entrega? (o.entregaHora||"18:00") : "",
                f.sin? "" : f.texto,
                f.sin? "" : (f.vencida? -1 : 1) * Math.floor(Math.abs(f.ms)/86400000),
                f.sin? "" : Math.floor((Math.abs(f.ms)%86400000)/3600000),
                o.op.estatus||"Pendiente",
                (PRIORIDADES.find(p=>p[0]===(ad.prioridad||"normal"))||["","Normal"])[1],
                ad.alerta||"", ad.revisada? (ad.revisada.fecha+" "+ad.revisada.hora+" · "+ad.revisada.por) : "",
                piezas, apps,
                AP.filter(a=>a.art).length+" de "+AP.length,
                Math.round(listos/CHECKS.length*100)/100, o.resp||"", o.notas||""];
      });
    ops.forEach(o=> (o.tallas||[]).filter(t=>num(t.cant)>0).forEach(t=>
      tallas.push([o.op.folio, o.cliente||"", t.talla||"", t.color||"", Math.round(num(t.cant))])));
    ops.forEach(o=> (o.op.historial||[]).forEach(h=> hist.push([o.op.folio, h.fecha, h.hora, h.estatus])));
    ops.forEach(o=> (o.op.bitacora||[]).forEach(n=> notas.push([o.op.folio, o.cliente||"", n.fecha, n.hora,
      n.autor||"", (ROLES[n.rol]||ROLES.admin).nombre, n.texto])));
    const vencida = f=>/^Vencida/.test(f[7]) && f[10] !== "Entregada";
    return {archivo:"Produccion_"+hoy, hojas:[
      {nombre:"Órdenes", titulo:"Órdenes de producción", periodo:"Todas las órdenes confirmadas", vacio:"No hay órdenes confirmadas.",
       kpis:[{t:"Órdenes", v:filas.length, f:'entero', fx:'COUNTA({Orden})'}, {t:"Vencidas sin entregar", v:cuenta(filas, vencida), f:'entero', fx:'COUNTIFS({Falta},"Vencida*",{Estatus},"<>Entregada")'},
             {t:"Urgentes", v:cuenta(filas, f=>f[11]==="Urgente"), f:'entero', fx:'COUNTIF({Prioridad},"Urgente")'}, {t:"Piezas", v:suma(filas, f=>f[14]), f:'entero', fx:'SUM({Piezas})'}],
       cols:[T("Orden",{max:19}),T("Cotización",{max:20}),T("Cliente",{max:22}),T("Trabajo",{max:24}),F("Confirmada"),F("Entrega"),T("Hora",{f:'hora'}),
             T("Falta",{max:30,tono:(v,f)=>vencida(f)?'rojoTxt':/^Vencida/.test(v)?'gris':''}),N("Días"),N("Horas"),E("Estatus",tonoOp,{max:26}),
             T("Prioridad",{tono:v=>v==="Urgente"?'rojoTxt':v==="Normal"?'gris':''}),T("Pendiente marcado",{max:20,tono:'rojoTxt'}),T("Revisada",{max:20}),N("Piezas",{tot:'suma'}),
             T("Aplicaciones",{max:30}),T("Archivos"),T("Avance",{f:'avance'}),T("Responsable",{max:16}),T("Notas",{max:32})], filas},
      {nombre:"Tallas", titulo:"Tallas y colores", periodo:"Todas las órdenes confirmadas",
       cols:[T("Orden"),T("Cliente",{min:24}),T("Talla"),T("Color"),N("Cantidad",{tot:'suma'})], filas:tallas},
      {nombre:"Movimientos", titulo:"Cambios de estatus", periodo:"Todas las órdenes confirmadas",
       cols:[T("Orden",{min:20}),F("Fecha",{min:16}),T("Hora",{f:'hora',min:12}),E("Estatus",v=>v==="Pendiente"?'':tonoOp(v),{min:24})], filas:hist},
      {nombre:"Bitácora", titulo:"Bitácora de producción", periodo:"Todas las órdenes confirmadas",
       cols:[T("Orden"),T("Cliente",{max:24}),F("Fecha"),T("Hora",{f:'hora'}),T("Quién"),T("Rol"),T("Nota",{min:40,max:60})], filas:notas}
    ]};
  },

  clientes(hoy){
    const docs = [], filas = clientes.map(c=>{
        const suyas = ventas.filter(v=>v.clienteId===c.id);
        return [c.nombre||"", c.razon||"", c.rfc||"", c.regimen||"", c.uso||"", c.calle||"", c.colonia||"",
                c.ciudad||"", c.estado||"", c.cp||"", c.tel||"", c.mail||"",
                (c.docs||[]).length, suyas.reduce((s,v)=>s+num(v.total),0), c.notas||""];
      });
    clientes.forEach(c=> (c.docs||[]).forEach(d=> docs.push([c.nombre||"", d.tipo||"", d.nombre||"", d.fecha||"", d.kb||0])));
    return {archivo:"Clientes_"+hoy, hojas:[
      {nombre:"Clientes", titulo:"Directorio de clientes", periodo:"Todos los clientes", vacio:"Todavía no hay clientes.",
       kpis:[{t:"Clientes", v:filas.length, f:'entero', fx:'COUNTA({Nombre})'}, {t:"Compras", v:suma(filas, f=>f[13]), f:'dinero', fx:'SUM({Compras})'},
             {t:"Sin RFC", v:cuenta(filas, f=>!f[2]), f:'entero', fx:'COUNTBLANK({RFC})'}, {t:"Con documentos", v:cuenta(filas, f=>f[12]>0), f:'entero', fx:'COUNTIF({Documentos},">0")'}],
       cols:[T("Nombre",{max:26}),T("Razón social",{max:26}),T("RFC"),T("Régimen"),T("Uso CFDI"),T("Calle",{max:24}),T("Colonia",{max:18}),T("Ciudad",{max:16}),T("Estado",{max:16}),T("C.P."),
             T("Teléfono"),T("Correo",{max:30}),N("Documentos"),$$("Compras",{tot:'suma'}),T("Notas",{max:30})], filas},
      {nombre:"Expedientes", titulo:"Documentos de clientes", periodo:"Todos los clientes", vacio:"Todavía no hay documentos.",
       cols:[T("Cliente",{min:24}),T("Tipo de documento",{min:24}),T("Archivo",{min:26}),F("Fecha"),N("KB")], filas:docs}
    ]};
  },

  inventario(hoy){
    const as = cat.articulos, filas = as.map(a=>[a.nombre, a.cat||"", a.tallas? "Sí":"No", num(a.existencia), num(a.minimo_inv),
        (num(a.minimo_inv)>0 && num(a.existencia)<=num(a.minimo_inv))? "Resurtir":"", num(a.costo),
        num(a.existencia)*num(a.costo), num(a.precio)]);
    return {archivo:"Inventario_"+hoy, hojas:[
      {nombre:"Existencias", titulo:"Inventario", periodo:"Todos los artículos", vacio:"Todavía no hay artículos.",
       kpis:[{t:"Valor en existencia", v:suma(filas, f=>f[7]), f:'dinero', fx:'SUM({Valor en existencia})'}, {t:"Piezas", v:suma(filas, f=>f[3]), f:'entero', fx:'SUM({Existencia})'},
             {t:"Por resurtir", v:cuenta(filas, f=>f[5]), f:'entero', fx:'COUNTIF({¿Resurtir?},"Resurtir")'}, {t:"Artículos", v:filas.length, f:'entero', fx:'COUNTA({Artículo})'}],
       cols:[T("Artículo",{min:30,max:40}),T("Categoría",{min:14}),T("¿Lleva tallas?",{tono:siNo}),N("Existencia",{tot:'suma'}),N("Mínimo"),E("¿Resurtir?",v=>v?'rojo':''),$$("Costo unitario"),
             $$("Valor en existencia",{tot:'suma'}),$$("Precio público")], filas},
      {nombre:"Movimientos", titulo:"Movimientos de inventario", periodo:"Los más recientes, hasta 400", vacio:"Todavía no hay movimientos.",
       cols:[F("Fecha"),T("Artículo"),T("Movimiento"),N("Cantidad"),N("Quedó en"),T("Requisición"),T("¿Con documento?",{tono:siNo}),T("Concepto"),T("Quién")],
       filas:(cat.invMovs||[]).map(m=>[m.fecha, m.articulo, m.tipo, m.delta, m.queda,
        (m.req&&m.req.folio)||"", (m.req&&m.req.archivo)? "Sí":"No", m.nota||"", m.quien||""])}
    ]};
  },

  /* Archivo sale con el año y el cliente que se están viendo en pantalla (antes salía siempre todo). */
  archivo(hoy){
    const anio = ($("#arcAnio") && $("#arcAnio").value) || "", busca = (($("#arcBuscar") && $("#arcBuscar").value) || "").trim();
    const filtro = (($("#arcBuscar") && $("#arcBuscar").value) || "").toLowerCase();
    const ops = ordenesArchivables().filter(g=>(!anio || mesDeOrden(g).slice(0,4) === anio) &&
      (!filtro || (g.cliente || "Público general").trim().toLowerCase().indexOf(filtro) >= 0));
    const filas = ops.sort((a,b)=> (a.cliente||"")+mesDeOrden(a) < (b.cliente||"")+mesDeOrden(b) ? -1 : 1).map(g=>{
        const d = g.op.docs||[];
        const v = ventas.find(v=>v.folio===g.folio);
        const pide = v && v.factura && v.factura.requiere;
        const nvL = window.nvLigasDe ? window.nvLigasDe(g.folio) : null;
        return [g.cliente||"Público general", mesDeOrden(g), g.op.folio, g.folio, (nvL && nvL.nota) || "",
          nvL ? nvL.ocs.filter(o=>!o.anulada).map(o=>o.folio||o.req).join(", ") : "", g.ref||g.desc||"",
          g.op.fecha, g.entrega||"", g.op.estatus||"Pendiente",
          d.filter(x=>x.clase==="oc").map(x=>x.nombre).join(", ") || "Falta",
          d.filter(x=>x.clase==="factura").map(x=>x.nombre).join(", ") || (pide? "Pendiente" : "No aplica"),
          d.filter(x=>x.clase==="otro").length,
          (g.apps||[]).filter(a=>a.art).length];
      });
    return {archivo:"Archivo_"+(anio ? anio+"_" : "")+hoy, hojas:[
      {nombre:"Archivo", titulo:"Archivo de pedidos", periodo:anio ? "Año "+anio : "Todos los años", notas:[busca ? "Clientes que contienen «"+busca+"»" : "Todos los clientes"],
       vacio:"No hay pedidos con estos filtros.",
       kpis:[{t:"Órdenes", v:filas.length, f:'entero', fx:'COUNTA({Orden})'}, {t:"Clientes", v:new Set(filas.map(f=>f[0].trim())).size, f:'entero'},
             {t:"Sin orden de compra", v:cuenta(filas, f=>f[10]==="Falta"), f:'entero', fx:'COUNTIF({OC del cliente},"Falta")'},
             {t:"Facturas pendientes", v:cuenta(filas, f=>f[11]==="Pendiente"), f:'entero', fx:'COUNTIF({Factura},"Pendiente")'}],
       cols:[T("Cliente",{min:22,max:28}),T("Mes",{f:'mes'}),T("Orden"),T("Cotización"),T("Nota de venta"),T("Compras al proveedor",{max:22}),T("Trabajo",{min:20,max:36}),F("Confirmada"),F("Entrega"),
             E("Estatus",tonoOp),T("OC del cliente",{f:'estado',tono:v=>v==="Falta"?'rojo':'',max:24}),T("Factura",{f:'estado',tono:v=>v==="Pendiente"?'ambar':v==="No aplica"?'gris':'',max:24}),
             N("Otros"),N("Diseños")], filas}
    ]};
  },

  cotizaciones(hoy){
    const filas = guardadas.slice().sort((a,b)=>a.fecha<b.fecha?1:-1).map(g=>[
        g.folio, g.fecha, g.cliente||"", g.ref||"", g.desc||"",
        (g.tallas&&g.tallas.length)? sumaTallas(g) : Math.round(num(g.cantidad,1)),
        num(g._total), g.estado==="cancelada"?"Pedido cancelado":g.estado==="confirmada"?"Pedido confirmado":"Borrador",
        g.op? g.op.folio : "", g.op? (g.op.estatus||"Pendiente") : "", g.entrega||""]);
    const conf = filas.filter(f=>f[7]==="Pedido confirmado");
    return {archivo:"Cotizaciones_"+hoy, hojas:[
      {nombre:"Cotizaciones", titulo:"Cotizaciones", periodo:"Todas las cotizaciones", vacio:"Todavía no hay cotizaciones.",
       kpis:[{t:"Cotizado", v:suma(filas, f=>f[6]), f:'dinero', fx:'SUM({Total})'}, {t:"Confirmado", v:suma(conf, f=>f[6]), f:'dinero', fx:'SUMIF({Estado},"Pedido confirmado",{Total})'},
             {t:"Cotizaciones", v:filas.length, f:'entero', fx:'COUNTA({Folio})'}, {t:"Pedidos confirmados", v:conf.length, f:'entero', fx:'COUNTIF({Estado},"Pedido confirmado")'}],
       cols:[T("Folio"),F("Fecha"),T("Cliente",{max:28}),T("Trabajo",{max:30}),T("Artículo",{max:32}),N("Piezas"),$$("Total",{tot:'suma'}),E("Estado",v=>/confirmado/.test(v)?'verde':'gris'),T("Orden"),
             E("Estatus de producción",tonoOp),F("Entrega")], filas}
    ]};
  }
};

/* La relación del mes, para la carpeta que se le manda al contador (Archivo → Compras por mes). */
function relacion(mes, lista){
  const total = suma(lista, totalReq);
  return {archivo:"relacion-"+mes, hojas:[
    {nombre:"Relación", titulo:"Relación de compras", periodo:nombreMes(mes),
     kpis:[{t:"Comprado", v:total, f:'dinero', fx:'SUM({Total requisición})'}, {t:"Requisiciones", v:lista.length, f:'entero', fx:'COUNTA({Folio})'},
           {t:"Sin factura en PDF", v:cuenta(lista, r=>!(r.factura&&r.factura.pdf)), f:'entero', fx:'COUNTIF({PDF},"no")'}],
     cols:[T("Folio"),F("Fecha"),T("Proveedor",{min:24}),T("RFC",{min:16}),$$("Total requisición",{tot:'suma'}),T("Factura"),$$("Total facturado",{tot:'suma'}),T("PDF",{tono:siNo}),T("XML",{tono:siNo}),E("Estado",tonoReq)],
     filas:lista.map(r=>{ const pv = provDe(r.provId)||{};
        return [r.folio, r.fecha, pv.nombre||"", pv.rfc||"", totalReq(r), (r.factura&&r.factura.folio)||"", num(r.factura&&r.factura.total),
          (r.factura&&r.factura.pdf)?"sí":"no", (r.factura&&r.factura.xml)?"sí":"no", (ESTADO_REQ[r.estado]||{}).txt||r.estado]; })}
  ]};
}

/* ============ BAJAR ============ */
let armando = false;
async function baja(tipo, boton){
  if(window.__exigeVigenciaNuvoor && !window.__exigeVigenciaNuvoor()) return;
  if(!REPORTES[tipo] || armando) return;
  armando = true;
  const txt = boton ? boton.innerHTML : '';
  if(boton){ boton.disabled = true; boton.setAttribute('aria-busy', 'true'); boton.textContent = 'Armando…'; }
  try{
    const def = REPORTES[tipo](hoyISO()), datos = await arma(def);
    await descargaBlob(new Blob([datos], {type:MIME}), def.archivo + '.xlsx');
  }catch(e){
    console.error(e);
    toast(e && e.sinHerramienta ? 'No se pudo cargar la herramienta de Excel. Revisa tu internet y vuelve a intentarlo.' : 'No se pudo armar el reporte');
  }finally{
    armando = false;
    if(boton){ boton.disabled = false; boton.removeAttribute('aria-busy'); boton.innerHTML = txt; }
  }
}
window.NuvoorReportes = {baja, relacion: (mes, lista)=>arma(relacion(mes, lista))};
})();
