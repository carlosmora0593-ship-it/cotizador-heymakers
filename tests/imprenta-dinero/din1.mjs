// todas las pantallas de la etapa 3
import {abreD,zz} from './din0.mjs';const W=+process.argv[2]||390,H=+process.argv[3]||844;const x=await abreD(W,H,{fo:process.argv[4]});const {f,rev,k,va,foto,fin,ver}=x;
try{await rev('hoy');await foto('hoy');
await va('dinero',{t:'caja'});await rev('caja');await foto('caja');
for(const t of ['cobrar','facturas','ventas']){await va('dinero',{t});await rev(t);await foto(t);}
for(const v of ['tablero','clientes','corte','analisis','anio']){await va('dinero',{t:'ventas',v});await rev('v '+v);await foto('v-'+v);}
for(const per of ['dia','semana','mes','anio','rango']){await va('dinero',{t:'ventas',v:'corte',per});await rev('corte '+per)}
for(const cl of ['mas','nuevos','fue','deben']){await va('dinero',{t:'ventas',v:'clientes',cl});await rev('cl '+cl)}
await k('[data-a=cli-d]');await rev('cli-d');await foto('cli-d');
await va('dinero',{t:'ventas',v:'tablero'});await k('[data-a=vende-d]');await rev('vende-d');await foto('vende-d');
await va('dinero',{t:'ventas',v:'corte',per:'anio'});await k('[data-a=venta]');await rev('venta');await foto('venta');
await k('[data-a=reportes]').catch(()=>{});await rev('reportes');
await va('clientes');await rev('clientes');await foto('clientes');
for(const c of await ver(()=>clientes.map(c=>c.id))){await va('clientes',{c},120);await rev('ficha '+c)}
await va('clientes',{c:await ver(()=>clientes[0].id)});await foto('ficha');await k('[data-a=cli-edita]');await rev('edita');await foto('edita');
}catch(e){x.S.mal.push(['FALLO',e.message])}await fin();
