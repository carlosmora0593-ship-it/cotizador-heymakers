# PIN único de cada persona (parte común de todos los productos)

Pedido de Carlos, 26 dic 2026: «cada empleado debe tener un pin único e irrepetible, por tanto sólo poniendo el pin pueden
entrar y salir… para checar con el teléfono debemos escanear código qr… en una tableta del trabajo debe ser con foto sin
necesidad del qr… poniendo una sola vez el pin».

Rama `pin-unico`, desde `main` (8e0ddd6). **No está publicada.** Publicar, correr el SQL y activar algo espera su sí.
La usan Restaurant, Imprenta, Store y Health. Ningún producto hace la suya: si falta algo, se cambia aquí.

## Archivos

- `sql/100-pin-unico.sql` (también en Lab → Base de datos, señal `nuvoor_pin_disponible`). No lleva funciones de Supabase
  ni claves a mano: la llave se crea sola en el cajón cifrado (Vault).
- `public/personal/pin-unico.js` y `pin-unico.css`: la pantalla de bloqueo.
- `public/personal/checkin.js`: sólo se agregó `NuvoorCheckin.escanear(op, accion)`.
- Pruebas: `tests/pin-unico-sql.mjs` (35), `tests/pin-unico-ui.mjs` (18), `tests/pin-unico-lab.mjs`. Las dos primeras arman un
  Postgres con **todos** los SQL del proyecto (01 al 93, menos el 74 que pide `pg_net`) y negocios con los PIN de hoy, y
  después corren el 100.

## Cómo la usa cada producto

```js
const candado = await NuvoorPin.montar({ client: () => supabase, cuenta, aparato, terminal, negocio: { nombre, lema },
  puesto: p => 'Mesera', alEntrar: (p, { sinInternet, aval }) => { … }, anuncio: el => { … }, oscuro: () => false,
  fondo: elementoDelProducto, equipo: () => EQUIPO, revisaLocal: async pin => persona, escanear: a => NuvoorCheckin.escanear(op, a) });
if (candado) candado.bloquea(); // si es null falta el SQL 100: se queda la pantalla de antes
```

- `aparato` y `terminal` son los mismos que ya usa Personal en ese producto. Si cambian, el aparato deja de ser checador.
- Lista de equipo: `candado.equipo()` (estado `listo`, `viejo`, `sin`, `repetido` con quién, `largo`), `candado.libre()`,
  `candado.guarda(persona, pin)`, `candado.ajustes({ largo, sinCamara })`. Piden que quien usa el aparato sea de gerencia.
- `candado.quitaPin(persona)`: gerencia quita un PIN. Nunca el último de gerencia (responde `codigo: 'ultimo'`). Queda en la bitácora.
- `candado.checar("entrada")`: quien ya está adentro checa sin volver a poner su PIN. Quien no lleva asistencia (el dueño) se marca con
  `candado.ajustes({ noCheca: { persona, valor: true } })` y entra directo. `horario: persona => ({entrada, salida})` es opcional.
- `lugar: 'en Personal'` (o `'en Ajustes, PIN y checador'`, o una función) completa los textos «Gerencia lo activa…» y «Puedes cambiarlo cuando quieras…».
  Sin eso, el texto no dice lugar.
- `rest_personal_operadores` se llena al **entrar**, no al checar: lo demás de Personal sigue funcionando igual.

**Health & Fitness.** Reemplaza en su SQL cuatro funciones, con `create or replace` y las mismas firmas:
`nuvoor_pin_activos_extra(cuenta)` (roles: dueño = `gerente`, recepción = `cajero`, los demás = `mesero`; sólo `gerente` pone y quita PIN),
`nuvoor_pin_horario_extra(cuenta, persona)` (el del día: `{entrada, salida}` o `{libre: true}`; se usa sólo si Personal no lo tiene), `nuvoor_pin_modo_extra(cuenta)` (`propio` cuando cada quien entra con su correo) y
`nuvoor_pin_gerencia_extra(cuenta, aparato)`. Su persona es el id del usuario. Así sobran `salud_pines` y el SQL 98.
La tableta de recepción se registra con `candado.registra(true, 'Recepción')` desde la sesión de gerencia (`nuvoor_pin_terminal`): ahí checa todo el
equipo con PIN y foto, pero no se abre la cuenta de otra persona. El código del celular ya funciona también para Health:
gerencia lo muestra y cada quien lo escanea con su sesión. `nuvoor_pin_gerencia_extra(cuenta, aparato)` se llama con aparato
vacío para preguntar si la sesión es de gerencia.

