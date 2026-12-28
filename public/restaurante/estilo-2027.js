/* Restaurant 2027, etapa 2: la marca, el botón principal, quién está y día/noche en el menú de la izquierda.
   Sólo acomoda lo que ya existía: cada botón sigue llamando al de siempre. */
(function(){
  'use strict';
  const $=s=>document.querySelector(s),I=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>';
  const SOL='M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4',LUNA='M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5z';
  const tema=()=>{const b=document.createElement('button');b.type='button';b.className='r27Dn';b.innerHTML='<i class="d">'+I(SOL)+'<b>Día</b></i><i class="o">'+I(LUNA)+'<b>Noche</b></i>';
    const pinta=()=>{const n=document.documentElement.dataset.theme==='dark';b.setAttribute('aria-pressed',String(n));b.setAttribute('aria-label',n?'Cambiar a modo día':'Cambiar a modo noche');};
    b.addEventListener('click',()=>{$('#barra .restaurantThemeDesktop')?.click();setTimeout(pinta,0);});new MutationObserver(pinta).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});pinta();return b;};
  function monta(){
    const top=$('#barra .lpCajonTop'),pie=$('#barra .barraPie'),acc=$('#lpAcciones');if(!top||!pie||!acc||$('.r27Marca'))return !!$('.r27Marca');
    const m=document.createElement('div');m.className='r27Marca';m.innerHTML='<img src="../marca/n-192.png" alt=""><div><i role="img" aria-label="Nuvoor"></i><small></small></div>';top.prepend(m);
    const nombre=$('#brandNombre'),dice=()=>{m.querySelector('small').textContent=nombre?.textContent||'';};dice();if(nombre)new MutationObserver(dice).observe(nombre,{childList:true,characterData:true,subtree:true});
    const venta=$('#inicioVentaRapida');
    if(venta){const b=document.createElement('button');b.type='button';b.className='r27Nueva';b.innerHTML=I('M12 5v14M5 12h14')+'<span>Nueva comanda</span>';b.addEventListener('click',()=>{if(document.body.classList.contains('lpCajon'))$('#lpVelo')?.click();venta.click();});m.after(b);
      const ve=()=>{b.hidden=venta.hidden||venta.disabled;};ve();new MutationObserver(ve).observe(venta,{attributes:true,attributeFilter:['hidden','disabled']});}
    const yo=document.createElement('div');yo.className='r27Yo';yo.append($('#lpQuien'),$('#lpCandado'));pie.append(yo,tema());
    const q=$('#lpQuien'),qn=$('#lpQuienNombre'),ini=()=>{const p=(qn.textContent||'').trim().split(/\s+/);q.dataset.ini=((p[0]||'')[0]||'').toUpperCase()+((p[1]||'')[0]||'').toUpperCase();};ini();new MutationObserver(ini).observe(qn,{childList:true,characterData:true,subtree:true});
    const nv=$('#lpInAcciones');if(nv){nv.dataset.lpEn='inicio';acc.prepend(nv);}
    /* Agregar persona y Guardar cambios: arriba a la derecha en tableta y laptop; en el celular, dentro de su pantalla */
    const pa=$('#personalHub .personalHubActions'),casa=pa?.parentElement,ancho=matchMedia('(min-width:760px)');
    if(pa){const ubica=()=>{if(ancho.matches){pa.dataset.lpEn='personal';pa.classList.toggle('lpFuera',document.body.dataset.lpVista!=='personal');acc.prepend(pa);}else{pa.classList.remove('lpFuera');casa.append(pa);}};ubica();ancho.addEventListener('change',ubica);}
    const cu=$('#lpCuenta');if(cu)$('#barra .barraNav').append(cu);
    acc.append(tema());return true;
  }
  if(!monta()){const o=new MutationObserver(()=>{if(monta())o.disconnect();});o.observe(document.body,{childList:true,subtree:true});}
})();
