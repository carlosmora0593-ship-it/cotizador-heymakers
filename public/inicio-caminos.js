/* Nuvoor Imprenta · «El camino de un trabajo» en Inicio (21 dic 2026).
   Cuatro pasos en orden, con lo que hay en cada uno: Cotiza → Produce → Cobra y entrega → Factura.
   Sirve para entender la app a la primera y para presentarla: cada paso abre su pantalla.
   Sólo lee lo que ya cargó la página (guardadas, ventas); no guarda nada. Cada paso respeta los permisos
   de la pestaña que abre: si el rol no la ve, el paso no aparece. */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=v=>Number.isFinite(Number(v))?Number(v):0;
const dinero=v=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0}).format(v);
const pl=(k,uno,varios)=>k===1?uno:varios;
const ICO={
  cot:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  pro:'<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 17h10v4H7z"/>',
  cob:'<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M7 9.5v5M17 9.5v5"/>',
  fac:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'
};
const ve=t=>{const b=document.querySelector('#tabs [data-tab="'+t+'"]');return !!b&&!b.hidden;};
const abre=t=>{const b=document.querySelector('#tabs [data-tab="'+t+'"]');if(b&&!b.hidden)b.click();};
function datos(){
  /* guardadas y ventas son variables de la página (scripts clásicos comparten el ámbito global). */
  const gs=(typeof guardadas!=='undefined'&&Array.isArray(guardadas))?guardadas:[];
  const vs=(typeof ventas!=='undefined'&&Array.isArray(ventas))?ventas:[];
  const esPedido=g=>g.estado==='confirmada'&&!!g.op;
  const cots=gs.filter(g=>!esPedido(g));
  const pedidos=gs.filter(g=>esPedido(g)&&g.op.estatus!=='Entregada');
  const listos=pedidos.filter(g=>['Lista para entregar','Empacada'].includes(g.op.estatus));
  const saldo=v=>Math.max(0,Math.round((n(v.total)-n(v.recibido))*100)/100);
  const deben=vs.filter(v=>saldo(v)>0.004);
  let sinFactura=0;
  try{sinFactura=gs.filter(g=>{const e=estadoCot(g);return e.vendida&&!e.facturada;}).length;}catch(e){}
  return {
    cots:cots.length,cotsTotal:cots.reduce((s,g)=>s+n(g._total),0),
    taller:pedidos.length-listos.length,listos:listos.length,
    porCobrar:deben.reduce((s,v)=>s+saldo(v),0),deben:deben.length,
    sinFactura
  };
}
function pinta(){
  const ini=document.getElementById('tab-inicio');if(!ini)return;
  let w=document.getElementById('nvCaminos');
  if(!w){
    w=document.createElement('section');w.id='nvCaminos';w.className='nvCaminos';w.setAttribute('aria-label','El camino de un trabajo');
    const seg=ini.querySelector('.inicioSeg');ini.insertBefore(w,seg||ini.children[1]||null);
    w.addEventListener('click',e=>{
      const b=e.target.closest('[data-camino]');if(!b)return;
      const k=b.dataset.camino;
      if(k==='cot'||k==='fac'){try{savFiltro=k==='cot'?'cot':'cxc';}catch(err){}abre('sav');return;}
      abre(k);
    });
  }
  const d=datos(),fin=typeof nvPuedeTablero==='function'?nvPuedeTablero('ven'):true;
  const pasos=[];
  if(ve('cot')||ve('sav'))pasos.push({k:'cot',ico:'cot',t:'Cotiza',num:d.cots,
    det:d.cots?pl(d.cots,'cotización espera respuesta','cotizaciones esperan respuesta')+(fin&&d.cotsTotal?' · '+dinero(d.cotsTotal):''):'Arma el precio con tu costo real'});
  if(ve('pro'))pasos.push({k:'pro',ico:'pro',t:'Produce',num:d.taller,
    det:(d.taller?pl(d.taller,'trabajo en el taller','trabajos en el taller'):'Nada en el taller')+(d.listos?' · '+d.listos+' '+pl(d.listos,'listo','listos')+' para entregar':'')});
  if(fin&&(ve('ven')||ve('caj')))pasos.push({k:ve('ven')?'ven':'caj',ico:'cob',t:'Cobra y entrega',num:d.porCobrar?dinero(d.porCobrar):'$0',
    det:d.deben?'por cobrar en '+d.deben+' '+pl(d.deben,'pedido','pedidos'):'Nadie te debe'});
  if(ve('sav'))pasos.push({k:'fac',ico:'fac',t:'Factura',num:d.sinFactura,
    det:d.sinFactura?pl(d.sinFactura,'venta sin factura','ventas sin factura'):'Todo lo vendido está facturado'});
  w.hidden=pasos.length<2;
  w.innerHTML='<header class="nvCamCab"><h2>El camino de un trabajo</h2><p>Cada pedido pasa por estos pasos. Toca uno para ver lo que hay ahí.</p></header>'+
    '<ol class="nvCamPasos">'+pasos.map((p,i)=>'<li class="nvCamPaso" data-k="'+p.k+'">'+
      '<button type="button" class="nvCamAbre" data-camino="'+p.k+'" aria-label="'+esc(p.t+': '+p.det)+'">'+
        '<span class="nvCamNum">'+(i+1)+'</span>'+
        '<svg viewBox="0 0 24 24" class="nvCamIco" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICO[p.ico]+'</svg>'+
        '<b class="nvCamT">'+esc(p.t)+'</b><span class="nvCamDato">'+esc(String(p.num))+'</span><small>'+esc(p.det)+'</small>'+
      '</button></li>').join('')+'</ol>';
}
window.NuvoorCaminos={pinta};
})();
