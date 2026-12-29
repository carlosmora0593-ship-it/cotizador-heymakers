// PDF: rollo, hoja, girado, espejo; zip; Excel; foto de teléfono acostada
import {b,p,f,ver,di,mal,zz,A1,fin} from './sv.mjs';import fs from 'fs';
await p.addScriptTag({content:fs.readFileSync(process.env.JSZIP,'utf8')});
const d64=fs.readFileSync(A1).toString('base64');
const R=await ver(async d64=>{const A=NuvoorArteSvc,bin=Uint8Array.from(atob(d64),c=>c.charCodeAt(0));const ex=new Uint8Array([0xFF,0xE1,0,34,0x45,0x78,0x69,0x66,0,0,0x4D,0x4D,0,42,0,0,0,8,0,1,1,0x12,0,3,0,0,0,1,0,6,0,0,0,0,0,0]);const foto=new Uint8Array(bin.length+36);foto.set(bin.subarray(0,2));foto.set(ex,2);foto.set(bin.subarray(2),38);
 const s=(await A.sube(new File([bin],'frente.jpg',{type:'image/jpeg'}))).art,t=(await A.sube(new File([foto],'foto.jpg',{type:'image/jpeg'}))).art;
 const g={folio:'PRUEBA',items:[],iAct:0,op:{folio:'OP-PRUEBA',estatus:'En diseño',diseno:{}}};const mete=(pid,st,pp,art)=>{const q=itemEnBlanco();q.modo='impresion';q.svc={pid,st:Object.assign(svStDefault(pid),st)};if(st.arm)q.svc.st.arm=st.arm;q.apps=[];g.items.push(q);return pp&&[q.id,pp,art]};
 const M=[mete('vinCorte',{w:12,h:7,q:10},{en:'rollo',sang:0,marcas:true,espejo:true,aj:'llenar',giro:0},s),mete('uvHoja',{arm:{on:true,w:14,h:8,n:20,cobra:'ocupa'}},{en:'sop',sang:2,marcas:true,aj:'llenar',giro:0},s),mete('vinil',{w:.6,h:1,q:1},{en:'una',sang:10,marcas:true,aj:'llenar',giro:90},s),mete('uvRigido',{w:30,h:30,q:1},{en:'una',sang:0,aj:'entero',giro:0,marcas:false},s),mete('uvRigido',{w:20,h:36,q:1},{en:'una',sang:0,aj:'llenar',giro:0,marcas:false},t),mete('lona',{w:6,h:2,q:1},{en:'una',sang:0,aj:'llenar',giro:0},s)];
 g.itemId=g.items[0].id;A.materializa(g);for(const [id,pp,art] of M){const x=A.lista(g).find(x=>x.it.id===id);x.a.art=Object.assign({},art,{ok:true});x.a.pp=Object.assign({art:art.id},pp)}
 const L=A.lista(g),pd=await A.pdf(g,L.slice(0,5)),big=await A.pdf(g,L.slice(5));const b64=async b=>{const u=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(s)};
 guardadas.push(Object.assign(g,{cliente:'Ejemplo',fecha:hoyISO(),estado:'confirmada'}));g.op.diseno.liberado=hoyISO();let z=null;const d0=descargaBlob;descargaBlob=async(b,n)=>{z=[n,Object.keys((await JSZip.loadAsync(b)).files)]};await zipDisenos('PRUEBA');descargaBlob=d0;guardadas.pop();
 return {px:[s.px,t.px],pdf:await b64(pd.blob),big:[big.esc,big.nombre],z}},d64);
fs.writeFileSync('/tmp/p4.pdf',Buffer.from(R.pdf,'base64'));console.log(JSON.stringify([R.px,R.big,R.z]));
di('foto de teléfono derecha',R.px[1][0]===1111&&R.px[1][1]===2000,R.px);di('lona de 6 m a escala',R.big[0]===10&&/escala/.test(R.big[1]),R.big);di('zip con originales y PDF',R.z&&R.z[1].filter(x=>/\.jpg$/.test(x)).length===6&&R.z[1].some(x=>/imprimir.*\.pdf$/.test(x))&&!R.z[1].some(x=>/tecnica|undefined|pts/.test(x)),R.z);
await fin();
