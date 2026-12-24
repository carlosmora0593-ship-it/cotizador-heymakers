/* Datos INVENTADOS para probar Lab › Uso y visitas sin red. window.__USO_QA: {sin93, vacio, error}. */
(()=>{
const op=window.__USO_QA||{},H=864e5,hoy=new Date(),dia=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City'}).format(d);
let s=op.semilla||7;const az=()=>(s=(s*16807)%2147483647)/2147483647,de=(l)=>{let t=l.reduce((a,x)=>a+x[1],0)*az();for(const x of l){t-=x[1];if(t<=0)return x[0];}return l[0][0];};
const LUG=[[['MX','Michoacán','Morelia'],34],[['MX','Michoacán','Uruapan'],7],[['MX','Michoacán','Zamora'],4],[['MX','Michoacán','Pátzcuaro'],3],[['MX','Michoacán','Lázaro Cárdenas'],2],[['MX','Michoacán',null],4],[['MX','Jalisco','Zapopan'],4],[['MX','Guanajuato','Celaya'],2],[['MX','Ciudad de México',null],15],[['MX','Jalisco','Guadalajara'],9],[['MX','Guanajuato','León'],6],[['MX','Querétaro','Querétaro'],5],[['MX','Nuevo León','Monterrey'],5],[['MX','Estado de México','Toluca'],4],[['MX','Puebla','Puebla'],3],[['MX','Yucatán','Mérida'],2],[['MX','Veracruz',null],2],[['MX','Baja California','Tijuana'],2],[['US',null,null],5],[['CO',null,null],2],[['ES',null,null],1],[[null,null,null],1]];
const ORI=[[null,30],['google.com',26],['facebook.com',14],['l.instagram.com',11],['chatgpt.com',7],['perplexity.ai',2],['gemini.google.com',1],['tiktok.com',4],['bing.com',2],['nuvoor.mx',3]];
const BOT=[[['robot_ia','GPTBot'],5],[['robot_ia','ClaudeBot'],4],[['robot_ia','ChatGPT-User'],5],[['robot_ia','PerplexityBot'],2],[['robot','Google'],7],[['robot','Bing'],3],[['robot','Vista previa de WhatsApp'],5],[['robot','Vista previa de Facebook'],2]];
const visitas=[],corte=op.sin93?-1:(op.corte||21),fijos=Array.from({length:26},(_,i)=>'fijo'+String(i).padStart(2,'0')+'abcdef');let n=0;
if(!op.vacio)for(let i=44;i>=0;i--){const base=new Date(hoy-i*H),k=dia(base),fin=['Sat','Sun'].includes(base.toUTCString().slice(0,3)),cuantos=Math.round((fin?9:17)+az()*12+(44-i)*.25),nuevo=i<corte,vistos=new Set();
 for(let j=0;j<cuantos;j++){const v=az()<.2?fijos[Math.floor(az()*26)]:(n++).toString(36).padStart(4,'0')+'zq'+Math.floor(az()*1e9).toString(36);if(vistos.has(v))continue;vistos.add(v);
  let h=8+Math.floor((az()+az())*7.5),t=new Date(k+'T'+String(Math.min(23,h)).padStart(2,'0')+':'+String(Math.floor(az()*60)).padStart(2,'0')+':00-06:00');if(t>hoy)t=new Date(hoy-az()*6*36e5);if(dia(t)!==k)t=new Date(hoy-az()*18e5);
  const l=de(LUG),raro=az()<.09,rapido=az()<.28,seg=rapido?Math.floor(az()*9):Math.floor(12+az()*az()*420);
  const ulti=new Date(Math.min(+hoy,+t+seg*1000+az()*6e5));
  const fila=(p,sg)=>visitas.push({dia:k,visitante:v,pagina:p,origen:de(ORI),vistas:1+Math.floor(az()*az()*4),primera:t.toISOString(),ultima:(i===0&&j<3?new Date(hoy-60000*(j+1)):ulti).toISOString(),segundos:sg,...(nuevo?{pais:l[0],region:l[1],ciudad:l[2],tipo:raro?'dudoso':'navegador',agente:null,senal:raro?(az()<.6?'nube':'manejado'):null,movio:!rapido&&!raro&&az()<.93}:{pais:null,region:null,ciudad:null,tipo:null,agente:null,senal:null,movio:false})});
  fila('/',seg);if(az()<.16){fila('/aprende/',Math.floor(seg/2));}}
 if(nuevo){const ya=new Set();for(let j=0;j<4+az()*4;j++){const [tipo,agente]=de(BOT);if(ya.has(agente))continue;ya.add(agente);let t=new Date(k+'T0'+Math.floor(az()*9)+':'+String(10+Math.floor(az()*49))+':00-06:00');if(t>hoy)t=new Date(hoy-36e5);visitas.push({dia:k,visitante:'robot-'+agente.toLowerCase().replace(/\W+/g,'-'),pagina:'/',origen:null,vistas:1+Math.floor(az()*6),primera:t.toISOString(),ultima:t.toISOString(),segundos:0,pais:'US',region:null,ciudad:null,tipo,agente,senal:'nombre',movio:false});}}}
const NEG=[['Impresos Ejemplo','imprenta',3,5200],['Taller de Prueba','imprenta',2,3600],['Fonda de Ejemplo','restaurant',5,8100],['Café Demo','restaurant',3,4900],['Tiendita Ejemplo','store',1,2600],['Rótulos Demo','imprenta',1,900]],usos=[];
if(!op.vacio)for(let i=29;i>=0;i--)NEG.forEach(([negocio,producto,us,seg],c)=>{for(let u=0;u<us;u++)if(az()<.72)usos.push({dia:dia(new Date(hoy-i*H)),cuenta_id:'c'+c,negocio,usuario_id:'c'+c+'u'+u,producto,segundos:Math.round(seg*(.4+az())),envios:3,primera:new Date(hoy-i*H).toISOString(),ultima:new Date(hoy-i*H-az()*72e5).toISOString()});});
window.__USO_DATOS={visitas,usos,consultas:[]};
const nuevas=['pais','region','ciudad','tipo','agente','senal','movio'];
window.__usoTabla=tabla=>{let filas=tabla==='visitas_web'?visitas:tabla==='v_uso_apps'?usos:null;
 if(tabla==='v_visitas_dia'){const m={};visitas.forEach(f=>{if(/^robot/.test(f.tipo||''))return;const d=m[f.dia]||(m[f.dia]={dia:f.dia,g:new Set(),vistas:0,segundos:0});d.g.add(f.visitante);d.vistas+=f.vistas;d.segundos+=f.segundos;});filas=Object.values(m).map(d=>({dia:d.dia,personas:d.g.size,vistas:d.vistas,segundos:d.segundos}));}
 if(tabla==='v_visitas_origen'){const m={};visitas.forEach(f=>{if(!/^robot/.test(f.tipo||''))(m[f.origen||'directo']||(m[f.origen||'directo']=new Set())).add(f.visitante);});filas=Object.entries(m).map(([origen,g])=>({origen,personas:g.size})).sort((a,b)=>b.personas-a.personas);}
 if(!filas)return null;
 let cols='',a=0,z=1e9,ord=[];const q={select(c){cols=c;return q;},gte(c,v){filas=filas.filter(f=>f[c]>=v);return q;},lte(c,v){filas=filas.filter(f=>f[c]<=v);return q;},order(c,o){ord.push([c,o&&o.ascending===false?-1:1]);return q;},range(x,y){a=x;z=y;return q;},limit(x){z=a+x-1;return q;},
  then(ok,mal){window.__USO_DATOS.consultas.push(tabla+' '+a);let r;const falta=op.sin93&&nuevas.find(c=>cols.split(',').includes(c));
   if(op.error)r={data:null,error:{message:'sin conexión de prueba'}};else if(falta)r={data:null,error:{code:'42703',message:'column '+tabla+'.'+falta+' does not exist'}};
   else r={data:JSON.parse(JSON.stringify(filas.slice().sort((x,y)=>{for(const [c,d] of ord)if(x[c]!==y[c])return x[c]<y[c]?-d:d;return 0;}).slice(a,z+1))),error:null};
   return new Promise(k=>setTimeout(k,op.lento||5)).then(()=>r).then(ok,mal);}};return q;};
})();
