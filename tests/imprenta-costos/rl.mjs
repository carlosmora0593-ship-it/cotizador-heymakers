// La app real de Imprenta en su modo de ejemplo. Necesita public/ servido en un puerto (PTO, 8765), PLAYWRIGHT_MODULE y CHROME.
const {chromium}=(await import(process.env.PLAYWRIGHT_MODULE)).default||await import(process.env.PLAYWRIGHT_MODULE);
export const zz=ms=>new Promise(r=>setTimeout(r,ms));
export async function abre({W=1366,H=900,PTO=process.env.PTO||8765,noche=false,antes='',marca=false,escala}={}){
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--headless=new']});
 const c=await b.newContext({viewport:{width:W,height:H},deviceScaleFactor:escala||(W<700?2:1),hasTouch:W<1100,isMobile:W<700,timezoneId:'America/Mexico_City',locale:'es-MX'}),p=await c.newPage(),er=[];
 p.on('pageerror',e=>er.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text()))er.push('c: '+m.text().slice(0,300));});
 await p.route('**/*',r=>/127\.0\.0\.1|^data:|^blob:/.test(r.request().url())?r.continue():r.abort());
 const U='http://127.0.0.1:'+PTO;await p.goto(U+'/demo.html',{waitUntil:'domcontentloaded'});await p.evaluate(()=>{sessionStorage.setItem('nuvoor_demo_ok',String(Date.now()));localStorage.setItem('cotizador_tour','1');});
 await p.goto(U+'/demo.html?giro=taller',{waitUntil:'domcontentloaded'});await zz(700);await p.evaluate(()=>{const g=document.querySelector('.giro[data-g=taller]');if(g)g.click();});await zz(400);if(antes)await p.evaluate(antes);await p.evaluate(()=>document.querySelector('#crea').click());
 /* el registro deja la marca antes de entrar: se pone con la cuenta ya creada y se vuelve a cargar */
 if(marca){let id='';for(let i=0;i<120&&!id;i++){await zz(150);id=await p.evaluate(()=>{try{return NuvoorVista.costosGuia.cuenta();}catch(e){return '';}}).catch(()=>'');}await zz(1500);await p.evaluate(i=>{localStorage.setItem('nuvoor_costos_nuevo',i);},id);await p.reload({waitUntil:'domcontentloaded'});}
 const marco=async()=>{for(let i=0;i<120;i++){const f=p.frames().find(f=>/imprenta\/index/.test(f.url()));if(f){try{if(await f.evaluate(()=>!!window.IM))return f;}catch(e){}}await zz(150);}throw Error('sin marco');};
 const f=await marco();await zz(600);if(noche)await f.evaluate(()=>IM.A.tema('oscuro'));
 return {b,p,f,er,marco,U};}
