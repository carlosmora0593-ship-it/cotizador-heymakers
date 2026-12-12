/* Ajustes del negocio → Facturación electrónica, en autoservicio.
   El dueño o administrador captura sus datos fiscales, sube sus sellos digitales (CSD .cer y .key) con
   su contraseña, y elige serie y folio. Todo viaja a la función configurar-emisor-cfdi, que lo manda
   directo a Facturapi (ambiente de PRUEBAS). Nuvoor no guarda los archivos ni la contraseña.
   Reemplaza NuvoorFiscal.emisor (facturacion-pos.js / facturacion-cfdi.js). Si la función todavía no
   está publicada, se queda la vista anterior. */
(()=>{'use strict';
 const F=window.NuvoorFiscal;if(!F||F.emisorAutoservicio)return;
 const anterior=F.emisor;
 const REGIMENES={'601':['General de Ley Personas Morales',1,0],'603':['Personas Morales con Fines no Lucrativos',1,0],'606':['Arrendamiento',0,1],'608':['Demás ingresos',0,1],'612':['Personas Físicas con Actividades Empresariales y Profesionales',0,1],'620':['Sociedades Cooperativas de Producción',1,0],'621':['Incorporación Fiscal',0,1],'622':['Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras',1,0],'623':['Opcional para Grupos de Sociedades',1,0],'624':['Coordinados',1,0],'625':['Actividades Empresariales con ingresos a través de Plataformas Tecnológicas',0,1],'626':['Régimen Simplificado de Confianza (RESICO)',1,1]};
 const SOCIETARIO=/[\s,]+(S\.?\s?A\.?\s?P\.?\s?I\.?|S\.?\s?A\.?\s?B\.?|S\.?\s?A\.?|S\.?\s?DE\s?R\.?\s?L\.?|S\.?\s?C\.?|A\.?\s?C\.?|S\.?\s?A\.?\s?S\.?|S\.?\s?C\.?\s?P\.?)(\s+DE\s+C\.?\s?V\.?)?\.?\s*$/i;
 const CSS=`
.nvCsd{--c-bg:#f8fafc;--c-card:#ffffff;--c-tx:#0f172a;--c-sub:#475569;--c-line:#e2e8f0;--c-ac:#2563eb;--c-ok:#15803d;--c-okbg:#dcfce7;--c-warn:#a16207;--c-warnbg:#fef9c3;--c-bad:#b91c1c;--c-badbg:#fee2e2;
 background:var(--c-bg);color:var(--c-tx);border:1px solid var(--c-line);border-radius:14px;padding:16px;margin-top:14px;font-size:14px;line-height:1.45;text-align:left}
.nvCsd *{box-sizing:border-box}
.nvCsd h4{margin:0 0 4px;font-size:15px;font-weight:700;color:var(--c-tx)}
.nvCsd p{margin:0}
.nvCsd .nvCsdSub{color:var(--c-sub);font-size:13px}
.nvCsd .nvCsdBloque{background:var(--c-card);border:1px solid var(--c-line);border-radius:12px;padding:14px;margin-top:12px}
.nvCsd .nvCsdNum{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:var(--c-ac);color:#fff;font-size:12px;font-weight:700;margin-right:8px}
.nvCsd .nvCsdGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-top:12px}
.nvCsd label.nvCsdL{display:block;font-size:12px;font-weight:600;color:var(--c-sub);margin-bottom:4px}
.nvCsd input[type=text],.nvCsd input[type=password],.nvCsd input[type=number],.nvCsd select{width:100%;height:40px;border:1px solid #cbd5e1;border-radius:9px;padding:0 11px;background:#fff;color:var(--c-tx);font:inherit}
.nvCsd input:focus,.nvCsd select:focus,.nvCsd button:focus-visible,.nvCsd .nvCsdArchivo:focus-within{outline:2px solid var(--c-ac);outline-offset:1px}
.nvCsd .nvCsdMay{text-transform:uppercase}
.nvCsd .nvCsdAyuda{font-size:12px;color:var(--c-sub);margin-top:4px}
.nvCsd .nvCsdArchivo{position:relative;display:flex;align-items:center;gap:10px;min-height:58px;border:1.5px dashed #94a3b8;border-radius:10px;padding:10px 12px;background:var(--c-bg);cursor:pointer}
.nvCsd .nvCsdArchivo.lleno{border-style:solid;border-color:var(--c-ac);background:#eff6ff}
.nvCsd .nvCsdArchivo input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%}
.nvCsd .nvCsdExt{flex:none;font-weight:800;font-size:12px;color:#fff;background:var(--c-tx);border-radius:6px;padding:4px 7px}
.nvCsd .nvCsdArchivo.lleno .nvCsdExt{background:var(--c-ac)}
.nvCsd .nvCsdNombre{font-size:13px;color:var(--c-sub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nvCsd .nvCsdClave{display:flex;gap:6px}
.nvCsd .nvCsdClave input{flex:1}
.nvCsd .nvCsdSeguro{display:flex;gap:8px;align-items:flex-start;margin-top:12px;padding:10px 12px;border-radius:10px;background:#eff6ff;color:#1e3a8a;font-size:13px}
.nvCsd button.nvCsdBtn{height:40px;border-radius:9px;border:1px solid #cbd5e1;background:#fff;color:var(--c-tx);font:inherit;font-weight:600;padding:0 14px;cursor:pointer}
.nvCsd button.nvCsdBtn.primario{background:var(--c-ac);border-color:var(--c-ac);color:#fff}
.nvCsd button.nvCsdBtn:disabled{opacity:.55;cursor:default}
.nvCsd .nvCsdAcciones{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.nvCsd .nvCsdMsg{margin-top:12px;padding:10px 12px;border-radius:10px;font-size:13px}
.nvCsd .nvCsdMsg.error{background:var(--c-badbg);color:var(--c-bad)}
.nvCsd .nvCsdMsg.ok{background:var(--c-okbg);color:var(--c-ok)}
.nvCsd .nvCsdMsg.info{background:#e2e8f0;color:var(--c-tx)}
.nvCsd .nvCsdBadge{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:4px 10px;font-size:12px;font-weight:700}
.nvCsd .nvCsdBadge.ok{background:var(--c-okbg);color:var(--c-ok)}
.nvCsd .nvCsdBadge.ok:before{content:"";width:8px;height:8px;border-radius:50%;background:var(--c-ok)}
.nvCsd .nvCsdBadge.prueba{background:#e2e8f0;color:var(--c-sub)}
.nvCsd .nvCsdDatos{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-top:12px}
.nvCsd .nvCsdDato small{display:block;font-size:12px;color:var(--c-sub)}
.nvCsd .nvCsdDato b{font-size:14px;word-break:break-word}
.nvCsd .nvCsdAlerta{margin-top:12px;padding:10px 12px;border-radius:10px;font-size:13px}
.nvCsd .nvCsdAlerta.amarilla{background:var(--c-warnbg);color:var(--c-warn)}
.nvCsd .nvCsdAlerta.roja{background:var(--c-badbg);color:var(--c-bad)}
.nvCsd a.nvCsdPdf{color:var(--c-ac);font-weight:600}
[data-nv-csd-oculto]{display:none!important}`;
 function estilo(){if(document.getElementById('nvCsdCss'))return;const s=document.createElement('style');s.id='nvCsdCss';s.textContent=CSS;document.head.append(s);}
 const el=(tag,props={},...hijos)=>{const n=document.createElement(tag);for(const[k,v]of Object.entries(props)){if(v==null)continue;if(k==='class')n.className=v;else if(k==='text')n.textContent=v;else if(k in n&&k!=='list')n[k]=v;else n.setAttribute(k,v);}n.append(...hijos.filter(h=>h!=null));return n;};
 const fecha=s=>{const d=new Date(s);return isNaN(d)?'':d.toLocaleDateString('es-MX',{day:'numeric',month:'long',year:'numeric'});};

 class ErrorLlamada extends Error{constructor(m,status){super(m);this.status=status;}}
 async function llamar(getContext,cuerpo){
  const c=getContext();if(!c?.cliente||!c.cuenta)throw new ErrorLlamada('Conecta la cuenta de este negocio para configurar la facturación.',0);
  const {data,error}=await c.cliente.auth.getSession();if(error||!data?.session)throw new ErrorLlamada('Vuelve a iniciar sesión para configurar la facturación.',401);
  const url=String(window.CONFIG?.SUPABASE_URL||'').replace(/\/+$/,'');
  const form=cuerpo instanceof FormData;if(form)cuerpo.set('negocio_id',c.cuenta);
  const headers={Authorization:'Bearer '+data.session.access_token,apikey:window.CONFIG?.SUPABASE_ANON_KEY||''};if(!form)headers['Content-Type']='application/json';
  let r;
  try{r=await fetch(url+'/functions/v1/configurar-emisor-cfdi',{method:'POST',headers,body:form?cuerpo:JSON.stringify({...cuerpo,negocio_id:c.cuenta}),signal:AbortSignal.timeout(form?90000:45000)});}
  catch(_){throw new ErrorLlamada('No hubo respuesta. Revisa tu internet e intenta de nuevo.',0);}
  if(getContext()?.cuenta!==c.cuenta)throw new ErrorLlamada('La cuenta cambió. Vuelve a abrir Ajustes.',409);
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw new ErrorLlamada(d.error||'No se pudo completar. Intenta de nuevo.',r.status);
  return d;
 }

 // Oculta (sin borrar) los campos que antes sólo se guardaban en este dispositivo.
 function ocultaAnterior(host,root){
  const marcar=n=>{if(n&&n!==root&&!n.contains(root)){n.setAttribute('data-nv-csd-oculto','');}};
  const campos=host.querySelector('#timbradoCampos');
  if(campos){[...campos.children].forEach(marcar);return;}           // Imprenta / Taller
  if(host.closest('#restaurantFiscalSettings')){[...host.children].forEach(marcar);const h=host.closest('#restaurantFiscalSettings').querySelector('header .hint');if(h)h.textContent='tus sellos digitales y datos fiscales';return;}
  const ayuda=[...host.children].find(n=>n.classList.contains('subtleHelp'));            // Tienda
  if(ayuda)ayuda.textContent='Tus datos fiscales y tus sellos digitales (CSD) para timbrar con Facturapi.';
 }
 function muestraAnterior(host){host.querySelectorAll('[data-nv-csd-oculto]').forEach(n=>n.removeAttribute('data-nv-csd-oculto'));}

 function emisor(host,getContext,classes={secondary:'btn'}){
  if(!host||host.querySelector('[data-fiscal-emisor]'))return;
  estilo();
  const destino=host.querySelector('#timbradoCampos')||host;   // dentro de #timbradoCampos respeta el candado del plan
  const root=el('section',{class:'nvCsd','data-fiscal-emisor':'1','aria-label':'Facturación electrónica'});
  const cuerpo=el('div',{},el('p',{class:'nvCsdSub',role:'status',text:'Revisando tu facturación…'}));
  root.append(cuerpo);destino.append(root);
  const st={ficha:null,cuenta:null,cargando:false,editando:false,pdf:null};

  const caer=()=>{ // la función aún no está publicada: vuelve la vista de antes
   root.remove();muestraAnterior(host);
   if(typeof anterior==='function')anterior(host,getContext,classes);
  };
  async function cargar(forzar){
   const c=getContext();
   if(!c?.cliente||!c.cuenta){pinta(el('p',{class:'nvCsdSub',text:'Conecta la cuenta de este negocio para configurar la facturación.'}));return;}
   if(st.cargando||!forzar&&st.cuenta===c.cuenta&&st.ficha)return;
   st.cargando=true;
   try{const d=await llamar(getContext,{accion:'estado'});st.ficha=d;st.cuenta=c.cuenta;st.editando=false;ocultaAnterior(host,root);dibuja();}
   catch(e){
    if(!st.ficha&&(e.status===404||e.status===503||e.status===0&&!/Conecta/.test(e.message))){caer();return;}
    pinta(el('p',{class:'nvCsdMsg error',role:'alert',text:e.status===403?'Sólo el dueño o el administrador del negocio puede ver la facturación electrónica.':e.message}));
   }finally{st.cargando=false;}
  }
  const pinta=(...n)=>{cuerpo.replaceChildren(...n);};

  function dibuja(){
   const f=st.ficha||{};
   if(f.conectado&&!st.editando)return pinta(...activo(f));
   if(!f.puede_editar)return pinta(el('h4',{text:'Facturación electrónica'}),el('p',{class:'nvCsdSub',text:'Todavía no está activa. El dueño o el administrador del negocio puede conectarla aquí con sus sellos digitales.'}));
   pinta(...formulario(f));
  }

  // ----- Estado activo -----
  function activo(f){
   const dias=typeof f.dias_para_vencer==='number'?f.dias_para_vencer:null;
   const out=[el('div',{style:'display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between'},
     el('h4',{text:'Facturación electrónica'}),
     el('div',{style:'display:flex;gap:6px;flex-wrap:wrap'},el('span',{class:'nvCsdBadge ok',text:'Facturación activa'}),el('span',{class:'nvCsdBadge prueba',text:'Pruebas'})))];
   const reg=REGIMENES[f.regimen];
   out.push(el('div',{class:'nvCsdDatos'},
    dato('RFC vinculado',f.rfc||'—'),dato('Razón social',f.razon||'—'),
    reg?dato('Régimen fiscal',f.regimen+' · '+reg[0]):null,
    dato('Sellos (CSD) vigentes hasta',f.csd_vigencia_hasta?fecha(f.csd_vigencia_hasta):'Sin dato'),
    f.serie_cfdi?dato('Siguiente factura',f.serie_cfdi+'-'+(f.folio_cfdi||1)):null));
   if(dias!=null&&dias<0)out.push(el('p',{class:'nvCsdAlerta roja',role:'alert',text:'Tus sellos digitales ya vencieron. Tramita unos nuevos en el SAT y súbelos con "Actualizar sellos" para seguir facturando.'}));
   else if(dias!=null&&dias<30)out.push(el('p',{class:'nvCsdAlerta amarilla',role:'status',text:'Tus sellos digitales vencen en '+(dias===0?'menos de un día':dias===1?'1 día':dias+' días')+'. Tramita unos nuevos en el SAT y súbelos aquí antes de esa fecha.'}));
   if(f.puede_editar){
    const msg=el('div',{'aria-live':'polite'});
    const act=el('button',{type:'button',class:'nvCsdBtn',text:'Actualizar sellos'});
    const tim=el('button',{type:'button',class:'nvCsdBtn primario',text:'Emitir timbre de prueba'});
    act.addEventListener('click',()=>{st.editando=true;dibuja();});
    tim.addEventListener('click',async()=>{
     tim.disabled=act.disabled=true;tim.textContent='Timbrando…';msg.replaceChildren();
     try{
      const d=await llamar(getContext,{accion:'prueba'});
      const linea=el('p',{class:'nvCsdMsg ok',role:'status'},'Timbre de prueba listo'+(d.serie||d.folio?' · '+[d.serie,d.folio].filter(Boolean).join('-'):'')+(d.uuid?' · UUID '+d.uuid:'')+'. No tiene validez fiscal. ');
      if(d.pdf_base64){if(st.pdf)URL.revokeObjectURL(st.pdf);const b=Uint8Array.from(atob(d.pdf_base64),ch=>ch.charCodeAt(0));st.pdf=URL.createObjectURL(new Blob([b],{type:'application/pdf'}));linea.append(el('a',{class:'nvCsdPdf',href:st.pdf,download:'timbre-prueba-'+(d.uuid||'nuvoor')+'.pdf',text:'Descargar PDF'}));}
      msg.replaceChildren(linea);
     }catch(e){msg.replaceChildren(el('p',{class:'nvCsdMsg error',role:'alert',text:e.message}));}
     finally{tim.disabled=act.disabled=false;tim.textContent='Emitir timbre de prueba';}
    });
    out.push(el('div',{class:'nvCsdAcciones'},act,tim),msg);
   }
   if(!f.autoservicio&&f.puede_editar)out.push(el('p',{class:'nvCsdAyuda',text:'Esta conexión la hizo Nuvoor. Puedes actualizar tus sellos aquí cuando lo necesites.'}));
   return out;
  }
  const dato=(t,v)=>el('div',{class:'nvCsdDato'},el('small',{text:t}),el('b',{text:v}));

  // ----- Formulario de 3 bloques -----
  function formulario(f){
   const actualizando=!!f.conectado;
   const id=k=>'nvCsd_'+k+'_'+Math.random().toString(36).slice(2,7);
   const campo=(label,input,ayuda)=>{input.id=input.id||id('c');return el('div',{},el('label',{class:'nvCsdL',for:input.id,text:label}),input,ayuda?el('p',{class:'nvCsdAyuda',text:ayuda}):null);};
   const rfc=el('input',{type:'text',class:'nvCsdMay',maxLength:13,autocomplete:'off',spellcheck:false,placeholder:'XAXX010101000',value:f.rfc||''});
   const razon=el('input',{type:'text',class:'nvCsdMay',maxLength:254,autocomplete:'organization',placeholder:'MI NEGOCIO',value:f.razon||''});
   const regimen=el('select',{});
   const cp=el('input',{type:'text',inputMode:'numeric',maxLength:5,autocomplete:'postal-code',placeholder:'58000',value:f.cp||''});
   const llenaRegimen=()=>{
    const largo=rfc.value.trim().length,moral=largo===12,fisica=largo===13,actual=regimen.value||f.regimen||'';
    regimen.replaceChildren(el('option',{value:'',text:'Elige tu régimen'}));
    for(const[k,[n,m,fi]]of Object.entries(REGIMENES)){if(moral&&!m||fisica&&!fi)continue;regimen.append(el('option',{value:k,text:k+' · '+n}));}
    regimen.value=[...regimen.options].some(o=>o.value===actual)?actual:'';
   };
   llenaRegimen();
   rfc.addEventListener('input',()=>{const p=rfc.selectionStart;rfc.value=rfc.value.toUpperCase().replace(/[^A-ZÑ&0-9]/g,'');try{rfc.setSelectionRange(p,p);}catch(_){}llenaRegimen();});
   razon.addEventListener('input',()=>{const p=razon.selectionStart;razon.value=razon.value.toUpperCase();try{razon.setSelectionRange(p,p);}catch(_){}});
   cp.addEventListener('input',()=>{cp.value=cp.value.replace(/\D/g,'').slice(0,5);});

   const archivo=(ext,texto)=>{
    const input=el('input',{type:'file',accept:'.'+ext,'aria-label':texto});
    const nombre=el('span',{class:'nvCsdNombre',text:texto});
    const caja=el('label',{class:'nvCsdArchivo'},el('span',{class:'nvCsdExt',text:'.'+ext}),nombre,input);
    input.addEventListener('change',()=>{const a=input.files?.[0];caja.classList.toggle('lleno',!!a);nombre.textContent=a?a.name:texto;});
    return {input,caja};
   };
   const cer=archivo('cer','Certificado (.cer)'),key=archivo('key','Llave privada (.key)');
   const clave=el('input',{type:'password',autocomplete:'off',spellcheck:false,maxLength:256});
   clave.id=id('clave');
   const ver=el('button',{type:'button',class:'nvCsdBtn','aria-pressed':'false','aria-controls':clave.id,text:'Mostrar'});
   ver.addEventListener('click',()=>{const m=clave.type==='password';clave.type=m?'text':'password';ver.textContent=m?'Ocultar':'Mostrar';ver.setAttribute('aria-pressed',String(m));});

   const serie=el('input',{type:'text',class:'nvCsdMay',maxLength:10,placeholder:'A',value:f.serie_cfdi||'A'});
   const folio=el('input',{type:'number',min:1,step:1,inputMode:'numeric',placeholder:'1',value:String(f.folio_cfdi||1)});
   serie.addEventListener('input',()=>{serie.value=serie.value.toUpperCase().replace(/[^A-Z0-9]/g,'');});

   const msg=el('div',{'aria-live':'polite'});
   const enviar=el('button',{type:'button',class:'nvCsdBtn primario',text:actualizando?'Guardar cambios':'Conectar facturación'});
   const cancelar=actualizando?el('button',{type:'button',class:'nvCsdBtn',text:'Cancelar'}):null;
   cancelar?.addEventListener('click',()=>{st.editando=false;dibuja();});

   const error=t=>{msg.replaceChildren(el('p',{class:'nvCsdMsg error',role:'alert',text:t}));};
   enviar.addEventListener('click',async()=>{
    const R=rfc.value.trim(),Z=razon.value.trim().replace(/\s+/g,' '),G=regimen.value,P=cp.value.trim(),S=serie.value.trim(),N=Number(folio.value);
    const ca=cer.input.files?.[0],ka=key.input.files?.[0],pw=clave.value;
    if(!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(R))return error('Revisa el RFC: son 12 caracteres para empresas y 13 para personas físicas.'),rfc.focus();
    if(Z.length<2)return error('Escribe tu razón social como aparece en tu Constancia de Situación Fiscal.'),razon.focus();
    if(SOCIETARIO.test(Z))return error('Escribe la razón social sin el régimen societario: quita "S.A. de C.V.", "S. de R.L.", etc.'),razon.focus();
    if(!G)return error('Elige tu régimen fiscal.'),regimen.focus();
    if(!/^\d{5}$/.test(P))return error('El código postal de expedición son 5 números.'),cp.focus();
    if(!/^[A-Z0-9]{1,10}$/.test(S))return error('La serie va en letras o números, sin espacios (ejemplo: A).'),serie.focus();
    if(!Number.isInteger(N)||N<1)return error('El siguiente folio debe ser un número entero desde 1.'),folio.focus();
    const algo=!!(ca||ka||pw);
    if((!actualizando||algo)&&(!ca||!ka||!pw))return error(actualizando?'Para cambiar tus sellos sube el .cer, el .key y escribe la contraseña de la llave privada.':'Sube tu archivo .cer, tu archivo .key y escribe la contraseña de la llave privada.');
    if(ca&&!/\.cer$/i.test(ca.name))return error('El certificado debe ser el archivo que termina en .cer.');
    if(ka&&!/\.key$/i.test(ka.name))return error('La llave privada debe ser el archivo que termina en .key.');
    const fd=new FormData();
    fd.set('rfc',R);fd.set('razon_social',Z);fd.set('regimen',G);fd.set('cp',P);fd.set('serie',S);fd.set('folio',String(N));
    if(algo){fd.set('cer',ca,'certificado.cer');fd.set('key',ka,'llave.key');fd.set('password',pw);}
    enviar.disabled=true;if(cancelar)cancelar.disabled=true;enviar.textContent='Conectando con Facturapi…';
    msg.replaceChildren(el('p',{class:'nvCsdMsg info',role:'status',text:'Enviando tus datos a Facturapi. Esto tarda unos segundos.'}));
    try{
     const d=await llamar(getContext,fd);
     clave.value='';cer.input.value='';key.input.value='';
     st.ficha={...(st.ficha||{}),...(d.ficha||{})};st.editando=false;dibuja();
     cuerpo.prepend(el('p',{class:'nvCsdMsg ok',role:'status',style:'margin:0 0 12px',text:actualizando?'Listo, tus cambios quedaron guardados.':'Listo, tu facturación quedó conectada. Ya puedes emitir un timbre de prueba.'}));
    }catch(e){
     error(e.status===401?'Tu sesión ya no está vigente. Vuelve a entrar e intenta de nuevo.':e.message);
     clave.value='';
     enviar.disabled=false;if(cancelar)cancelar.disabled=false;enviar.textContent=actualizando?'Guardar cambios':'Conectar facturación';
    }
   });

   const aviso=f.disponible===false?el('p',{class:'nvCsdMsg info',role:'status',text:'La conexión de Nuvoor con Facturapi todavía no está lista. Puedes capturar tus datos, pero aún no se podrán guardar.'}):null;
   if(f.disponible===false)enviar.disabled=true;
   return [
    el('h4',{text:actualizando?'Actualizar facturación electrónica':'Conecta tu facturación electrónica'}),
    el('p',{class:'nvCsdSub',text:'Sólo necesitas tu Constancia de Situación Fiscal y tus sellos digitales (CSD) del SAT. Estás en ambiente de pruebas: lo que timbres no tiene validez fiscal.'}),
    aviso,
    el('div',{class:'nvCsdBloque'},
     el('h4',{},el('span',{class:'nvCsdNum',text:'1'}),'Datos fiscales del emisor'),
     el('div',{class:'nvCsdGrid'},
      campo('RFC',rfc),
      campo('Razón social',razon,'Como en tu constancia, sin "S.A. de C.V." ni otro régimen societario.'),
      campo('Régimen fiscal',regimen),
      campo('Código postal de expedición',cp,'El de tu domicilio fiscal.'))),
    el('div',{class:'nvCsdBloque'},
     el('h4',{},el('span',{class:'nvCsdNum',text:'2'}),'Sellos digitales (CSD)'),
     el('p',{class:'nvCsdSub',text:actualizando?'Súbelos sólo si vas a cambiarlos (por ejemplo, porque vencen). Si sólo cambias datos o folios, déjalos vacíos.':'Son los archivos que te dio el SAT al tramitar tus sellos con Certifica. No son los de tu e.firma (FIEL).'}),
     el('div',{class:'nvCsdGrid'},
      el('div',{},el('span',{class:'nvCsdL',text:'Certificado'}),cer.caja),
      el('div',{},el('span',{class:'nvCsdL',text:'Llave privada'}),key.caja),
      el('div',{},el('label',{class:'nvCsdL',for:clave.id,text:'Contraseña de llave privada'}),el('div',{class:'nvCsdClave'},clave,ver))),
     el('p',{class:'nvCsdSeguro'},el('span',{'aria-hidden':'true',text:'🔒'}),el('span',{text:'Tus archivos y tu contraseña viajan cifrados directo a Facturapi, el proveedor autorizado por el SAT para timbrar. Nuvoor no los guarda.'}))),
    el('div',{class:'nvCsdBloque'},
     el('h4',{},el('span',{class:'nvCsdNum',text:'3'}),'Control de folios'),
     el('div',{class:'nvCsdGrid'},
      campo('Serie',serie,'Ejemplo: A'),
      campo('Siguiente folio',folio,'Ejemplo: 1. No puede ser menor al último que ya usaste.'))),
    el('div',{class:'nvCsdAcciones'},enviar,cancelar),
    msg];
  }

  // Carga cuando la tarjeta se ve (las apps la montan antes de tener sesión).
  if(window.IntersectionObserver){new IntersectionObserver(es=>{if(es.some(x=>x.isIntersecting))cargar(false);}).observe(root);}
  else setTimeout(()=>cargar(false),0);
 }
 F.emisor=emisor;F.emisorAutoservicio=true;
})();
