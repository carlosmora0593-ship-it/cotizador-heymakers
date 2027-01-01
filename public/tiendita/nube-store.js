/* Store y la nube (dic 2026).
   Varios aparatos cobran a la vez sobre el mismo catálogo. Antes cada uno subía el suyo completo y el último borraba lo del otro.
   Aquí cada aparato recuerda cómo estaba la nube la última vez que la vio (la base) y sólo aporta lo que él cambió:
   - la existencia se suma o se resta, nunca se encima;
   - precio, nombre y demás datos se mezclan campo por campo;
   - se escribe sólo si la nube sigue como se leyó; si otro aparato guardó en medio, se vuelve a leer y a mezclar. */
(function(g){'use strict';
const r3=x=>Math.round((Number(x)||0)*1000)/1000,copia=x=>JSON.parse(JSON.stringify(x??null)),APARTE=new Set(['stock','updatedAt']);
/* un valor en corto: las fotos no se guardan dos veces en el aparato */
function corto(v){if(v===undefined||v===null||v==='')return '';const s=typeof v==='string'?v:JSON.stringify(v);if(s.length<13)return s;let h=2166136261,k=5381;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);h=Math.imul(h^c,16777619);k=(k*33+c)|0;}return '#'+s.length.toString(36)+(h>>>0).toString(36)+(k>>>0).toString(36);}
/* la base: por producto, su existencia y cada dato en corto */
function base(productos){const k=[],ix={},p={};for(const x of productos||[]){const v=[];for(const c of Object.keys(x)){if(APARTE.has(c)||c==='id')continue;if(!(c in ix)){ix[c]=k.length;k.push(c);}v[ix[c]]=corto(x[c]);}p[x.id]=[r3(x.stock),v.map(z=>z??'')];}return {k,p};}
function deBase(b,id,c){const e=b?.p?.[id];if(!e)return undefined;if(c==='stock')return e[0];const i=b.k.indexOf(c);return i<0?'':e[1][i]??'';}
const campos=(...xs)=>[...new Set(xs.flatMap(x=>Object.keys(x)))].filter(c=>c!=='id'&&!APARTE.has(c));
/* ¿este producto cambió aquí desde la base? */
function cambio(x,b){if(!b?.p?.[x.id])return true;return r3(x.stock)!==deBase(b,x.id,'stock')||campos(x).concat(b.k).some(c=>corto(x[c])!==deBase(b,x.id,c));}
const nuevo=(a,b)=>String(a?.updatedAt||'')>String(b?.updatedAt||'');
function mezclaUno(l,r,b){
 if(!b?.p?.[l.id])return copia(l.sample||!nuevo(l,r)?r:l);
 const m=copia(r);let mio=false;
 for(const c of campos(l,r)){const bv=deBase(b,l.id,c),dl=corto(l[c])!==bv,dr=corto(r[c])!==bv;if(dl&&(!dr||nuevo(l,r))){mio=true;if(l[c]===undefined)delete m[c];else m[c]=copia(l[c]);}}
 const d=r3((Number(l.stock)||0)-deBase(b,l.id,'stock'));if(d){mio=true;m.stock=Math.max(0,r3((Number(r.stock)||0)+d));}
 if(m.kind==='servicio')m.stock=0;
 if(mio&&nuevo(l,r))m.updatedAt=l.updatedAt;
 return m;
}
/* lo de aquí + lo de la nube. Los de ejemplo sin tocar nunca se agregan a un negocio que ya tiene catálogo. */
function productos(aqui,nube,b){
 const R=new Map((nube||[]).map(p=>[p.id,p])),hay=R.size>0,out=[];
 for(const l of aqui||[]){const r=R.get(l.id);if(r){out.push(mezclaUno(l,r,b));R.delete(l.id);}else if(!(hay&&l.sample&&!l.deleted&&!b?.p?.[l.id]))out.push(l);}
 return out.concat([...R.values()].map(copia));
}
function porId(a,b){const m=new Map();for(const x of [...(a||[]),...(b||[])])if(x?.id&&!m.has(x.id))m.set(x.id,x);return [...m.values()];}
/* compras, proveedores y citas: por elemento. Si los dos lo cambiaron, manda el que ya terminó. */
const FIN=new Set(['recibida','atendida','cancelada','no_asistio']);
function lista(aqui,nube,b){
 const R=new Map((nube||[]).map(x=>[x.id,x])),out=[];
 for(const l of aqui||[]){const r=R.get(l.id);if(!r){out.push(l);continue;}R.delete(l.id);const h=b?.[l.id],dl=h===undefined?corto(l)!==corto(r):corto(l)!==h,dr=h===undefined||corto(r)!==h;out.push(dl&&(!dr||!FIN.has(r.state))?l:copia(r));}
 return out.concat([...R.values()].map(copia));
}
const huellas=xs=>Object.fromEntries((xs||[]).map(x=>[x.id,corto(x)]));
function unicos(ps){const m=new Map();for(const p of ps||[]){const k=String(p.name||'').trim().toLowerCase(),y=m.get(k);if(!y)m.set(k,p);else if(!y.phone&&p.phone)y.phone=p.phone;}return [...m.values()];}
/* lo de Costos (gastos del mes, comisión, lo que lleva cada producto): dato por dato, así un aparato puede cambiar la renta y otro la luz */
const MAPAS=new Set(['gastos','extra','hecho','vecino','ins','it','iva']);
function hojas(k){const o={};for(const c of Object.keys(k||{})){if(c==='t')continue;if(MAPAS.has(c)){for(const z of Object.keys(k[c]||{}))o[c+'/'+z]=k[c][z];}else o[c]=k[c];}return o;}
const huellaCostos=k=>Object.fromEntries(Object.entries(hojas(k)).map(([c,v])=>[c,corto(v)]).filter(x=>x[1]!==''));
function costos(aqui,nube,b){
 const L=hojas(aqui),R=hojas(nube),mas=String(aqui?.t||'')>String(nube?.t||''),m={};
 for(const c of new Set([...Object.keys(L),...Object.keys(R)])){
  const h=b?.[c]??'',dl=corto(L[c])!==h,dr=corto(R[c])!==h,v=dl&&(!dr||mas)?L[c]:R[c];if(v===undefined)continue;
  const i=c.indexOf('/');if(i<0)m[c]=copia(v);else (m[c.slice(0,i)]||={})[c.slice(i+1)]=copia(v);}
 const t=mas?aqui.t:nube?.t;if(t)m.t=t;return m;
}
/* importe de un renglón y de la cuenta, a centavos (igual que en la factura) */
const cent=n=>Math.round((Number(n)||0)*100+1e-7)/100,total=ls=>cent((ls||[]).reduce((a,l)=>a+cent(l.price*l.qty),0));
/* lo que se guarda en el aparato cuando ya no cabe todo: lo pendiente siempre; de lo que ya está en la nube, sólo lo reciente */
function recorta(app,dias){const d=new Date(Date.now()-dias*864e5).toISOString();return {...app,sales:app.sales.filter(s=>!s.nube||s.createdAt>=d||s.shiftId===app.activeShift),inventoryMoves:app.inventoryMoves.slice(0,dias*20),nube:{...(app.nube||{}),desde:null}};}

