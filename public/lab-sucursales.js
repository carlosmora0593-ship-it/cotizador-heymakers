/* Nuvoor Lab · Complemento Multisucursal (SQL 94).
   Negocios y cuentas → abrir negocio → Plan y pagos: cuántas sucursales
   pagó la principal, cuáles existen, y ligar o desligar un negocio que ya
   existía. La base revisa que sea del equipo de Nuvoor y el tope de 4. */
(function(){
'use strict';
const w=window,d=document;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const s={c:null,datos:null,error:''};
function mensaje(e){
 const m=String(e?.message||e||'');
 if(/lab_sucursales/.test(m)&&/could not find|does not exist|schema cache/i.test(m)||e?.code==='PGRST202')return 'Falta instalar el SQL 94 (Base de datos → 94-planes-maker-pro.sql).';
 return m||'No se pudo completar. Vuelve a intentar.';
}
function pinta(){
 const box=d.getElementById('lsBloque');if(!box)return;
 if(s.error){box.querySelector('#lsCuerpo').innerHTML='<p class="sitio">'+esc(s.error)+'</p>';return;}
 const x=s.datos;if(!x){box.querySelector('#lsCuerpo').innerHTML='<p class="sitio">Cargando sucursales…</p>';return;}
 const esSucursal=x.principal!==s.c.id,lista=x.sucursales||[];
 box.querySelector('#lsCuerpo').innerHTML=
  (esSucursal?'<p>Es sucursal de <b>'+esc(x.principal_nombre)+'</b>. El plan y los timbres los paga la principal.</p>'+
     '<p><button class="btn sm" type="button" data-ls="desliga" data-id="'+esc(s.c.id)+'">Desligar de la principal</button></p>'
   :'<p>Pagó <b>'+Number(x.pagadas||0)+'</b> de 4 sucursales adicionales y usa <b>'+lista.length+'</b>.</p>'+
     '<p><label>Sucursales pagadas <select id="lsExtra">'+[0,1,2,3,4].map(n=>'<option value="'+n+'"'+(n===Number(x.pagadas)?' selected':'')+'>'+n+'</option>').join('')+'</select></label> '+
     '<button class="btn sm" type="button" data-ls="guarda">Guardar</button></p>'+
     (lista.length?'<ul>'+lista.map(y=>'<li>'+esc(y.nombre)+(y.estado!=='activa'?' · <span class="chip gris">'+esc(y.estado)+'</span>':'')+
       ' <button class="btn sm" type="button" data-ls="desliga" data-id="'+esc(y.id)+'">Desligar</button></li>').join('')+'</ul>':'')+
     '<p><label>Ligar un negocio que ya existe (su id) <input id="lsLiga" inputmode="text" autocomplete="off" placeholder="id del negocio"></label> '+
     '<button class="btn sm" type="button" data-ls="liga">Ligar como sucursal</button></p>')+
  '<p class="sitio" id="lsNota" role="status"></p>';
}
async function carga(){
 const id=s.c?.id;
 try{const r=await w.__labSucursales.estado(id);if(s.c?.id!==id)return;s.datos=r;s.error='';}
 catch(e){if(s.c?.id!==id)return;s.datos=null;s.error=mensaje(e);}
 pinta();
}
async function accion(b){
 const nota=d.getElementById('lsNota'),que=b.dataset.ls;b.disabled=true;if(nota)nota.textContent='Guardando…';
 try{
  if(que==='guarda')s.datos=await w.__labSucursales.extra(s.c.id,Number(d.getElementById('lsExtra').value));
  else if(que==='liga'){const id=String(d.getElementById('lsLiga').value||'').trim();if(!UUID.test(id))throw new Error('Pega el id completo del negocio que será sucursal.');s.datos=await w.__labSucursales.liga(id,s.c.id);}
  else if(que==='desliga'){s.datos=await w.__labSucursales.liga(b.dataset.id,null);}
  s.error='';pinta();const n=d.getElementById('lsNota');if(n)n.textContent='Listo.';
 }catch(e){if(nota)nota.textContent=mensaje(e);b.disabled=false;}
}
function inserta(cont,c){
 if(!cont||!c)return;
 s.c=c;s.datos=null;s.error='';
 const bloque=d.createElement('div');bloque.className='bloque lsBloque';bloque.id='lsBloque';
 bloque.innerHTML='<h3>Multisucursal</h3><div id="lsCuerpo"></div>';
 const sus=[...cont.querySelectorAll('.bloque')].find(b=>(b.querySelector('h3')?.textContent||'').trim()==='Suscripción');
 if(sus)sus.after(bloque);else cont.prepend(bloque);
 bloque.addEventListener('click',e=>{const b=e.target.closest('[data-ls]');if(b)accion(b);});
 pinta();carga();
}
w.NuvoorLabSucursales={inserta,_estado:s};
})();
