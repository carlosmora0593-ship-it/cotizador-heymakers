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
