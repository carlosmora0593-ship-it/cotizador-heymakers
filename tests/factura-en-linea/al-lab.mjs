/* Mete sql/140-factura-en-linea.sql en el Lab → Base de datos (public/lab.html), o avisa si el del Lab ya no es igual.  node tests/factura-en-linea/al-lab.mjs [--pon] */
import fs from 'node:fs';import assert from 'node:assert/strict';
const P='public/lab.html',A='140-factura-en-linea.sql';let h=fs.readFileSync(P,'utf8');const nl=h.includes('\r\n')?'\r\n':'\n';
const e={archivo:A,titulo:'140 · Factura en línea: el cliente factura su ticket de Restaurant',requisito:'Ya lo puedes correr. Requiere los SQL 33, 38, 42, 52, 55, 65 y 69. Nace apagado: cada restaurante lo prende. También deja que la caja corrija los datos que el SAT no aceptó. Es seguro repetirlo y no borra nada.',sql:fs.readFileSync('sql/'+A,'utf8')};
const linea='<script data-sql140>window.__MIGRACIONES.push('+JSON.stringify(e).replace(/</g,'\\u003c')+');</script>';
const ya=h.split(/\r?\n/).find(l=>l.startsWith('<script data-sql140>'));
if(process.argv[2]==='--pon'){
 if(ya)h=h.replace(ya,()=>linea);else{const L=h.split(nl),i=L.findIndex(l=>l.startsWith('<script data-sql100>'));assert.ok(i>0);L.splice(i+1,0,linea);h=L.join(nl);}
 const S='"100-pin-unico.sql": "nuvoor_pin_disponible"';if(!h.includes('"'+A+'": "nuvoor_factura_linea_disponible"')){assert.ok(h.includes(S));h=h.replace(S,()=>S+','+nl+'  "'+A+'": "nuvoor_factura_linea_disponible"');}
 fs.writeFileSync(P,h);console.log('puesto en el Lab');
}else{assert.equal(ya,linea,'el SQL del Lab no es el de sql/: corre este archivo con --pon');assert.ok(h.includes('"'+A+'": "nuvoor_factura_linea_disponible"'));console.log('Lab al día con '+A);}
