// Prueba la pantalla de Nuvoor Salud en modo demo con jsdom y guarda el HTML de cada vista.
// Uso: node salud-ui.mjs <ruta a public/salud/index.html> <carpeta de salida>
import fs from 'node:fs'; import path from 'node:path'; import {createRequire} from 'node:module';
const require=createRequire(import.meta.url); // necesita jsdom instalado const {JSDOM,VirtualConsole}=require('jsdom');
const [,,archivo,salida]=process.argv; fs.mkdirSync(salida,{recursive:true});
const html=fs.readFileSync(archivo,'utf8');
const vc=new VirtualConsole(); const errores=[]; vc.on('jsdomError',e=>{ if(!/Could not load script|navigation/i.test(e.message)) errores.push(e.message); });
const dom=new JSDOM(html,{url:'https://app.nuvoor.mx/salud/?demo=1',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,
  beforeParse(w){ w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');}; w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
    w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}}); w.confirm=()=>true; if(!w.crypto.randomUUID) w.crypto.randomUUID=()=>String(Math.random()).slice(2);} });
const w=dom.window, d=w.document, $=s=>d.querySelector(s), espera=ms=>new Promise(r=>setTimeout(r,ms));
const ok=(c,m)=>{ if(!c){ console.log('FALLA:',m); process.exitCode=1; } else console.log('ok ·',m); };
const guarda=n=>fs.writeFileSync(path.join(salida,n+'.html'),'<!doctype html>'+d.documentElement.outerHTML);
const clic=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
await espera(300);
ok($('h1')&&/Agenda/.test($('h1').textContent),'abre en la agenda');
ok(d.querySelectorAll('.cita').length===6,'pinta las 6 citas de ejemplo');
ok(d.querySelectorAll('.cal-cab div').length===3,'una columna por profesional');
guarda('1-agenda');
const nexus=[...d.querySelectorAll('.cita')].find(c=>/Nexus/.test(c.textContent)); clic(nexus); await espera(50);
ok(/Agendó Nexus/.test($('.lado').textContent),'el detalle dice que agendó Nexus');
ok(/Falta el consentimiento/.test($('.lado').textContent),'avisa que falta el consentimiento');
guarda('1b-agenda-nexus');
clic([...d.querySelectorAll('.lado [data-accion="estado"]')].find(b=>b.dataset.v==='llego')); await espera(50);
ok(/Ya llegó/.test($('.lado').textContent),'marca que ya llegó');
clic($('[data-accion="nueva-cita"]')); await espera(100);
ok($('#dlg').hasAttribute('open'),'abre nueva cita');
const chips=d.querySelectorAll('#libres .chip'); ok(chips.length>0||/No hay horarios/.test($('#libres').textContent),'busca horarios libres');
if(chips.length){ clic(chips[Math.min(2,chips.length-1)]); await espera(20); }
const sel=$('#dlgForm select[name="paciente"]'); sel.value=sel.options[1].value; sel.options[1].setAttribute('selected','');
guarda('2-nueva-cita');
const antes=d.querySelectorAll('.cita').length;
if(chips.length){ $('#dlgForm').dispatchEvent(new w.SubmitEvent('submit',{bubbles:true,cancelable:true,submitter:$('#dlgForm [value="guardar"]')})); await espera(150);
  ok(!$('#dlg').hasAttribute('open'),'guarda la cita y cierra'); }
clic($('[data-ir="pacientes"]')); await espera(50);
ok(d.querySelectorAll('.renglon').length===5,'lista 5 pacientes'); guarda('3-pacientes');
clic([...d.querySelectorAll('.renglon')].find(r=>/Jorge Medina/.test(r.textContent))); await espera(100);
ok(/Avance de peso/.test($('main').textContent)&&$('svg.grafica'),'expediente con gráfica'); guarda('4-expediente-mediciones');
clic($('[data-v="plan"]')); await espera(50); ok(/1900 kcal/.test($('main').textContent),'plan de alimentación'); guarda('5-expediente-plan');
clic($('[data-v="notas"]')); await espera(50); ok(/Duerme mejor/.test($('main').textContent),'notas de consulta');
clic($('[data-accion="corregir"]')); await espera(50); $('#dlgForm textarea[name="texto"]').value='La cena fácil va 4 días, no 3.';
$('#dlgForm').dispatchEvent(new w.SubmitEvent('submit',{bubbles:true,cancelable:true,submitter:$('#dlgForm [value="guardar"]')})); await espera(150);
ok(/corrección/.test($('main').textContent)&&d.querySelector('.nota.corregida'),'la corrección se agrega y la nota original queda marcada'); guarda('6-expediente-notas');
clic($('[data-v="bitacora"]')); await espera(50); ok(/Lo abrió/.test($('main').textContent)&&/Escribió/.test($('main').textContent),'bitácora de quién abrió'); guarda('7-bitacora');
clic($('[data-ir="pacientes"]')); await espera(50); clic([...d.querySelectorAll('.renglon')].find(r=>/Mariana/.test(r.textContent))); await espera(100);
ok(/registra que el paciente firmó/.test($('main').textContent)&&!$('svg.grafica'),'sin consentimiento no deja escribir el expediente'); guarda('8-sin-consentimiento');
clic($('[data-ir="ajustes"]')); await espera(50); ok(/Lunes 09:00 a 14:00/.test($('main').textContent),'ajustes con horarios'); guarda('9-ajustes');
ok(errores.length===0,'sin errores de JavaScript '+errores.join(' | '));
process.exit();
