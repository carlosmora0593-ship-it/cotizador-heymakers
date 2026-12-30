/* Los SQL 120 a 124 que copia Lab → Base de datos son idénticos al archivo, y su señal existe. */
import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const h=fs.readFileSync('public/lab.html','utf8');
for(const [n,f,s] of [[120,'120-permisos-por-puesto.sql','nuvoor_permisos_puesto_disponible'],[121,'121-soporte-para-el-equipo.sql','nuvoor_soporte_equipo_disponible'],[122,'122-espacio-de-archivos.sql','nuvoor_espacio_archivos_disponible'],[123,'123-cancelar-pedido.sql','nuvoor_cancelar_pedido_disponible'],[124,'124-devolucion-anticipo.sql','nuvoor_devolucion_disponible']]){
  const w={__MIGRACIONES:[]};vm.runInNewContext(new RegExp('<script data-sql'+n+'>([\\s\\S]*?)<\\/script>').exec(h)[1],{window:w});
  assert.equal(w.__MIGRACIONES[0].sql,fs.readFileSync('sql/'+f,'utf8'));assert.ok(h.includes('"'+f+'": "'+s+'"'));assert.ok(w.__MIGRACIONES[0].sql.includes('function public.'+s+'()'));}
for(const f of ['04','19','41','46','70','100'])assert.ok(fs.readdirSync('sql').some(x=>x.startsWith(f+'-')));console.log('lab: bien');
