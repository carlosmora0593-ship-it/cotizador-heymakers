// Puerta única (SQL 171): manda la invitación al correo del propio trabajador.
// Quién puede invitar, a qué puesto y cuántas personas caben lo revisa la base con la sesión del dueño.
// La llave de servicio y la del correo permanecen en Supabase. Nadie ve contraseñas temporales.
const SB=(Deno.env.get('SUPABASE_URL')||'').replace(/\/+$/,'');
const KEY=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const SITE=(Deno.env.get('SITIO_URL')||'https://app.nuvoor.mx').replace(/\/+$/,'');
const EMAIL_KEY=Deno.env.get('RESTAURANT_EMAIL_KEY')||'';
const EMAIL_FROM=Deno.env.get('RESTAURANT_EMAIL_FROM')||'';
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS'};
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...CORS,'Content-Type':'application/json'}});
const validId=(x)=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const PUESTO={admin:'administrador',ventas:'ventas',diseno:'diseño',produccion:'producción'};
async function request(path,token,body=undefined){
  const r=await fetch(SB+path,{method:body===undefined?'GET':'POST',headers:{apikey:KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  const data=await r.json().catch(()=>({}));return {ok:r.ok,status:r.status,data};
}
export async function handle(req){
  if(req.method==='OPTIONS')return new Response('ok',{headers:CORS});
  if(req.method!=='POST')return reply(405,{error:'Método no permitido.'});
  try{
    const token=(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
    if(!token||token===KEY)return reply(401,{error:'Vuelve a iniciar sesión.'});
    const who=await request('/auth/v1/user',token);
    if(!who.ok||!who.data?.id)return reply(401,{error:'Tu sesión no está vigente. Vuelve a entrar.'});
    const text=await req.text();if(text.length>4096)return reply(413,{error:'La solicitud es demasiado grande.'});
    let input;try{input=JSON.parse(text);}catch(_){return reply(400,{error:'Revisa los datos de la invitación.'});}
    if(!validId(input?.cuenta)||typeof input.correo!=='string'||typeof input.rol!=='string')return reply(400,{error:'Escribe el correo y elige el puesto.'});
    if(!EMAIL_KEY||!EMAIL_FROM)return reply(503,{error:'El envío de correos todavía no está configurado. No se invitó a nadie.'});
    const prep=await request('/rest/v1/rpc/puerta_invita',token,{p_cuenta:input.cuenta,p_correo:input.correo,p_nombre:String(input.nombre||''),p_rol:input.rol});
    if(!prep.ok){
      if(prep.data?.code==='PGRST202')return reply(409,{error:'Falta instalar el SQL 171 desde Lab → Base de datos.'});
      return reply(prep.status===403?403:400,{error:String(prep.data?.message||'No se pudo preparar la invitación.').slice(0,260)});
    }
    const inv=prep.data,found=await request('/rest/v1/rpc/rest_personal_auth_buscar',KEY,{p_correo:inv.correo});
    if(!found.ok)throw new Error('AUTH_LOOKUP');
    const nuevo=!found.data?.id,clave=nuevo||found.data?.requierePassword===true,vuelta=SITE+'/puerta/?invitacion='+inv.id+(clave?'&clave=1':'');
    const link=await request('/auth/v1/admin/generate_link',KEY,{type:nuevo?'invite':'magiclink',email:inv.correo,redirect_to:vuelta,...(nuevo?{data:{nombre:inv.nombre,invitado:true}}:{})});
    const p=link.data?.properties||link.data;
    if(!link.ok||!p?.action_link||!p.email_otp)throw new Error('LINK');
    const a=new URL(p.action_link);if(a.origin!==new URL(SB).origin||!a.pathname.endsWith('/auth/v1/verify'))throw new Error('LINK');
    const negocio=String(inv.negocio||'tu negocio').slice(0,100);
    const html='<!doctype html><html lang="es-MX"><body style="margin:0;padding:24px 12px;background:#f3f5fa;color:#16203a;font:16px/1.6 Arial,sans-serif"><div style="max-width:520px;margin:auto;padding:30px;background:#fff;border-radius:14px;border:1px solid #dde3ef"><p style="letter-spacing:3px;color:#3f51a3;font-weight:bold;margin:0">NUVOOR</p><h1 style="font-size:24px">'+esc(negocio)+' te invitó'+(inv.nombre?', '+esc(inv.nombre):'')+'</h1><p>Entras con este mismo correo, como '+esc(PUESTO[inv.rol]||inv.rol)+'. Nuvoor abre directo tu negocio.</p><p style="margin:26px 0"><a href="'+esc(p.action_link)+'" style="background:#3f51a3;color:#fff;text-decoration:none;padding:14px 22px;border-radius:10px;font-weight:bold;display:inline-block">Entrar a mi negocio</a></p><p style="font-size:14px;color:#55617d">¿No abre el botón? Entra a '+esc(SITE.replace(/^https?:\/\//,''))+'/puerta, elige «Entrar con un código por correo» y escribe: <b style="font-size:18px;letter-spacing:2px">'+esc(p.email_otp)+'</b></p><p style="font-size:14px;color:#55617d">La invitación sirve 7 días. Si no conoces este negocio, no hagas nada: sin este correo nadie puede entrar.</p></div></body></html>';
    const sent=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+EMAIL_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:'Nuvoor <'+EMAIL_FROM+'>',to:[inv.correo],subject:negocio+' te invitó a Nuvoor',html}),signal:AbortSignal.timeout(15000)});
    if(!sent.ok)throw new Error('EMAIL');
    await request('/rest/v1/rpc/puerta_invitacion_enviada',KEY,{p_id:inv.id});
    return reply(200,{ok:true,enviada:true});
  }catch(_e){
    // No se registran correos, enlaces ni códigos.
    return reply(502,{error:'La invitación quedó guardada, pero no se pudo confirmar el correo. Reenvíala en un minuto.'});
  }
}
Deno.serve(handle);
