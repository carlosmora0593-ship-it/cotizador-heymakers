/* PIN obligatorio del dueño (12 dic 2026). Pantalla compartida por Imprenta, Restaurant y Store.
   Mientras el dueño no tenga PIN, no se puede usar el sistema: el PIN es lo que dice quién está usando Nuvoor.
   Cada página aporta sólo cuatro cosas: necesita(), guardar(pin), nombre() y, si quiere, despues(). */
(function(){
  'use strict';
  const BASE=(function(){try{return new URL('../marca/',document.currentScript.src).href;}catch(e){return '/marca/';}})();
  const CSS=`
.pdFondo{position:fixed;inset:0;z-index:2147483000;background:var(--bg,#f2f6fb);display:flex;flex-direction:column;overflow:auto;font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;color:var(--ink,#0a0e1a)}
.pdFranja{height:5px;flex:none;background:linear-gradient(90deg,#4c4780,#4458a4 40%,#49a6de 75%,#79cce0)}
.pdCaja{margin:auto;width:min(440px,100%);padding:22px 20px 32px}
.pdMarca{display:flex;align-items:center;gap:10px;margin-bottom:18px;font-weight:800;font-size:18px}
.pdMarca img{width:34px;height:34px;border-radius:10px}
.pdIco{width:56px;height:56px;border-radius:17px;background:var(--accent-soft,#eeedf7);color:var(--accent,#4458a4);display:grid;place-items:center;margin-bottom:12px}
.pdIco svg{width:30px;height:30px}
.pdCaja h1{font-size:24px;line-height:1.2;margin:0 0 8px}
.pdCaja p{margin:0 0 12px;color:var(--ink-2,#44516b)}
.pdAviso{border-radius:12px;padding:10px 12px;background:var(--warn-soft,#f8eedc);color:var(--warn,#966019);font-size:14px;margin-bottom:14px}
.pdCaja label.pdCampo{display:block;font-weight:700;font-size:14px;margin:10px 0 4px}
.pdCaja input[type=password]{width:100%;font:600 22px/1.2 system-ui;letter-spacing:.25em;padding:12px 14px;border:1.5px solid var(--line,#d9e1ef);border-radius:12px;background:var(--surface,#fff);color:inherit;box-sizing:border-box}
.pdCaja input[type=password]:focus{outline:3px solid var(--accent-mid,#dcdff2);border-color:var(--accent,#4458a4)}
.pdChk{display:flex;gap:10px;align-items:flex-start;margin:14px 0;font-size:14px}
.pdChk input{margin-top:4px;width:18px;height:18px;flex:none}
.pdBtn{width:100%;border:0;border-radius:12px;padding:14px;font:700 16px system-ui;background:var(--accent,#4458a4);color:#fff;cursor:pointer;min-height:48px}
.pdBtn[disabled]{opacity:.45;cursor:not-allowed}
.pdErr{color:var(--mal,#c62828);font-size:14px;min-height:20px;margin:8px 0 0}
.pdNota{font-size:13px;color:var(--ink-3,#64738c);margin-top:12px}
:root[data-theme=dark] .pdFondo,body.dark .pdFondo{--bg:#0b1220;--ink:#e8eefc;--ink-2:#b4c0d8;--ink-3:#8b99b3;--line:#2a3a5c;--surface:#111a2e;--accent-soft:#1c2748;--accent:#7c8fe0}
`;
  const LOCK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="3"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  /* PIN débil: todo igual (0000), escalera (1234, 4321) o de los más comunes. */
  function debil(p){
    if(/^(\d)\1+$/.test(p))return true;
    const d=[...p].map(Number);let sube=true,baja=true;
    for(let i=1;i<d.length;i++){if(d[i]!==d[i-1]+1)sube=false;if(d[i]!==d[i-1]-1)baja=false;}
    return sube||baja||['1212','2580','1122','2020','2021','2022','2023','2024','2025','2026'].includes(p);
  }
  function montar(op){
    let fondo=null,cargando=false;
    if(!document.getElementById('pdEstilo')){const s=document.createElement('style');s.id='pdEstilo';s.textContent=CSS;document.head.append(s);}
    function abre(){
      if(fondo)return;
      fondo=document.createElement('div');fondo.className='pdFondo';fondo.setAttribute('role','dialog');fondo.setAttribute('aria-modal','true');fondo.setAttribute('aria-labelledby','pdTit');
      fondo.innerHTML='<div class="pdFranja"></div><div class="pdCaja"><div class="pdMarca"><img src="'+BASE+'n-64.png" alt=""><span>Nuvoor</span></div>'+
        '<div class="pdIco">'+LOCK+'</div><h1 id="pdTit">Crea tu PIN de dueño</h1>'+
        '<p>El PIN es la forma en que Nuvoor sabe <b>quién</b> está usando el sistema. Protege tus ventas, clientes y sueldos, y es el mismo en todos tus aparatos.</p>'+
        '<div class="pdAviso"><b>Es obligatorio.</b> Sin PIN no se puede seguir usando Nuvoor, tampoco en el plan básico.</div>'+
        '<form novalidate><label class="pdCampo" for="pdPin">Tu PIN (de 4 a 12 números)</label><input id="pdPin" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12">'+
        '<label class="pdCampo" for="pdPin2">Repite tu PIN</label><input id="pdPin2" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12">'+
        '<label class="pdChk"><input type="checkbox" id="pdOk"><span>Entiendo que sin mi PIN no puedo usar Nuvoor y que no debo compartirlo.</span></label>'+
        '<button class="pdBtn" type="submit" id="pdGo" disabled>Guardar mi PIN</button><p class="pdErr" id="pdErr" role="alert"></p></form>'+
        '<p class="pdNota">Anótalo en un lugar seguro. En un aparato nuevo escribirás este mismo PIN una vez; no tendrás que crear otro.</p></div>';
      document.body.append(fondo);
      const $=s=>fondo.querySelector(s),pin=$('#pdPin'),pin2=$('#pdPin2'),ok=$('#pdOk'),go=$('#pdGo'),err=$('#pdErr');
      const solo=e=>{e.target.value=e.target.value.replace(/\D/g,'').slice(0,12);listo();};
      const listo=()=>{go.disabled=cargando||!ok.checked||pin.value.length<4||pin2.value.length<4;};
      pin.addEventListener('input',solo);pin2.addEventListener('input',solo);ok.addEventListener('change',listo);
      fondo.addEventListener('keydown',e=>{if(e.key==='Escape')e.preventDefault();});
      $('form').addEventListener('submit',async e=>{
        e.preventDefault();err.textContent='';
        const a=pin.value,b=pin2.value;
        if(!/^[0-9]{4,12}$/.test(a)){err.textContent='El PIN lleva de 4 a 12 números.';return;}
        if(a!==b){err.textContent='Los dos PIN no coinciden. Escríbelos otra vez.';pin2.value='';pin2.focus();return;}
        if(debil(a)){err.textContent='Ese PIN es muy fácil de adivinar (como 1234 o 0000). Elige otro.';pin.value='';pin2.value='';pin.focus();return;}
        cargando=true;go.disabled=true;go.textContent='Guardando…';
        try{await op.guardar(a);cierra();try{op.despues?.();}catch(x){}}
        catch(x){err.textContent=(x&&x.message)||'No se pudo guardar el PIN. Inténtalo de nuevo.';pin.value='';pin2.value='';}
        finally{cargando=false;go.textContent='Guardar mi PIN';listo();}
      });
      setTimeout(()=>pin.focus(),50);
    }
    function cierra(){if(fondo){fondo.remove();fondo=null;}}
    function revisa(){
      let hace=false;
      try{hace=!!op.necesita();}catch(e){hace=false;}
      if(hace)abre();else if(fondo&&!cargando)cierra();
    }
    setInterval(revisa,2500);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)revisa();});
    revisa();
    return {revisa};
  }
  window.NuvoorPinDueno={montar,debil};
})();
