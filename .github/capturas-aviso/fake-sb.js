/* Supabase falso sólo para las capturas: un dueño de Nuvoor con sesión y una lista de registros inventada. */
(function(){
const ahora = Date.now(), min = 6e4, dia = 864e5, iso = t => new Date(t).toISOString();
const FILAS = [
  {aviso:5, negocio:"Estampados La Huerta", sistemas:["taller"], plan:"prueba", es_prueba:true, vence:iso(ahora+15*dia-12*min), creada:iso(ahora-12*min), avisado:iso(ahora-12*min),
   nombre:"María Fernanda Ruiz", correo:"maria.ruiz@ejemplo.com", proveedor:"email", codigo:"HM-CURSO", usuario_nuevo:true, otros_negocios:0, alta_completa:true,
   registro:{ciudad:"Morelia", estado:"Michoacán"}, estado_aviso:"enviado", enviado:iso(ahora-12*min), visto:null, por_lab:false},
  {aviso:4, negocio:"Tacos El Güero", sistemas:["restaurant"], plan:"prueba", es_prueba:true, vence:iso(ahora+15*dia-41*min), creada:iso(ahora-41*min), avisado:iso(ahora-41*min),
   nombre:"Jorge Pineda", correo:"jorge.pineda@ejemplo.com", proveedor:"google", codigo:null, usuario_nuevo:true, otros_negocios:0, alta_completa:false,
   registro:null, estado_aviso:"enviado", enviado:iso(ahora-41*min), visto:null, por_lab:false},
  {aviso:3, negocio:"Papelería Lupita", sistemas:["tiendita"], plan:"prueba", es_prueba:true, vence:iso(ahora+14*dia), creada:iso(ahora-dia-3*36e5), avisado:iso(ahora-dia-3*36e5),
   nombre:"Guadalupe Torres", correo:"lupita.torres@ejemplo.com", proveedor:"email", codigo:null, usuario_nuevo:true, otros_negocios:0, alta_completa:true,
   registro:{ciudad:"Uruapan", estado:"Michoacán"}, estado_aviso:"enviado", enviado:iso(ahora-dia-3*36e5), visto:iso(ahora-dia), por_lab:false},
  {aviso:2, negocio:"Rótulos Express Sucursal Centro", sistemas:["taller"], plan:"maker", es_prueba:false, creada:iso(ahora-2*dia), avisado:iso(ahora-2*dia),
   nombre:"Ricardo Salas", correo:"ricardo.salas@ejemplo.com", proveedor:"email", codigo:null, usuario_nuevo:false, otros_negocios:1, alta_completa:true,
   registro:{ciudad:"Pátzcuaro", estado:"Michoacán"}, estado_aviso:"error", error:"Resend no aceptó el correo (422).", visto:iso(ahora-dia), por_lab:false},
  {aviso:1, negocio:"Sublima MX", sistemas:["taller"], plan:"prueba", es_prueba:true, vence:iso(ahora+11*dia), creada:iso(ahora-4*dia), avisado:iso(ahora-4*dia),
   nombre:"Ana Morales", correo:"ana.morales@ejemplo.com", proveedor:"email", codigo:null, usuario_nuevo:true, otros_negocios:0, alta_completa:true,
   registro:{ciudad:"Zamora", estado:"Michoacán"}, estado_aviso:"enviado", enviado:iso(ahora-4*dia), visto:iso(ahora-3*dia), por_lab:true}
];
window.__qa = {filas:FILAS, activo:true};
const RPC = {
  es_staff: () => true,
  lab_altas_lista: () => ({filas:__qa.filas, sin_ver:__qa.filas.filter(f=>!f.visto).length, activo:__qa.activo}),
  lab_altas_visto: () => { let n=0; __qa.filas.forEach(f=>{ if(!f.visto){ f.visto=new Date().toISOString(); n++; } }); return n; },
  lab_altas_reintenta: () => { let n=0; __qa.filas.forEach(f=>{ if(f.estado_aviso==="error"){ f.estado_aviso="enviado"; f.enviado=new Date().toISOString(); n++; } }); return n; },
  lab_altas_activo: a => (__qa.activo = !!a.p_activo),
  nuvoor_aviso_altas_disponible: () => true
};
const usuario = {id:"00000000-0000-4000-8000-000000000001", email:"equipo@ejemplo.com"};
const sesion = {access_token:"qa", user:usuario};
function q(res){
  const r = Promise.resolve(res);
  return new Proxy(function(){}, {
    get(_, k){
      if(k === "then") return r.then.bind(r);
      if(k === "catch") return r.catch.bind(r);
      if(k === "finally") return r.finally.bind(r);
      if(k === "maybeSingle" || k === "single") return () => q({data: Array.isArray(res.data) ? (res.data[0] || null) : res.data, error: res.error || null});
      if(k === "subscribe") return (cb) => { try{ cb && cb("SUBSCRIBED"); }catch(_){} return q(res); };
      return (...a) => q(res);
    },
    apply(){ return q(res); }
  });
}
const auth = new Proxy({}, {get(_, k){
  if(k === "onAuthStateChange") return (cb) => { setTimeout(()=>{ try{ cb && cb("SIGNED_IN", sesion); }catch(_){} }, 0); return {data:{subscription:{unsubscribe(){}}}}; };
  return async () => ({data:{session:sesion, user:usuario}, error:null});
}});
const client = {
  auth,
  from: t => q({data: t === "staff" ? [{id:usuario.id, nombre:"Equipo QA", rol:"dueno"}] : [], error:null, count:0}),
  rpc: (n, a) => RPC[n] ? q({data:RPC[n](a || {}), error:null}) : q({data:null, error:{code:"PGRST202", message:"no existe en las capturas"}}),
  functions: {invoke: async () => ({data:{ok:true, destinos:1}, error:null})},
  channel: () => q({data:null}), removeChannel: () => {}, removeAllChannels: () => {},
  storage: new Proxy({}, {get(){ return () => q({data:null, error:null}); }})
};
window.supabase = {createClient: () => client};
window.CONFIG = Object.assign({}, window.CONFIG || {}, {SUPABASE_URL:"https://qa.supabase.co", SUPABASE_ANON_KEY:"qa-anon"});
})();
