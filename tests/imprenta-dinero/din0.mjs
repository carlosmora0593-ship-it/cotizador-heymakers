import {abre,zz} from './rl.mjs';export {zz};
/* siembra ventas de ejemplo de dos años, con crédito, abonos, meta y anuncio */
export const siembra=p=>p.evaluate(async()=>{
 const H=hoyISO(),y=+H.slice(0,4),b=ventas.slice(),cl=clientes.slice(0,6),eq=equipo.slice(0,3);let s=7;const R=()=>(s=(s*16807)%2147483647)/2147483647;
 const pi=['Lona impresa','Playera serigrafía','Vinil adherible','Tarjetas de presentación','Taza sublimada'];let k=0;
 for(let i=0;i<170;i++){const d=new Date(y,11,26);d.setDate(d.getDate()-Math.floor(i*i/41)-Math.floor(R()*3));const f=iso(d);if(f>=H)continue;const c=R()<.8?cl[Math.floor(R()*cl.length)]:null,t=Math.round((600+R()*9000)*100)/100,iva=Math.round(t/1.16*.16*100)/100,ut=Math.round((t-iva)*(.1+R()*.5)*100)/100,cr=c&&R()<.12&&i<40,e=eq[Math.floor(R()*eq.length)],an=!cr&&R()<.1;
  const v={folio:'V-EJ-'+String(++k).padStart(4,'0'),fecha:f,hora:'1'+Math.floor(R()*8)+':20',cliente:c?c.nombre:'Público en general',clienteId:c?c.id:'',articulo:pi[Math.floor(R()*5)],piezas:1+Math.floor(R()*60),total:t,subtotal:Math.round((t-iva)*100)/100,iva,costo:Math.round((t-iva-ut)*100)/100,utilidad:ut,pago:cr?'Crédito':['Efectivo','Transferencia','Tarjeta'][Math.floor(R()*3)],estado:cr?'pendiente':an?'anticipo':'pagado',recibido:cr?0:an?Math.round(t*50)/100:t,factura:{requiere:R()<.2},abonos:[],vendedor:{id:e.id,nombre:e.nombre},comisionPct:i%4?5:0};
  v.utilidad=ut;ventas.push(v);if(DB)await DB.collection('ventas').doc(v.folio).set({venta:v,fecha:v.fecha,total:v.total});}
 cl[0].credito=20000;cl[1].credito=8000;for(const c of cl.slice(0,2))await guardaCliente(c);
 return [ventas.length,clientes.length,equipo.map(e=>e.nombre+':'+e.rol)]});
export async function abreD(W,H,o={}){const x=await abre(W,H);const {p,marco}=x;if(o.siembra!==false)console.log(JSON.stringify(await siembra(p)));
 await p.evaluate(MODO=>{document.documentElement.classList.remove("nvdOn");document.querySelector('#nvdBar')?.remove();NuvoorVista.ponTema(MODO);NuvoorVista.abre({vista:'hoy'})},!process.env.NOCHE);
 const f=await marco();await f.evaluate(()=>{window.__e=[];addEventListener('error',e=>__e.push(e.message));addEventListener('unhandledrejection',e=>__e.push('p '+(e.reason&&e.reason.message)))});await zz(600);
 const S={pant:0,bien:0,mal:[]};
 const di=(n,ok,x)=>{ok?S.bien++:S.mal.push([n,x])},foto=async n=>{if(o.fo){await zz(450);await p.screenshot({path:o.fo+n+'.png'})}};
 const rev=async n=>{S.pant++;const r=await f.evaluate(()=>{const de=document.documentElement,x=[];if(de.scrollWidth>innerWidth+1)x.push('desborda '+de.scrollWidth);document.querySelectorAll('#flujo:not([hidden]) .flujo-cuerpo,#velo:not([hidden]) .hoja,#main').forEach(c=>{if(c.scrollWidth>c.clientWidth+2)x.push((c.id||c.className)+' ancho '+c.scrollWidth+'>'+c.clientWidth)});const t=document.body.innerText;const m=t.match(/undefined|NaN|\[object|En la demo|simulado|Invalid/i);if(m)x.push(m[0]+' '+t.slice(Math.max(0,m.index-50),m.index+40));x.push(...__e.splice(0));return x});if(r.length)S.mal.push([n,...r])};
 const k=async(s,ms=300)=>{const ok=await f.evaluate(s=>{const e=[...document.querySelectorAll(s)].find(e=>e.offsetParent!==null&&!e.disabled);if(!e)return 0;e.click();return 1},s);if(!ok)S.mal.push(['NO '+s,await f.evaluate(()=>document.querySelector('#toast').textContent)]);await zz(ms);return ok};
 const pone=(s,v)=>f.evaluate((s,v)=>{const e=document.querySelector(s);if(!e)return 0;e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return 1},s,v);
 const va=async(v,q,ms=250)=>{await f.evaluate((v,q)=>IM.va(v,q),v,q||{});await zz(ms)},ver=(fn,...a)=>p.evaluate(fn,...a),to=()=>f.evaluate(()=>document.querySelector('#toast').textContent);
 const fin=async()=>{console.log('bien',S.bien,'pantallas',S.pant,'mal',S.mal.length);S.mal.forEach(m=>console.log(' -',JSON.stringify(m).slice(0,420)));const e=[...new Set(x.er)];if(e.length)console.log('ERR',e.slice(0,6));await x.b.close();process.exit(0)};
 return Object.assign(x,{f,S,di,foto,rev,k,pone,va,ver,to,fin})}
