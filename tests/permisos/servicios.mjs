/* Un servicio de impresión con cada puesto y su propio acceso, contra la base de prueba (con el SQL 120, que ya está puesto):
   Ventas lo cotiza con la imagen del cliente, Diseño la revisa y hace su pre prensa, Producción sólo avanza. PIN_DB=nombre de la base. */
import {psql,DB} from '../pin-unico/negocios.mjs';
import * as A from './app.mjs';
const {T,zz,hasta,doc,I}=A;
psql(DB,['-f','sql/120-permisos-por-puesto.sql']);psql(DB,['-f','sql/121-soporte-para-el-equipo.sql']);
const cot=f=>doc('cotizaciones',f).cot;
const vista=async z=>{await z.e(()=>{NuvoorVista.abre({vista:'pedidos'});});for(let i=0;i<120;i++){const f=z.p.frames().find(f=>/imprenta\/index/.test(f.url()));if(f&&await f.evaluate(()=>!!document.querySelector('#main')?.innerText).catch(()=>0)){z.f=f;break;}await zz(200);}return z;};
const entra=async u=>vista(await A.entra(u,{W:390,H:844}));
const [V,D,P,ADM]=await Promise.all([entra(A.vend),entra(A.DIS),entra(A.TAL),entra(A.dI)]);
const imagen=(z,w=900,h=500)=>z.f.evaluateHandle(async(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#17365c';x.fillRect(0,0,w,h);x.fillStyle='#fff';x.fillRect(w*.1,h*.2,w*.3,h*.3);const b=await new Promise(r=>c.toBlob(r,'image/png'));return new File([b],'cliente.png',{type:'image/png'})},w,h);
const n=(z,k,...a)=>z.f.evaluate(async(k,...a)=>{const r=await IM.N[k](...a);return r&&typeof r==='object'?{ok:!!r.ok,error:r.error||'',folio:r.folio||''}:r},k,...a);
const S=(z,f)=>z.f.evaluate(f=>{const N=IM.N,g=N.de(f);if(!g)return null;const s=N.sigue(g);return {k:s.k,id:s.id,est:N.estDiseno(g),e:g.op&&g.op.estatus,ids:N.appsDe(g).map(a=>a.id)}},f);
const trae=(...L)=>Promise.all(L.map(z=>z.e(()=>NuvoorVista.traeCambios())));
const pp=(z,f,id)=>z.f.evaluate(async(f,id)=>{const N=IM.N,x=N.AS.uno(N.de(f),id),p=N.AS.propone(x.svc,x.a),r=await N.preprensa(f,id,Object.assign({art:x.a.art.id,w:x.a.ancho,h:x.a.alto},p),null,null);return {ok:!!r.ok,error:r.error||''}},f,id);
const cotiza=(z,pid,img,mas)=>z.f.evaluate(async(pid,img,mas)=>{const N=IM.N,M=N.M,q=N.nueva();q.cliente='Café Ejemplo';q.modo='impresion';q.svc={pid,st:M.svStDefault(pid)};q.desc=M.svDesc(pid,q.svc.st);if(img){const s=await N.B.subeArte(img);if(!s.art)return 'ERR '+s.error;N.AS.abierto(q)[0].art=s.art}M.guardaItemActivo(q);
  for(const x of mas||[]){const it=N.itemBlanco('impresion');it.svc={pid:x,st:M.svStDefault(x)};q.items.push(it)}N.guarda(q);const g=N.de(q.folio);const r=await N.asegura(g);return (r&&r.error)?'ERR '+r.error:(r&&r.folio)||q.folio},pid,img,mas);
/* 1 · Ventas cotiza con la imagen del cliente y confirma */
let f=await cotiza(V,'lona',await imagen(V,3000,1000),['copias']);await hasta(()=>doc('cotizaciones',f));
const c0=cot(f);T('la cotización sube con la imagen del cliente, su medida y sus pixeles',c0.items[0].apps[0]?.art?.px?.[0]===3000&&c0.items[0].apps[0].ancho===300&&c0.items[1].apps[0].no===true,[f,c0.items.map(i=>i.apps)]);
let r=await n(V,'confirma',f,{tipo:'anticipo',monto:20,forma:'Efectivo'});f=r.folio||f;await hasta(()=>cot(f).op);T('Ventas confirma',r.ok&&cot(f).op.estatus==='Pendiente',r);
await trae(D,P,ADM);let s=await S(D,f);T('le llega a Diseño: falta la pre prensa',s&&s.k==='preprensa'&&s.ids.length===1,s);
T('Diseño la ve en su lista',await D.f.evaluate(async f=>{IM.va('diseno');await new Promise(r=>setTimeout(r,400));return !!document.querySelector('#main [data-a=pedido][data-x="'+f+'"]')},f));
/* 2 · Diseño hace la pre prensa y libera */
r=await pp(D,f,s.ids[0]);await hasta(()=>cot(f).items[0].apps[0].pp);T('Diseño guarda la pre prensa con su acceso',r.ok&&cot(f).apps.concat(cot(f).items[0].apps).some(a=>a.pp&&a.art.ok),[r,cot(f).op.bitacora]);
r=await n(D,'libera',f);await hasta(()=>cot(f).op.diseno?.liberado);T('y libera a Producción',r.ok&&!!cot(f).op.diseno.liberado,r);
await trae(P,V);s=await S(P,f);T('Producción la recibe lista para imprimir',s.k==='producir'&&s.est==='liberado',s);
r=await n(P,'produce',f,'En impresión');await hasta(()=>cot(f).op.estatus==='En impresión');T('Producción avanza',r.ok&&cot(f).op.estatus==='En impresión',r);
r=await n(P,'noLleva',f,s.ids[0],true);T('Producción no cambia el diseño: la base no lo deja y se dice por qué',!r.ok&&!!r.error&&!cot(f).items[0].apps[0].no,r);
/* 3 · Un pedido de antes, sin nada de arte: Ventas sube la imagen desde el pedido; Diseño sigue */
let g=await cotiza(V,'tarjetas',null);await hasta(()=>doc('cotizaciones',g));r=await n(V,'confirma',g,{tipo:'anticipo',monto:20,forma:'Efectivo'});g=r.folio||g;await hasta(()=>cot(g).op);
A.x(`update documentos set cuerpo=jsonb_set(jsonb_set(cuerpo,'{cot,apps}','[]'),'{cot,items,0,apps}','[]'),actualizado=now() where cuenta_id='${I}' and coleccion='cotizaciones' and doc_id='${g}';`);
await trae(V,D,P,ADM);s=await S(D,g);T('un pedido de antes, sin empezar, pasa por Diseño',s.k==='artes'&&s.ids.length===2&&cot(g).items[0].apps.length===0,s);
const sube=async(z,f,id)=>{const im=await imagen(z);return z.f.evaluate(async(f,id,im)=>{const r=await IM.N.ponArte(f,id,im);return {ok:!!r.ok,error:r.error||''}},f,id,im)};
r=await sube(V,g,s.ids[0]);await hasta(()=>cot(g).items[0].apps.some(a=>a.art));T('Ventas sube la imagen desde el pedido',r.ok&&cot(g).items[0].apps.filter(a=>a.art).length===1,[r,cot(g).items[0].apps]);
await trae(D);r=await sube(D,g,s.ids[1]);await hasta(()=>cot(g).items[0].apps.every(a=>a.art));T('Diseño sube la otra',r.ok&&cot(g).items[0].apps.length===2&&cot(g).items[0].apps.every(a=>a.art),[r,cot(g).items[0].apps]);
for(const id of s.ids)r=await pp(D,g,id);await zz(400);await trae(D);T('las dos con pre prensa',(await S(D,g)).k==='liberar',await S(D,g));
/* 4 · Un pedido de antes que ya se imprime no regresa ni se atora */
let h=await cotiza(V,'vinil',null);await hasta(()=>doc('cotizaciones',h));r=await n(V,'confirma',h,{tipo:'anticipo',monto:20,forma:'Efectivo'});h=r.folio||h;await hasta(()=>cot(h).op);
A.x(`update documentos set cuerpo=jsonb_set(jsonb_set(jsonb_set(cuerpo,'{cot,apps}','[]'),'{cot,items,0,apps}','[]'),'{cot,op,estatus}','"En impresión"'),actualizado=now() where cuenta_id='${I}' and coleccion='cotizaciones' and doc_id='${h}';`);
await trae(P);s=await S(P,h);r=await n(P,'produce',h,'En aplicación');await hasta(()=>cot(h).op.estatus==='En aplicación');T('el que ya estaba en producción sigue su camino',s.k==='producir'&&s.est==='noaplica'&&r.ok&&cot(h).op.estatus==='En aplicación'&&cot(h).items[0].apps.length===0,[s,r]);
/* 5 · Diseño marca que no lleva */
let k=await cotiza(V,'routerMetro',null);await hasta(()=>doc('cotizaciones',k));r=await n(V,'confirma',k,{tipo:'anticipo',monto:20,forma:'Efectivo'});k=r.folio||k;await hasta(()=>cot(k).op);await trae(D,P);s=await S(D,k);r=await n(D,'noLleva',k,s.ids[0],true);await hasta(()=>cot(k).items[0].apps[0]?.no);await trae(P);
T('Diseño dice que no lleva y pasa a Producción',r.ok&&(await S(P,k)).k==='producir',[r,await S(P,k)]);
for(const [n,z] of [['Ventas',V],['Diseño',D],['Producción',P],['Administrador',ADM]]){const e=(z.er||[]).filter(x=>!/404|Failed to load/.test(x));T(n+' sin errores en la pantalla',!e.length,e.slice(0,3));}
await Promise.all([V,D,P,ADM].map(z=>z.b.close()));A.fin();
