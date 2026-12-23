/* SQL 81 y función: personalidad de la IA y reintento después de una falla. Postgres real en memoria (PGlite).
   Correr:  PGLITE_MODULE=/ruta/a/pglite/dist/index.js node --experimental-strip-types --no-warnings tests/nuvoor-ia-personalidad.mjs
   Correos y nombres inventados (dominio .invalid). */
import fs from 'node:fs'; import assert from 'node:assert/strict';
const { PGlite } = await import(process.env.PGLITE_MODULE || '../tmp/stripe/qa/package/dist/index.js');
const F = await import('../supabase/functions/nuvoor-ia/index.ts');
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users(id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth, public to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
create table staff(id uuid primary key, rol text);
create function es_staff() returns boolean language sql stable security definer as $$select exists(select 1 from staff where id=auth.uid())$$;
create function es_super() returns boolean language sql stable security definer as $$select exists(select 1 from staff where id=auth.uid() and rol='dueno')$$;`);
const lee = (f) => fs.readFileSync(new URL('../sql/' + f, import.meta.url), 'utf8');
for (const f of ['75-nexus-producto.sql', '76-nuvoor-ia-canales.sql', '77-nuvoor-ia-numeros.sql', '78-nuvoor-ia-equipo.sql', '79-nuvoor-ia-horarios.sql']) await db.exec(lee(f));

const uno = async (q, p) => (await db.query(q, p)).rows[0];
const como = async (id) => { await db.exec('reset role'); await db.exec('reset request.jwt.claim.sub');
  if (id === 'servicio') await db.exec('set role service_role');
  else if (id) { await db.exec(`set request.jwt.claim.sub='${id}'`); await db.exec('set role authenticated'); } };
const falla = async (q, p, re) => { await assert.rejects(db.query(q, p), re); };
const rpc = async (q, p) => Object.values(await uno(q, p))[0];
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };

const id = async (email) => (await uno('insert into auth.users(email) values($1) returning id', [email])).id;
const carlos = await id('dueno@nuvoor.invalid'), ana = await id('ana@expos.invalid'), jorge = await id('jorge@expos.invalid');
await db.query("insert into staff values($1,'dueno')", [carlos]);
await como(carlos); await rpc("select public.nexus_lab_acceso_agrega('ana@expos.invalid','')");
await como(ana);
const neg = (await rpc("select public.nexus_crea_negocio('Expos Lumen','expos','Ana')")).id;
await rpc("select public.nexus_ia_invita($1,'jorge@expos.invalid','Jorge','equipo')", [neg]);
await db.exec('reset role');
await uno("insert into nexus_canales(negocio_id, red, cuenta, nombre, estado) values($1,'whatsapp','100200300400','Número de prueba','activo') returning id", [neg]);
const msg = (n, contacto, texto) => JSON.stringify({ tipo: 'whatsapp', canal: '100200300400', contacto, nombre: 'Cliente Prueba',
  telefono: '+' + contacto, id_meta: 'wamid.p' + n, clase: 'texto', texto, media: {}, eco: false });
const recibe = async (n, contacto, texto = 'Hola?') => { await como('servicio'); return rpc('select public.nexus_ia_recibe($1::jsonb)', [msg(n, contacto, texto)]); };
const platica = async (contacto) => { await db.exec('reset role'); return uno('select * from nexus_platicas where contacto = $1', [contacto]); };

// Antes del 81: dos pláticas que se quedaron para una persona. Una por el error 410 y otra porque el cliente pidió hablar con alguien.
await recibe(1, '5214430000001'); await recibe(2, '5214430000002'); await db.exec('reset role');
await db.exec("update nexus_platicas set necesita_persona = true, motivo = 'La IA no contestó (410: NVIDIA retiró el modelo)' where contacto = '5214430000001'");
await db.exec("update nexus_platicas set necesita_persona = true, motivo = 'El cliente pidió hablar con alguien' where contacto = '5214430000002'");
const sql81 = lee('81-nuvoor-ia-personalidad.sql');
await db.exec('reset role'); await db.exec(sql81); await db.exec(sql81); // se puede correr dos veces

await t('al correr el 81 se marca sólo la plática trabada por el error de la IA', async () => {
  assert.equal((await platica('5214430000001')).persona_por_falla, true);
  assert.equal((await platica('5214430000002')).persona_por_falla, false);
});

await t('cuando el cliente vuelve a escribir, la plática trabada por el 410 lo intenta otra vez', async () => {
  const r = await recibe(3, '5214430000001', 'Hola? sigue ahí?');
  assert.equal(r.contestar, true);
  const p = await platica('5214430000001');
  assert.equal(p.necesita_persona, false); assert.equal(p.motivo, ''); assert.equal(p.persona_por_falla, false);
});

await t('la que se quedó para una persona por otra razón no cambia', async () => {
  const r = await recibe(4, '5214430000002', 'Hola?');
  assert.equal(r.contestar, false);
  const p = await platica('5214430000002');
  assert.equal(p.necesita_persona, true); assert.equal(p.motivo, 'El cliente pidió hablar con alguien');
});

await t('la función marca la falla y una nueva razón para una persona quita la marca', async () => {
  const pl = (await platica('5214430000001')).id;
  await como('servicio');
  await rpc("select public.nexus_ia_guarda_salida($1,'ia','','retenido','','','{}'::jsonb,'texto',true,'La IA no contestó (500)')", [pl]);
  await rpc('select public.nexus_ia_marca_falla($1)', [pl]);
  assert.equal((await platica('5214430000001')).persona_por_falla, true);
  // Alguien toma la plática: ya no necesita persona y la marca se va.
  await como(ana); await rpc('select public.nexus_ia_toma($1,true)', [pl]);
  const p = await platica('5214430000001');
  assert.equal(p.necesita_persona, false); assert.equal(p.persona_por_falla, false);
  // El equipo no puede marcar fallas.
  await como(jorge); await falla('select public.nexus_ia_marca_falla($1)', [pl], /permission denied/);
});

await t('sólo el dueño ve y guarda la personalidad, y se revisan los valores', async () => {
  await como(jorge);
  await falla('select public.nexus_ia_personalidad($1)', [neg], /Sólo el dueño/);
  await falla("select public.nexus_ia_guarda_personalidad($1,'{\"estilo\":\"formal\"}'::jsonb)", [neg], /Sólo el dueño/);
  await como(ana);
  assert.deepEqual((await rpc('select public.nexus_ia_personalidad($1)', [neg])).personalidad, {});
  await falla("select public.nexus_ia_guarda_personalidad($1,'{\"estilo\":\"grosero\"}'::jsonb)", [neg], /Elige un estilo/);
  await falla("select public.nexus_ia_guarda_personalidad($1,'{\"estilo\":\"formal\",\"humor\":120}'::jsonb)", [neg], /0 a 100/);
  await falla("select public.nexus_ia_guarda_personalidad($1,'{\"estilo\":\"formal\",\"humor\":\"mucho\"}'::jsonb)", [neg], /0 a 100/);
  const p = { estilo: 'formal', formalidad: 85.4, humor: 5, largo: 80, iniciativa: 30, usa: '  con gusto  ', nunca: 'x'.repeat(400), pasa: 'piden descuento', otra: 'se ignora' };
  const r = await rpc('select public.nexus_ia_guarda_personalidad($1,$2::jsonb)', [neg, JSON.stringify(p)]);
  assert.equal(r.personalidad.formalidad, 85); assert.equal(r.personalidad.usa, 'con gusto');
  assert.equal(r.personalidad.nunca.length, 300); assert.equal(r.personalidad.otra, undefined);
  await como('servicio');
  assert.equal((await rpc('select public.nexus_ia_personalidad_servicio($1)', [neg])).estilo, 'formal');
  await como(ana); await falla('select public.nexus_ia_personalidad_servicio($1)', [neg], /permission denied/);
});

await t('la personalidad llega a las instrucciones de la IA sin cambiar las reglas', async () => {
  assert.equal(F.tonoEnTexto({}), ''); assert.equal(F.tonoEnTexto({ estilo: 'constructor' }), '');
  const tono = F.tonoEnTexto({ estilo: 'formal', formalidad: 90, humor: 0, largo: 10, iniciativa: 90, nunca: 'garantizado', pasa: 'piden descuento' });
  assert.match(tono, /usted/); assert.match(tono, /No hagas bromas/); assert.match(tono, /1 o 2 renglones/);
  assert.match(tono, /propón el siguiente paso/); assert.match(tono, /Nunca digas: garantizado/); assert.match(tono, /persona=true también cuando: piden descuento/);
  const m = F.armaMensajesIA({ nombre: 'Expos Lumen' }, [], [{ de: 'cliente', texto: '¿Hablo con Ana?' }], 'whatsapp', { estilo: 'divertido' })[0].content;
  assert.match(m, /Nunca te hagas pasar por una persona/); assert.match(m, /buen humor/);
  assert.ok(m.indexOf('Estilo del negocio') > m.indexOf('Reglas que no se rompen'));
  // Sin personalidad queda como antes.
  assert.doesNotMatch(F.armaMensajesIA({ nombre: 'X' }, [], [], 'whatsapp')[0].content, /Estilo del negocio/);
  // «Como tú» usa los ejemplos del dueño; los demás estilos no.
  assert.match(F.tonoEnTexto({ estilo: 'propio', ejemplos: 'Holaaa, sí hay' }), /Holaaa/);
  assert.doesNotMatch(F.tonoEnTexto({ estilo: 'cercano', ejemplos: 'Holaaa' }), /Holaaa/);
});

await t('si la IA falla, la decisión lo dice para que se reintente; si pide persona, no', async () => {
  const cfg = { url: 'https://ia.invalid/v1', llave: 'x', modelo: 'm', revisor: false };
  const caida = async () => new Response('{}', { status: 500 });
  const d = await F.decide({ texto: '¿Tienen lonas de 2x1?', base: [], negocio: { nombre: 'X' }, red: 'whatsapp' }, caida, cfg);
  assert.equal(d.retener, true); assert.equal(d.falla, true); assert.match(d.motivo, /500/);
  const pide = async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"respuesta":"Le paso con alguien","persona":true,"motivo":"Pidió descuento"}' } }] }), { status: 200 });
  const e = await F.decide({ texto: '¿Me haces descuento?', base: [], negocio: { nombre: 'X' }, red: 'whatsapp' }, pide, cfg);
  assert.equal(e.retener, true); assert.ok(!e.falla);
  // La personalidad viaja hasta la IA.
  let enviado = '';
  const mira = async (_u, o) => { enviado = o.body; return new Response(JSON.stringify({ choices: [{ message: { content: '{"respuesta":"Buenas tardes.","persona":false}' } }] }), { status: 200 }); };
  await F.decide({ texto: 'Hola', base: [], negocio: { nombre: 'X' }, red: 'whatsapp', personalidad: { estilo: 'formal' } }, mira, cfg);
  assert.match(enviado, /Habla de usted/);
});

console.log(`\n${ok} pruebas OK`);
