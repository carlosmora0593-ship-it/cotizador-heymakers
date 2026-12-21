import {abre,entra} from './lib.mjs';
import fs from 'fs';
const {ctx,p,foto,logs,base}=await abre({perfil:'/tmp/nvgen'});
p.on('dialog',d=>d.accept());
await entra(p,base);
await p.evaluate(()=>document.querySelector('#tabs [data-tab=cot]').click()); await p.waitForTimeout(1000);
const JOBS=[
 {cli:'Escuela Primaria Morelos',art:'a2',tallas:[['CH',15],['M',20],['G',15]],meta:'entregada',ent:-3},
 {cli:'Café La Parroquia',art:'a9',cant:120,meta:'entregada',ent:-1},
 {cli:'Gimnasio Titán',art:'a6',tallas:[['M',10],['G',12],['EG',6]],meta:'Lista para entregar',ent:0},
 {cli:'Constructora Valladolid',art:'a7',cant:40,meta:'En producción',ent:1},
 {cli:'Boda Andrea y Luis',art:'a11',cant:80,meta:'En diseño',ent:3},
 {cli:'Clínica Dental Sonríe',art:'a5',tallas:[['M',6],['G',6]],meta:'Pendiente',ent:4},
 {cli:'Equipo de fútbol Halcones',art:'a3',tallas:[['CH',8],['M',8],['G',6]],meta:'cotizacion',ent:6},
 {cli:'Florería Bugambilia',art:'a13',tallas:[['U',60]],meta:'cotizacion',ent:7}
];
for(const j of JOBS){
  await p.evaluate(j=>{cotizacionNueva(true);
    eligeArticulo(j.art);
    cot.cliente=j.cli; cot.clienteFicha=Object.assign({},cot.clienteFicha||{},{version:1,nombre:j.cli});
    const d=new Date(Date.now()+j.ent*864e5);cot.entrega=d.toISOString().slice(0,10);
    if(j.tallas){cot.tallas=j.tallas.map(([t,c])=>({id:uid(),talla:t,color:'Blanco',cant:c}));cot.cantManual=false;}
    else {cot.tallas=[];cot.cantidad=j.cant;cot.cantManual=true;}
    if(typeof guardaItemActivo==='function')guardaItemActivo(cot);
    renderCot();},j);
  await p.waitForTimeout(500);
  const cn=await p.$('#tab-cot input[placeholder="Nombre de la persona o empresa"]'); if(cn&&await cn.isVisible()) await cn.fill(j.cli);
  const pasos= j.meta==='cotizacion'?1 : 6;
  for(let i=0;i<pasos;i++){
    const st=await p.evaluate(()=>{const pg=document.querySelector('#pgVelo');if(pg&&!pg.hidden)return 'pg';const ab=document.querySelector('#modalAbono');if(ab&&!ab.hidden)return 'abono';const na=[...document.querySelectorAll('.nAviso')].find(x=>x.offsetWidth>0);if(na)return 'aviso:'+na.innerText.replace(/\s+/g,' ').slice(0,200);
      const m=[...document.querySelectorAll('.modal,.svVelo')].find(x=>!x.hidden&&x.offsetWidth>0);if(m)return 'm:'+m.id;return 'sb:'+document.querySelector('#sbMain').innerText.replace(/\s+/g,' ');});
    console.log(j.cli,i,st);
    if(st==='pg'){await p.evaluate(tot=>{if(tot)document.querySelector('[data-pgtp=total]')?.click();},j.meta==='entregada');await p.waitForTimeout(200);await p.evaluate(()=>{document.querySelector('[data-pgforma]')?.click();});await p.waitForTimeout(200);await p.evaluate(()=>document.querySelector('#pgOk').click());await p.waitForTimeout(1500);continue;}
    if(st==='abono'){await p.evaluate(()=>{[...document.querySelectorAll('#modalAbono button')].find(b=>/^Todo/.test(b.innerText))?.click();});await p.waitForTimeout(200);await p.evaluate(()=>document.querySelector('#ab_ok').click());await p.waitForTimeout(1500);continue;}
    if(st.startsWith('aviso:')){await p.evaluate(()=>{const na=[...document.querySelectorAll('.nAviso')].find(x=>x.offsetWidth>0);na.querySelector('button[value=si]').click();});await p.waitForTimeout(1500);continue;}
    if(st.startsWith('m:')){console.log('modal inesperado',st);await foto('/tmp/nv/gen-modal.png');break;}
    if(/Mandar a producción|Terminar|Cobrar/.test(st)){ if(/Mandar a producción/.test(st)&&j.meta!=='Pendiente'){await p.evaluate(()=>document.querySelector('#sbMain').click());await p.waitForTimeout(1600);} break;}
    await p.evaluate(()=>document.querySelector('#sbMain').click());await p.waitForTimeout(1600);
  }
  if(!['cotizacion','Pendiente'].includes(j.meta)){
    await p.evaluate(async j=>{const g=guardadas.find(g=>g.cliente===j.cli);if(!(g&&g.op))return;
      const seq=['En diseño','En producción','Lista para entregar','Entregada'];const meta=j.meta==='entregada'?'Entregada':j.meta;
      g.op.historial=g.op.historial||[];
      for(const e of seq){g.op.historial.push({estatus:e,fecha:hoyISO(),hora:horaAhora()});if(e===meta)break;}
      g.op.estatus=meta;
      if(meta==='Entregada'){g.entregaReal={fecha:hoyISO(),hora:horaAhora(),recibe:'Cliente',por:'Ana Martínez',nota:'',fotos:[]};g.op.bitacora=g.op.bitacora||[];g.op.bitacora.push({id:uid(),rol:'admin',autor:'Ana Martínez',fecha:hoyISO(),hora:horaAhora(),texto:'Entregado al cliente'});}
      if(meta==='Lista para entregar')g.op.avisado=false;
      if(cot.folio===g.folio&&cot.op)cot.op=JSON.parse(JSON.stringify(g.op));
      await guardaOrden(g.folio);},j);
  }
}
await p.waitForTimeout(1500);
const db=JSON.parse(await p.evaluate(()=>window.localStorage.getItem('__d_db')));
fs.writeFileSync('/tmp/nv/db-gen.json',JSON.stringify(db,null,1));
for(const d of db.documentos){if(d.coleccion!=='config')console.log('DOC',d.coleccion,d.doc_id,d.cuerpo.cliente||'',(d.cuerpo.cot&&d.cuerpo.cot.op&&d.cuerpo.cot.op.estatus)||'');}
console.log(logs.join('\n'));
await ctx.close();