const DOC='documentos',CAT='catalogo-tiendita',OPE='compras-citas-tiendita',CAJA='turnos-tiendita',COS='costos-tiendita',TANTO=1000;
/* Lee y sube. «t» trae: cliente(), cuenta(), app(), nid(), guarda(cambió), caja(cuerpo), puedeCaja() */
function crear(t){
 const vis={};let completa='',fila=Promise.resolve();
 const est=()=>{const a=t.app();a.nube||={};return a.nube;};
 const ok=r=>{if(r.error)throw r.error;return r.data;};
 const de=c=>t.cliente().from(DOC).select(c).eq('cuenta_id',t.cuenta());
 const sigue=c=>{if(t.cuenta()!==c)throw Error('La cuenta cambió.');};
 const turno=f=>{const p=fila.then(f,f);fila=p.catch(()=>{});return p;};

 function llegaCatalogo(row){
  const a=t.app(),n=est(),c=row.cuerpo||{},dichos=new Set(c.escritos||[]),mio=(n.enviado||[]).filter(e=>dichos.has(e.id)).pop();
  /* si lo último que mandé sí llegó aunque no me contestaran, ésa es la base: así no se resta dos veces */
  const b=mio?mio.b:n.base;if(mio)n.enviado=[];
  const antes=JSON.stringify([a.products,a.inventoryMoves.length]);
  if(Array.isArray(c.products)){a.products=productos(a.products,c.products,b);a.inventoryMoves=porId(a.inventoryMoves,c.inventoryMoves).sort((x,y)=>String(y.createdAt).localeCompare(String(x.createdAt)));n.base=base(c.products);}
  vis.cat={act:row.actualizado,cuerpo:{...c,products:undefined,inventoryMoves:undefined},movs:new Set((c.inventoryMoves||[]).map(m=>m.id))};
  return antes!==JSON.stringify([a.products,a.inventoryMoves.length]);
 }
 function llegaOperacion(row){
  const a=t.app(),n=est(),c=row.cuerpo||{},b=n.ope||{},antes=JSON.stringify([a.purchases,a.suppliers,a.appointments]);
  a.purchases=lista(a.purchases,c.purchases,b.c);a.appointments=lista(a.appointments,c.appointments,b.a);a.suppliers=unicos(lista(a.suppliers,c.suppliers,b.p));
  n.ope={c:huellas(c.purchases),a:huellas(c.appointments),p:huellas(c.suppliers)};vis.ope={act:row.actualizado};
  return antes!==JSON.stringify([a.purchases,a.suppliers,a.appointments]);
 }
 function llegaCostos(row){
  const a=t.app(),n=est(),c=row.cuerpo?.costos||{},antes=JSON.stringify(Object.entries(huellaCostos(a.costos)).sort());
  a.costos=costos(a.costos||{},c,n.cos);n.cos=huellaCostos(c);vis.cos={act:row.actualizado};
  return antes!==JSON.stringify(Object.entries(huellaCostos(a.costos)).sort());
 }
 async function traeVentas(cta){
  const a=t.app(),n=est(),ya=new Map(a.sales.map(s=>[s.id,s]));let cambio=false,max=n.desde||'',visto=0;
  const mete=rows=>{let nuevas=0;for(const r of rows){if(r.actualizado>max)max=r.actualizado;const s=r.cuerpo?.sale;if(!s?.id||!String(r.doc_id).startsWith('TND-'))continue;const l=ya.get(s.id);if(l){if(!l.nube){l.nube=1;nuevas++;}}else{const z={...s,nube:1};ya.set(s.id,z);a.sales.push(z);cambio=true;nuevas++;}}return nuevas;};
  if(!n.desde){let ult='';for(;;){const rows=ok(await de('doc_id,cuerpo,actualizado').eq('coleccion','ventas').gt('doc_id',ult).order('doc_id',{ascending:true}).limit(TANTO));sigue(cta);if(!rows.length)break;mete(rows);ult=rows[rows.length-1].doc_id;}}
  else{let d=new Date(new Date(n.desde)-3e5).toISOString();const vistos=new Set();for(;;){const rows=ok(await de('doc_id,cuerpo,actualizado').eq('coleccion','ventas').gte('actualizado',d).order('actualizado',{ascending:true}).limit(TANTO));sigue(cta);const frescas=rows.filter(r=>!vistos.has(r.doc_id));if(!frescas.length)break;frescas.forEach(r=>vistos.add(r.doc_id));mete(frescas);d=rows[rows.length-1].actualizado;}}
  n.desde=max||null;if(cambio)a.sales.sort((x,y)=>y.createdAt.localeCompare(x.createdAt));return cambio;
 }
 async function lee(){
  const cta=t.cuenta();if(vis.cta!==cta){completa='';for(const k in vis)delete vis[k];vis.cta=cta;}
  const actas=ok(await de('coleccion,doc_id,actualizado').in('coleccion',['inventario','caja']).in('doc_id',[CAT,OPE,CAJA,COS]));sigue(cta);
  const uno=async(col,id,k)=>{const m=actas.find(r=>r.coleccion===col&&r.doc_id===id);if(!m){vis[k]=null;return null;}if(vis[k]?.act===m.actualizado)return null;const r=ok(await de('cuerpo,actualizado').eq('coleccion',col).eq('doc_id',id).maybeSingle());sigue(cta);return r;};
  let c=false;const cat=await uno('inventario',CAT,'cat');if(cat)c=llegaCatalogo(cat)||c;
  const ope=await uno('inventario',OPE,'ope');if(ope)c=llegaOperacion(ope)||c;
  const cos=await uno('inventario',COS,'cos');if(cos)c=llegaCostos(cos)||c;
  const caja=await uno('caja',CAJA,'caja');if(caja){vis.caja={act:caja.actualizado,txt:JSON.stringify(t.caja(caja.cuerpo))};c=true;}
  c=await traeVentas(cta)||c;completa=cta;t.guarda(c);return c;
 }
 /* escribe un documento sólo si sigue como lo leí; si no, false */
 async function escribe(col,id,k,cuerpo){
  const cta=t.cuenta(),q=t.cliente().from(DOC);let r;
  if(vis[k]?.act)r=await q.update({cuerpo}).eq('cuenta_id',cta).eq('coleccion',col).eq('doc_id',id).eq('actualizado',vis[k].act).select('actualizado');
  else r=await q.insert({cuenta_id:cta,coleccion:col,doc_id:id,cuerpo}).select('actualizado');
  if(r.error){if(r.error.code==='23505')return false;throw r.error;}sigue(cta);
  if(!r.data?.length)return false;vis[k]={...(vis[k]||{}),act:r.data[0].actualizado};return true;
 }
 async function conMezcla(f){for(let i=0;i<8;i++){if(await f())return;await new Promise(z=>setTimeout(z,60+Math.random()*240*(i+1)));await lee();}throw Error('Otro aparato está guardando. Se vuelve a intentar solo.');}
 async function subeCatalogo(){
  const a=t.app(),n=est();
  if(vis.cat&&!a.products.some(p=>cambio(p,n.base))&&!a.inventoryMoves.some(m=>!vis.cat.movs.has(m.id)))return true;
  const id=t.nid(),ps=copia(a.products),mv=copia(a.inventoryMoves),b=base(ps);
  n.enviado=[...(n.enviado||[]),{id,b}].slice(-3);t.guarda(false);
  const cuerpo={...(vis.cat?.cuerpo||{}),products:ps,inventoryMoves:mv,escritos:[...(vis.cat?.cuerpo?.escritos||[]),id].slice(-60),updatedAt:new Date().toISOString()};
  if(!await escribe('inventario',CAT,'cat',cuerpo))return false;
  n.base=b;n.enviado=[];vis.cat.cuerpo={...cuerpo,products:undefined,inventoryMoves:undefined};vis.cat.movs=new Set(mv.map(m=>m.id));return true;
 }
 async function subeOperacion(){
  const a=t.app(),n=est(),c={purchases:copia(a.purchases),suppliers:copia(a.suppliers),appointments:copia(a.appointments)},h={c:huellas(c.purchases),a:huellas(c.appointments),p:huellas(c.suppliers)};
  if(!c.purchases.length&&!c.suppliers.length&&!c.appointments.length)return true;
  if(vis.ope&&JSON.stringify([Object.entries(h.c).sort(),Object.entries(h.a).sort(),Object.entries(h.p).sort()])===JSON.stringify([n.ope?.c,n.ope?.a,n.ope?.p].map(x=>Object.entries(x||{}).sort())))return true;
  if(!await escribe('inventario',OPE,'ope',{...c,updatedAt:new Date().toISOString()}))return false;n.ope=h;return true;
 }
 async function subeCostos(){
  const k=copia(t.app().costos||{}),h=huellaCostos(k),o=x=>JSON.stringify(Object.entries(x||{}).sort());if(!Object.keys(h).length&&!vis.cos||vis.cos&&o(h)===o(est().cos))return true;
  if(!await escribe('inventario',COS,'cos',{costos:k,updatedAt:new Date().toISOString()}))return false;est().cos=h;return true;
 }
 async function subeCaja(){
  const a=t.app(),c={shifts:a.shifts,cashMoves:a.cashMoves,activeShift:a.activeShift},txt=JSON.stringify(c);
  if(vis.caja?.txt===txt||(!vis.caja&&!a.shifts.length&&!a.cashMoves.length))return true;
  if(!await escribe('caja',CAJA,'caja',{...c,updatedAt:new Date().toISOString()}))return false;vis.caja.txt=txt;return true;
 }
 async function subeVentas(){
  const cta=t.cuenta(),fila=s=>{const z={...s};delete z.nube;return {cuenta_id:cta,coleccion:'ventas',doc_id:s.id,cuerpo:{sale:z},fecha:s.createdAt,total:s.total};};
  const manda=l=>t.cliente().from(DOC).upsert(l.map(fila),{onConflict:'cuenta_id,coleccion,doc_id'});
  const p=t.app().sales.filter(s=>!s.nube);let err=null;
  for(let i=0;i<p.length;i+=50){const l=p.slice(i,i+50),r=await manda(l);sigue(cta);if(!r.error){l.forEach(s=>{s.nube=1;});continue;}
   if(l.length===1||!r.error.code){err||=r.error;if(!r.error.code)break;continue;}
   for(const s of l){const u=await manda([s]);if(u.error)err||=u.error;else s.nube=1;}}
  if(err)throw err;
 }
 async function sube(){
  if(completa!==t.cuenta())await lee();
  /* las ventas primero: son dinero. Lo que falle no detiene lo demás. */
  let err=null;for(const f of [subeVentas,()=>conMezcla(subeCatalogo),()=>t.puedeCaja()?conMezcla(subeCaja):null,()=>conMezcla(subeOperacion),()=>conMezcla(subeCostos)]){try{await f();}catch(e){err||=e;if(!e?.code&&!/aparato está guardando/.test(e?.message||''))break;}}
  t.guarda(false);if(err)throw err;
 }
 return {lee:()=>turno(lee),sube:()=>turno(sube),lista:()=>completa===t.cuenta(),pendientes:()=>t.app().sales.filter(s=>!s.nube).length};
}
g.NuvoorStoreNube={crear,base,cambio,productos,lista,costos,huellaCostos,porId,unicos,total,cent,recorta,corto};
})(globalThis);
