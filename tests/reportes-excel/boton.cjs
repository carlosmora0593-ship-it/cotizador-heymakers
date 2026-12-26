/* candado de vigencia, falla de red y botón */
const {abre,espera}=require('./app.cjs');(async()=>{const a=await abre(__dirname+'/../../public'),w=a.w;
w.eval('window.__n=0;window.__t=[];descargaBlob=async()=>{__n++};toast=t=>__t.push(t)');
const b=w.document.querySelector('[data-reporte="archivo"]');const v=w.__exigeVigenciaNuvoor;
w.__exigeVigenciaNuvoor=()=>false;b.click();await espera(800);console.log('vencida: descargas',w.__n,'ExcelJS cargado',typeof w.ExcelJS);
w.__exigeVigenciaNuvoor=v;const f=a.loader.fetch;a.loader.fetch=(u,o)=>/exceljs/.test(u)?(()=>{const p=Promise.reject(Error('x'));p.catch(()=>{});p.abort=()=>{};return p;})():f.call(a.loader,u,o);
b.click();console.log('mientras:',b.textContent,b.disabled);await espera(1200);console.log('sin red:',w.__n,w.__t,b.textContent,b.disabled);
a.loader.fetch=f;b.click();b.click();await espera(2500);console.log('reintento, doble clic:',w.__n);
w.eval('P.empresa.logo="https://noexiste.example/x.png"');b.click();await espera(2500);console.log('logo caído:',w.__n);process.exit()})();
