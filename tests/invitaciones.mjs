/* Invitar por correo de punta a punta: la función publicada tal cual contra un Postgres de verdad, antes y después del SQL 172.
   Lo único fingido es Supabase Auth y el traductor de direcciones a SQL. PGHOST=… node tests/invitaciones.mjs */
import assert from 'node:assert/strict';process.env.PIN_DB||='invita_prueba';
const {q,x,rpc,psql,DB,uid,dI,dS,I,S,vend}=await import('./pin-unico/negocios.mjs');
const s=v=>v===null||v===undefined?'null':"'"+String(v).replace(/'/g,"''")+"'",J=(o,st=200,h={})=>new Response(JSON.stringify(o),{status:st,headers:h});
psql(DB,['-f','sql/100-pin-unico.sql']);psql(DB,['-f','sql/120-permisos-por-puesto.sql']);x('alter table auth.users enable trigger user');
let n=0;const ok=(c,t)=>{assert.ok(c,t);n++;};
/* ---- lo que hace Supabase con esas direcciones, con la llave del servidor ---- */
globalThis.Deno={env:{get:()=>'https://qa.test'},serve:f=>globalThis.fn=f};
globalThis.fetch=async(u,o={})=>{u=new URL(String(u));const m=o.method||'GET',b=o.body?JSON.parse(o.body):null,ruta=u.pathname,t=(o.headers?.Authorization||'').slice(7);
  if(ruta==='/auth/v1/user')return q(`select 1 from auth.users where id::text=${s(t)}`).length?J({id:t}):J({},401);
  if(ruta==='/auth/v1/admin/users'){if(q(`select 1 from auth.users where lower(email)=${s(b.email)}`).length)return J({msg:'User already registered'},422);const id=uid();x(`insert into auth.users(id,email,raw_user_meta_data) values('${id}',${s(b.email)},${s(JSON.stringify(b.user_metadata))})`);return J({id});}
  if(ruta.startsWith('/auth/v1/admin/users/')){x(`delete from auth.users where id='${ruta.split('/').pop()}'`);return J({});}
  const T=ruta.split('/').pop(),w=[...u.searchParams].filter(([k])=>!['select','limit'].includes(k)).map(([k,v])=>`${k}=${s(v.replace(/^eq\./,''))}`).join(' and ')||'true';
  if(!/^(perfiles|membresias|cuentas)$/.test(T))throw Error('ruta '+ruta);
  const rol='set role service_role;';
  try{if(m==='GET'){const r=q(`select ${u.searchParams.get('select')} from public.${T} where ${w}`);return J(u.searchParams.get('limit')?r.slice(0,1):r,200,{'content-range':`0-${r.length}/${r.length}`});}
    if(m==='PATCH')x(`${rol}update public.${T} set ${Object.entries(b).map(([k,v])=>`${k}=${s(v)}`).join(',')} where ${w}`);
    if(m==='DELETE')x(`${rol}delete from public.${T} where ${w}`);
    if(m==='POST')x(`${rol}insert into public.${T}(${Object.keys(b).join(',')}) values(${Object.values(b).map(s).join(',')})`);return J(null,201);}catch(e){return J({message:String(e.stderr||e)},400);}};
await import('../supabase/functions/invitar-usuario/index.ts');
const llama=async(quien,d)=>{const r=await fn(new Request('https://qa.test/f',{method:'POST',headers:{authorization:'Bearer '+quien},body:JSON.stringify(d)}));return {st:r.status,...await r.json()};};
const id=c=>q(`select id from auth.users where email=${s(c)}`)[0]?.id,perfil=c=>q(`select p.* from perfiles p join auth.users u on u.id=p.id where u.email=${s(c)}`)[0];
/* lo que ve el dueño en «Equipo», con sus permisos */
const equipo=quien=>JSON.parse(psql(DB,[],`select set_config('request.jwt.claim.sub','${quien}',false),set_config('request.jwt.claims','{"sub":"${quien}","role":"authenticated"}',false);set role authenticated;\n\\echo ===\nselect coalesce(json_agg(t),'[]') from (select * from public.mi_equipo) t;`).split('===\n')[1]);

/* ===== HOY, sin el arreglo ===== */
x(`insert into perfiles(id,cuenta_id,cuenta_activa,nombre,correo,rol) values('${dI}','${I}','${I}','Memo','memo@ejemplo.test','admin'),('${dS}','${S}','${S}','Sol','sol@ejemplo.test','admin') on conflict do nothing`);
let r=await llama(dI,{accion:'invitar',correo:'Nora@ejemplo.test',nombre:'Nora Gil',rol:'produccion'});ok(r.st===200&&r.ok,'hoy dice que sí: '+JSON.stringify(r));
ok(!perfil('nora@ejemplo.test'),'hoy: sin perfil (la falla)');ok(!equipo(dI).some(e=>e.nombre==='Nora Gil'),'hoy: el dueño no la ve');
r=await llama(dI,{accion:'invitar',correo:'jefa@ejemplo.test',nombre:'Jefa Ruiz',rol:'admin'});ok(r.ok);r=await llama(id('jefa@ejemplo.test'),{accion:'invitar',correo:'otro@ejemplo.test',nombre:'x',rol:'ventas'});ok(r.st===404,'hoy: una administradora invitada no puede invitar');
/* uno a medias en dos negocios */
const dos=uid();x(`insert into auth.users(id,email,raw_user_meta_data) values('${dos}','dos@ejemplo.test','{"invitado":true,"nombre":"Dora Dos"}');insert into membresias(usuario_id,cuenta_id,rol,creado) values('${dos}','${I}','ventas',now()-interval '9 days'),('${dos}','${S}','admin',now()-interval '2 days')`);
rpc(dos,'cambiar_empresa',{destino:S});ok(rpc(dos,'mi_cuenta')===I,'hoy: no puede cambiarse de negocio');
const antes=q('select * from perfiles order by id'),memb=q('select usuario_id,cuenta_id,rol from membresias order by 1,2');

/* ===== SE CORRE EL 172 ===== */
const sale=psql(DB,['-f','sql/172-invitaciones-perfil.sql']).trim().split('\n').pop();ok(/\|0\|t$/.test(sale),'comprobación: '+sale);
ok(JSON.stringify(q(`select * from perfiles where id in (${antes.map(p=>s(p.id)).join(',')}) order by id`))===JSON.stringify(antes),'a quien ya tenía perfil no se le tocó nada');
ok(JSON.stringify(q('select usuario_id,cuenta_id,rol from membresias order by 1,2'))===JSON.stringify(memb),'los permisos son los mismos');
let p=perfil('nora@ejemplo.test');ok(p&&p.nombre==='Nora Gil'&&p.rol==='produccion'&&p.cuenta_activa===I&&p.correo==='nora@ejemplo.test','la invitada de antes quedó completa');
ok(equipo(dI).some(e=>e.nombre==='Nora Gil'&&e.rol==='produccion'),'el dueño ya la ve, con su puesto');
ok(rpc(id('nora@ejemplo.test'),'mi_cuenta')===I&&rpc(id('nora@ejemplo.test'),'mi_rol')==='produccion','entra al negocio con su puesto');
ok(perfil('dos@ejemplo.test').cuenta_id===I,'con dos negocios, abre el primero');rpc(dos,'cambiar_empresa',{destino:S});ok(rpc(dos,'mi_cuenta')===S&&rpc(dos,'mi_rol')==='admin','y ya puede cambiarse');
r=await llama(id('jefa@ejemplo.test'),{accion:'invitar',correo:'paco@ejemplo.test',nombre:'Paco Luna',rol:'diseno'});ok(r.ok&&perfil('paco@ejemplo.test').rol==='diseno','la administradora ya invita, y su invitado nace completo');
/* invitación nueva, cambiar puesto, quitar y volver a invitar: la función publicada, sin cambios */
r=await llama(dI,{accion:'invitar',correo:'leo@ejemplo.test',nombre:'Leo Paz',rol:'ventas'});p=perfil('leo@ejemplo.test');ok(r.ok&&p.nombre==='Leo Paz'&&p.rol==='ventas'&&p.cuenta_id===I,'invitación nueva completa');
ok((await llama(dI,{accion:'rol',usuario_id:p.id,rol:'diseno'})).ok&&equipo(dI).find(e=>e.id===p.id).rol==='diseno','se le cambia el puesto');
ok((await llama(dI,{accion:'quitar',usuario_id:p.id})).ok&&!id('leo@ejemplo.test')&&!perfil('leo@ejemplo.test'),'se quita');ok((await llama(dI,{accion:'invitar',correo:'leo@ejemplo.test',nombre:'Leo Paz',rol:'ventas'})).ok&&perfil('leo@ejemplo.test'),'y se puede volver a invitar');
r=await llama(dS,{accion:'invitar',correo:'eva@ejemplo.test',nombre:'Eva Sol',rol:'admin'});ok(r.ok&&perfil('eva@ejemplo.test').cuenta_id===S&&equipo(dS).some(e=>e.nombre==='Eva Sol'),'en Store también');
ok(equipo(dI).every(e=>e.nombre!=='Eva Sol'),'cada negocio ve sólo a su gente');ok((await llama(vend,{accion:'invitar',correo:'z@ejemplo.test',rol:'admin'})).st===403,'un vendedor sigue sin poder invitar');
/* el alta normal sigue igual: un perfil, un permiso */
const v=q("select version from legal_versiones where documento='aviso_privacidad'")[0].version,nu=uid();x(`insert into ajustes_publicos(clave,valor) values('altas','{"abiertas":true}') on conflict(clave) do update set valor=excluded.valor;insert into auth.users(id,email,raw_user_meta_data) values('${nu}','nuevo@ejemplo.test',${s(JSON.stringify({nombre:'Nueva Dueña',negocio:'Negocio Nuevo',producto:'restaurant',aviso_privacidad:v}))})`);
ok(perfil('nuevo@ejemplo.test').rol==='admin'&&q(`select 1 from membresias where usuario_id='${nu}'`).length===1&&q(`select count(*)::int c from perfiles where id='${nu}'`)[0].c===1,'crear cuenta sigue igual');
rpc(nu,'crear_negocio',{nombre:'Otro',producto:'tiendita'});ok(q(`select 1 from membresias where usuario_id='${nu}'`).length===2,'agregar otro negocio sigue igual');
/* repetirlo, y que nadie lo use por fuera */
const f=q('select * from perfiles order by id');psql(DB,['-f','sql/172-invitaciones-perfil.sql']);ok(JSON.stringify(q('select * from perfiles order by id'))===JSON.stringify(f),'repetirlo no cambia nada');
ok(q("select has_function_privilege('authenticated','public.perfil_de_miembro()','execute') a,has_function_privilege('anon','public.perfil_de_miembro()','execute') b").every(z=>!z.a&&!z.b),'nadie la llama desde fuera');
console.log('Invitaciones: '+n+' bien');
