/* SQL 80 y ventas-tablero.js: tablero de ventas del año. Postgres real en memoria (PGlite) y el cálculo de la página.
   Correr:  PGLITE_MODULE=/ruta/a/pglite/dist/index.js node tests/ventas-tablero.mjs
   Datos inventados. */
import fs from 'node:fs'; import assert from 'node:assert/strict'; import vm from 'node:vm';
const { PGlite } = await import(process.env.PGLITE_MODULE || '../tmp/stripe/qa/package/dist/index.js');
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };

// ventas-tablero.js corre en el navegador: lo cargamos en un contexto con window.
const ctx = { window: {}, document: undefined, console }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL('../public/ventas-tablero.js', import.meta.url), 'utf8'), ctx);
const T = ctx.window.NuvoorVentasTablero;

const A = new Date().getFullYear() - 1;   // un año completo ya pasado, para que la prueba no dependa de hoy
const ventas = [
  { folio: 'V1', fecha: `${A - 1}-03-10`, total: 1000, utilidad: 400, piezas: 2, clienteId: 'c1', vendedor: { id: 'u1', nombre: 'Ana' } },
  { folio: 'V2', fecha: `${A}-01-05`, total: 2000, utilidad: 900, piezas: 1, clienteId: 'c1', vendedor: { id: 'u1', nombre: 'Ana' } },
  { folio: 'V3', fecha: `${A}-01-20`, total: 500, utilidad: 100, piezas: 3, clienteId: 'c2', vendedor: { id: 'u2', nombre: 'Jorge' } },
  { folio: 'V4', fecha: `${A}-12-30`, total: 1500, utilidad: 600, piezas: 1, clienteId: 'c3', vendedor: null },
  { folio: 'V5', fecha: `${A}-02-01`, total: 700, utilidad: 0, piezas: 0, clienteId: 'c2', abonoDe: 'V3' },     // abono: no cuenta
  { folio: 'V6', fecha: `${A - 3}-05-05`, total: 9999, utilidad: 1, piezas: 1, clienteId: 'c9' },              // fuera de los tres años
];

await t('la página suma igual que el servidor: meses, al día, nuevos y quién vende', async () => {
  const r = T.agrega(ventas, A, `${A}-12-31`, true);
  assert.equal(r.anio, A);
  const ene = r.meses.find((m) => m.k === `${A}-01`);
  assert.equal(ene.total, 2500); assert.equal(ene.n, 2); assert.equal(ene.util, 1000);
  assert.equal(r.al_dia[String(A)].total, 4000); assert.equal(r.al_dia[String(A - 1)].total, 1000);
  assert.equal(r.nuevos[String(A)], 2);          // c2 y c3; c1 ya compró el año pasado
  assert.equal(r.vendedores[0].nombre, 'Ana'); assert.equal(r.vendedores.find((v) => v.nombre === 'Sin asignar').total, 1500);
  assert.ok(!r.meses.some((m) => m.k.startsWith(String(A - 3))));
  // Sin permiso de utilidad no viaja la utilidad.
  assert.ok(T.agrega(ventas, A, `${A}-12-31`, false).meses[0].util == null);
});

await t('la meta se reparte como vendiste el año pasado o pareja, en múltiplos de 100', async () => {
  const comoAnio = Array.from({ length: 12 }, (_, i) => (i === 0 ? 3000 : 1000));
  const m = T.reparte(140000, comoAnio);
  assert.equal(m.length, 12); assert.ok(m.every((x) => x % 100 === 0));
  assert.equal(m.reduce((a, b) => a + b, 0), 140000); assert.ok(m[0] > m[1]);
  const p = T.reparte(120000, null); assert.ok(p.every((x) => x === 10000));
});

await t('los datos del tablero: avance contra la meta y comparación justa a la misma fecha', async () => {
  const r = T.agrega(ventas, A, `${A}-12-31`, true);
  const d = T.datos(r, { total: 8000, meses: Array(12).fill(8000 / 12) }, `${A}-12-31`);
  assert.equal(d.meta.pct, 50); assert.equal(d.meta.faltan, 4000);
  assert.equal(d.hayPrev, true);
  assert.equal(d.kpi.ventas, 4000); assert.equal(d.kpi.ventasPrev, 1000); assert.equal(d.kpi.delta, 300);
});

