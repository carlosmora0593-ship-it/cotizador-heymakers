/* El SQL 120 que copia Lab → Base de datos es idéntico al archivo, y su señal existe. */
import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const h=fs.readFileSync('public/lab.html','utf8'),w={__MIGRACIONES:[]};vm.runInNewContext(/<script data-sql120>([\s\S]*?)<\/script>/.exec(h)[1],{window:w});
assert.equal(w.__MIGRACIONES[0].sql,fs.readFileSync('sql/120-permisos-por-puesto.sql','utf8'));assert.match(h,/"120-permisos-por-puesto\.sql": "nuvoor_permisos_puesto_disponible"/);assert.match(w.__MIGRACIONES[0].sql,/function public\.nuvoor_permisos_puesto_disponible\(\)/);
for(const f of ['19','41','46','70','100'])assert.ok(fs.readdirSync('sql').some(x=>x.startsWith(f+'-')));console.log('lab: bien');
