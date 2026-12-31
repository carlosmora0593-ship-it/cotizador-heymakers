// Cada trabajo con su imagen o el dibujo de su servicio: Hoy, Pedidos, Taller, Diseño, el pedido, Archivo y Dinero.
// ANCHO ALTO [prefijo de capturas]. NOCHE=1 en modo noche. CARGA=1 mide una lista de 150 pedidos.
import {b,p,f,er,k,sube,ver,tx,foto,rev,di,mal,zz,A3,W,H,fin} from './sv.mjs';import fs from 'fs';
const lien=async(n,w,h,cod,tipo='image/png')=>{fs.writeFileSync('/tmp/'+n,Buffer.from(await p.evaluate((w,h,cod,tipo)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');new Function('x','w','h',cod)(x,w,h);return c.toDataURL(tipo,.9).split(',')[1]},w,h,cod,tipo),'base64'));return '/tmp/'+n};
const STK=await lien('sticker-colmena.png',900,900,"x.fillStyle='#f2b632';x.beginPath();for(let i=0;i<6;i++){const a=Math.PI/3*i-Math.PI/2;x.lineTo(450+420*Math.cos(a),450+420*Math.sin(a))}x.closePath();x.fill();x.fillStyle='#3a2408';x.textAlign='center';x.font='800 170px sans-serif';x.fillText('COLMENA',450,480,680);x.font='600 74px sans-serif';x.fillText('miel de campo',450,590)");
const BLA=await lien('logo-blanco.png',900,500,"x.strokeStyle=x.fillStyle='#fff';x.lineWidth=26;x.beginPath();x.arc(250,250,170,0,7);x.stroke();x.beginPath();x.moveTo(160,320);x.lineTo(250,150);x.lineTo(340,320);x.closePath();x.fill();x.font='800 130px sans-serif';x.fillText('NORTE',460,300,400)");
const TAR=await lien('tarjeta-roble.jpg',2000,1111,"x.fillStyle='#1f3b34';x.fillRect(0,0,w,h);x.fillStyle='#d9b778';x.beginPath();x.arc(430,555,240,0,7);x.fill();x.fillStyle='#1f3b34';x.font='800 260px serif';x.textAlign='center';x.fillText('R',430,650);x.textAlign='left';x.fillStyle='#fff';x.font='700 150px serif';x.fillText('Taller Roble',780,520,1100);x.font='400 90px sans-serif';x.fillStyle='#d9b778';x.fillText('Muebles a la medida',780,680,1100)",'image/jpeg');
fs.writeFileSync('/tmp/letrero.cdr','RIFFxxxxCDR ejemplo '.repeat(400));
const hace=(cli,pid,o={})=>f.evaluate(async(cli,pid,o)=>{const N=IM.N,M=N.M,q=N.nueva();q.cliente=cli;if(o.ref)q.ref=o.ref;q.modo='impresion';q.svc={pid,st:M.svStDefault(pid)};Object.assign(q.svc.st,o.st||{});q.desc=M.svDesc(pid,q.svc.st);M.guardaItemActivo(q);for(const x of o.mas||[]){const it=N.itemBlanco('impresion');it.svc={pid:x,st:M.svStDefault(x)};it.desc=M.svDesc(x,it.svc.st);q.items.push(it)}
 N.guarda(q);await N.asegura(N.de(q.folio));const r=await N.confirma(q.folio,{tipo:'anticipo',monto:10,forma:'Efectivo'});return r.error?'ERR '+r.error:r.folio},cli,pid,o);
const pon=(F,fn,...a)=>ver(async(F,s,a)=>{const g=guardadas.find(x=>x.folio===F);new Function('g','a','return ('+s+')(g,...a)')(g,a);await guardaOrden(F)},F,fn.toString(),a);
const etapa=(F,e)=>pon(F,(g,e)=>{g.op.estatus=e;g.op.historial=[{estatus:'Pendiente'},{estatus:e}];if(e!=='En diseño'&&e!=='Pendiente')g.op.diseno=Object.assign(g.op.diseno||{},{liberado:'2026-12-30',por:'Diseño'})},e);
const arte=async(F,i,a)=>{await f.evaluate(F=>IM.va('pedido',{f:F,t:'diseno'}),F);await zz(300);const id=await f.evaluate((F,i)=>IM.N.appsDe(IM.N.de(F))[i].id,F,i);await sube('[data-c=arte-sube][data-x="'+id+'"]',a,2000)};
const va=async(v,o,ms=900)=>{await f.evaluate((v,o)=>IM.va(v,o),v,o||{});await zz(ms)};
/* qué se ve en el lugar de un pedido */
const mira=(F,s='.tar[data-f="{F}"] .prueba')=>f.evaluate((s,F)=>{const e=document.querySelector(s.replace('{F}',F));if(!e)return null;const d=e.querySelector('.id-d'),i=e.querySelector('.id-f');return {dib:!!d&&d.naturalWidth>0,img:!!i&&i.naturalWidth>0&&+getComputedStyle(i).opacity===1,px:i&&i.naturalWidth,osc:!!i&&i.classList.contains('osc'),mas:(e.querySelector('.id-n')||{}).textContent||'',svg:!!e.querySelector('svg'),mues:!!e.querySelector('.mues'),alto:e.clientHeight,dh:(i||d||{}).clientHeight}},s,F);
const tal=async(F)=>{if(await f.evaluate(()=>!!document.querySelector('[data-a=tal-f]'))){for(let i=0;i<6;i++){if(await f.evaluate(F=>!!document.querySelector('.tar[data-f="'+F+'"]'),F))break;await f.evaluate(i=>{const c=document.querySelectorAll('[data-a=tal-f]')[i];if(c)c.click()},i);await zz(350)}await zz(500)}await f.evaluate(F=>{const e=document.querySelector('.tar[data-f="'+F+'"]');if(e)e.scrollIntoView({block:'center'})},F);await zz(350);return mira(F)};
const cap=async(n)=>{await zz(300);await foto(n)};
try{
/* servicios propios: con el dibujo de un artículo y con una variante */
const PR=await f.evaluate(()=>{const X=NISV,a=X.copia('subPieza'),c=X.copia('rotWrap');a.nom='Tazas de boda';c.nom='Flotillas de reparto';X.crea({nom:'Regalos',dib:'a:taza:',de:'subli'},[Object.assign(a,{dib:'a:taza:'})]);X.crea({nom:'Flotillas',dib:'rotWrap|veh=van',de:'rotul'},[Object.assign(c,{dib:'rotWrap|veh=van'})]);return [a.id,c.id]});
const F={vin:await hace('Colmena','vinil',{st:{w:.05,h:.05,q:156}}),lona:await hace('Café Naranjo','lona',{st:{w:3,h:2,q:1}}),cdr:await hace('Farmacia del Sol','rotVinil'),bla:await hace('Grupo Norte','vinCorte'),taza:await hace('Andrea y Luis',PR[0]),van:await hace('Paquetería Lince',PR[1]),var:await hace('Taller Roble','copias',{mas:['tarjetas','lona']}),ref:await hace('Librería Luna','vinil',{st:{w:1.2,h:.8,q:2}}),rota:await hace('Vivero Encino','lona',{st:{w:2,h:1,q:1}}),bor:await hace('Panadería Trigo','lona')};
for(const x in F)di('pedido '+x,!/ERR/.test(F[x]),F[x]);
await arte(F.vin,0,STK);await arte(F.lona,0,A3);await arte(F.cdr,0,'/tmp/letrero.cdr');await arte(F.bla,0,BLA);await arte(F.var,0,TAR);
/* de antes: la imagen de referencia vivía en el servicio y no había «apps» */
await pon(F.ref,(g,u)=>{g.apps=[];(g.items||[]).forEach(i=>{i.apps=[];i.svc.art={id:'x/ref.png',nombre:'ref.png',url:u}});g.svc=Object.assign({},g.svc,{art:{id:'x/ref.png',nombre:'ref.png',url:u}});g.op.estatus='En impresión';g.op.historial=[{estatus:'Pendiente'},{estatus:'En impresión'}]},'data:image/png;base64,'+fs.readFileSync(STK).toString('base64'));
/* un enlace que ya no sirve y no se puede renovar */
await arte(F.rota,0,TAR);await pon(F.rota,g=>{const v=a=>a.forEach(x=>{if(x.art){x.art.url='http://127.0.0.1:1/no.jpg';x.art.id='x/no.jpg'}});v(g.apps||[]);(g.items||[]).forEach(i=>v(i.apps||[]))});
await ver(()=>{window.__firma=ASSETS.url;ASSETS.url=async r=>window.__nuevo&&r==='x/no.jpg'?window.__nuevo:''});
await etapa(F.lona,'En impresión');await etapa(F.bla,'En impresión');await etapa(F.taza,'En aplicación');await etapa(F.var,'En aplicación');await etapa(F.van,'Pendiente');
await f.evaluate(id=>NISV.borra('p',id),PR[1]);
await f.evaluate(()=>{IM.ui&&(IM.ui.p={})});

await va('taller');let m=await tal(F.lona);di('taller: lona con su imagen',m&&m.img&&!m.mues,m);m=await tal(F.bla);di('logo blanco sobre fondo oscuro',m&&m.img&&m.osc,m);
m=await tal(F.taza);di('servicio propio con su dibujo',m&&m.dib&&!m.img&&!m.mues,m);m=await tal(F.van);di('servicio propio eliminado conserva su dibujo',m&&m.dib&&!m.mues,m);
m=await tal(F.var);di('varios: muestra el que tiene imagen y dice cuántos más',m&&m.img&&m.mas==='+2',m);m=await tal(F.ref);di('pedido de antes con imagen de referencia',m&&m.img,m);m=await tal(F.cdr);di('CDR: el dibujo de su servicio',m&&m.dib&&!m.img,m);m=await tal(F.rota);di('imagen que no carga: el dibujo',m&&m.dib&&!m.img,m);
await rev('taller');await f.evaluate(()=>{document.querySelector('#main').scrollTop=0;scrollTo(0,0)});await f.evaluate(()=>{const c=document.querySelectorAll('[data-a=tal-f]')[2];if(c)c.click()});await cap('taller');
/* la segunda vez ya usa la copia chica y no parpadea */
await zz(700);await va('hoy');await va('taller',{},60);await tal(F.lona);m=await mira(F.lona);di('de regreso, copia chica y al momento',m&&m.img&&m.px<=320,m);
await va('hoy',{},1000);await rev('hoy');await cap('hoy');
await va('diseno',{},1200);await rev('diseno');const PD='.ped[data-x="{F}"] .mini-art';m=await mira(F.vin,PD);di('diseño: sticker con su imagen',m&&m.img,m);m=await mira(F.bor,PD);di('diseño: sin archivo, el dibujo',m&&m.dib&&!m.img,m);
di('diseño: no repite la misma imagen',await f.evaluate(F=>!document.querySelector('.ped[data-x="'+F+'"] .arte-v'),F.vin));di('diseño: el CDR conserva su ficha',await f.evaluate(F=>!!document.querySelector('.ped[data-x="'+F+'"] .arte-v'),F.cdr));await cap('diseno');
await va('pedidos',{},1000);await rev('pedidos');m=await mira(F.vin,PD);di('pedidos: imagen',m&&m.img,m);await cap('pedidos');
/* el pedido */
const HE='.pg-heroe .escenario';
await va('pedido',{f:F.vin,t:'resumen'},1000);m=await mira(F.vin,HE);di('pedido: imagen en grande',m&&m.img&&m.dh>120,m);di('pedido: la medida se conserva',/0\.05 × 0\.05 m/.test(await tx(HE)),await tx(HE));di('el concepto también',!!(await mira(F.vin,'.renglon .mini-art')).img);await rev('pedido');await cap('pedido-imagen');
await va('pedido',{f:F.bor,t:'resumen'},700);m=await mira(F.bor,HE);di('pedido: dibujo del servicio',m&&m.dib&&!m.img,m);await rev('pedido dib');await cap('pedido-dibujo');
await va('pedido',{f:F.taza,t:'resumen'},700);m=await mira(F.taza,HE);di('pedido: servicio propio',m&&m.dib,m);await cap('pedido-propio');
await va('pedido',{f:F.cdr,t:'resumen'},700);di('pedido: dice que el CDR está guardado',/CDR está guardado/.test(await tx(HE)),await tx(HE));await rev('pedido cdr');await cap('pedido-cdr');
await va('pedido',{f:F.var,t:'resumen'},900);await rev('pedido varios');await k('[data-a=item-ver][data-x="1"]',900);m=await mira(F.var,HE);di('varios: el segundo con su imagen',m&&m.img,m);await cap('pedido-varios');
await va('pedido',{f:F.rota,t:'diseno'},1200);di('en Diseño dice que no cargó',/No se pudo cargar/.test(await tx('#main')),(await tx('#main')).slice(0,300));await rev('rota');
/* con enlace nuevo vuelve a verse */
await ver(u=>{window.__nuevo=u},'data:image/png;base64,'+fs.readFileSync(STK).toString('base64'));await va('pedido',{f:F.rota,t:'diseno'},1200);di('enlace vencido: se pide otro',await f.evaluate(()=>{const i=document.querySelector('.arte-v.g img');return !!i&&i.naturalWidth>0}));
await va('archivo');await rev('archivo');await va('dinero');await rev('dinero');
const roto=await f.evaluate(()=>[...document.querySelectorAll('.id-d,.id-f')].filter(i=>i.complete&&!i.naturalWidth).length);di('sin imágenes rotas',!roto,roto);
if(process.env.CARGA){const r=await ver(n=>{const t=JSON.stringify(guardadas.find(x=>x.op&&x.op.estatus==='En impresión'));for(let i=0;i<n;i++){const g=JSON.parse(t.replace(/"id":"([^"]{3,})"/g,(a,b)=>'"id":"'+b+i+'"'));g.folio='CARGA-'+i;g.op.folio='OP-CARGA-'+i;guardadas.push(g)}return guardadas.length},150);const t=await f.evaluate(()=>{const t=performance.now();IM.va('pedidos',{});const a=performance.now()-t,h=document.querySelector('#main').innerHTML.length,t2=performance.now();IM.va('taller',{});return [r=>r,Math.round(a),h,Math.round(performance.now()-t2),document.querySelector('#main').innerHTML.length].slice(1)});console.log('pedidos',r,'ms/tamaño pedidos y taller',JSON.stringify(t))}
}catch(e){mal.push(['EXC',e.stack.slice(0,600)]);await foto('exc')}
await fin();
