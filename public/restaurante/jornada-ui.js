/* Mi jornada: iconos en botones y títulos, y las iniciales de la persona. No toca datos. */
(function(){
 'use strict';
 const S=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
 const IC={
  tema:S('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
  trabajo:S('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>'),
  negocio:S('<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/>'),
  salir:S('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>'),
  reloj:S('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  calendario:S('<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2v4M16 2v4M3 10h18"/>'),
  dinero:S('<rect x="2" y="6" width="20" height="12" rx="3"/><circle cx="12" cy="12" r="2.5"/>'),
  mensaje:S('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
  lista:S('<path d="M9 6h12M9 12h12M9 18h12"/><path d="M3.5 6l1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/>'),
  meta:S('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>'),
  horas:S('<path d="M6 3h12M6 21h12"/><path d="M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/>'),
  ojo:S('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>')
 };
 const $=s=>document.querySelector(s);
 function boton(id,ico,texto){
  const b=$(id);if(!b||b.querySelector('svg'))return;
  b.innerHTML=ico+'<span>'+(texto||b.textContent)+'</span>';
 }
 boton('#jornadaTema',IC.tema);boton('#jornadaTrabajo',IC.trabajo);
 for(const a of document.querySelectorAll('.pfBotones a:not(#jornadaTrabajo)'))if(!a.querySelector('svg'))a.innerHTML=IC.negocio+'<span>'+a.textContent+'</span>';
 boton('#jornadaSalir',IC.salir);
 const REGLAS=[
  [/checada/i,'reloj','verde'],[/pre-?n[oó]mina/i,'dinero','ambar'],[/mi jornada|turnos de la semana/i,'calendario',''],
  [/horas de la semana/i,'horas','cielo'],[/solicitudes|coberturas/i,'mensaje','cielo'],
  [/mis actividades|actividades/i,'lista',''],[/objetivos/i,'meta','verde'],[/por revisar/i,'ojo','ambar']
 ];
 function iconos(){
  for(const h of document.querySelectorAll('#jornadaPanel h2,#jornadaPanel h3')){
   if(h.querySelector(':scope>.jIco'))continue;
   const r=REGLAS.find(x=>x[0].test(h.textContent));
   if(!r)continue;
   const s=document.createElement('span');s.className='jIco '+r[2];s.innerHTML=IC[r[1]];
   h.prepend(s);
  }
 }
 function iniciales(){
  const p=$('#jornadaPersona'),a=$('#jornadaAvatar');
  if(!p||!a)return;
  const n=(p.textContent.split('·')[0]||'').trim();
  a.textContent=n?n.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase():'';
 }
 const panel=$('#jornadaPanel');
 if(panel)new MutationObserver(iconos).observe(panel,{childList:true,subtree:true});
 const persona=$('#jornadaPersona');
 if(persona)new MutationObserver(iniciales).observe(persona,{childList:true,characterData:true,subtree:true});
 iconos();iniciales();
})();
