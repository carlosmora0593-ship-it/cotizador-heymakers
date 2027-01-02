/* El visto bueno del cliente con cada puesto y su propio acceso, contra la base de prueba: queda en la base, los demás aparatos lo ven,
   y si el archivo cambia ya no vale. PIN_DB=nombre de la base. */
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

const hazla=async()=>{let f=await cotiza(V,'lona',await imagen(V,3000,1000));await hasta(()=>doc('cotizaciones',f));const r=await n(V,'confirma',f,{tipo:'anticipo',monto:20,forma:'Efectivo'});f=r.folio||f;await hasta(()=>cot(f).op);await trae(D,P,ADM);const s=await S(D,f);await pp(D,f,s.ids[0]);await hasta(()=>cot(f).items[0].apps[0].pp);await trae(V,D,P,ADM);return [f,s.ids[0]];};
const ap=f=>cot(f).items[0].apps[0].ap||{},vb=(z,f,id,v)=>n(z,'visto',f,[id],v);
const [f,id]=await hazla();let r,s=await S(V,f);T('después de la pre prensa toca pedir el visto bueno',s.k==='visto',s);
r=await vb(V,f,id,{k:'pide',medio:'WhatsApp'});await hasta(()=>ap(f).k==='pide');T('Ventas anota que se lo mandó al cliente, y queda en la base',r.ok&&ap(f).k==='pide'&&ap(f).medio==='WhatsApp',[r,ap(f)]);
r=await vb(P,f,id,{k:'si',quien:'Cliente de Ejemplo'});await zz(500);T('Producción no lo puede dar por autorizado: la base no lo deja y se dice',!r.ok&&!!r.error&&ap(f).k==='pide',[r,ap(f)]);
await trae(P);T('y su pantalla no se queda con algo que no se guardó',(await S(P,f)).k==='visto',await S(P,f));
await trae(V);r=await vb(V,f,id,{k:'si',quien:'Cliente de Ejemplo',medio:'WhatsApp',nota:'Todo bien'});await hasta(()=>ap(f).k==='si');T('Ventas registra el visto bueno con quién, cómo y cuándo',r.ok&&ap(f).k==='si'&&ap(f).quien==='Cliente de Ejemplo'&&!!ap(f).por&&/^\d{4}-\d\d-\d\d/.test(ap(f).fecha)&&JSON.stringify(cot(f).op.bitacora).includes('visto bueno'),[r,ap(f)]);
await trae(D,ADM);T('Diseño y el administrador lo ven en su aparato',(await S(D,f)).k==='liberar'&&(await S(ADM,f)).k==='liberar',[await S(D,f),await S(ADM,f)]);
r=await n(D,'libera',f);await hasta(()=>cot(f).op.diseno?.liberado);T('y Diseño libera',r.ok&&!!cot(f).op.diseno.liberado&&ap(f).k==='si',r);
/* cada puesto que sí puede, y el aparato atrasado */
const [g,ig]=await hazla();r=await vb(D,g,ig,{k:'si',quien:'Cliente de Ejemplo',medio:'En persona'});await hasta(()=>ap(g).k==='si');T('Diseño también lo registra',r.ok&&ap(g).k==='si',[r,ap(g)]);
r=await vb(V,g,ig,{k:'cambios',nota:'Más grande el logo'});await hasta(()=>ap(g).k==='cambios');await trae(D);s=await S(D,g);T('desde un aparato que no se había puesto al día, el cliente pide cambios: se guarda sobre lo último y regresa a Diseño',r.ok&&ap(g).k==='cambios'&&!(cot(g).op.diseno||{}).liberado&&['artes','preprensa','revisar','visto'].includes(s.k),[r,ap(g),s]);
const [h,ih]=await hazla();r=await vb(ADM,h,ih,{k:'sin',nota:'Cliente de siempre'});await hasta(()=>ap(h).k==='sin');T('el administrador libera sin él, y queda escrito quién lo decidió',r.ok&&ap(h).k==='sin'&&!!ap(h).por,[r,ap(h)]);
/* dos a la vez */
const [k,ik]=await hazla();const dos=await Promise.all([vb(V,k,ik,{k:'si',quien:'Cliente de Ejemplo'}),n(D,'nota',k,'Revisar color').catch(e=>({error:String(e)}))]);await zz(900);T('dos aparatos a la vez no se borran lo del otro, o el segundo lo avisa',ap(k).k==='si'&&(JSON.stringify(cot(k).op.bitacora).includes('Revisar color')||dos[1]&&!!dos[1].error),[dos,ap(k),cot(k).op.bitacora]);
/* sin internet */
const [m,im]=await hazla();await V.red(false);r=await Promise.race([vb(V,m,im,{k:'si',quien:'Cliente de Ejemplo'}),zz(25000).then(()=>({colgado:1}))]);T('sin internet lo dice, no lo da por guardado',!r.colgado&&(!!r.error||r.ok)&&ap(m).k!=='si',r);console.log('  sin internet:',JSON.stringify(r));await V.red(true);await zz(6000);console.log('  al volver:',ap(m).k||'(nada)');
for(const [n,z] of [['Ventas',V],['Diseño',D],['Producción',P],['Administrador',ADM]]){const e=(z.er||[]).filter(x=>!/404|Failed to (load|fetch)/.test(x));T(n+' sin errores en la pantalla',!e.length,e.slice(0,3));}
await Promise.all([V,D,P,ADM].map(z=>z.b.close()));A.fin();
