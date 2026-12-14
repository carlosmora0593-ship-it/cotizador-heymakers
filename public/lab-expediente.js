/* Nuvoor Lab · Expediente / Documentos legales del negocio (SQL 56).
   Negocios y cuentas → abrir negocio → «Expediente»: constancias de aceptación
   del Aviso de Privacidad y de la Carta de Responsabilidad de Sellos Digitales.
   El PDF vive en el bucket privado expedientes-legales; se abre con una liga
   firmada de 2 minutos. Sólo el equipo de Nuvoor (es_staff) lo ve aquí. */
(function(){
'use strict';
const w=window,d=document;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cuando=t=>{const x=new Date(t);if(!t||isNaN(x))return '';return x.toLocaleString('es-MX',{timeZone:'America/Mexico_City',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})+' (hora CDMX)';};
const TIPO={aviso_csd:'Aviso de Privacidad y Carta de Responsabilidad CSD'};
const s={c:null,filas:null,error:''};

function mensaje(e){
 const m=String(e?.message||e||'');
 if(e?.code==='PGRST202'||/lab_expediente_(lista|archivo)/.test(m)&&/could not find|does not exist|schema cache/i.test(m))return 'Falta instalar el SQL 56 (Base de datos → 56-aviso-legal-csd.sql).';
 if(/Failed to fetch|NetworkError|network/i.test(m))return 'Sin conexión. Revisa tu internet y vuelve a intentar.';
 return m||'No se pudo completar. Vuelve a intentar.';
}
function inserta(cont,c){
 if(!cont||!c)return;
 s.c=c;s.filas=null;s.error='';
 const b=d.createElement('div');b.className='bloque leBloque';b.id='leBloque';
 b.innerHTML='<h3>Expediente · Documentos legales</h3><p class="sitio">Constancias que el negocio aceptó al conectar sus sellos digitales. Las marcadas «Borrador» se aceptaron antes de que el abogado revisara el texto.</p><div id="leLista"><p class="sitio">Cargando el expediente…</p></div>';
 cont.prepend(b);
 carga();
}
async function carga(){
 const id=s.c?.id;
 try{const r=await w.__labExpediente.lista(id);if(s.c?.id!==id)return;s.filas=Array.isArray(r)?r:[];s.error='';}
 catch(e){if(s.c?.id!==id)return;s.filas=null;s.error=mensaje(e);}
 pinta();
}
function pinta(){
 const l=d.getElementById('leLista');if(!l)return;
 if(s.error){l.innerHTML='<p class="sitio">'+esc(s.error)+'</p><p><button class="btn sm" type="button" data-le="recarga">Reintentar</button></p>';return;}
 if(!s.filas.length){l.innerHTML='<p class="sitio">Este negocio todavía no tiene documentos legales. Aparecen aquí cuando su administrador acepta el aviso al conectar sus sellos.</p>';return;}
 l.innerHTML=s.filas.map(f=>'<div class="leFila" style="border-top:1px solid var(--linea,#e2e8f0);padding:10px 0">'
  +'<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><strong>'+esc(TIPO[f.tipo]||'Documento legal')+'</strong>'
  +(f.en_uso?'<span class="chip bien">Vigente</span>':'<span class="chip gris">Anterior</span>')
  +(/BORRADOR/.test(f.version||'')?'<span class="chip aviso">Borrador</span>':'')+'</div>'
  +'<div class="sitio" style="margin-top:4px">Aceptó '+esc(f.correo||'sin correo')+' · '+esc(cuando(f.aceptado_en))+'</div>'
  +'<div class="sitio">'+esc(f.rfc||'')+(f.razon?' · '+esc(f.razon):'')+' · versión '+esc(f.version||'')+'</div>'
  +'<div class="sitio" style="font-family:ui-monospace,monospace;font-size:11px;word-break:break-all">Sello '+esc(f.sello||'')+'</div>'
  +'<div style="margin-top:6px">'+(f.tiene_pdf?'<button class="btn sm" type="button" data-le="pdf" data-id="'+esc(f.id)+'">Descargar PDF</button>':'<small class="sitio">Sin PDF (la conexión de sellos no terminó)</small>')+'</div></div>').join('');
}
d.addEventListener('click',async e=>{
 const b=e.target.closest('[data-le]');if(!b||!d.getElementById('leBloque')?.contains(b))return;
 if(b.dataset.le==='recarga'){d.getElementById('leLista').innerHTML='<p class="sitio">Cargando el expediente…</p>';carga();return;}
 if(b.dataset.le==='pdf'){
  const t=b.textContent;b.disabled=true;b.textContent='Abriendo…';
  try{const url=await w.__labExpediente.archivo(b.dataset.id);w.open(url,'_blank','noopener');}
  catch(err){alert(mensaje(err));}
  finally{b.disabled=false;b.textContent=t;}
 }
});
w.NuvoorLabExpediente={inserta,_estado:s};
})();
