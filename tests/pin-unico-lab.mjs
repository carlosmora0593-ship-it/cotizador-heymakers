/* El SQL 100 que copia Lab → Base de datos es idéntico al archivo, y su señal existe. */
import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const h=fs.readFileSync('public/lab.html','utf8'),m=/<script data-sql100>([\s\S]*?)<\/script>/.exec(h),w={__MIGRACIONES:[]};assert.ok(m);
vm.runInNewContext(m[1],{window:w});assert.equal(w.__MIGRACIONES[0].sql,fs.readFileSync('sql/100-pin-unico.sql','utf8'));
assert.match(h,/"100-pin-unico\.sql": "nuvoor_pin_disponible"/);assert.match(w.__MIGRACIONES[0].sql,/function public\.nuvoor_pin_disponible\(\)/);console.log('lab: bien');
