// Todos los servicios: medida, análisis, acomodo y PDF; el precio y el consumo no cambian
import {b,p,f,er,ver,di,mal,zz,A1,fin} from './sv.mjs';import fs from 'fs';
const d64=fs.readFileSync(A1).toString('base64');
const R=await ver(async d64=>{const S=[],bin=Uint8Array.from(atob(d64),c=>c.charCodeAt(0)),A=NuvoorArteSvc;const s=await A.sube(new File([bin],'frente.jpg',{type:'image/jpeg'}));
 const prods=svCat().secciones.flatMap(s=>s.prods||[]);const guarda=JSON.stringify(cat.insumos.map(i=>i.existencia));
 for(const pid of prods){try{const q=itemEnBlanco();q.modo='impresion';q.svc={pid,st:svStDefault(pid)};const c0=calcUno(cotDeItem({},q)).total;const cons0=typeof consumoPedido==='function'?JSON.stringify(consumoPedido({items:[q]})):'';
  const g={folio:'X',items:[q],itemId:q.id,iAct:0,apps:q.apps,modo:'impresion',svc:q.svc};A.materializa(g);const L=A.lista(g);L.forEach(x=>{x.a.art=JSON.parse(JSON.stringify(s.art));delete x.a.no;});A.materializa(g);
  const out=[];for(const x of L){if(!(x.a.ancho>0&&x.a.alto>0)){x.a.med={w:30,h:20};x.a.ancho=30;x.a.alto=20}const l=A.lugares(x.svc,x.a),pp=A.propone(x.svc,x.a),an=A.analiza(x.a,{pp}),z=A.arma(x.svc,x.a,pp);
   for(const k of l.L){const z2=A.arma(x.svc,x.a,Object.assign({},pp,{en:k[0]}));if(!z2||(!z2.no&&!(z2.W>0&&z2.H>0&&z2.C.length)))S.push(['mal',pid,k[0]]);if(z2&&!z2.no)for(const c of z2.C)if(c.x<-.01||c.y<-.01||c.x+c.w>z2.W+.02||c.y+c.h>z2.H+.02){S.push(['se sale',pid,k[0],JSON.stringify([c,z2.W,z2.H])]);break}}
   x.a.pp=Object.assign({art:x.a.art.id},pp);x.a.art.ok=true;out.push([x.a.sv,x.a.ancho+'x'+x.a.alto,pp.en,A.dice(x.a,pp,z),an.ppp]);}
  const c1=calcUno(cotDeItem({},g.items[0])).total;if(c0!==c1)S.push(['precio',pid,c0,c1]);if(cons0&&cons0!==JSON.stringify(consumoPedido({items:g.items})))S.push(['consumo',pid]);
  const t=performance.now(),pd=await A.pdf(g,A.lista(g));out.push(pd?Math.round(pd.blob.size/1024)+'kb esc'+pd.esc+' '+Math.round(performance.now()-t)+'ms':'SIN PDF');if(!pd)S.push(['sin pdf',pid]);S.push(['·',pid,JSON.stringify(out)]);
 }catch(e){S.push(['EXC',pid,e.stack.slice(0,300)])}}return S},d64);
R.filter(x=>x[0]==='·').forEach(x=>console.log(x.slice(1).join(' ')));const malos=R.filter(x=>x[0]!=='·');di('los servicios',!malos.length,malos);di('27',R.filter(x=>x[0]==='·').length===27,R.length);
await fin();
