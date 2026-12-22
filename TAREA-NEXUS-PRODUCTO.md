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
| La página de Nexus: entrar, crear negocio, Bandeja (probar como cliente), Mi negocio, Canales y plan | `public/ia/index.html`, `nexus.js`, `nexus.css` |
| Contestar lo repetido sin IA desde la base | `public/ia/respuestas.js` |
| Nombre del agente, precios y paquetes en un solo lugar | `public/ia/ajustes.js` |
| Lab → Nexus privado: la lista de correos que pueden entrar | `public/lab-nexus.js` y `.css`, conectado en `lab.html` |
| Pruebas | `tests/nexus-producto-sql.mjs` (PGlite), `tests/nexus-producto-ui.mjs` (jsdom) |

- **Privado:** entra el equipo de Nuvoor (staff del Lab) y los correos de Lab → Nexus privado. Sólo el dueño de Nuvoor
  cambia la lista. Si se quita un correo, deja de entrar aunque ya tenga negocio. La página no se indexa y ningún
  menú de Nuvoor lleva a ella: se abre en `app.nuvoor.mx/ia/` (antes /nexus/, que ahora reenvía).
- **Separable:** tablas `nexus_*` sin llaves foráneas a las de Nuvoor (un negocio con Nuvoor guarda `cuenta_nuvoor`),
  funciones `nexus_*` y carpeta `public/ia/`. Para lanzarlo aparte se llevan esas tablas y esa carpeta.
- **Nombre:** `NEXUS_AJUSTES.NOMBRE` y `SIGLAS` en `public/ia/ajustes.js` (por si cambia a Torio después del IMPI).
- **Sin IA todavía:** lo que no está en la base dice que lo contestaría la IA o una persona. Los canales y los pagos
  dicen «al lanzar».
- **El equipo** (rol equipo) ve la Bandeja y Mi negocio, pero no cambia la base ni ve Canales y plan.
- Con `?demo=1` (sólo en una copia local o de pruebas, nunca en app.nuvoor.mx) la página muestra un negocio de ejemplo (Expos Lumen) en memoria; `&rol=equipo` lo muestra como empleado.

## Lo que hace Carlos (en este orden)

1. Dar el sí para publicar.
2. Correr el **SQL 75** en Lab → Base de datos.
3. En Lab → Nexus privado, agregar los correos que quiera (él y su equipo de Nuvoor ya entran).
4. Abrir `app.nuvoor.mx/ia/` (antes /nexus/, que ahora reenvía), crear un negocio de prueba y llenar Mi negocio.

## Lo que sigue

- Parte 2: la bandeja real de Nexus para negocios sin Nuvoor (canales conectados por negocio, embudo, archivos).
- Parte 3: la IA en NVIDIA y el filtro de anuncios con botones de verdad.
- Parte 4: cobro de Pro y Empresa y los paquetes de pláticas (100 $49, 300 $129, 1,000 $399 + IVA, desde 90%).

## Parte 2 · Versión completa con Meta (22 dic 2026, sin publicar)

Pedido de Carlos: «quiero la versión completa para empezar a hacer pruebas y conectarlo con meta y WhatsApp». El agente ahora se llama **Nuvoor IA** (ajustes.js); la dirección pasó a /ia/ (22 dic, decisión de Carlos) y /nexus/ reenvía.

- **SQL 76** (`sql/76-nuvoor-ia-canales.sql`, también en Lab → Base de datos): canales de Meta con llave cifrada, pláticas con etiqueta del filtro (nueva, sólo info, prospecto, cotizado, cliente), mensajes, cotizaciones con folio y carpeta privada `nuvoor-ia` para los PDF.
- **Función `nuvoor-ia`** (un solo archivo, Verify JWT apagado): webhook con firma de Meta; contesta lo repetido sin IA, lo demás con la IA de NVIDIA y un revisor (precios, ligas, teléfonos y correos sólo si están en la base; si no, pasa a una persona con la propuesta); cotiza con precios de la base y manda el PDF; conecta WhatsApp con el registro integrado y Messenger e Instagram con la página; número de prueba de Meta sólo para el equipo de Nuvoor.
- **Página**: Bandeja real (filtro de prospectos, tomar la plática, usar la propuesta de la IA, cotizar), Canales y plan con los botones de Meta, «Lo que falta en Supabase» para el equipo de Nuvoor, y «Pruébalo como cliente» con la IA de verdad.
- **Pasos de Carlos**: `PASOS-NUVOOR-IA-META.md`.
- **Pruebas**: `tests/nuvoor-ia-sql.mjs` (7), `tests/nuvoor-ia-funcion.mjs` (12, de punta a punta con Postgres real), `tests/nuvoor-ia-ui.mjs` (7).
- **Falta después**: plantillas de WhatsApp para escribir fuera de las 24 horas, ver fotos y audios de los clientes en la bandeja, liga de pago, pasar a Producción, cobro de planes y paquetes, TikTok y correo.