/* ---------- SQL 80 ---------- */
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth, public to anon, authenticated; grant execute on all functions in schema auth to anon, authenticated;
create table documentos(cuenta_id uuid, coleccion text, doc_id text, cuerpo jsonb, fecha text, total numeric, actualizado timestamptz default now());
create table roles(usuario uuid, cuenta uuid, rol text);
create function public.rol_en(cuenta uuid) returns text language sql stable security definer as $$select rol from roles where usuario = auth.uid() and roles.cuenta = $1$$;
grant select on documentos to authenticated; grant execute on function public.rol_en(uuid) to authenticated;`);
const sql80 = fs.readFileSync(new URL('../sql/80-ventas-tablero.sql', import.meta.url), 'utf8');
await db.exec(sql80); await db.exec(sql80);   // se puede correr dos veces
const cuenta = '11111111-1111-1111-1111-111111111111', otra = '22222222-2222-2222-2222-222222222222';
const admin = 'aaaaaaaa-0000-0000-0000-000000000001', vende = 'aaaaaaaa-0000-0000-0000-000000000002', prod = 'aaaaaaaa-0000-0000-0000-000000000003';
await db.query("insert into roles values($1,$4,'admin'),($2,$4,'ventas'),($3,$4,'produccion')", [admin, vende, prod, cuenta]);
for (const v of ventas) await db.query("insert into documentos(cuenta_id, coleccion, doc_id, cuerpo) values($1,'ventas',$2,$3::jsonb)", [cuenta, v.folio, JSON.stringify({ venta: v, fecha: v.fecha, total: v.total })]);
await db.query("insert into documentos(cuenta_id, coleccion, doc_id, cuerpo) values($1,'ventas','X1',$2::jsonb)", [otra, JSON.stringify({ venta: { folio: 'X1', fecha: `${A}-01-01`, total: 777777 } })]);
await db.query("insert into documentos(cuenta_id, coleccion, doc_id, cuerpo) values($1,'ventas','X2',$2::jsonb)", [cuenta, JSON.stringify({ venta: { folio: 'X2', fecha: 'ayer', total: 'mucho' } })]);
const como = async (id) => { await db.exec('reset role'); await db.exec(`set request.jwt.claim.sub='${id}'`); await db.exec('set role authenticated'); };
const tablero = async (anio) => (await db.query('select public.nuvoor_ventas_tablero($1,$2) as r', [cuenta, anio])).rows[0].r;

await t('el servidor da lo mismo que la página y no mezcla cuentas ni abonos', async () => {
  await como(admin);
  const r = await tablero(A), p = JSON.parse(JSON.stringify(T.agrega(ventas, A, `${A}-12-31`, true)));
  assert.equal(r.hoy, '12-31'); assert.equal(r.utilidad, true);
  assert.deepEqual(r.meses.map((m) => [m.k, Number(m.total), Number(m.n)]), p.meses.map((m) => [m.k, m.total, m.n]));
  assert.equal(Number(r.al_dia[String(A)].total), 4000); assert.equal(Number(r.nuevos[String(A)]), 2);
  assert.deepEqual(r.vendedores.map((v) => v.nombre), p.vendedores.map((v) => v.nombre));
});

await t('ventas lo ve sin utilidad; producción y quien no está en la cuenta no lo ven', async () => {
  await como(vende);
  const r = await tablero(A); assert.equal(r.utilidad, false); assert.ok(r.meses[0].util == null);
  await como(prod); await assert.rejects(tablero(A), /No tienes permiso/);
  await como('aaaaaaaa-0000-0000-0000-000000000009'); await assert.rejects(tablero(A), /No tienes permiso/);
  await como(admin); await assert.rejects(tablero(1500), /Año no válido/);
  await db.exec('reset role'); await db.exec('set role anon');
  await assert.rejects(db.query('select public.nuvoor_ventas_tablero($1,$2)', [cuenta, A]), /permission denied/);
  await db.exec('reset role');
});

console.log(`\n${ok} pruebas OK`);
