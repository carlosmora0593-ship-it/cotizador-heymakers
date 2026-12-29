/* SQL 121 en un Postgres de prueba: cada quien manda y ve sólo sus reportes. Correr como sql.mjs. */
import assert from 'node:assert/strict';
import {q,x,psql,DB,L,I,vend,dI,ajeno,falla,uid} from '../pin-unico/negocios.mjs';
let bien=0;const ok=(t,f)=>{f();bien++;console.log('✓ '+t);};
const V2=uid(),TAL=uid(),ST=uid();
x(`alter table auth.users disable trigger user;`+[V2,TAL,ST].map((u,i)=>`insert into auth.users(id,email) values('${u}','s${i}@ejemplo.test');`).join('')+`insert into membresias(usuario_id,cuenta_id,rol) values('${V2}','${I}','ventas'),('${TAL}','${I}','produccion');insert into staff(id,rol) values('${ST}','soporte') on conflict do nothing;`);
const como=(u,s)=>psql(DB,[],`select set_config('request.jwt.claim.sub',${L(u)},false),set_config('request.jwt.claims',${L({sub:u,role:'authenticated'})},false);set role authenticated;\n\\echo ===\n${s}`).split('===\n')[1].trim();
const manda=(u,id,b)=>como(u,`insert into documentos(cuenta_id,coleccion,doc_id,cuerpo) values('${I}','soporte','${id}',${L(b)}) on conflict(cuenta_id,coleccion,doc_id) do update set cuerpo=excluded.cuerpo;select 'ok';`);
const ve=u=>como(u,`select coalesce(string_agg(doc_id,',' order by doc_id),'') from documentos where coleccion='soporte';`),de=id=>q(`select cuerpo from documentos where cuenta_id='${I}' and coleccion='soporte' and doc_id='${id}'`)[0]?.cuerpo;
const T={asunto:'Ejemplo',estado:'enviado',mensajes:[{de:'cliente',txt:'Ejemplo',hora:'10:00'}]};
ok('antes, el reporte de un vendedor se rechaza',()=>falla(()=>manda(vend,'t0',T),/row-level/));
manda(dI,'viejo',T);for(let i=0;i<2;i++)psql(DB,['-f','sql/121-soporte-para-el-equipo.sql']);
ok('ventas y producción mandan el suyo, y queda a su nombre aunque digan otra cosa',()=>{manda(vend,'t1',{...T,autorUid:dI});manda(TAL,'t2',T);assert.equal(de('t1').autorUid,vend);assert.equal(de('t2').autorUid,TAL);});
ok('cada quien ve sólo los suyos; el administrador, todos los de su negocio',()=>{assert.equal(ve(vend),'t1');assert.equal(ve(TAL),'t2');assert.equal(ve(V2),'');assert.equal(ve(dI),'t1,t2,viejo');assert.equal(ve(ajeno).includes('t1'),false);});
ok('agrega un mensaje al suyo y sigue siendo suyo',()=>{manda(vend,'t1',{...T,mensajes:[...T.mensajes,{de:'cliente',txt:'Más',hora:'10:05'}]});assert.equal(de('t1').mensajes.length,2);assert.equal(de('t1').autorUid,vend);});
ok('no toca el de otra persona ni escribe en otro negocio',()=>{falla(()=>manda(V2,'t1',{...T,asunto:'Cambiado'}),/row-level/);falla(()=>manda(ajeno,'t9',T),/row-level/);assert.equal(de('t1').asunto,'Ejemplo');});
ok('Nuvoor contesta y la persona lo lee y lo cierra',()=>{como(ST,`update documentos set cuerpo=jsonb_set(jsonb_set(cuerpo,'{estado}','"esperando"'),'{mensajes}',(cuerpo->'mensajes')||'[{"de":"soporte","txt":"Listo","hora":"11:00"}]') where coleccion='soporte' and doc_id='t1';select 'ok';`);assert.equal(de('t1').estado,'esperando');assert.equal(de('t1').autorUid,vend);manda(vend,'t1',{...de('t1'),estado:'cerrado'});assert.equal(de('t1').estado,'cerrado');});
ok('lo del administrador y lo demás queda igual',()=>{manda(dI,'viejo',{...T,asunto:'B'});assert.equal(de('viejo').asunto,'B');falla(()=>como(TAL,`insert into documentos(cuenta_id,coleccion,doc_id,cuerpo) values('${I}','caja','x','{}');`),/row-level/);assert.equal(como(TAL,`with t as (delete from documentos where coleccion='soporte' returning 1) select count(*) from t;`),'0');});
console.log(bien+' bien');
