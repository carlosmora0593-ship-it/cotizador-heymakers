// Los archivos del cliente, sin pantallas: qué es cada uno, qué se guarda, cómo se mide y con qué se imprime. EJ=carpeta de ejemplos
import {b,p,f,er,ver,di,mal,zz,fin} from './sv.mjs';import fs from 'fs';
const EJ=process.env.EJ+'/',d64=n=>fs.readFileSync(EJ+n).toString('base64');
await ver(()=>{window.b64=async b=>{const u=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(s)};
 window.haz=(n,d,t)=>new File([Uint8Array.from(atob(d),c=>c.charCodeAt(0))],n,{type:t||''});window.S={}});
const sube=async(n,o,t)=>{const r=await ver(async(n,d,o,t)=>{const r=await NuvoorArchivo.sube(haz(n,d,t),o);S[n]=r;const q=JSON.parse(JSON.stringify(r,(k,v)=>k==='url'?String(v).slice(0,20):v));return q},n,d64(n),o||null,t||'');return r};
const J=JSON.stringify,cerca=(a,b,t=.02)=>Math.abs(a-b)<=t;
let r=await sube('tarjeta.pdf',{dos:true});let a=r.art;di('tarjeta: corte 9×5 con su sangrado',a&&cerca(a.pdf.w,9)&&cerca(a.pdf.h,5)&&cerca(a.pdf.bl,.3)&&a.pdf.n===2&&a.pdf.ppi===null&&!a.pdf.plano,r);di('trae la vuelta con el mismo original',r.vuelta&&r.vuelta.pdf.pag===2&&r.vuelta.orig.id===a.orig.id&&r.vuelta.id!==a.id,r.vuelta);console.log(J(a));
r=await sube('lona-foto.pdf');di('foto pobre medida',r.art&&cerca(r.art.pdf.ppi,25,1),r);r=await sube('lona-buena.pdf');di('foto buena medida',r.art&&cerca(r.art.pdf.ppi,127,2),r);
r=await sube('girado.pdf');di('girado: 30×20',r.art&&cerca(r.art.pdf.w,30)&&cerca(r.art.pdf.h,20)&&r.art.pdf.rot===90,r);
r=await sube('protegido.pdf');di('protegido se ve',r.art&&r.art.pdf&&r.art.pdf.plano===true,r);r=await sube('contrasena.pdf');di('con contraseña se guarda',r.art&&r.art.cerrado==='PDF'&&/contraseña/.test(r.art.porque),r);
r=await sube('logo.ai');di('Illustrator se ve',r.art&&r.art.pdf&&r.art.alfa===true&&/pdf/.test(r.art.orig.tipo),r);r=await sube('sin-pdf.ai');di('Illustrator sin PDF',r.art&&r.art.cerrado==='AI',r);
r=await sube('logo.svg');di('svg',r.art&&r.art.svg&&cerca(r.art.px[0]/r.art.px[1],1.5),r);
for(const n of ['cliente.cdr','gorra.dst','folleto.psd','roto.pdf']){r=await sube(n);di(n+' se guarda como llegó',r.art&&r.art.cerrado&&r.art.orig&&r.art.tipo==='image/png',r)}
for(const [n,x] of [['pesado.pdf',/máximo son 20 MB/],['virus.exe',/no se puede subir/],['vacio.pdf',/vacío|no se puede/]]){r=await sube(n);di(n+' no entra',!r.art&&x.test(r.error),r)}
r=await sube('playera.png',null,'image/png');di('png: original y copia',r.art&&r.art.px[0]===4000&&r.art.orig&&r.art.alfa,r);
r=await sube('cuatro.pdf');di('4 páginas',r.art.pdf.n===4,r);r=await ver(async()=>{const r=await NuvoorArchivo.otraPagina(S['cuatro.pdf'].art,3);return r},0);di('otra página sin volver a subir',r.art&&r.art.pdf.pag===3&&(await ver(i=>S['cuatro.pdf'].art.orig.id===i,r.art.orig.id)),r.error);
// el PDF para imprimir
const pdf=async(pid,st,n,pp,nom)=>{const r=await ver(async(pid,st,n,pp)=>{const A=NuvoorArteSvc,g={folio:'P',items:[],iAct:0,op:{folio:'OP-P',estatus:'En diseño',diseno:{}}},q=itemEnBlanco();q.modo='impresion';q.svc={pid,st:Object.assign(svStDefault(pid),st)};q.apps=[];g.items=[q];g.itemId=q.id;A.materializa(g);const x=A.lista(g)[0];x.a.art=Object.assign({},S[n].art,{ok:true});A.nombra(x.a,x.svc,'f',false);const an=A.analiza(x.a,{pp}),pr=A.propone(x.svc,x.a);x.a.pp=Object.assign({},pr,pp,{art:x.a.art.id});const e=A.encaja(x.a,x.a.pp,x.a.art.px),f=await A.pdf(g,A.lista(g));return {an,pr,e,m:[x.a.ancho,x.a.alto],pdf:f&&await b64(f.blob)}},pid,st,n,pp);if(r.pdf)fs.writeFileSync('/tmp/ar-'+nom+'.pdf',Buffer.from(r.pdf,'base64'));return r};
r=await pdf('tarjetas',{},'tarjeta.pdf',{sang:3,marcas:true,en:'una'},'tarjeta');di('tarjeta no se agranda: usa su sangrado',cerca(r.e.iw,9.6)&&cerca(r.e.ih,5.6),r.e);di('dice vectorial',/cualquier medida/.test(r.an.V[0].t)&&/3 mm de sangrado/.test(J(r.an.V)),r.an);
r=await pdf('lona',{w:2,h:1},'lona-foto.pdf',{en:'una',sang:0},'lona');di('lona borrosa',r.an.nit==='no'&&r.an.ppp===13,r.an);
r=await pdf('uvRigido',{w:60,h:40,q:1},'girado.pdf',{en:'una',sang:0},'girado');r=await pdf('uvRigido',{w:9,h:5,q:1},'protegido.pdf',{en:'una',sang:3},'protegido');di('protegido avisa',/300 puntos/.test(J(r.an.V)),r.an);
r=await pdf('uvRigido',{w:30,h:20,q:1},'logo.svg',{en:'una',sang:0},'svg');r=await pdf('uvRigido',{w:24,h:16,q:4},'logo.ai',{en:'una',sang:0,giro:90,aj:'entero'},'ai');
const F=await ver(async()=>{const o={};for(const [n,l] of [['tarjeta.pdf',3000],['playera.png',9000],['logo.svg',5000],['lona-buena.pdf',20000]]){const c=await NuvoorArchivo.fuente(S[n].art,l);o[n]=[c.width,c.height]}return o});console.log(J(F));di('fuente a la medida',F['tarjeta.pdf'][0]===3000&&F['playera.png'][0]===4000&&F['logo.svg'][0]===5000&&F['lona-buena.pdf'][0]*F['lona-buena.pdf'][1]<=48.2e6,F);
await fin();
