/* SQL 122: cada quien ve lo que ocupa su negocio y lo que le queda; nadie sin acceso ve nada; el tope es de todos. PIN_DB=base con los SQL hasta el 121 */
import assert from 'node:assert/strict';import fs from 'node:fs';import {execFileSync} from 'node:child_process';
const DB=process.env.PIN_DB,psql=(d,a,s)=>execFileSync('psql',['-X','-q','-At','-v','ON_ERROR_STOP=0','-d',d],{input:s,encoding:'utf8',stdio:['pipe','pipe','ignore']}),L=x=>"'"+String(x).replace(/'/g,"''")+"'",q=s=>psql(DB,[],s).trim();
psql(DB,[],fs.readFileSync('sql/122-espacio-de-archivos.sql','utf8'));
const M=q("select usuario_id||'|'||cuenta_id||'|'||rol from public.membresias order by creado").split('\n').filter(l=>/\|.*\|/.test(l)).map(l=>l.trim().split('|'));
const a=M.find(m=>m[2]==='admin'),b=M.find(m=>m[1]!==a[1]&&m[2]==='admin'),MB=1048576;
const como=(u,rol='authenticated')=>{const o=q("select set_config('request.jwt.claim.sub',"+L(u)+",false),set_config('request.jwt.claims',"+L(JSON.stringify(u?{sub:u,role:rol}:{role:rol}))+",false);set role "+rol+";select 'R='||coalesce(public.nuvoor_espacio_archivos()::text,'nada');");const m=/R=(.*)/.exec(o);return m?m[1]==='nada'?null:JSON.parse(m[1]):'negado'};
const mete=(c,mb,n)=>psql(DB,[],"insert into storage.objects(bucket_id,name,metadata) values ('disenos',"+L(c+'/'+n)+",jsonb_build_object('size',"+Math.round(mb*MB)+"))");
psql(DB,[],"delete from storage.objects");
let r=como(a[0]);assert.deepEqual([r.usado,r.queda],[0,400*MB]);
mete(a[1],30,'1.pdf');mete(b[1],100,'2.pdf');psql(DB,[],"insert into storage.objects(bucket_id,name,metadata) values ('disenos',"+L(a[1]+'/x')+",null),('disenos',"+L(a[1]+'/y')+",'{\"size\":\"raro\"}')");
r=como(a[0]);assert.deepEqual([r.usado,r.queda],[30*MB,370*MB]);r=como(b[0]);assert.deepEqual([r.usado,r.queda],[100*MB,300*MB]);
mete('00000000-0000-0000-0000-000000000009',650,'3.pdf');r=como(a[0]);assert.equal(r.queda,70*MB,'lo de todos cuenta');mete(b[1],200,'4.pdf');assert.equal(como(a[0]).queda,0);
for(const m of M.filter(x=>x[2]!=='admin').slice(0,3))assert.ok(como(m[0]).usado>=0,'cualquier puesto');
assert.equal(como('',"authenticated"),null);assert.equal(como(a[0],'anon'),'negado');
console.log('espacio: bien');
