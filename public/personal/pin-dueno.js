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
.pdSec{background:transparent;color:var(--accent,#4458a4);border:1.5px solid var(--line,#d9e1ef);margin-top:10px}
.pdBanner{position:fixed;z-index:2147482000;left:12px;right:12px;bottom:calc(90px + env(safe-area-inset-bottom,0px));max-width:480px;margin:0 auto;display:flex;gap:10px;align-items:center;justify-content:space-between;background:#fff7e6;color:#7a4b00;border:1px solid #f0c36a;border-radius:14px;padding:10px 12px;box-shadow:0 6px 20px rgba(10,14,26,.18);font:600 13px/1.35 system-ui,sans-serif}
.pdBanner.pdUrg{background:#fde8e8;color:#8f1d1d;border-color:#f1a3a3}
.pdBBtn{border:0;border-radius:10px;padding:9px 12px;background:#4458a4;color:#fff;font:700 13px system-ui;cursor:pointer;flex:none;min-height:38px}
.pdNota a{color:inherit;text-underline-offset:3px}.pdNota{font-size:13px;color:var(--ink-3,#64738c);margin-top:12px}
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
  let OP=null;
  /* Plazo para cuentas que ya existían sin PIN: hasta esta fecha sólo se avisa; después se bloquea. */
  const LIMITE='2026-12-19';
  function montar(op){
    OP=op;
    let fondo=null,cargando=false,banner=null,suaveAbierto=false;
    let LIM=op.limite||LIMITE;
    const hoyMX=()=>op.hoy?op.hoy():new Date().toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'});
    const diasQue=()=>Math.round((Date.parse(LIM+'T12:00:00Z')-Date.parse(hoyMX()+'T12:00:00Z'))/86400000);
    const enGracia=()=>diasQue()>0;
    const fechaLarga=()=>new Date(LIM+'T12:00:00').toLocaleDateString('es-MX',{day:'numeric',month:'long'});
    const recordado=()=>{try{return localStorage.getItem('nuvoor_pin_recordatorio')===hoyMX();}catch(e){return false;}};
    if(!document.getElementById('pdEstilo')){const s=document.createElement('style');s.id='pdEstilo';s.textContent=CSS;document.head.append(s);}
    function abre(suave){
      if(fondo)return;
      suaveAbierto=!!suave;
      fondo=document.createElement('div');fondo.className='pdFondo';fondo.setAttribute('role','dialog');fondo.setAttribute('aria-modal','true');fondo.setAttribute('aria-labelledby','pdTit');
      fondo.innerHTML='<div class="pdFranja"></div><div class="pdCaja"><div class="pdMarca"><img src="'+BASE+'n-64.png" alt=""><span>Nuvoor</span></div>'+
        '<div class="pdIco">'+LOCK+'</div><h1 id="pdTit">Crea tu PIN de dueño</h1>'+
        '<p>El PIN es la forma en que Nuvoor sabe <b>quién</b> está usando el sistema. Protege tus ventas, clientes y sueldos, y es el mismo en todos tus aparatos.</p>'+
        (suave?'<div class="pdAviso"><b>Te falta crear tu PIN.</b> Tienes hasta el '+fechaLarga()+' ('+diasQue()+(diasQue()===1?' día':' días')+'). Después, Nuvoor no se podrá usar hasta que lo crees. Aplica en todos los planes.</div>':'<div class="pdAviso"><b>Es obligatorio.</b> Sin PIN no se puede seguir usando Nuvoor, tampoco en el plan básico.</div>')+
        '<form novalidate><label class="pdCampo" for="pdPin">Tu PIN ('+(op.largo&&op.largo()||'de 4 a 12')+' números)</label><input id="pdPin" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12">'+
        '<label class="pdCampo" for="pdPin2">Repite tu PIN</label><input id="pdPin2" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12">'+
        '<label class="pdChk"><input type="checkbox" id="pdOk"><span>Entiendo que sin mi PIN no puedo usar Nuvoor y que no debo compartirlo.</span></label>'+
        '<button class="pdBtn" type="submit" id="pdGo" disabled>Guardar mi PIN</button>'+(suave?'<button class="pdBtn pdSec" type="button" id="pdLuego">Recordármelo mañana</button>':'')+'<p class="pdErr" id="pdErr" role="alert"></p></form>'+
        '<p class="pdNota">Anótalo en un lugar seguro. En un aparato nuevo escribirás este mismo PIN una vez; no tendrás que crear otro.</p></div>';
      document.body.append(fondo);
      const $=s=>fondo.querySelector(s),pin=$('#pdPin'),pin2=$('#pdPin2'),ok=$('#pdOk'),go=$('#pdGo'),err=$('#pdErr');
      const solo=e=>{e.target.value=e.target.value.replace(/\D/g,'').slice(0,12);listo();};
      const listo=()=>{go.disabled=cargando||!ok.checked||pin.value.length<4||pin2.value.length<4;};
      pin.addEventListener('input',solo);pin2.addEventListener('input',solo);ok.addEventListener('change',listo);
      fondo.addEventListener('keydown',e=>{if(e.key==='Escape'&&!suave)e.preventDefault();});
      if(suave){const l=$('#pdLuego');l.onclick=()=>{try{localStorage.setItem('nuvoor_pin_recordatorio',hoyMX());}catch(e){}cierra();};}
      $('form').addEventListener('submit',async e=>{
        e.preventDefault();err.textContent='';
        const a=pin.value,b=pin2.value;
        const largo=op.largo&&op.largo()||0;if(!/^[0-9]{4,12}$/.test(a)||largo&&a.length!==largo){err.textContent='El PIN lleva '+(largo?largo:'de 4 a 12')+' números.';return;}
        if(a!==b){err.textContent='Los dos PIN no coinciden. Escríbelos otra vez.';pin2.value='';pin2.focus();return;}
        if(debil(a)){err.textContent='Ese PIN es muy fácil de adivinar (como 1234 o 0000). Elige otro.';pin.value='';pin2.value='';pin.focus();return;}
        cargando=true;go.disabled=true;go.textContent='Guardando…';
        try{await op.guardar(a);cierra();try{op.despues?.();}catch(x){}}
        catch(x){err.textContent=(x&&x.message)||'No se pudo guardar el PIN. Inténtalo de nuevo.';pin.value='';pin2.value='';}
        finally{cargando=false;go.textContent='Guardar mi PIN';listo();}
      });
      setTimeout(()=>pin.focus(),50);
    }
    function cierra(){if(fondo){fondo.remove();fondo=null;suaveAbierto=false;}}
    function pintaBanner(){
      if(banner)return;
      banner=document.createElement('div');banner.className='pdBanner';banner.setAttribute('role','status');
      banner.innerHTML='<span class="pdBTxt"></span><button type="button" class="pdBBtn">Crear mi PIN</button>';
      banner.querySelector('button').onclick=()=>{if(!fondo)abre(true);};
      document.body.append(banner);
    }
    function quitaBanner(){if(banner){banner.remove();banner=null;}}
    function actualizaBanner(){
      if(!banner)return;const d=diasQue();
      banner.classList.toggle('pdUrg',d<=2);
      banner.querySelector('.pdBTxt').textContent='Falta tu PIN de dueño. '+(d===1?'Último día: mañana':'Te quedan '+d+' días')+' ('+fechaLarga()+').';
    }
    let esperaPlazo=!!(op.client&&!op.limite);
    function revisa(){
      if(esperaPlazo)return;
      let hace=false;
      try{hace=!!op.necesita();}catch(e){hace=false;}
      if(!hace){quitaBanner();if(fondo&&!cargando)cierra();return;}
      if(enGracia()){
        pintaBanner();actualizaBanner();
        if(!fondo&&!recordado())abre(true);
      }else{
        quitaBanner();
        if(fondo&&suaveAbierto&&!cargando)cierra();   /* se acabó el plazo: pasa a pantalla obligatoria */
        abre(false);
      }
    }
    /* El plazo lo cambia el equipo de Nuvoor en Lab → Seguridad (SQL 59). Sin ese SQL se queda el de origen. */
    async function traePlazo(){
      try{
        const sb=op.client&&op.client();if(!sb||!sb.rpc)return;
        const r=await sb.rpc('nuvoor_pin_plazo'),v=r&&r.data;
        if(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v))LIM=v.slice(0,10);
      }catch(e){}
    }
    setInterval(revisa,2500);
    setInterval(()=>traePlazo().then(revisa),600000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)revisa();});
    if(esperaPlazo)Promise.race([traePlazo(),new Promise(r=>setTimeout(r,3000))]).then(()=>{esperaPlazo=false;revisa();});else revisa();
    return {revisa};
  }

  /* Olvidé mi PIN (12 dic 2026): código al correo de la cuenta y PIN nuevo.
     28 dic 2026: el código trae los números que diga Supabase (6 a 10); la pantalla los cortaba a 6 y nunca era válido.
     Antes de aceptar el PIN nuevo la sesión se confirma de nuevo con el código; el servidor (SQL 58) lo comprueba. */
  function recuperar(){
    const op=OP;
    if(!op||document.querySelector('.pdRec'))return;
    if(!document.getElementById('pdEstilo')){const st=document.createElement('style');st.id='pdEstilo';st.textContent=CSS;document.head.append(st);}
    const sb=op.client&&op.client();
    const f=document.createElement('div');f.className='pdFondo pdRec';f.setAttribute('role','dialog');f.setAttribute('aria-modal','true');
    const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const marca='<div class="pdFranja"></div><div class="pdCaja"><div class="pdMarca"><img src="'+BASE+'n-64.png" alt=""><span>Nuvoor</span></div><div class="pdIco">'+LOCK+'</div>';
    const pon=h=>{f.innerHTML=marca+h+'</div>';return f;};
    const cierra=()=>f.remove();
    let correo='',espera=0,reloj=null;
    const mascara=e=>e.replace(/^(.).*(@.*)$/,(m,a,b)=>a+'•••'+b);
    function paso1(msg){
      pon('<h1>Recupera tu PIN</h1><p>Te mandamos un código al correo de tu cuenta'+(correo?': <b>'+esc(mascara(correo))+'</b>':'')+'. Con él creas un PIN nuevo; no necesitas el anterior.</p>'+
        (msg?'<div class="pdAviso">'+esc(msg)+'</div>':'')+'<button class="pdBtn" id="rEnv" type="button">Enviar código</button><p class="pdErr" id="rErr" role="alert"></p><p class="pdNota"><a href="#" id="rNo">Cancelar</a></p>');
      f.querySelector('#rNo').onclick=e=>{e.preventDefault();cierra();};
      f.querySelector('#rEnv').onclick=envia;
    }
    async function envia(){
      const b=f.querySelector('#rEnv')||f.querySelector('#rRe'),err=f.querySelector('#rErr');
      if(b)b.disabled=true;if(err)err.textContent='';
      try{
        if(!sb||!sb.auth)throw Error('No pude conectar con tu cuenta. Recarga la página e inténtalo otra vez.');
        const {data}=await sb.auth.getUser();correo=data&&data.user&&data.user.email||'';
        if(!correo)throw Error('Tu cuenta no tiene un correo para mandar el código.');
        const r=await sb.auth.signInWithOtp({email:correo,options:{shouldCreateUser:false}});
        if(r.error)throw r.error;
        espera=Date.now()+60000;paso2();
      }catch(x){
        const m=String(x&&x.message||'');
        const msg=/rate|seconds|after/i.test(m)?'Espera un minuto antes de pedir otro código.':(m||'No se pudo enviar el código.');
        if(f.querySelector('#rEnv')){f.querySelector('#rErr').textContent=msg;f.querySelector('#rEnv').disabled=false;}else if(err)err.textContent=msg;
      }
    }
    function paso2(){
      pon('<h1>Escribe tu código</h1><p>Lo mandamos a <b>'+esc(mascara(correo))+'</b>. Puede tardar un minuto; revisa también el correo no deseado.</p>'+
        '<form novalidate><label class="pdCampo" for="rCod">Código completo del correo</label><input id="rCod" type="password" inputmode="numeric" autocomplete="one-time-code" maxlength="14"><button class="pdBtn" id="rOk" type="submit" disabled style="margin-top:14px">Continuar</button><p class="pdErr" id="rErr" role="alert"></p></form>'+
        '<p class="pdNota"><a href="#" id="rRe">Reenviar código</a> · <a href="#" id="rNo">Cancelar</a></p>');
      const cod=f.querySelector('#rCod'),ok=f.querySelector('#rOk'),err=f.querySelector('#rErr');
      cod.oninput=()=>{cod.value=cod.value.replace(/\D/g,'').slice(0,10);ok.disabled=cod.value.length<6;err.textContent='';};
      f.querySelector('#rNo').onclick=e=>{e.preventDefault();cierra();};
      f.querySelector('#rRe').onclick=async e=>{e.preventDefault();if(Date.now()<espera){err.textContent='Espera un minuto antes de pedir otro código.';return;}await envia();};
      f.querySelector('form').onsubmit=async e=>{
        e.preventDefault();ok.disabled=true;err.textContent='';
        try{
          const r=await sb.auth.verifyOtp({email:correo,token:cod.value,type:'email'});
          if(r.error)throw r.error;
          paso3();
        }catch(x){err.textContent='Ese código no es válido o ya venció. Revisa el correo o pide otro.';cod.value='';cod.focus();}
      };
      setTimeout(()=>cod.focus(),50);
    }
    function paso3(){
      const largo=op.largo&&op.largo()||0,cuantos=largo?largo+' números':'de 4 a 12 números';
      pon('<h1>Crea tu PIN nuevo</h1><p>Será el mismo en todos tus aparatos. Al cambiarlo, los demás aparatos te lo volverán a pedir.</p>'+
        '<form novalidate><label class="pdCampo" for="rP1">PIN nuevo ('+cuantos+')</label><input id="rP1" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12">'+
        '<label class="pdCampo" for="rP2">Repite tu PIN</label><input id="rP2" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12">'+
        '<button class="pdBtn" id="rGo" type="submit" style="margin-top:14px">Guardar mi PIN nuevo</button><p class="pdErr" id="rErr" role="alert"></p></form>');
      const p1=f.querySelector('#rP1'),p2=f.querySelector('#rP2'),err=f.querySelector('#rErr'),go=f.querySelector('#rGo');
      for(const c of [p1,p2])c.oninput=()=>{c.value=c.value.replace(/\D/g,'').slice(0,12);};
      f.querySelector('form').onsubmit=async e=>{
        e.preventDefault();err.textContent='';
        const a=p1.value,b=p2.value;
        if(!/^[0-9]{4,12}$/.test(a)||largo&&a.length!==largo){err.textContent='El PIN lleva '+cuantos+'.';return;}
        if(a!==b){err.textContent='Los dos PIN no coinciden. Escríbelos otra vez.';p2.value='';p2.focus();return;}
        if(debil(a)){err.textContent='Ese PIN es muy fácil de adivinar (como 1234 o 0000). Elige otro.';p1.value='';p2.value='';p1.focus();return;}
        go.disabled=true;go.textContent='Guardando…';
        try{await op.guardar(a);cierra();try{op.despues?.();}catch(x){}}
        catch(x){err.textContent=(x&&x.message)||'No se pudo guardar el PIN. Inténtalo de nuevo.';p1.value='';p2.value='';}
        finally{go.disabled=false;go.textContent='Guardar mi PIN nuevo';}
      };
      setTimeout(()=>p1.focus(),50);
    }
    document.body.append(f);paso1();
    /* El correo enmascarado se muestra en cuanto se sabe. */
    if(sb&&sb.auth)Promise.resolve(sb.auth.getUser()).then(r=>{const e=r&&r.data&&r.data.user&&r.data.user.email;if(e&&!correo){correo=e;if(f.querySelector('#rEnv')&&!f.querySelector('#rErr').textContent)paso1();}}).catch(()=>{});
  }
  window.NuvoorPinDueno={montar,debil,recuperar,LIMITE};
})();
