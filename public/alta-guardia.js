/* ============================================================
   Alta segura (SQL 63) · 15 dic 2026
   Si el negocio que se abre todavía no termina su registro (datos
   mínimos y Aviso de Privacidad), regresa a la pantalla de acceso
   para completarlo. Es sólo una guía: la base ya no deja guardar
   ventas, cotizaciones ni nada del negocio hasta que el registro
   esté completo. Si la función todavía no existe en la base, o no
   hay conexión, no hace nada y el sistema abre como siempre.
   No crea otro cliente de Supabase: lee la sesión que ya existe.
   ============================================================ */
(function(){
  "use strict";
  try{
    var C=window.CONFIG||{};
    if(!C.SUPABASE_URL||!C.SUPABASE_ANON_KEY)return;
    var qs=new URLSearchParams(location.search);
    if(qs.has("demo"))return;
    var ref=(C.SUPABASE_URL.match(/^https:\/\/([^.]+)\./)||[])[1];
    if(!ref)return;
    var raw=localStorage.getItem("sb-"+ref+"-auth-token");
    if(!raw)return;
    var s=JSON.parse(raw);
    s=s&&(s.currentSession||s);
    var token=s&&s.access_token;
    if(!token)return;
    if(s.expires_at&&s.expires_at*1000<Date.now())return; // la app renueva la sesión; no estorbar
    var acceso=new URL("acceso.html",(document.currentScript&&document.currentScript.src)||location.href);
    var cuenta=qs.get("cuenta");
    fetch(C.SUPABASE_URL.replace(/\/$/,"")+"/rest/v1/rpc/alta_estado",{
      method:"POST",
      headers:{"apikey":C.SUPABASE_ANON_KEY,"Authorization":"Bearer "+token,"Content-Type":"application/json"},
      body:JSON.stringify(cuenta?{p_cuenta:cuenta}:{})
    }).then(function(r){return r.ok?r.json():null;}).then(function(e){
      if(!e||e.pendiente!==true)return;
      var u=new URL(acceso.href);
      u.searchParams.set("completar","1");
      if(e.cuenta)u.searchParams.set("cuenta",e.cuenta);
      location.replace(u.href);
    }).catch(function(){});
  }catch(_){}
})();
