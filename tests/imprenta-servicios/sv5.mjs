// Servicios propios, editar una cotización con su arte, cambiar de servicio o a artículo, y subir desde una cotización sin confirmar
import {b,p,f,k,pone,sube,ver,tx,foto,rev,di,mal,zz,A1,A3,fin} from './sv.mjs';
const S=F=>f.evaluate(F=>{const N=IM.N,g=N.de(F);return g.items.map(i=>[i.modo,(i.apps||[]).map(a=>[a.sv||'-',a.ubic,a.ancho,a.alto,!!a.art,!!a.no])])},F);
try{
const pr=await f.evaluate(()=>{const X=window.NISV,q=X.copia('lona'),c=X.copia('copias');q.nom='Gran formato HD';c.nom='Copias de planos';const r=X.crea({nom:'Lo mío',sub:'x',det:'y',dib:'vinil',de:'gran'},[q,c]);return JSON.stringify(r).slice(0,200)});
const ids=await ver(()=>svCat().secciones.flatMap(s=>s.prods||[]).map(p=>[p,svProd(p).nom,!!svProd(p).propia]).filter(x=>x[2]));console.log(JSON.stringify([pr,ids]));
for(const [id,nom] of ids){const r=await ver(id=>[NuvoorArteSvc.llevaSolo(id),NuvoorArteSvc.medida({pid:id,st:svStDefault(id)})],id);di('propio '+nom,/planos/.test(nom)?!r[0]:r[0]&&r[1]&&r[1].w>0,r)}
await f.evaluate(()=>IM.A.cotizar?IM.A.cotizar():document.querySelector('[data-a=cotizar]').click());await zz(300);await k('[data-a=cot-que][data-x=impresion]');await pone('[data-c=cot-cli]','Ejemplo');await k('[data-a=cot-sig]');await k('[data-a=cot-sec][data-x=gran]');await k('[data-a=cot-prod][data-x=lona]');await sube('#svArte input',A3);await foto('lona');
await pone('[data-c=sv-m][data-k=w]','1.5');await zz(300);await rev('lona');di('el análisis cambia con la medida',/puntos por pulgada/.test(await tx('#svArte')),await tx('#svArte'));
await k('[data-a=cot-sig]');await k('[data-a=cot-sig]');await k('[data-a=cot-guarda]',1500);const F=await ver(()=>guardadas[guardadas.length-1].folio);let s=await S(F);di('guardada con medida nueva',s[0][1].length===1&&s[0][1][0][2]===150&&s[0][1][0][4],s);
await f.evaluate(F=>IM.va('pedido',{f:F,t:'resumen'}),F);await zz(300);await rev('pedido cot');await k('.tabs .tab[data-x=diseno]');await rev('diseno cot');await foto('cot-diseno');await sube('[data-c=arte-sube]',A1);di('reemplaza en cotización',/frente\.jpg/.test(await tx('#main')),await tx('#main'));
await k('.tabs .tab[data-x=resumen]');await k('[data-a=ped-edita]',700);await k('[data-a=cot-paso][data-x=servicio]');await k('[data-a=cot-sec][data-x=digital]');await k('[data-a=cot-prod][data-x=copias]');await rev('a copias');di('cambia a copias y el archivo se queda',/frente\.jpg/.test(await tx('#svArte')),await tx('#svArte'));
await k('[data-a=sv-no]');di('no lleva',/No lleva diseño/.test(await tx('#svArte')));await foto('no-lleva');await k('[data-a=cot-paso][data-x=revisa]',500);await k('[data-a=cot-guarda]',1500);s=await S(F);di('copias sin diseño',s[0][1].length===1&&s[0][1][0][5],s);
// de servicio a artículo: no se le cuela el arte del servicio
await f.evaluate(async F=>{const N=IM.N,q=N.copia(N.de(F)),it=N.itemBlanco('articulo'),a=N.M;q.modo='articulo';const x=parent.NuvoorVista.cat.articulos.find(a=>!a.variantes)||parent.NuvoorVista.cat.articulos[0];q.svc=null;q.articuloId=x.id;q.desc=x.nombre;q.cantidad=5;N.guarda(q);await N.asegura(N.de(F))},F);s=await S(F);di('artículo limpio',!s[0][1].some(a=>a[0]!=='-'),s);
}catch(e){mal.push(['EXC',e.stack.slice(0,500)]);await foto('exc')}
await fin();
