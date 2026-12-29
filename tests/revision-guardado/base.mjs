// Antes corre una vez «node tests/pin-unico-sql.mjs», que arma pin_unico_base. Esto crea la base «lab_base» con todos los SQL en orden (incluido 100) y negocios de prueba
import {execFileSync} from 'node:child_process';import fs from 'node:fs';
const R=new URL('../../',import.meta.url).pathname;const DB=process.env.DBN||'lab_base';
const psql=(db,args,input)=>execFileSync('psql',['-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-d',db,...args],{input,encoding:'utf8',cwd:R,maxBuffer:1e8});
psql('postgres',['-c',`drop database if exists ${DB} with (force)`]);psql('postgres',['-c',`create database ${DB} template pin_unico_base`]);
for(const f of ['100-pin-unico.sql',...fs.readdirSync(R+'sql').filter(f=>/^13\d-/.test(f)).sort()])if(!(process.env.SIN||'').split(',').includes(f.split('-')[0]))psql(DB,['-f','sql/'+f]);
psql(DB,[],`create or replace function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create or replace function auth.uid() returns uuid language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),auth.jwt()->>'sub')::uuid$$;
create or replace function auth.role() returns text language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.role',true),''),auth.jwt()->>'role',current_user::text)$$;`);
try{psql('postgres',[],`create role authenticator login noinherit; grant anon,authenticated,service_role to authenticator;`);}catch(e){}
console.log(DB,'lista');
