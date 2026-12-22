# Nexus como producto aparte, privado (22 dic 2026)

Pedido de Carlos (22 dic 2026): construir Nexus como producto aparte (su propia entrada, sus planes Pro y Empresa,
su propia experiencia para negocios que no usan Nuvoor), pero **alojado y probado dentro de Nuvoor**: mismo dominio
y mismo Supabase, sin dominio, empresa ni correos nuevos, hasta que funcione al 100%. Y **publicarlo privado**: sólo
lo ven las cuentas que él autorice en el Lab.

## Qué trae (parte 1)

Va en la rama `nexus-privado`, hecha desde main **sin** la bandeja de Mensajes de Imprenta (rama `nexus-mensajes`),
para que publicar Nexus privado no publique también los Mensajes.

| Pieza | Archivo |
|---|---|
| Tablas y funciones propias de Nexus (acceso privado, negocios, base del negocio, uso) | `sql/75-nexus-producto.sql` (también en Lab → Base de datos) |
| La página de Nexus: entrar, crear negocio, Bandeja (probar como cliente), Mi negocio, Canales y plan | `public/nexus/index.html`, `nexus.js`, `nexus.css` |
| Contestar lo repetido sin IA desde la base | `public/nexus/respuestas.js` |
| Nombre del agente, precios y paquetes en un solo lugar | `public/nexus/ajustes.js` |
| Lab → Nexus privado: la lista de correos que pueden entrar | `public/lab-nexus.js` y `.css`, conectado en `lab.html` |
| Pruebas | `tests/nexus-producto-sql.mjs` (PGlite), `tests/nexus-producto-ui.mjs` (jsdom) |

- **Privado:** entra el equipo de Nuvoor (staff del Lab) y los correos de Lab → Nexus privado. Sólo el dueño de Nuvoor
  cambia la lista. Si se quita un correo, deja de entrar aunque ya tenga negocio. La página no se indexa y ningún
  menú de Nuvoor lleva a ella: se abre en `app.nuvoor.mx/nexus/`.
- **Separable:** tablas `nexus_*` sin llaves foráneas a las de Nuvoor (un negocio con Nuvoor guarda `cuenta_nuvoor`),
  funciones `nexus_*` y carpeta `public/nexus/`. Para lanzarlo aparte se llevan esas tablas y esa carpeta.
- **Nombre:** `NEXUS_AJUSTES.NOMBRE` y `SIGLAS` en `public/nexus/ajustes.js` (por si cambia a Torio después del IMPI).
- **Sin IA todavía:** lo que no está en la base dice que lo contestaría la IA o una persona. Los canales y los pagos
  dicen «al lanzar».
- **El equipo** (rol equipo) ve la Bandeja y Mi negocio, pero no cambia la base ni ve Canales y plan.
- Con `?demo=1` (sólo en una copia local o de pruebas, nunca en app.nuvoor.mx) la página muestra un negocio de ejemplo (Expos Lumen) en memoria; `&rol=equipo` lo muestra como empleado.

## Lo que hace Carlos (en este orden)

1. Dar el sí para publicar.
2. Correr el **SQL 75** en Lab → Base de datos.
3. En Lab → Nexus privado, agregar los correos que quiera (él y su equipo de Nuvoor ya entran).
4. Abrir `app.nuvoor.mx/nexus/`, crear un negocio de prueba y llenar Mi negocio.

## Lo que sigue

- Parte 2: la bandeja real de Nexus para negocios sin Nuvoor (canales conectados por negocio, embudo, archivos).
- Parte 3: la IA en NVIDIA y el filtro de anuncios con botones de verdad.
- Parte 4: cobro de Pro y Empresa y los paquetes de pláticas (100 $49, 300 $129, 1,000 $399 + IVA, desde 90%).
