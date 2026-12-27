/* Capturas de cada puesto en celular, tablet y laptop. OUT=carpeta */
import {psql,DB} from '../pin-unico/negocios.mjs';import * as A from './app.mjs';
const OUT=process.env.OUT||'/tmp',[N,W,H]=(process.env.MEDIDA||'laptop,1366,900').split(',');const {zz}=A,dia=process.env.NOCHE!=='1';
const antes=!!process.env.ANTES;if(!antes)psql(DB,['-f','sql/120-permisos-por-puesto.sql']);
const limpia=z=>z.e(d=>{document.querySelectorAll('.modal').forEach(m=>m.hidden=true);const ac=document.querySelector('#acceso');if(!ac.hidden){usuarioId=equipo[0].id;cierraAcceso();ac.hidden=true;}document.querySelectorAll('.toast,.pdFondo,.pdBanner,.nvOfrece').forEach(m=>m.remove());TEMA.preset=d?'papel':'tecno';guardaTema();aplicaTema();document.body.style.overflow='';},dia);
const foto=async(z,n)=>{await zz(500);await z.p.screenshot({path:`${OUT}/${N}-${n}.png`});};
const foto2=async(z,n)=>{await zz(900);await z.e(()=>{document.querySelector('#acceso').hidden=true;document.querySelectorAll('.pdFondo,.pdBanner,.toast').forEach(m=>m.remove());});await z.p.screenshot({path:`${OUT}/${N}-${n}.png`});};
const V=await A.entra(A.vend,{W:+W,H:+H});
const vende=(p,c,f)=>V.e(async(p,c,f)=>{const a=cat.articulos.find(x=>x.id==='tz');mosTicket={lineas:[{id:uid(),artId:a.id,nombre:a.nombre,precio:p,cant:c,costo:22}],clienteId:clientes[1]&&f==='Tarjeta'?clientes[1].id:''};mosForma=f;const r=document.querySelector('#mp_recibe');if(r)r.value='';await cobraMostrador(false);},p,c,f);
await vende(90,2,'Efectivo');await vende(90,1,'Tarjeta');await vende(85,6,'Transferencia');
await V.e(()=>{vaATab('mos');});await limpia(V);await V.e(()=>{renderMostrador();const w=document.querySelector(getComputedStyle(document.querySelector('#misVentas')).display!=='none'?'#misVentas':'[data-sinsubir]');window.scrollTo(0,Math.max(0,w.getBoundingClientRect().top+scrollY-(innerHeight-w.offsetHeight)/1.6));});await zz(2500);await foto(V,antes?'1-antes':'1-mis-ventas');
if(!antes){
  const f=await V.e(()=>guardadas.find(g=>!g.op).folio);
  await V.e(async f=>{const g=guardadas.find(g=>g.folio===f);cot=JSON.parse(JSON.stringify(g));normalizaItems(cot);cot.cliente=cot.cliente||'Ana Torres';cot.pago={tipo:'anticipo',monto:200,forma:'Efectivo',fecha:hoyISO(),registrado:false};cot._pagoListo=true;renderCot();vaATab('cot');document.querySelector('#btnConfirmar').click();},f);await zz(5000);
  await limpia(V);await V.e(()=>{vaATab('sav');scrollTo(0,0);});await foto(V,'2-pedido-confirmado');
  const D=await A.entra(A.dI,{W:+W,H:+H});await D.e(()=>vaATab('ven'));await limpia(D);await D.e(()=>{renderVentas();document.querySelectorAll('[data-ven]').length;scrollTo(0,0);});await foto2(D,'3-lo-ve-el-administrador');
  await D.e(()=>vaATab('caj'));await limpia(D);await D.e(()=>{renderCaja();scrollTo(0,0);});await foto2(D,'4-caja');
  await D.e(()=>vaATab('set'));await limpia(D);await D.e(()=>{document.querySelectorAll('#tab-set .card,#lz_set').forEach(c=>c.hidden=true);const c=document.querySelector('#p_vendedorVe').closest('.card');c.classList.remove('secOculta');c.hidden=false;document.querySelector('#p_vendedorVe').scrollIntoView({block:'center'});});await foto2(D,'5-que-ve-un-vendedor');
}
process.exit(0);
