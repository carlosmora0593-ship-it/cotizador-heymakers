/* «Esta no fui yo» (12 dic 2026, SQL 60). Compartido por Imprenta, Restaurant y Store.
   persona(): en Mi jornada, cada checada propia puede marcarse como no suya.
   dueno(): en el Resumen de Personal, el dueño o gerente ve las checadas disputadas y decide.
   No borra ni edita checadas: sólo las marca; anular usa la marca que ya existía. */
(function(){
  'use strict';
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const CSS=`
.dpAcc{margin-left:8px;display:inline-flex;gap:6px;align-items:center;vertical-align:middle}
.dpNo{border:1px solid var(--line,#d9e1ef);background:var(--surface,#fff);color:var(--accent-text,#4458a4);border-radius:999px;padding:3px 10px;font:600 12px system-ui;cursor:pointer;min-height:28px}
.dpTag{border-radius:999px;padding:2px 9px;font:700 11px system-ui}
.dpTag.ab{background:var(--warn-soft,#f8eedc);color:var(--warn,#966019)}
.dpTag.ok{background:var(--good-soft,#e2f1eb);color:var(--good,#0e7c57)}
.dpTag.an{background:var(--mal-soft,#fbe5e5);color:var(--mal,#c62828)}
.dpDueno{border:1px solid var(--mal,#c62828);background:var(--mal-soft,#fbe5e5);border-radius:14px;padding:12px 14px;margin:0 0 14px}
.dpDueno h3{margin:0 0 4px;font-size:15px;color:var(--mal,#c62828)}
.dpDueno p{margin:0 0 8px;font-size:13px;color:var(--ink-2,#44516b)}
.dpFila{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;background:var(--surface,#fff);border-radius:12px;padding:9px 11px;margin-top:8px}
.dpFila b{font-size:14px}.dpFila small{display:block;color:var(--ink-3,#64738c)}
.dpBtns{display:flex;gap:6px}
.dpBtns button{border:1px solid var(--line,#d9e1ef);background:var(--surface,#fff);color:inherit;border-radius:10px;padding:7px 11px;font:600 13px system-ui;cursor:pointer;min-height:36px}
.dpBtns button.dpAnula{background:var(--mal,#c62828);border-color:var(--mal,#c62828);color:#fff}
`;
  function estilo(){if(document.getElementById('dpEstilo'))return;const s=document.createElement('style');s.id='dpEstilo';s.textContent=CSS;document.head.append(s);}
  const falta=e=>e&&(e.code==='PGRST202'||e.code==='42883');
  const ETIQ={abierta:['ab','Avisado al dueño'],confirmada:['ok','Revisada: sí fuiste tú'],anulada:['an','Anulada por la administración']};

  /* ---------- la persona, en Mi jornada ---------- */
  function persona(root,op){
    if(!root)return;
    estilo();
    let est=new Map(),hay=true,pintando=false,ocupado=false;
    async function carga(){
      try{
        const r=await op.rpc('nuvoor_personal_mis_disputas',{});
        if(r.error){if(falta(r.error))hay=false;}
        else if(Array.isArray(r.data)){est=new Map(r.data.map(x=>[x.checada,x.estado]));hay=true;}
      }catch(e){}
      decora();
    }
    function decora(){
      if(pintando)return;pintando=true;
      try{
        for(const li of root.querySelectorAll('li[data-checada]')){
          const id=li.dataset.checada,e=est.get(id),clave=(e||'-')+(hay?'1':'0');
          /* Sin cambios no se toca el DOM: así el observador no se llama a sí mismo sin parar. */
          if(li.dataset.dpk===clave&&li.querySelector(':scope > .dpAcc'))continue;
          li.querySelector(':scope > .dpAcc')?.remove();
          const sp=document.createElement('span');sp.className='dpAcc';
          if(e&&ETIQ[e])sp.innerHTML='<span class="dpTag '+ETIQ[e][0]+'">'+esc(ETIQ[e][1])+'</span>';
          else if(hay)sp.innerHTML='<button type="button" class="dpNo" data-dp-no="'+esc(id)+'">Esta no fui yo</button>';
          else{li.dataset.dpk=clave;continue;}
          li.dataset.dpk=clave;li.append(sp);
        }
      }finally{pintando=false;}
    }
    root.addEventListener('click',async ev=>{
      const b=ev.target.closest('[data-dp-no]');if(!b||ocupado)return;
      if(!await (window.nConfirma||confirm)('¿Esta checada no la hiciste tú?\n\nAvisaremos a la administración para que la revise. Mientras tanto no se borra nada.'))return;
      ocupado=true;b.disabled=true;
      try{
        const r=await op.rpc('nuvoor_personal_disputar',{p_checada:b.dataset.dpNo});
        if(r.error)throw r.error;
        op.mensaje?.('Listo: avisamos a la administración.');
      }catch(e){op.mensaje?.((e&&e.message)||'No se pudo avisar. Inténtalo de nuevo.');}
      finally{ocupado=false;await carga();}
    });
    new MutationObserver(()=>{if(!pintando)decora();}).observe(root,{childList:true,subtree:true});
    carga();setInterval(()=>{if(!document.hidden)carga();},60000);
  }

  /* ---------- el dueño o gerente, en el Resumen ---------- */
  const cargas=new WeakMap(),cache=new WeakMap();
  const hora=new Intl.DateTimeFormat('es-MX',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'America/Mexico_City'});
  function pinta(host,op,lista){
    let caja=host.querySelector(':scope > .dpDueno');
    if(!lista.length){caja?.remove();return;}
    if(!caja){caja=document.createElement('section');caja.className='dpDueno';caja.setAttribute('role','alert');host.prepend(caja);}
    caja.innerHTML='<h3>'+lista.length+(lista.length===1?' checada disputada':' checadas disputadas')+'</h3><p>Una persona dice que no fue ella. Confirma si sí lo fue o anúlala.</p>'+
      lista.map(x=>'<div class="dpFila"><span><b>'+esc(x.nombre)+'</b><small>'+esc(x.tipo)+' · '+esc(hora.format(new Date(x.instante)))+' · '+esc(x.origen==='terminal'?'Aparato checador':x.origen==='qr-gps'?'QR con GPS':x.origen==='qr-selfie'?'QR con selfie, sin GPS':x.origen||'')+'</small></span>'+
        '<span class="dpBtns"><button type="button" data-dp-res="'+esc(x.id)+'" data-dp-acc="confirmar">Sí fue ella</button><button type="button" class="dpAnula" data-dp-res="'+esc(x.id)+'" data-dp-acc="anular">Anular</button></span></div>').join('');
    if(!caja.dataset.listo){
      caja.dataset.listo='1';
      caja.addEventListener('click',async ev=>{
        const b=ev.target.closest('[data-dp-res]');if(!b)return;
        const anula=b.dataset.dpAcc==='anular';
        if(!await (window.nConfirma||confirm)(anula?'¿Anular esta checada? Dejará de contar y quedará anotado que la anulaste tú.':'¿Confirmar que sí fue esa persona?'))return;
        b.disabled=true;
        try{
          const r=await op.client.rpc('nuvoor_personal_disputa_resolver',{p_cuenta:op.cuenta,p_id:b.dataset.dpRes,p_accion:b.dataset.dpAcc});
          if(r.error)throw r.error;
          op.mensaje?.(anula?'Checada anulada.':'Checada confirmada.');
          await dueno(host,{...op,forzar:true});op.despues?.();
        }catch(e){op.mensaje?.((e&&e.message)||'No se pudo guardar la decisión.');b.disabled=false;}
      });
    }
  }
  async function dueno(host,op){
    if(!host||!op||!op.client||!op.cuenta||op.activo===false)return;
    estilo();
    const ult=cargas.get(host)||0;
    if(Date.now()-ult<8000&&!op.forzar){if(cache.has(host))pinta(host,op,cache.get(host));return;}
    cargas.set(host,Date.now());
    let lista=[];
    try{
      const r=await op.client.rpc('nuvoor_personal_disputas_dueno',{p_cuenta:op.cuenta});
      if(r.error)throw r.error;lista=r.data||[];
    }catch(e){cache.set(host,[]);host.querySelector(':scope > .dpDueno')?.remove();return;}
    cache.set(host,lista);pinta(host,op,lista);
  }
  window.NuvoorDisputas={persona,dueno};
})();