## Decisiones

0. **Desde el celular, siempre con el código** (Carlos, 26 dic: «para checar con el teléfono debemos escanear código qr»).
   Sólo un aparato registrado como checador del trabajo checa con PIN. Lo exige la base en todos los modos, también desde
   adentro (`candado.checar`). Entrar sin checar sí se puede. En las pantallas publicadas hoy ya era así, por eso nadie pierde
   nada al publicar. Queda una puerta vieja sin pantalla que la use, `nuvoor_checador_foto_registra` sin terminal, sólo con la
   sesión del dueño: se propone cerrarla en el SQL 110.
   - **Cámara frontal y ubicación de inmediato** (Carlos, 26 dic: «en vez de abrir un código QR se active la cámara frontal y la ubicación
     para escanear en la tablet el código qr»). Al tocar qué va a checar, `NuvoorCheckin.escanear` abre las dos a la vez, sin «Abrir cámara».
     Si lee el código antes que el GPS, espera la ubicación y sigue solo. Si hay varias cosas por checar, se toca una y ya. Botón «Usar la cámara trasera» (el celular recuerda la elegida),
     vibra al leer. Sin ubicación queda la selfie para revisión, como antes. Es `public/personal/checkin.js`: sin SQL.
     Al integrarlo, cambiar `checkin.js?v=` en el index.html y en el sw.js de cada producto.

1. **Nadie se queda fuera.** Los PIN de hoy se copian y siguen sirviendo; cada uno pasa al formato nuevo la primera vez que
   su dueño lo escribe bien. Los de 5 a 12 números y los de Imprenta con letras también entran. Si dos comparten PIN, la
   pantalla les pregunta quién es y les ofrece cambiarlo ahí mismo. Las pantallas publicadas hoy no se enteran.
2. **Dos pasos.** El 100 no deja de mandar el formato viejo a los aparatos, porque las pantallas de hoy lo comparan ahí.
   Eso lo cierra el SQL 110, cuando todas las pantallas nuevas estén publicadas.
3. **Sin internet.** Reconoce a quien ya entró en ese aparato en los últimos 30 días; se compara con una llave que el
   navegador no deja sacar. A quien nunca ha entrado ahí le abre gerencia con su PIN y queda anotado. Las checadas se guardan
   con su hora y llegan «por revisar».
4. **Sin cámara: pasa y queda «por revisar»**, igual en todos los productos (Carlos, 26 dic: «Aprobado todo»). El negocio puede exigir la foto.
5. **Largo.** 4 de entrada; el negocio puede escoger de 4 a 8. Con más de 10 personas son 6 de entrada (`nuvoor_pin_largo`; Carlos, 26 dic: «Aprobado todo»); los PIN de antes siguen abriendo. Cuando todos tienen el largo del
   negocio ya no hay que tocar «Listo».
6. La espera crece por aparato (30 s, 2 min, 10 min); una tableta con fallos no detiene a las demás.

## Orden para publicar (cada paso espera el sí de Carlos)

1. SQL 100 (después del 61, 64 y 66, que ya están puestos). Con las pantallas de hoy no cambia nada a la vista.
2. Las pantallas nuevas de cada producto, en el orden que él diga. Si una se publica antes que el SQL 100, se queda la de antes.
3. Cuando todas estén publicadas y sus aparatos actualizados: SQL 110. Deja de mandar el formato viejo del PIN a los aparatos y
   cierra `nuvoor_checador_foto_registra` sin checador registrado.

**Si alguien vuelve a correr el SQL 61 o el 64, hay que volver a correr el 100**: ellos reponen las funciones del código sin Health.

## Falta probar

- Con cámara, tableta y celular de verdad (aquí la cámara es simulada).
- En el Supabase real: que el cajón cifrado cree la llave (la comprobación del SQL lo dice).
- `NuvoorCheckin.escanear` en un celular con GPS.
