/* Función nuvoor-ia (SQL 88): nombre del asistente, citas en la IA, calendario iCal y catálogo grande.
   Correr:  node --experimental-strip-types --no-warnings tests/nuvoor-ia-citas-funcion.mjs
   Datos inventados. */
import assert from 'node:assert/strict';
const F = await import('../supabase/functions/nuvoor-ia/index.ts');
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
const NEG = { id: 'n1', nombre: 'Expos Lumen', giro: 'expos' };
const BASE = [{ id: 'b1', tipo: 'servicio', titulo: 'Visita al stand', precio: 0, detalle: '', claves: '' }];
const IA = (j) => async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(j) } }] }), { status: 200 });
const cfg = { url: 'https://ia.example.com', llave: 'x', modelo: 'm', revisor: false };

await t('el asistente se presenta con su nombre y nunca dice que es humano', async () => {
  assert.equal(F.nombreAsistente({ nombre: '  Sofi <b>' }), 'Sofi b');
  assert.equal(F.nombreAsistente({}), 'Nuvoor IA');
  const s = F.armaMensajesIA(NEG, BASE, [], 'whatsapp', { estilo: 'propio', nombre: 'Sofi', ejemplos: 'Holaaa' })[0].content;
  assert.match(s, /^Eres Sofi, el asistente automático del negocio/);
  assert.match(s, /asistente automático del negocio y ofrece pasarlo con alguien del equipo\. Nunca digas que eres una persona/);
});

const CITAS = { activo: true, minutos: 30, servicios: 'Visita', libres: ['2026-12-24T10:00', '2026-12-24T10:30'] };
await t('con citas activas la IA ofrece sólo horarios libres', async () => {
  const s = F.armaMensajesIA(NEG, BASE, [], 'whatsapp', null, CITAS)[0].content;
  assert.match(s, /2026-12-24T10:00 = jueves 24 dic, 10:00/); assert.match(s, /"cita": null/);
  assert.ok(!F.armaMensajesIA(NEG, BASE, [], 'whatsapp', null, null)[0].content.includes('Citas:'));
  const bien = await F.decide({ texto: 'el jueves a las 10 porfa', base: BASE, negocio: NEG, red: 'whatsapp', citas: CITAS },
    IA({ respuesta: 'Listo, te espero el jueves 24 a las 10:00.', persona: false, cita: { inicio: '2026-12-24T10:00', servicio: 'Visita' } }), cfg);
  assert.deepEqual(bien.cita, { inicio: '2026-12-24T10:00', servicio: 'Visita' });
  const mal = await F.decide({ texto: 'a las 9', base: BASE, negocio: NEG, red: 'whatsapp', citas: CITAS },
    IA({ respuesta: 'Listo, a las 9.', persona: false, cita: { inicio: '2026-12-24T09:00' } }), cfg);
  assert.equal(mal.retener, true); assert.match(mal.motivo, /no está libre/);
  const sin = await F.decide({ texto: 'a las 10', base: BASE, negocio: NEG, red: 'whatsapp', citas: null },
    IA({ respuesta: 'Te paso con el equipo.', persona: false, cita: { inicio: '2026-12-24T10:00' } }), cfg);
  assert.equal(sin.cita, undefined);
});

await t('lo ocupado del calendario sale del iCal, con zona, día completo y repeticiones', async () => {
  const ics = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'DTSTART:20261224T160000Z', 'DTEND:20261224T170000Z', 'SUMMARY:Junta', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;TZID=America/Mexico_City:20261226T090000', 'DTEND;TZID=America/Mexico_City:20261226T100000', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20261225', 'DTEND;VALUE=DATE:20261226', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART:20261224T200000Z', 'DTEND:20261224T210000Z', 'STATUS:CANCELLED', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART:20261224T220000Z', 'DTEND:20261224T230000Z', 'TRANSP:TRANSPARENT', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;TZID=America/Mexico_City:20261221T080000', 'DURATION:PT30M', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE', 'EXDATE;TZID=America/Mexico_City:20261228T080000', 'END:VEVENT',
    'END:VCALENDAR'].join('\r\n');
  const o = F.ocupadoDeICS(ics, Date.parse('2026-12-23T00:00:00Z'), Date.parse('2027-01-01T00:00:00Z'), 'America/Mexico_City');
  const ini = o.map((x) => x.inicio).sort();
  assert.ok(ini.includes('2026-12-24T16:00:00.000Z'));
  assert.ok(ini.includes('2026-12-26T15:00:00.000Z'));                 // 9:00 en CDMX = 15:00 UTC
  assert.ok(ini.includes('2026-12-25T06:00:00.000Z'));                 // día completo desde medianoche local
  assert.ok(!ini.includes('2026-12-24T20:00:00.000Z') && !ini.includes('2026-12-24T22:00:00.000Z'));
  assert.ok(ini.includes('2026-12-23T14:00:00.000Z') && ini.includes('2026-12-30T14:00:00.000Z'));   // miércoles
  assert.ok(!ini.includes('2026-12-28T14:00:00.000Z'));                // la excepción
  assert.equal(o.find((x) => x.inicio === '2026-12-30T14:00:00.000Z').fin, '2026-12-30T14:30:00.000Z');
});

await t('las citas salen en una liga iCal para Google, Outlook o Apple', async () => {
  const t2 = F.citasEnICS({ nombre: 'Expos Lumen', citas: [{ id: 'c1', inicio: '2026-12-24T16:00:00+00:00', minutos: 45, servicio: 'Visita', cliente: 'Laura (ejemplo)', estado: 'confirmada', notas: 'Trae, logo; y medidas' }] });
  assert.match(t2, /BEGIN:VCALENDAR\r\n/); assert.match(t2, /DTSTART:20261224T160000Z\r\nDTEND:20261224T164500Z/);
  assert.match(t2, /SUMMARY:Visita · Laura \(ejemplo\)/); assert.match(t2, /DESCRIPTION:Trae\\, logo\\; y medidas\\nAgendada/); assert.match(t2, /STATUS:CONFIRMED/);
});

await t('sólo lee calendarios conocidos', async () => {
  assert.ok(F.CAL_HOSTS.test('calendar.google.com') && F.CAL_HOSTS.test('p42-caldav.icloud.com'));
  assert.ok(!F.CAL_HOSTS.test('calendar.google.com.evil.example') && !F.CAL_HOSTS.test('169.254.169.254'));
});

await t('con un catálogo grande la IA ve lo que pregunta el cliente', async () => {
  const base = Array.from({ length: 400 }, (_, i) => ({ id: 'p' + i, tipo: 'producto', titulo: 'Artículo ' + i, precio: 10, claves: '', detalle: '' }));
  base.push({ id: 'lona', tipo: 'producto', titulo: 'Lona front 13 oz', precio: 150, claves: 'Gran formato', detalle: '' }, { id: 'r', tipo: 'respuesta', titulo: '¿Horario?', detalle: 'De 9 a 6' });
  const e = F.eligeBase(base, [{ de: 'cliente', texto: '¿Cuánto cuestan las lonas?' }]);
  assert.equal(e.length, 120); assert.ok(e.some((x) => x.id === 'lona')); assert.ok(e.some((x) => x.id === 'r'));
  assert.equal(F.eligeBase(base.slice(0, 50), []).length, 50);
});

console.log(`\n${ok} pruebas OK`);
