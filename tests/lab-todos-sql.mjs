/* Regla de Carlos (28 dic 2026): cada SQL se sube a Lab → Base de datos en cuanto queda escrito, aunque su parte no esté publicada.
   Revisa que todo lo de sql/ esté en Lab, igual al archivo, una sola vez, y que lo que espera no cuente como falta.
   node tests/lab-todos-sql.mjs */
import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const h=fs.readFileSync('public/lab.html','utf8'),w={};w.window=w;
for(const m of h.matchAll(/<script\b[^>]*>(\s*window\.__MIGRACIONES(?:=|\.push)[\s\S]*?)<\/script>/g))vm.runInNewContext(m[1],w);
const L=JSON.parse(JSON.stringify(w.__MIGRACIONES)),A=fs.readdirSync('sql').filter(f=>/^\d+.*\.sql$/.test(f)),n=L.map(m=>m.archivo);
assert.deepEqual(n.filter((x,i)=>n.indexOf(x)!==i),[],'repetidos en Lab');
assert.deepEqual(A.filter(f=>!n.includes(f)),[],'están en sql/ y no en Lab');
assert.deepEqual(n.filter(f=>!A.includes(f)),[],'están en Lab y no en sql/');
const lf=s=>s.replace(/\r\n/g,'\n').trim();
/* del 01 al 17 sólo cambian los nombres de marca anteriores */
assert.deepEqual(L.filter(m=>parseInt(m.archivo)>17&&lf(m.sql)!==lf(fs.readFileSync('sql/'+m.archivo,'utf8'))).map(m=>m.archivo),[],'en Lab dice otra cosa que el archivo');
/* las funciones de la pantalla, tal cual */
const saca=f=>h.match(new RegExp('function '+f+'\\([^)]*\\)\\{[\\s\\S]*?\\n\\}'))?.[0]||h.match(new RegExp('function '+f+'.*'))[0];
const c={window:w,Map,Set,Object,parseInt};vm.createContext(c);
vm.runInContext('let estadoMig={};'+saca('migLista')+saca('migEspera').split('\n')[0]+saca('migFaltan')+';this.pon=e=>{estadoMig=e};this.falta=()=>migFaltan();this.lista=()=>migLista();this.REV='+h.match(/const REVISA_RPC_MIG = (\{[\s\S]*?\n\});/)[1],c);
const orden=c.lista().map(m=>parseInt(m.archivo));assert.deepEqual([...orden],[...orden].sort((a,b)=>a-b));
const espera=L.filter(m=>m.espera);for(const m of espera){assert.match(m.requisito,/^Todavía no lo corras/,m.archivo);assert.ok(c.REV[m.archivo],'sin señal: '+m.archivo);}
c.pon(Object.fromEntries(espera.map(m=>[m.archivo,false])));assert.equal(c.falta(),0,'lo que espera no cuenta como falta');
c.pon({[espera[0].archivo]:false,'100-pin-unico.sql':false});assert.equal(c.falta(),1);
for(const [f,s] of Object.entries(c.REV)){assert.ok(n.includes(f),'señal de un SQL que no está: '+f);assert.ok(A.some(x=>fs.readFileSync('sql/'+x,'utf8').includes(s)),'esa señal no existe: '+s);}
console.log('Lab: '+L.length+' SQL, todos iguales a su archivo; '+espera.length+' en espera');
