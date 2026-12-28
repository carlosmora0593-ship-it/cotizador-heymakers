// los números de la vista nueva contra los de las pantallas de siempre
import {abreD,zz} from './din0.mjs';const x=await abreD(1366,900);const {f,di,va,ver,fin}=x;let q=0;
const main=()=>f.evaluate(()=>document.querySelector('#main').innerText.replace(/\s+/g,' ')),sin=s=>String(s).replace(/\s+/g,' ');
try{
await ver(()=>{const c=compras?compras():[];});
// corte: 5 periodos y 9 fechas atrás, contra el texto de «Corte»
for(const per of ['dia','semana','mes','anio','rango'])for(const at of [0,1,3,8,20,45,100,300,420]){const r=await ver((per,at)=>{const ref=iso(new Date(Date.now()-at*864e5)),de=iso(new Date(Date.now()-(at+40)*864e5));venPer=per;venRef=ref;venDesde=de;venHasta=ref;renderVentas();const c=NuvoorVista.NIM.NEG.corte(per,ref,de,ref),t=document.querySelector('#tab-ven').textContent.replace(/\s+/g,' ');const k=[mx(c.total),mx(c.util),mx(c.ticket),mx(c.porCobrar),mx(c.gasto),mx(c.flujo),String(c.et)];return {f:k.filter(v=>!t.includes(v)),n:c.n}},per,at);q+=7;di('corte '+per+' '+at,!r.f.length,r)}
// el texto que ve en la vista nueva son esos números
for(const per of ['semana','mes','anio']){await va('dinero',{t:'ventas',v:'corte',per});const t=await main(),c=await ver(per=>{const c=NuvoorVista.NIM.NEG.corte(per,hoyISO());return [c.total,c.util,c.ticket,c.porCobrar,c.gasto,c.flujo].map(mx)},per);q+=6;di('pantalla corte '+per,c.every(v=>t.includes(v)),c.filter(v=>!t.includes(v)))}
// análisis: 14 meses, 3 comparaciones, 3 órdenes
for(let m=0;m<14;m++)for(const comp of ['prev','anio','no'])for(const or of ['vendido','util','margen']){const r=await ver((m,comp,or)=>{const k=mesDe(hoyISO().slice(0,7),-m);anaMes=k;anaComp=comp;if(typeof anaOrden!=='undefined')anaOrden=or;else if(typeof anaOrd!=='undefined')anaOrd=or;renderAnalisis();const R=NuvoorVista.NIM.NEG.analiza({mes:k,comp,orden:or});const b=document.querySelector('#anaMesEt').closest('.card,section,div[id]');let h=document.querySelector('#tab-ven').textContent.replace(/\s+/g,' ');const d=document.createElement('div');const L=[mx(R.st.t),mx(R.st.u),mx(R.st.tk)].concat(R.ideas.map(i=>{d.innerHTML=i.replace(/ Míralo.*/,'');return d.textContent.replace(/\s+/g,' ')}),R.lista.slice(0,8).map(l=>l.nom));return L.filter(v=>!h.includes(v))},m,comp,or);q+=1;di('analisis '+m+comp+or,!r.length,r)}
// tablero y meta
for(const y of [0,1,2]){const r=await ver(y=>{const a=+hoyISO().slice(0,4)-y;return {a:NuvoorVentasTablero.agrega(ventas,a,hoyISO(),true),b:NuvoorVista.tablero(a).r}},y);q++;di('tablero '+y,JSON.stringify(r.a)===JSON.stringify(r.b))}
{const t=await (await va('dinero',{t:'ventas',v:'tablero'}),main()),d=await ver(()=>{const y=+hoyISO().slice(0,4),d=NuvoorVentasTablero.datos(NuvoorVentasTablero.agrega(ventas,y,hoyISO(),true),null,hoyISO());return [d.kpi.ventas,d.kpi.ticket].concat(d.vendedores.map(v=>v.total)).map(v=>'$'+Math.round(v).toLocaleString('es-MX'))});q+=d.length;di('pantalla tablero',d.every(v=>t.includes(v)),d)}
// comisiones por mes y base
for(const b of ['venta','cobrado','utilidad'])for(let m=0;m<12;m++){const r=await ver((b,m)=>{P.comisionBase=b;const k=mesDe(hoyISO().slice(0,7),-m);venPer='mes';venRef=k+'-01';renderVentas();const t=document.querySelector('#venComis').textContent;return NuvoorVista.comision.mes(k).filter(x=>!t.includes(mx(x.comision))||!t.includes(x.quien))},b,m);q++;di('comision '+b+m,!r.length,r)}
// caja y por cobrar
{await va('dinero',{t:'caja'});const t=await main(),c=await ver(()=>{cajaFecha=hoyISO();renderCaja();return [mx(saldoCaja(cajaDe(hoyISO()))),document.querySelector('#cajaCuerpo .big').textContent]});q++;di('caja',c[0]===c[1]&&t.includes(c[0]),c)}
{await va('dinero',{t:'cobrar'});const t=await main(),c=await ver(()=>{cxcFiltro='';cxcEdad='';renderCobranza();const s=ventas.reduce((s,v)=>s+saldoDe(v),0);return [mx(s),document.querySelector('#tab-ven').textContent.includes(mx(s))]});q++;di('por cobrar',c[1]&&t.includes(c[0]),c)}
// crédito por cliente
for(const id of await ver(()=>clientes.map(c=>c.id))){const c=await ver(id=>{const r=creditoDe(clienteDe(id));clienteSel=id;return {d:mx(r.deuda),l:num(r.limite)?mx(r.limite):'',v:r.vencido}},id);await va('clientes',{c:id},80);const t=await main();q++;di('credito '+id,(c.d==='$0.00'&&!c.l)||(t.includes('Debe '+c.d)&&t.includes(c.l)),c)}
// los reportes salen con el periodo de la pantalla
console.log('cuentas',q);
}catch(e){x.S.mal.push(['FALLO',e.message,e.stack.split('\n')[1]])}await fin();
