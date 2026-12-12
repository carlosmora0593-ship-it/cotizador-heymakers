/* Nuvoor · Modo Demo · barra del presentador, “Ver como:”, checklist y check-in con QR rotativo. */
(function(){
'use strict';
const D=window.NuvoorDemo;
if(!D||!D.cfg()||window.__nvdBarra)return;
window.__nvdBarra=true;
const el=(t,a,...h)=>{const e=document.createElement(t);Object.keys(a||{}).forEach(k=>{if(k==='text')e.textContent=a[k];else if(k==='html')e.innerHTML=a[k];else if(k.slice(0,2)==='on')e.addEventListener(k.slice(2),a[k]);else e.setAttribute(k,a[k]);});h.flat().forEach(x=>x!=null&&e.append(x));return e;};
const GIROS=[['taller','Imprenta'],['restaurant','Restaurant'],['tiendita','Store']];
const ROLES=[['dueno','Dueño (Acceso total)'],['operativo','Operativo (Mesero / Ventas / Caja)'],['cocina','Producción / Cocina (Tablet)']];
const PASOS=[['cuenta','Cuenta creada','Se palomea al crear la cuenta demo.'],['checkin','Check-in empleado','Cambia a “Operativo” y simula el escaneo del QR.'],['venta','Venta/Orden cobrada','Cobra un ticket o pedido en el sistema.'],['factura','Factura CFDI generada','Ajustes → Facturación electrónica → carga los sellos → factura un ticket cobrado.']];

/* ---------- Barra ---------- */
let barra=null,pill=null;
function pinta(){
  const c=D.cfg();if(!c)return;
  barra.replaceChildren(
    el('span',{class:'nvdMarca'},el('i'),'Modo Demo · Recorrido Completo'),
    el('span',{class:'nvdSep'}),
    el('div',{class:'nvdSeg',role:'group','aria-label':'Giro'},GIROS.map(([k,n])=>el('button',{type:'button',class:c.giro===k?'on':'',title:'Cambiar a '+n,onclick:()=>{if(c.giro!==k)D.ir(k);}},n))),
    el('label',{},'Ver como:'),
    (()=>{const s=el('select',{'aria-label':'Ver como'},ROLES.map(([k,n])=>el('option',{value:k,text:n})));s.value=c.rol;s.addEventListener('change',()=>D.fijaRol(s.value));return s;})(),
    el('span',{class:'nvdSep'}),
    el('div',{class:'nvdPasos',role:'list','aria-label':'Checklist Primer Día'},PASOS.map(([k,n,tip],i)=>el('span',{class:'nvdPaso'+(c.hitos[k]?' ok':''),role:'listitem',title:tip},el('b',{text:c.hitos[k]?'✓':String(i+1)}),el('span',{class:'t',text:n})))),
    el('span',{class:'nvdEmp'}),
    el('button',{type:'button',class:'nvdBtn pri',title:'Borra la demo y la deja limpia',onclick:()=>{location.href=D.base+'demo.html?reiniciar=1';}},'Reiniciar Demo'),
    el('button',{type:'button',class:'nvdBtn',title:'Salir del modo demo',onclick:()=>D.salir()},'Salir'),
    el('button',{type:'button',class:'nvdBtn','aria-label':'Ocultar barra',title:'Ocultar barra',onclick:()=>oculta(true)},'▲')
  );
}
function oculta(v){
  try{sessionStorage.setItem('nvd_oculta',v?'1':'0');}catch(e){}
  barra.hidden=v;pill.hidden=!v;document.documentElement.classList.toggle('nvdOn',!v);
}
function monta(){
  barra=el('div',{id:'nvdBar',role:'region','aria-label':'Barra del presentador'});
  pill=el('button',{id:'nvdPill',type:'button',onclick:()=>oculta(false)},el('i'),'Demo');
  document.body.append(barra,pill);pinta();
  let o=false;try{o=sessionStorage.getItem('nvd_oculta')==='1';}catch(e){}
  oculta(o);
}

/* ---------- Check-in con QR que cambia cada 20 s ---------- */
let qrLib=null;
function cargaQr(){
  if(window.qrcode)return Promise.resolve();
  return qrLib||(qrLib=new Promise(ok=>{const s=el('script',{src:D.base+'vendor/qrcode-generator-1.4.4.js'});s.onload=ok;s.onerror=ok;document.head.append(s);}));
}
function svgQr(texto){
  try{const q=window.qrcode(0,'M');q.addData(texto);q.make();return q.createSvgTag({cellSize:4,margin:0,scalable:true});}catch(e){return '<svg viewBox="0 0 10 10"><rect width="10" height="10" fill="#eee"/></svg>';}
}
function checkin(){
  const c=D.cfg();if(!c||c.rol!=='operativo'||c.checkin||document.getElementById('nvdCheck'))return;
  const nombre=D.empleados(c.giro)[1][0];
  const caja=el('div',{class:'nvdCard',role:'dialog','aria-modal':'true','aria-label':'Check-in de entrada'});
  const ov=el('div',{id:'nvdCheck'},caja);document.body.append(ov);
  let seg=20,timer=null,token='';
  const pintaQr=async()=>{
    await cargaQr();
    token=Math.random().toString(36).slice(2,10).toUpperCase();
    const q=caja.querySelector('.nvdQr');if(q){q.style.opacity='.2';setTimeout(()=>{q.innerHTML=svgQr('nuvoor://checkin/'+c.negocios[c.giro].id+'/'+token+'/'+Date.now());q.style.opacity='1';},180);}
    seg=20;
  };
  const vista1=()=>{
    caja.replaceChildren(
      el('h2',{text:'Checar entrada'}),
      el('p',{text:nombre+' · '+c.negocios[c.giro].nombre+'. Escanea el QR de la pantalla del local. Cambia cada 20 segundos.'}),
      el('div',{class:'nvdQr','aria-label':'Código QR rotativo'}),
      el('div',{class:'nvdBarra'},el('i')),
      el('div',{class:'nvdSeg2',text:'Se renueva en 20 s'}),
      el('div',{},el('button',{class:'pri',type:'button',onclick:escaneo},'Simular escaneo QR')),
      el('p',{style:'margin-top:10px;font-size:12px',text:'Demostración: sin cámara. En producción el celular escanea, valida la ubicación del local (geocerca de 60 m) y pide una selfie.'})
    );
    pintaQr();
    timer=setInterval(()=>{
      seg-=1;if(seg<=0)pintaQr();
      const b=caja.querySelector('.nvdBarra'),t=caja.querySelector('.nvdSeg2');if(!b)return;
      b.firstChild.style.width=Math.max(0,seg/20*100)+'%';b.classList.toggle('poco',seg<=6);t.textContent='Se renueva en '+Math.max(seg,0)+' s';
    },1000);
  };
  const escaneo=()=>{
    clearInterval(timer);
    const hora=new Date().toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit',timeZone:'America/Mexico_City'});
    caja.replaceChildren(
      el('div',{class:'ok',text:'✓'}),el('h2',{text:'Entrada registrada'}),el('p',{text:nombre+' · '+hora}),
      el('div',{class:'nvdDet'},el('span',{text:'• Código válido (vigente 25 s, un solo uso)'}),el('span',{text:'• Dentro de la geocerca del local (23 m)'}),el('span',{text:'• Selfie guardada · Racha: 4 días a tiempo'})),
      el('button',{class:'pri',type:'button',onclick:()=>{const d=D.cfg();d.checkin=true;d.hitos.checkin=new Date().toISOString();D.guarda();ov.remove();pinta();}},'Abrir mi vista de trabajo')
    );
  };
  vista1();
}

/* ---------- Botón “Cargar sellos CSD de prueba” dentro de Ajustes → Facturación electrónica ---------- */
function poneValor(i,v){const proto=i.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(i,v);i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));}
function aviso(t){const x=el('div',{class:'nvdToast',role:'status',text:t});document.body.append(x);setTimeout(()=>x.remove(),5200);}
function cargaSellos(raiz){
  const k=window.__demoCfdi&&window.__demoCfdi.csd();if(!k)return;
  const q=s=>raiz.querySelector(s);
  const rfc=q('input[maxlength="13"]'),razon=q('input[maxlength="254"]'),cp=q('input[autocomplete="postal-code"]'),pw=q('input[type="password"]');
  if(rfc)poneValor(rfc,k.rfc);
  if(razon)poneValor(razon,k.razon);
  if(cp)poneValor(cp,k.cp);
  const reg=raiz.querySelector('select');if(reg){poneValor(reg,k.regimen);}
  const pon=(ext,f)=>{const i=q('input[type="file"][accept=".'+ext+'"]');if(!i)return;const dt=new DataTransfer();dt.items.add(f);i.files=dt.files;i.dispatchEvent(new Event('change',{bubbles:true}));};
  pon('cer',k.cer);pon('key',k.key);
  if(pw)poneValor(pw,k.password);
  setTimeout(()=>{const v=[...raiz.querySelectorAll('button')].find(b=>/Validar sellos/i.test(b.textContent));if(v)v.click();},250);
  aviso('Sellos de prueba cargados (.cer / .key). Lee el Aviso de Privacidad, acéptalo y pulsa Activar.');
}
function vigilaFacturacion(){
  const mira=()=>{
    document.querySelectorAll('.nvCsd').forEach(raiz=>{
      if(raiz.querySelector('.nvdCsdBtn'))return;
      const drop=raiz.querySelector('.nvDrop');if(!drop)return;
      const host=drop.parentElement;
      host.parentElement.insertBefore(el('button',{type:'button',class:'nvdCsdBtn',onclick:()=>cargaSellos(raiz)},'🔐 Cargar sellos CSD de prueba (.cer / .key)'),host);
    });
  };
  new MutationObserver(mira).observe(document.body,{childList:true,subtree:true});mira();
}

function arranca(){
  monta();vigilaFacturacion();checkin();
  window.addEventListener('nvdemo',pinta);
  window.addEventListener('storage',pinta);
  /* La checklist también se entera de ventas cobradas guardadas en el navegador. */
  setInterval(()=>{const c=D.cfg();if(!c)return;const n=barra.querySelectorAll('.nvdPaso.ok').length;if(n!==Object.keys(c.hitos).filter(k=>PASOS.some(p=>p[0]===k)).length)pinta();},1500);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',arranca);else arranca();
})();
