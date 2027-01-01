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
const sube=async(z,f,id)=>{const im=await imagen(z);return z.f.evaluate(async(f,id,im)=>{const s=await IM.N.subeArte(f,id,im);if(!s.art)return {ok:false,error:s.error};const r=await IM.N.ponArte(f,id,s);return {ok:!!r.ok,error:r.error||''}},f,id,im)};
r=await sube(V,g,s.ids[0]);await hasta(()=>cot(g).items[0].apps.some(a=>a.art));T('Ventas sube la imagen desde el pedido',r.ok&&cot(g).items[0].apps.filter(a=>a.art).length===1,[r,cot(g).items[0].apps]);
await trae(D);r=await sube(D,g,s.ids[1]);await hasta(()=>cot(g).items[0].apps.every(a=>a.art));T('Diseño sube la otra',r.ok&&cot(g).items[0].apps.length===2&&cot(g).items[0].apps.every(a=>a.art),[r,cot(g).items[0].apps]);
for(const id of s.ids)r=await pp(D,g,id);await zz(400);await trae(D);T('las dos con pre prensa: sigue el visto bueno del cliente',(await S(D,g)).k==='visto',await S(D,g));
/* 4 · Un pedido de antes que ya se imprime no regresa ni se atora */
let h=await cotiza(V,'vinil',null);await hasta(()=>doc('cotizaciones',h));r=await n(V,'confirma',h,{tipo:'anticipo',monto:20,forma:'Efectivo'});h=r.folio||h;await hasta(()=>cot(h).op);
A.x(`update documentos set cuerpo=jsonb_set(jsonb_set(jsonb_set(cuerpo,'{cot,apps}','[]'),'{cot,items,0,apps}','[]'),'{cot,op,estatus}','"En impresión"'),actualizado=now() where cuenta_id='${I}' and coleccion='cotizaciones' and doc_id='${h}';`);
await trae(P);s=await S(P,h);r=await n(P,'produce',h,'En aplicación');await hasta(()=>cot(h).op.estatus==='En aplicación');T('el que ya estaba en producción sigue su camino',s.k==='producir'&&s.est==='noaplica'&&r.ok&&cot(h).op.estatus==='En aplicación'&&cot(h).items[0].apps.length===0,[s,r]);
/* 5 · Diseño marca que no lleva */
let k=await cotiza(V,'routerMetro',null);await hasta(()=>doc('cotizaciones',k));r=await n(V,'confirma',k,{tipo:'anticipo',monto:20,forma:'Efectivo'});k=r.folio||k;await hasta(()=>cot(k).op);await trae(D,P);s=await S(D,k);r=await n(D,'noLleva',k,s.ids[0],true);await hasta(()=>cot(k).items[0].apps[0]?.no);await trae(P);
T('Diseño dice que no lleva y pasa a Producción',r.ok&&(await S(P,k)).k==='producir',[r,await S(P,k)]);
/* 6 · Ventas sube el PDF del cliente; Diseño lo ve, le hace su pre prensa y Producción lo baja como llegó. Un CDR espera la versión lista. */
const EJ=process.env.EJ;if(EJ){const {readFileSync}=await import('node:fs'),arch=(z,n)=>z.f.evaluateHandle((d,n)=>new File([Uint8Array.from(atob(d),c=>c.charCodeAt(0))],n),readFileSync(EJ+'/'+n).toString('base64'),n);
  const subeF=async(z,f,id,n)=>z.f.evaluate(async(f,id,x)=>{const s=await IM.N.subeArte(f,id,x);if(!s.art)return {ok:false,error:s.error};const r=await IM.N.ponArte(f,id,s);return {ok:!!r.ok,error:r.error||''}},f,id,await arch(z,n));
  let q=await cotiza(V,'tarjetas',null);await hasta(()=>doc('cotizaciones',q));const caro=x=>JSON.stringify([x._total,x._unit,x.items.map(i=>i.svc)]),c1=caro(cot(q));r=await n(V,'confirma',q,{tipo:'anticipo',monto:20,forma:'Efectivo'});q=r.folio||q;await hasta(()=>cot(q).op);let ids=(await S(V,q)).ids;
  r=await subeF(V,q,ids[0],'tarjeta.pdf');await hasta(()=>cot(q).items[0].apps.filter(a=>a.art).length===2);let ap=cot(q).items[0].apps;T('Ventas sube un PDF de dos páginas: quedan frente y vuelta con un solo original',r.ok&&ap.length===2&&ap.every(a=>a.art.pdf&&a.art.orig)&&ap[0].art.orig.id===ap[1].art.orig.id,[r,ap]);
  T('el original quedó completo en la carpeta de su negocio',ap[0].art.orig.id.startsWith(I+'/')&&A.archivos.get(ap[0].art.orig.id).b.equals(readFileSync(EJ+'/tarjeta.pdf')),ap[0].art.orig);
  await trae(D,P);for(const id of ids)r=await pp(D,q,id);await hasta(()=>cot(q).items[0].apps.every(a=>a.pp));r=await n(D,'libera',q);await hasta(()=>cot(q).op.diseno?.liberado);await trae(P);T('Diseño hace la pre prensa del PDF y libera',r.ok&&(await S(P,q)).k==='producir',r);
  const im=await P.e(async f=>{const g=guardadas.find(x=>x.folio===f),r=await NuvoorArteSvc.pdf(g,NuvoorArteSvc.lista(g));return r&&[r.nombre,(await r.blob.arrayBuffer()).byteLength]},q);T('Producción arma el PDF para imprimir',im&&im[1]>1500&&im[1]<60000,im);T('el precio no se movió',caro(cot(q))===c1,[c1,caro(cot(q))]);
  let c=await cotiza(V,'lona',null);await hasta(()=>doc('cotizaciones',c));r=await n(V,'confirma',c,{tipo:'anticipo',monto:20,forma:'Efectivo'});c=r.folio||c;await hasta(()=>cot(c).op);ids=(await S(V,c)).ids;r=await subeF(V,c,ids[0],'cliente.cdr');await hasta(()=>cot(c).items[0].apps[0]?.art);await trae(D);s=await S(D,c);T('un CDR se guarda y Diseño sabe qué sigue',r.ok&&s.k==='preprensa'&&cot(c).items[0].apps[0].art.cerrado==='CDR',[r,s]);
  r=await subeF(D,c,ids[0],'lona-buena.pdf');await hasta(()=>cot(c).items[0].apps[0].art.pdf);const a=cot(c).items[0].apps[0].art;T('Diseño sube la versión lista y se conserva el del cliente',r.ok&&a.version===2&&a.cliente?.nombre==='cliente.cdr'&&A.archivos.has(a.cliente.id),[r,a]);
  await trae(P);r=await subeF(P,c,ids[0],'logo.svg');T('Producción no cambia el archivo',!r.ok&&!!r.error&&cot(c).items[0].apps[0].art.nombre==='lona-buena.pdf',r);
  /* el espacio: sin el SQL 122 cuenta su carpeta; con él, lo dice la base */
  let e=await V.e(async()=>{const b=await ASSETS.espacio();return b});T('sin el SQL 122 cuenta la carpeta del negocio',e&&e.usado>2e6&&e.queda<200*1048576,e);psql(DB,['-f','sql/122-espacio-de-archivos.sql']);psql(DB,['-c',"insert into storage.objects(bucket_id,name,metadata) values ('disenos','"+I+"/1.pdf','{\"size\":104857600}')"]);e=await V.e(()=>ASSETS.espacio());T('con el SQL 122 lo dice la base',e&&e.usado===104857600&&e.queda===300*1048576,e);
  psql(DB,['-c',"insert into storage.objects(bucket_id,name,metadata) values ('disenos','"+I+"/2.pdf','{\"size\":524288000}')"]);r=await V.e(async d=>{NuvoorArchivo.olvida();const s=await NuvoorArchivo.sube(new File([Uint8Array.from(atob(d),c=>c.charCodeAt(0))],'otra.pdf'));return s},readFileSync(EJ+'/girado.pdf').toString('base64'));T('sin espacio guarda la copia ligera y lo dice',r.art&&r.art.sinOrig&&!r.art.orig,r);
}
for(const [n,z] of [['Ventas',V],['Diseño',D],['Producción',P],['Administrador',ADM]]){const e=(z.er||[]).filter(x=>!/404|Failed to load/.test(x));T(n+' sin errores en la pantalla',!e.length,e.slice(0,3));}
await Promise.all([V,D,P,ADM].map(z=>z.b.close()));A.fin();
