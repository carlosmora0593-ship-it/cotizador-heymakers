# Nexus · fase 1: Mensajes en Nuvoor Imprenta (21 dic 2026)

Pedido de Carlos (17 nov y 21 dic 2026): contestar WhatsApp, Messenger e Instagram desde Imprenta, en una sola
bandeja, y que después Nexus sea otro agente del equipo. Esta fase es la bandeja **sin IA**.

**Cómo se arma (Carlos, 21 dic 2026):** «nexus será una empresa independiente y contará con su propia inteligencia
artificial conectada a Nvidia y se conectará como un agente». Nuvoor es el sistema (como Claude) y Nexus el agente que
trabaja encima (como Duet). Por eso:

- **En Nuvoor** viven la bandeja, los canales de Meta y el historial. Funcionan aunque Nexus no esté conectado.
- **Nexus** es un servicio aparte, con su propia cuenta, su propio servidor y su IA en NVIDIA (por ejemplo NIM con un
  modelo hospedado). Sus llaves de NVIDIA viven en Nexus, nunca en Nuvoor.
- **La conexión** (fase 2) es un contrato entre los dos, firmado con un secreto compartido:
  1. Nuvoor avisa a Nexus de cada mensaje nuevo de un negocio que tenga Nexus en Copiloto o Automático
     (`NEXUS_URL`, firma HMAC con `NEXUS_SECRETO`), con la conversación, la ficha del negocio y el catálogo resumido.
  2. Nexus contesta a la función de Nuvoor con lo que quiere hacer: sugerir (Copiloto), mandar (Automático),
     pasar a una persona («Te necesita» con su motivo) o dejar una solicitud de cotización.
  3. Nuvoor revisa la firma, aplica sus reglas (ventana de 24 h, modo del negocio, quién atiende) y lo guarda con
     autor «nexus». Nexus nunca toca la base de Nuvoor directo.

## Qué trae

| Pieza | Archivo |
|---|---|
| Tablas y funciones (canales, conversaciones, mensajes, ajustes) | `sql/72-nexus-mensajes.sql` (también en Lab → Base de datos) |
| Webhook de Meta y envío de respuestas | `supabase/functions/nexus-meta/index.ts` + `_shared/nexus-meta.ts` |
| Pantalla «Mensajes» (menú Pedidos) | `public/nexus-mensajes.js` y `.css`, conectada en `index.html` y `taller.html` |
| Pruebas | `tests/nexus-mensajes-sql.sql` (Postgres), `tests/nexus-meta.mjs` (Node), `tests/nexus-mensajes-ui.mjs` (jsdom) |

- Ven y contestan **Administrador y Ventas**. Diseño y Producción no.
- Filtros por canal, Sin leer, Te necesitan, Mías, Archivadas y buscador. Tomar / Soltar, Cerrar / Reabrir, Archivar.
- **Cotizar** desde la conversación: abre una cotización nueva con el nombre y teléfono del cliente (si el teléfono
  coincide con un cliente guardado, lo liga).
- Ventana de 24 h de Meta: dentro, se contesta; fuera, explica que hace falta una plantilla aprobada (fase 4).
- Palomitas de WhatsApp (enviado, entregado, leído, falló). Fotos y archivos se abren a través de la función.
- Lo que el negocio contesta desde la app de Meta (Messenger e Instagram) también aparece («Desde la app de Meta»).
- Ajustes › Mensajes: modo de Nexus (sólo **Apagado** por ahora), canales conectados, llaves puestas (sí/no),
  la dirección del webhook, mensaje fuera de horario y días para archivar.
- Sin colores ni logotipos de las marcas.
- Con `?demo=1` la bandeja muestra conversaciones de ejemplo en memoria.

## Decisiones tomadas por omisión (Carlos puede cambiarlas)

- La bandeja va en **todos los planes**; lo que se cobraría aparte es Nexus (el agente).
- Los canales los conecta **sólo Nuvoor** (staff dueño del Lab) mientras las llaves sean las de la cuenta de prueba.
- Messenger e Instagram no traen el nombre del cliente; sale «Cliente de Messenger · 1234» hasta que se ligue.

## Lo que hace Carlos para encenderla (en este orden)

1. Correr el **SQL 72** en Lab → Base de datos.
2. Meta: portafolio de negocio, página de Facebook, Instagram profesional ligado a la página (con «Permitir acceso a
   los mensajes»), app tipo Negocio en developers.facebook.com con WhatsApp, Messenger e Instagram, y el número de
   WhatsApp verificado con método de pago.
3. Supabase → Edge Functions → Secrets: `META_APP_SECRET`, `META_VERIFY_TOKEN` (una palabra que él invente),
   `WHATSAPP_TOKEN` (usuario del sistema, token permanente), `PAGE_TOKEN` (y `INSTAGRAM_TOKEN` si usa Instagram Login).
4. Subir la función `nexus-meta` con «Verify JWT» **apagado** (está en `supabase/config.toml`).
5. En la app de Meta, webhook a `https://<proyecto>.supabase.co/functions/v1/nexus-meta` con el mismo verify token;
   suscribir `messages` (WhatsApp) y `messages`, `messaging_postbacks`, `message_echoes` (página e Instagram).
6. Pasarle a Nuvoor los identificadores (número de WhatsApp, página, cuenta de Instagram) para conectarlos en
   Mensajes › Ajustes › Canales.
7. Probar desde un teléfono personal.

## Lo que sigue

- **Fase 2, copiloto:** el servicio de Nexus (empresa aparte, IA en NVIDIA) y la conexión firmada de arriba;
  sugerencias y resúmenes. Falta que Carlos decida qué modelo de NVIDIA y dónde se hospeda Nexus.
- **Fase 3, automático:** Nexus contesta, cotiza con el motor real (hay que llevar el cálculo al servidor) y pasa a una persona.
- **Fase 4:** plantillas aprobadas en Meta (cotización lista, pedido listo, recordatorio de anticipo).
- **Fase 5:** que cada cliente de Nuvoor conecte lo suyo (Embedded Signup, tokens en Vault, revisión de la app).
