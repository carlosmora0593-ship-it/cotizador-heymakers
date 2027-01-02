/* Comprobación de persona al entrar (Cloudflare Turnstile, gratis) · 1 ene 2027
   Frena a los robots que prueban contraseñas robadas en la entrada de Nuvoor.

   APAGADA mientras CLAVE_SITIO esté vacía: este archivo no hace nada y todo sigue igual.
   Para encenderla, EN ESTE ORDEN:
   1. Cloudflare → Turnstile → agregar el sitio app.nuvoor.mx. Da dos claves.
   2. La «Site key» (es pública) se escribe aquí abajo y se publica. Se prueba entrar en cada sistema.
   3. Sólo entonces: Supabase → Authentication → Attack Protection → CAPTCHA, con la «Secret key».
      La secreta nunca va aquí ni en el repositorio.
   Si se hace el 3 antes que el 2, nadie puede entrar. Para apagarla: primero Supabase, luego aquí.

   Cómo funciona: envuelve la librería de Supabase de la página. Las pantallas piden entrar como siempre
   y aquí se agrega la comprobación. Casi siempre es invisible; si Cloudflare duda, pide un clic.
   Quien ya tiene su sesión abierta no la ve: sólo sale al entrar, crear cuenta o pedir un código. */
(function(){
  "use strict";
  const CLAVE_SITIO="";
  const SCRIPT="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  if(!CLAVE_SITIO||!window.supabase||typeof window.supabase.createClient!=="function"||window.supabase.__nuvoorCaptcha)return;
  const ESPERA_CARGA=12000,ESPERA_PERSONA=120000;
  let carga=null,turno=Promise.resolve();

  function pideScript(){
    if(window.turnstile)return Promise.resolve(window.turnstile);
    if(!carga)carga=new Promise((ok,mal)=>{
      const s=document.createElement("script");s.src=SCRIPT;s.async=true;
      const t=setTimeout(()=>mal(Error("tarde")),ESPERA_CARGA);
      s.onload=()=>{clearTimeout(t);window.turnstile?ok(window.turnstile):mal(Error("vacío"));};
      s.onerror=()=>{clearTimeout(t);mal(Error("sin red"));};
      document.head.appendChild(s);
    }).catch(e=>{carga=null;throw e;});   /* si falló por la red, el siguiente intento vuelve a probar */
    return carga;
  }
  function caja(){
    const d=document.createElement("div");d.className="nvCaptcha";d.setAttribute("role","dialog");d.setAttribute("aria-label","Comprueba que eres una persona");
    d.style.cssText="position:fixed;left:50%;bottom:max(20px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483000;display:none;box-sizing:border-box;max-width:calc(100vw - 24px);padding:14px 16px;border-radius:14px;background:#fff;color:#0a0e1a;border:1px solid #dfe3ee;box-shadow:0 18px 50px rgba(10,14,26,.28);font:600 14px/1.4 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center";
    const p=document.createElement("p");p.textContent="Comprueba que eres una persona para entrar";p.style.cssText="margin:0 0 10px";
    const c=document.createElement("div");d.append(p,c);document.body.appendChild(d);
    return {d,c};
  }
  /* Da la comprobación, o null si no se pudo: entonces la petición sale sin ella y Supabase decide. */
  async function comprueba(){
    let t;try{t=await pideScript();}catch(_){return null;}
    const {d,c}=caja();let id=null;
    try{
      return await new Promise(fin=>{
        const reloj=setTimeout(()=>fin(null),ESPERA_PERSONA);
        const ya=v=>{clearTimeout(reloj);fin(v||null);};
        id=t.render(c,{sitekey:CLAVE_SITIO,appearance:"interaction-only",language:"es",
          callback:ya,"error-callback":()=>{ya(null);return true;},"unsupported-callback":()=>ya(null),"timeout-callback":()=>ya(null),
          "before-interactive-callback":()=>{d.style.display="block";},"after-interactive-callback":()=>{d.style.display="none";}});
      });
    }catch(_){return null;}
    finally{try{if(id!==null&&id!==undefined)t.remove(id);}catch(_){}d.remove();}
  }
  /* Cada comprobación sirve una sola vez; van de una en una para no encimar dos avisos. */
  const siguiente=()=>{const r=turno.then(comprueba,comprueba);turno=r.catch(()=>null);return r;};
  const rechazo=r=>!!r&&!!r.error&&(r.error.code==="captcha_failed"||/captcha/i.test(String(r.error.message||"")));
  function enEspanol(r){
    if(rechazo(r))try{r.error.message="No pudimos comprobar que eres una persona. Revisa tu internet, recarga la página e inténtalo otra vez.";}catch(_){}
    return r;
  }
  function envuelve(cliente){
    const a=cliente&&cliente.auth;if(!a)return cliente;
    for(const n of ["signInWithPassword","signUp","signInWithOtp","resend"]){
      if(typeof a[n]!=="function")continue;
      const de=a[n].bind(a);
      a[n]=async d=>{const k=await siguiente();return enEspanol(await de(k?{...d,options:{...(d&&d.options),captchaToken:k}}:d));};
    }
    if(typeof a.resetPasswordForEmail==="function"){
      const de=a.resetPasswordForEmail.bind(a);
      a.resetPasswordForEmail=async(correo,o)=>{const k=await siguiente();return enEspanol(await de(correo,k?{...o,captchaToken:k}:o));};
    }
    return cliente;
  }
  const original=window.supabase,crea=original.createClient;
  /* La librería trae sus piezas de sólo lectura: se copia y se cambia nada más createClient. */
  window.supabase={...original,createClient:(...x)=>envuelve(crea(...x)),__nuvoorCaptcha:true};
  /* Se adelanta la descarga en cuanto alguien toca un campo de entrada. */
  document.addEventListener("focusin",e=>{if(e.target&&e.target.matches&&e.target.matches('input[type="password"],input[type="email"]'))pideScript().catch(()=>{});},{passive:true});
})();
