# Restaurant 2027: el estilo del demo dentro de la app real

Carlos, 26 dic 2026: «Sí, prográmala», sobre el demo de Restaurant con el estilo institucional. Se programa por etapas en la rama
`restaurant-2027` (encima de `pin-unico`). **No está publicada.** Publicar, correr SQL o activar funciones espera otro sí suyo.
Se conserva la forma de trabajar y lo guardado: cuentas, mesas, cortes, menús y permisos. Lo que suma dinero no se toca.

| Etapa | Qué trae | SQL |
| --- | --- | --- |
| 1 | Pantalla de bloqueo con el PIN único; los PIN en Personal | 100 |
| 2 | Estilo institucional en toda la app: barra, menú, tipografía, colores, día y noche | ninguno |
| 3 | Mesas, comanda, cobro y caja | ninguno |
| 4 | Cocina: impresora o pantalla táctil por estación, y reimprimir | 111, sólo si hay que guardar algo nuevo |
| 5 | Menú, ventas, personal, costos, eventos y ajustes | ninguno |
| Cierre | Deja de mandar el formato viejo del PIN, cuando todo esté publicado | 110 |

## Etapa 1, hecha

- `public/restaurante/index.html`, bloque `PIN-UNICO`: conecta la pantalla común. Sin el SQL 100 se queda la de antes, completa.
- `public/restaurante/candado.css`.
- Prueba: `tests/restaurant/etapa-1.mjs turno|equipo|orillas` (16), con la app real contra un Postgres con todos los SQL.
- Falta: cámara, tableta y celular de verdad, y el Supabase real.

## Etapa 2, hecha (sin SQL)

- `public/restaurante/estilo-2027.css`: el estilo de la guía visual sobre toda la app. Vive en una capa (`@layer r27`) declarada antes que la de la letra: le gana a las hojas anteriores sin tocarlas. Quitar su `<link>` regresa el aspecto de antes.
- `public/restaurante/estilo-2027.js`: en laptop y tableta acostada el menú queda fijo a la izquierda (236 px), con el logo, «Nueva venta», quién está, el candado y Día/Noche. En tableta parada y celular sigue guardado. Sólo cambia de lugar botones que ya existían.
- `public/letra/barlow-condensed-800-italic.woff2`: la letra de los títulos, servida por la app (licencia OFL al lado).
- Inicio dice cuántas cosas hay por atender. Los avisos salen arriba y ya no tapan renglones. Personal: «Agregar persona» y «Guardar cambios» dejaron de encimarse, y el texto del checador ya dice que desde el celular se checa con el código.
- `personal-panel.js` esconde esos dos botones a quien no es gerencia aunque estén en la barra de arriba.
- Prueba: `tests/restaurant/etapa-2.mjs c|k|tp|ta|l dia|noche [carpeta]` (8): recorre todas las pantallas y mide desbordes, contraste de 4.5, letra de 11.5 px o más, sombras, degradados y movimientos.
- Falta: verla en un celular, una tableta y una laptop de verdad.
