/* Costos en Store (31 dic 2026): cuánto queda de verdad de cada venta, los gastos del mes y «¿Qué pasa si…?».
   Las pantallas y las cuentas son las mismas para todos los sistemas (../costos/). Aquí sólo se le pasan los datos de Store
   y se guarda lo que contesta. Todo se mide sin IVA: el que se cobra no es del negocio y el que se paga en las compras se recupera.
   Lo propio vive en app.costos y sube en su propio documento (ver nube-store.js):
     gastos {clave: $}, extra {clave: {n, m}}, modo, venta, pz, dia, dd, com, tarj, meta, curso, bienvenida, gastosEst
     ins {"p:producto": {paga, trae, con} | otra: {n, paga, trae, u, con}}    lo que se pagó y cuánto trae
     it {producto: {mats: [{i, c, m, est}]}}                                  lo que lleva cada uno
     iva {producto: .16 | 0 | "ex"}    la tasa con la que se hace esta cuenta si la ficha sigue «sin confirmar»; la de facturar no se toca
   t = {app, uid, avisa, guarda, admin, cuenta, vista, ve, tema, listo, libre, negocio, edita, actividad} */
(function(g){'use strict';
const num=v=>Math.max(0,Number(v)||0),r2=v=>Math.round((Number(v)||0)*100)/100,r6=v=>Math.round((Number(v)||0)*1e6)/1e6;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mx=v=>(v<0?'−':'')+'$'+Math.abs(v).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
const dia=d=>{const z=d?new Date(d):new Date();return z.getFullYear()+'-'+String(z.getMonth()+1).padStart(2,'0')+'-'+String(z.getDate()).padStart(2,'0');};
const llano=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
const UNI={pza:'pieza',kg:'kg',g:'g',L:'L',ml:'ml',paquete:'paquete',caja:'caja',servicio:'servicio'},PESO=new Set(['kg','g','L','ml']);

/* La tasa que se propone cuando la ficha dice «sin confirmar». Alimentos y medicinas suelen ir a 0%; bebidas que no son leche, limpieza, higiene y servicios, a la general. */
function tasaProbable(p,gen){
 const n=llano(p.name),c=llano(p.category);if(p.kind==='servicio')return gen;
 if(/\b(refresco|cola|soda|agua|jugo|cerveza|energetic|te helado|vino|tequila)/.test(n))return gen;
 if(/\b(jabon|cloro|detergente|suavizante|papel|servilleta|pila|veladora|cigarro|champu|shampoo|croqueta|chicle|bolsa|vaso)/.test(n))return gen;
 if(/\b(leche|huevo|tortilla|arroz|frijol|azucar|pan|queso|yogur|atun|cafe|harina|aceite|galleta|sopa|pasta|jitomate|cebolla|fruta|verdura|carne|pollo|jamon|sal)\b/.test(n)&&!/dental|barba/.test(n))return 0;
 return /abarrote|lacteo|botana|panaderia|fruta|verdura|carn|salchich|medic|farmac/.test(c)?0:gen;
}
const TIPS_TIENDA={
 mat:['En la nota de tu proveedor. Escribe lo que pagaste por la caja o el paquete y cuántas piezas trae.','Una caja de 6 refrescos en $201.84 con IVA sale en $33.64 cada uno. Sin el IVA son $29.00.','Pon lo que recuerdes y marca «Lo puse de memoria». Lo corriges con la próxima nota.'],
 min:['En lo que le pagas a quien te ayuda, aunque sea medio turno.','Son {S} al mes y vendes {V} sin IVA: de cada $100, {S1} son sueldos.','Si atiendes sin ayuda, déjalo en cero. Lo tuyo va en la siguiente pregunta.','Si pagas $1,200 a la semana, son $5,196 al mes.'],
 fijo:['En tus recibos del mes pasado. Se reparte según lo que vendes, porque nadie sabe cuánta renta le toca a una paleta.','Son {G} al mes y vendes {V} sin IVA: de cada $100 que entran, {G1} ya están comprometidos.','Suma renta, luz y tu sueldo primero. Con eso ya tienes casi toda la cuenta.','Un recibo de luz de $3,000 cada dos meses son $1,500 al mes.']};
const TIPS_SERV={
 mat:['En tus notas de compra. Aquí va lo que se usa y se tira en cada servicio: navaja, guantes, talco, toallas.','Una caja de guantes de $175 trae 50 pares: son $3.50 cada vez.','Cuenta cuántos servicios te duró la última caja.'],
 min:['En lo que le pagas a tu equipo al mes, con comisiones.','Son {S} al mes y vendes {V} sin IVA: de cada $100, {S1} son sueldos.','Multiplica lo que pagas a la semana por 4.33 y te da el mes.','Si pagas $3,000 a la semana, son $12,990 al mes.'],
 fijo:TIPS_TIENDA.fijo.map((x,i)=>i?x:'En tus recibos del mes pasado. Se reparte según lo que cobras: un servicio de $280 carga más que uno de $130.')};

function crear(t){
 const MC=g.NuvoorCostosMotor,DC=g.NuvoorCostosDibujos,DS=g.NuvoorStoreDibujos,$=s=>document.querySelector(s);
 let app=null,memo=null,sel='',panel='platillo',busca='',ver='todos',tope=60;
 const A=()=>t.app(),K=()=>A().costos||(A().costos={}),vivos=()=>A().products.filter(p=>!p.deleted&&!p.sample),prod=id=>A().products.find(p=>p.id===id&&!p.deleted),serv=()=>/barber|tatua|servic/.test(A().settings?.businessType||'');
 const toca=()=>{K().t=new Date().toISOString();memo=null;t.guarda();};
 /* en la frontera la tasa general es 8%: se sabe por lo que ya confirmaron en las fichas */
 const general=()=>{let a=0,b=0;for(const p of A().products)if(!p.deleted){if(p.ivaFiscal==='8')a++;else if(p.ivaFiscal==='16')b++;}return a>b?.08:.16;};
 const tasaDe=(p,gen)=>{const f=p.ivaFiscal;if(f==='exento')return 'ex';if(f&&f!=='pendiente')return Number(f)/100;const x=(A().costos?.iva||{})[p.id];return x==null?tasaProbable(p,gen):x;};
 const conDe=(p,gen)=>{const s=(A().costos?.ins||{})['p:'+p.id];if(s&&s.con!=null)return !!s.con;const x=tasaDe(p,gen);return x==='ex'||x>0;};
 /* un renglón vendido, sin IVA: lo que entró y lo que había costado. null en costo = no se capturó */
 function renglon(l,gen,P){const p=P.get(l.id)||{id:l.id,name:l.name,kind:l.kind},x=tasaDe(p,gen),ex=x==='ex',neto=num(l.price)*num(l.qty)/(1+(ex?0:x)),c=num(l.cost);return {p,neto,costo:c>0?(ex||!conDe(p,gen)?c:c/(1+gen))*num(l.qty):null};}
 const mapaP=()=>new Map(A().products.map(p=>[p.id,p]));
 function ganancia(ventas){const gen=general(),P=mapaP();let neto=0,costo=0,sin=0,con=0;for(const v of ventas)for(const l of v.items||[]){const r=renglon(l,gen,P);if(r.costo==null){sin+=num(l.price)*num(l.qty);continue;}neto+=r.neto;costo+=r.costo;con++;}return {g:r2(neto-costo),sin:r2(sin),con};}

 function negocio(){
  const k=A().costos||{},gen=general(),H=dia(),ins={},S=serv(),hoy=new Date(H+'T12:00:00'),d30=dia(new Date(hoy.getTime()-29*864e5)),ventas=A().sales||[],V30=[],U={},P=mapaP();let prim=H,neto=0,piezas=0,tj=0,tot=0;
  const compras={};for(const c of A().purchases||[])if(c.state==='recibida'&&c.productId&&(!compras[c.productId]||String(c.receivedAt)>String(compras[c.productId].receivedAt)))compras[c.productId]=c;
  for(const v of ventas){const d=dia(v.createdAt);if(d<prim)prim=d;if(d<d30||d>H)continue;V30.push(v);tot+=num(v.total);if(v.method==='tarjeta')tj+=num(v.total);for(const l of v.items||[]){neto+=renglon(l,gen,P).neto;piezas+=PESO.has(l.unit)?1:num(l.qty);U[l.id]=(U[l.id]||0)+num(l.qty);}}
  const dias=Math.min(30,Math.round((hoy-new Date(prim+'T12:00:00'))/864e5)+1),sc=dias>=7&&neto>0?30/dias:0;
  const real=sc?{venta:Math.round(neto*sc),piezas:Math.round(piezas*sc),cuentas:Math.round(V30.length*sc),tarj:tot?Math.round(tj/tot*100)/10:0,dias}:null;
  for(const [c,s] of Object.entries(k.ins||{}))if(!c.startsWith('p:'))ins[c]={n:s.n||'Insumo',paga:num(s.paga),trae:num(s.trae)||1,u:s.u||'pieza',con:!!s.con,iva:s.con?gen:0,d:/bolsa/i.test(s.n||'')?'':'compra'};
  const items=vivos().map(p=>{
   const key='p:'+p.id,s=(k.ins||{})[key],C=num(p.cost),va=s&&num(s.paga)>0&&Math.abs(num(s.paga)/(num(s.trae)||1)-C)<.005,con=conDe(p,gen),c=compras[p.id],L=(k.it||{})[p.id]?.mats,es=p.kind==='servicio';
   ins[key]={n:es?'Material de cada servicio':p.name||'Producto',u:es?'servicio':UNI[p.unit]||p.unit||'pieza',paga:va?num(s.paga):C,trae:va?num(s.trae)||1:1,con,iva:con?gen:0,fijo:es?2:1,prod:p,de:c&&Math.abs(num(c.cost)-C)<.005?'Compra del '+new Date(c.receivedAt).toLocaleDateString('es-MX',{day:'numeric',month:'long'}):''};
   let mats=L?L.filter(x=>ins[x.i]).map(x=>({i:x.i,c:num(x.c),m:num(x.m),...(x.est?{est:true}:{})})):C>0?[{i:key,c:1,m:0}]:[];
   if(mats.some(x=>x.i===key)&&!(C>0))mats=es?mats.filter(x=>x.i!==key):[];
   const conf=p.ivaFiscal&&p.ivaFiscal!=='pendiente';
   return {id:p.id,n:p.name||'Producto',s:es?'Servicio':p.category||'',prod:p,p:num(p.price),iva:tasaDe(p,gen),uds:Math.round((U[p.id]||0)*(sc||1)),mats,vecino:num((k.vecino||{})[p.id]),hecho:!!(k.hecho||{})[p.id],
    ...(conf?{ivaEn:'La tasa se cambia en su ficha, en Catálogo.'}:{ivaNota:'En su ficha sigue sin confirmar: para facturar hay que escogerla ahí también.'})};
  });
  const gg=(c,n,d)=>({k:c,n,d,m:num((k.gastos||{})[c]),m0:num((k.gastos||{})[c])}),extra=Object.entries(k.extra||{}).map(([c,x])=>({k:c,n:x.n,m:num(x.m),d:'conta',mio:1}));
  const nom=String(A().settings?.businessName||'').trim()||t.negocio()||'',inc=items.filter(x=>x.iva>0).length*2>=items.length;
  const b={nom:nom==='Mi negocio'?'':nom,aparte:false,uno:S?'servicio':'producto',unos:S?'servicios':'productos',matT:S?'Material':'Lo que te costó',restaT:'lo que costó',restaL:'lo que les costó',subeT:S?'Sube el material':'Sube tu proveedor',ejMat:S?'Ej. navaja, guantes, talco':'Ej. bolsa, etiqueta, hielo',
   p1:S?'Qué se usa':'Lo que te costó',masT:S?'Agregar algo que se usa':'Agregar la bolsa u otra cosa',p1T:S?'¿Qué se usa en cada uno?':'¿Cuánto te costó a ti?',p2T:S?'Quien atiende cuesta, aunque ese rato no haya clientes. Lo tuyo va en la siguiente pregunta.':'Quien atiende también se paga con lo que vendes. Lo tuyo va en la siguiente pregunta.',paso:S?5:.5,
   ivaVenta:gen,ivaCompra:gen,ins,gente:{},maqs:{},items,unidades:[['pieza','Por pieza'],['paquete','Por paquete'],['caja','Por caja'],['bolsa','Por bolsa'],['kg','Por kilo'],['L','Por litro']],
   sueldos:S?[gg('equipo','Quienes atienden','equipo'),gg('ayuda','Recepción y ayuda','recep')]:[gg('ayuda','Quien te ayuda en mostrador','recep'),gg('equipo','Otros sueldos','equipo')],
   gastos:[gg('yo','Tu sueldo','tuyo'),gg('renta','Renta','local'),gg('luz',S?'Luz':'Luz, con refrigeradores','luz'),gg('agua','Agua','aguas'),gg('red','Internet y teléfono','red'),gg('otros','Contador, limpieza y otros','conta'),...extra],estG:!!k.gastosEst,
   base:{modo:k.modo||'peso',modos:['peso','pieza'],peso:k.venta!=null?num(k.venta):real?real.venta:0,pieza:k.pz!=null?num(k.pz):real?real.piezas:0,dia:num(k.dia)||'',dd:num(k.dd)||'',t:inc?gen:0},
   com:k.com??null,tarj:k.tarj??(real?real.tarj:0),meta:k.meta??null,metaIni:S?15:8,real,curso:k.curso||null,tips:S?TIPS_SERV:TIPS_TIENDA};
  b.antes={peso:b.base.peso,pieza:b.base.pieza,tarj:b.tarj};
  /* el mes en curso, día por día: lo que dejó cada venta después de lo que costó y de su comisión */
  const Y=hoy.getFullYear(),M=hoy.getMonth(),dm={},mat={};let sin=0;for(const it of items)mat[it.id]=it.mats.length?MC.cuenta(b,it).mat:0;
  for(const v of ventas){const d=dia(v.createdAt);if(d.slice(0,7)!==H.slice(0,7)||d>H)continue;const z=dm[+d.slice(8)]||(dm[+d.slice(8)]={venta:0,aporta:0});let val=0;
   for(const l of v.items||[]){const r=renglon(l,gen,P),q=num(l.qty),m=mat[l.id]>0?mat[l.id]*q:r.costo;z.venta+=r.neto;if(m!=null){z.aporta+=r.neto-m;val+=num(l.price)*q*(tasaDe(r.p,gen)==='ex'?1.16:1);}else sin+=PESO.has(l.unit)?1:q;}
   if(v.method==='tarjeta')z.aporta-=val*num(b.com)/100;}
  b.mes={y:Y,m:M,nombre:hoy.toLocaleDateString('es-MX',{month:'long'}),ult:new Date(Y,M+1,0).getDate(),hoy:hoy.getDate(),dias:dm,sin:Math.round(sin)};
  return b;
 }
 const datos=()=>{if(!memo){memo=negocio();setTimeout(()=>{memo=null;},0);}return memo;};

 /* lo que se contesta. «fin» es al pasar de pregunta o salir: ahí se guarda el precio de compra, no a cada tecla */
 function guarda(b,it,fin){
  t.actividad();const k=K(),pon=(c,v)=>{if(v==null||v===''||v===false)delete k[c];else k[c]=v;},mapa=(c,z,v)=>{if(v==null||v===0&&c!=='gastos'){if(k[c])delete k[c][z];}else (k[c]||={})[z]=v;};
  for(const x of b.gastos.concat(b.sueldos))if(!x.mio&&num(x.m)!==x.m0){mapa('gastos',x.k,num(x.m));x.m0=num(x.m);}
  const ex=b.gastos.filter(x=>x.mio);for(const c of Object.keys(k.extra||{}))if(!ex.some(x=>x.k===c))delete k.extra[c];for(const x of ex)mapa('extra',x.k,{n:x.n,m:num(x.m)});
  pon('gastosEst',!!b.estG);if(b.base.modo!=='peso'||k.modo)k.modo=b.base.modo;pon('dia',num(b.base.dia)||null);pon('dd',num(b.base.dd)||null);
  if(num(b.base.peso)!==b.antes.peso)k.venta=num(b.base.peso);if(b.real&&k.venta===b.real.venta)delete k.venta;if(num(b.base.pieza)!==b.antes.pieza)k.pz=num(b.base.pieza);if(b.real&&k.pz===b.real.piezas)delete k.pz;
  if(num(b.tarj)!==b.antes.tarj)k.tarj=num(b.tarj);pon('com',b.com);if(b.meta!=null)k.meta=num(b.meta);
  const p=it&&prod(it.id);
  if(p){
   mapa('vecino',p.id,num(it.vecino)||null);if(!it.ivaEn){const x=it.iva,pr=tasaProbable(p,num(b.ivaVenta));mapa2(k,'iva',p.id,x===pr&&(k.iva||{})[p.id]==null?undefined:x);}
   const key='p:'+p.id,listos=it.mats.filter(x=>!(x.i===key&&!(num(b.ins[key].paga)>0)));
   if(listos.length)mapa('it',p.id,{mats:listos.map(x=>({i:x.i,c:r6(num(x.c)),m:num(x.m),...(x.est?{est:true}:{})}))});else if(k.it)delete k.it[p.id];
   for(const x of it.mats){const s=b.ins[x.i];if(x.i===key){if(!(num(s.paga)>0))continue;if(s.toco||(k.ins||{})[key])mapa('ins',key,{paga:num(s.paga),trae:num(s.trae)||1,con:!!s.con});if(s.toco&&fin){s.toco=false;const c=r6(num(s.paga)/(num(s.trae)||1));if(Math.abs(c-num(p.cost))>.000001){p.cost=c;p.updatedAt=new Date().toISOString();}}}
    else if(s.toco||s.nuevo||!(k.ins||{})[x.i]){mapa('ins',x.i,{n:s.n,paga:num(s.paga),trae:num(s.trae)||1,u:s.u,con:!!s.con});s.nuevo=false;if(fin)s.toco=false;}}
  }
  toca();
 }
 /* el 0% también es una respuesta: no se borra como los demás ceros */
 function mapa2(k,c,z,v){if(v===undefined)return;(k[c]||={})[z]=v;}

 const dibP=p=>p.photo?'<img class="dib foto" src="'+esc(p.photo)+'" alt="">':DS.de(p);
 const dibujo=x=>x.mats?dibP(x.prod||{}):x.prod?x.prod.kind==='servicio'?DC.de('guantes'):dibP(x.prod):x.u&&x.n?/guante/i.test(x.n)?DC.de('guantes'):DS.de({name:x.n,category:'',kind:'producto'}):'';
 const cuantos=()=>vivos().length;

 /* ---- la pantalla ---- */
 const TABS=[['platillo','Por producto'],['fijos','Gastos del mes'],['sim','¿Qué pasa si…?'],['palabras','En palabras']];
 function lista(){
  const b=datos(),q=llano(busca),L=b.items.map(it=>{const e=app.estado(it.id,b)||{k:''},f=!it.mats.length||!(it.p>0),c=f?null:MC.cuenta(b,it);return {it,e,f,c,m:f?null:c.m};});
  const n={falta:L.filter(x=>x.f).length,mal:L.filter(x=>x.e.k==='r').length};
  const F=L.filter(x=>(!q||llano(x.it.n).includes(q)||llano(x.it.prod.code).includes(q))&&(ver==='todos'||ver==='falta'&&x.f||ver==='mal'&&x.e.k==='r')).sort((a,z)=>a.f-z.f||(a.f?z.it.uds-a.it.uds||a.it.n.localeCompare(z.it.n):a.m-z.m));
  return {L,F,n,b};
 }
 function pintaLista(){
  const {L,F,n,b}=lista(),h=$('#cosLista');if(!F.some(x=>x.it.id===sel)&&!prod(sel))sel=F[0]?.it.id||'';
  $('#cosFiltro').innerHTML=[['todos','Todos',L.length],['mal','Pierden o no cubren',n.mal],['falta','Falta su costo',n.falta]].map(x=>'<button type="button" data-cos-ver="'+x[0]+'" aria-pressed="'+(ver===x[0])+'">'+x[1]+' <b>'+x[2]+'</b></button>').join('');
  h.innerHTML=F.slice(0,tope).map(({it,e,f,c,m})=>'<button type="button" data-cos-it="'+esc(it.id)+'" aria-pressed="'+(it.id===sel)+'"><span class="cosDib">'+dibP(it.prod)+'</span><span class="cosTx"><b>'+esc(it.n)+'</b><small>'+(f?it.p>0?mx(it.p)+' · falta su costo':'Sin precio':mx(it.p)+' · te cuesta '+mx(c.cuesta))+'</small></span><em class="'+({r:'mal',a:'ojo',v:'bien'}[e.k]||'')+'">'+(f?'Falta':(m<0?'−':'')+Math.abs(Math.round(m))+'%')+'</em></button>').join('')+(F.length>tope?'<button type="button" class="cosMas" data-cos-mas>Ver '+(F.length-tope)+' más</button>':'')||'<p class="cosNada">'+(busca?'Nada con ese nombre.':ver==='falta'?'Todos tienen su costo.':'Ninguno pierde.')+'</p>';
 }
 function monta(h,k,x){if(app&&h)app.monta(h,k,x);}
 function pinta(){
  const V=$('#view-costos');if(!V||!app||t.vista()!=='costos')return;if(!t.admin()){t.ve('inicio');return;}
  if(!$('#cosTabs')){V.innerHTML='<div class="toolsline"><div class="sectionTitle"><h2>Costos</h2><p>Cuánto te queda de verdad de cada venta, ya con renta, sueldos, comisión e IVA.</p></div></div><nav class="cosTabs" id="cosTabs" aria-label="Secciones de costos">'+TABS.map(x=>'<button type="button" data-cos-tab="'+x[0]+'">'+x[1]+'</button>').join('')+'</nav><div id="cosVacio" class="panel" hidden></div><div data-cos-p="platillo" class="cosDos"><div class="panel cosIzq"><div class="cosBusca"><input id="cosBusca" type="search" placeholder="Buscar producto…" autocomplete="off" aria-label="Buscar producto"></div><div class="cosFiltro" id="cosFiltro"></div><div class="cosLista" id="cosLista"></div></div><div class="cosDer" id="cosDer" tabindex="-1"><div id="cosFicha"></div></div></div><div data-cos-p="fijos" id="cosFijos"></div><div data-cos-p="sim" id="cosSim"></div><div data-cos-p="palabras" id="cosPalabras"></div>';
   V.addEventListener('click',e=>{const a=e.target.closest('[data-cos-tab],[data-cos-it],[data-cos-ver],[data-cos-mas],[data-cos-nuevo]');if(!a)return;const d=a.dataset;if(d.cosTab){panel=d.cosTab;pinta();scrollTo(0,0);}else if(d.cosVer){ver=d.cosVer;tope=60;pintaLista();fichaDe();}else if('cosMas' in d){tope+=120;pintaLista();}else if('cosNuevo' in d)bienvenida();else if(d.cosIt){sel=d.cosIt;pintaLista();fichaDe();if(innerWidth<1000)$('#cosDer').scrollIntoView({block:'start'});}});
   $('#cosBusca').addEventListener('input',e=>{busca=e.target.value;tope=60;pintaLista();});}
  const vacio=!cuantos();$('#cosTabs').hidden=vacio&&panel==='platillo';V.querySelectorAll('[data-cos-tab]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.cosTab===panel)));V.querySelectorAll('[data-cos-p]').forEach(x=>{x.hidden=x.dataset.cosP!==panel||vacio&&panel==='platillo';});
  const E=$('#cosVacio');E.hidden=!(vacio&&panel==='platillo');if(!E.hidden)E.innerHTML='<div class="cosEmp"><span class="cosDib g">'+DS.de({name:'refresco',kind:'producto'})+'</span><h3>Empieza con lo que más vendes</h3><p>Los productos de ejemplo no cuentan aquí. Con uno tuyo y cinco preguntas ya ves cuánto te queda.</p><button type="button" class="primary" data-cos-nuevo>Sacar mi primer costo</button></div>';
  if(vacio&&panel==='platillo')return;
  if(panel==='platillo'){pintaLista();fichaDe();}if(panel==='fijos')monta($('#cosFijos'),'gastos');if(panel==='sim')monta($('#cosSim'),'sim',sel);if(panel==='palabras')monta($('#cosPalabras'),'palabras',sel);
 }
 function fichaDe(){const h=$('#cosFicha');if(!h)return;h.hidden=!sel;if(sel)monta(h,'ficha',sel);}

 /* ---- empezar, seguir, recordar ---- */
 function bienvenida(){const S=serv(),cs=S?['Servicios','Cortes','Otros']:['Abarrotes','Bebidas','Lácteos','Botanas','Limpieza','Higiene','Panadería','Otros','Servicios'];
  app.bienvenida({que:S?'¿Qué servicio vendes más?':'¿Qué es lo que más vendes?',ej:S?'Ej. corte clásico':'Ej. refresco de 2.5 litros',grupos:cs.map(c=>[c,c]),g:S?'Servicios':'Bebidas',grupoT:'¿En qué categoría va?',d1:DS.de(S?{name:'corte',kind:'servicio'}:{name:'refresco',kind:'producto'}),nota:'Se agrega a tu catálogo con ese precio. La existencia y lo demás los pones después en Catálogo.',donde:'Inicio y en Costos'});}
 function empieza(){const c=A().costos?.curso;if(c&&prod(c.id))app.abre(c.id);else bienvenida();}
 function pendiente(){
  const k=A().costos||{};if(!app||!t.admin())return null;const p=k.curso&&prod(k.curso.id);
  if(p)return {t:'Te quedaste a la mitad de una cuenta',d:'El costo de '+p.name+'. '+(num(k.curso.k)?'Vas en la pregunta '+Math.min(5,num(k.curso.k))+' de 5.':'Son cinco preguntas.'),b:'Seguir',dib:dibP(p)};
  return k.bienvenida&&!Object.keys(k.hecho||{}).length?{t:'¿Sabes cuánto te queda de cada venta?',d:'Cinco preguntas con un solo '+(serv()?'servicio':'producto')+'.',b:'Empezar',dib:DC.de('reciboC')}:null;
 }
 function aviso(){const h=$('#cosAviso');if(!h)return;const x=pendiente();h.hidden=!x;h.innerHTML=x?'<span class="cosDib">'+x.dib+'</span><span class="cosTx"><b>'+esc(x.t)+'</b><small>'+esc(x.d)+'</small></span><button type="button" class="primary" id="cosSeguir">'+x.b+'</button>':'';if(x)$('#cosSeguir').onclick=empieza;}
 function menus(){const si=!!app&&t.admin();document.querySelectorAll('[data-view="costos"]').forEach(b=>{b.hidden=!si;});const l=$('#pCostoGuia');if(l)l.hidden=!si||!$('#pId').value;}

 try{
  app=g.NuvoorCostos.crea({css:t.css,negocio:()=>{memo=null;return negocio();},guarda,tema:()=>t.tema()==='dark'?'oscuro':'claro',dibujo,
   nace:(b,it)=>b.ins['p:'+it.id]?{i:'p:'+it.id,c:1,m:0,...(b.real?{}:{est:true})}:null,
   precio:(it,p)=>{const z=prod(it.id);if(z){z.price=r2(p);z.updatedAt=new Date().toISOString();toca();}},
   termina:it=>{const k=K(),z=prod(it.id);(k.hecho||={})[it.id]=dia();delete k.bienvenida;let m='';
    /* un servicio con su material por separado: la ficha guarda la suma, para que los reportes la usen */
    if(z&&z.kind==='servicio'){const b=negocio(),x=b.items.find(y=>y.id===z.id),c=x&&MC.cuenta(b,x).mat;if(x&&!x.mats.some(y=>y.i==='p:'+z.id)&&c>0&&Math.abs(c-num(z.cost))>.004){z.cost=c;z.updatedAt=new Date().toISOString();(k.ins||={})['p:'+z.id]={paga:c,trae:1,con:false};m='Su costo en Catálogo quedó en '+mx(c);}}
    toca();return m;},
   curso:c=>{const k=K();if(c)k.curso=c;else delete k.curso;toca();},
   crea:({n,p,g:cat})=>{let z=A().products.find(x=>!x.deleted&&llano(x.name)===llano(n));const ya=new Date().toISOString(),S=cat==='Servicios'||cat==='Cortes';
    if(z){z.price=r2(p);if(z.sample)Object.assign(z,{sample:false,cost:0,stock:0,ivaFiscal:z.ivaFiscal||'pendiente'});z.updatedAt=ya;}
    else{z={id:t.uid(),name:n,code:'',category:cat||'Otros',price:r2(p),cost:0,stock:0,min:S?0:3,unit:S?'servicio':'pza',kind:S?'servicio':'producto',duration:S?30:0,photo:'',expiry:'',satCode:'',satName:'',ivaFiscal:'pendiente',satUnit:'',emoji:'🛍️',sample:false,updatedAt:ya};A().products.unshift(z);}
    delete K().bienvenida;sel=z.id;toca();return z.id;},
   despues:()=>{K().bienvenida=dia();toca();},
   simula:id=>{sel=id;panel='sim';t.ve('costos');pinta();scrollTo(0,0);},
   cerro:id=>{if(id)sel=id;memo=null;t.pinta();}});
 }catch(e){app=null;console.error('Costos:',e);}

 /* Cuenta nueva: al terminar el registro (acceso.js) se deja una marca. Se ofrece una vez, ya adentro, y sólo si el negocio está vacío. */
 const MARCA='nuvoor_costos_nuevo',quita=()=>{try{localStorage.removeItem(MARCA);}catch(_){}};
 const reloj=setInterval(()=>{
  let m='';try{m=localStorage.getItem(MARCA)||'';}catch(_){}if(!m||!app){clearInterval(reloj);return;}
  if(!t.cuenta()||!t.listo())return;if(m!==String(t.cuenta())){clearInterval(reloj);return;}
  if(A().sales.length||vivos().length||Object.keys(A().costos||{}).length){quita();clearInterval(reloj);return;}
  if(document.hidden||window.NuvoorTutorial?.ocupa()||!t.admin()||t.vista()!=='inicio'||!t.libre())return;quita();clearInterval(reloj);bienvenida();
 },700);
 return {pinta,aviso,menus,ganancia,empieza,listo:()=>!!app,ocupada:()=>!!app&&app.ocupada(),  refresca(){memo=null;if(app&&app.abierta()&&!t.admin())app.cierra();menus();aviso();if(t.vista()==='costos'&&!(app&&app.ocupada()))pinta();},
  guia(id){if(!app||!prod(id))return;sel=id;app.abre(id);},ver(id){sel=id;panel='platillo';t.ve('costos');}};
}
g.NuvoorStoreCostos={crear,tasaProbable};
})(window);
