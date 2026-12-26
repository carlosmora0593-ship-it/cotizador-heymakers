/* Baja los reportes desde la Imprenta real (demo, datos inventados) sin navegador.
   node corre.cjs <public> <salida> <N> [logo.png|-] [index.html|taller.html] [anio|todos] [buscar]
   N: órdenes de más (-1 = todo vacío). RAROS=1 mete textos que parecen fórmula. TIPOS=archivo,ventas… para bajar sólo algunos.
   Necesita en esta carpeta: npm i jsdom@24 canvas xlsx@0.18.5 jszip */
const {abre,espera,bytes}=require('./app.cjs');const fs=require('fs');
(async()=>{const [,,pub,out,N,logo,pag,anio,bus]=process.argv;fs.mkdirSync(out,{recursive:true});
const a=await abre(pub,pag||'index.html'),w=a.w; const e0=a.err.length;
if(process.env.RAROS)w.__raros=1; w.eval(fs.readFileSync(__dirname+'/siembra.js','utf8')+'('+N+')');
if(logo&&logo!=='-') w.eval('P.empresa.logo='+JSON.stringify('data:image/png;base64,'+fs.readFileSync(logo).toString('base64')));
if(anio) w.document.querySelector('#arcAnio').value=anio==='todos'?'':anio; if(bus) w.document.querySelector('#arcBuscar').value=bus;
const guard=[]; w.eval('window.__baja=[]; window.descargaBlob=descargaBlob=async(b,n)=>{__baja.push([n,b])}');
w.eval('XLSX.writeFile=(wb,n)=>descargaBlob(new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array"})]),n)');
for(const t of (process.env.TIPOS||'archivo,ventas,caja,produccion,clientes,inventario,cotizaciones,compras,nomina,asistencia').split(',')){
  const n=w.__baja.length, t0=Date.now(); const b=w.document.querySelector('[data-reporte="'+t+'"]'); b.click();
  for(let i=0;i<100&&w.__baja.length===n;i++) await espera(100);
  if(w.__baja.length===n){console.log(t,'NO SALIÓ',a.err.slice(e0));continue;}
  const [nom,bl]=w.__baja[n]; const bu=await bytes(w,bl); fs.writeFileSync(out+'/'+t+'.xlsx',bu); console.log(t,nom,bu.length,(Date.now()-t0)+'ms');
}
console.log('errores',a.err.slice(e0)); fs.writeFileSync(out+'/avisos.txt',(w.document.querySelector('#toast')||{}).textContent||''); process.exit();})();
