# Nuvoor IA con Meta y WhatsApp · lo que hace Carlos · 22 dic 2026

Nuvoor IA (antes Nexus) ya recibe y contesta WhatsApp, Messenger e Instagram desde
app.nuvoor.mx/nexus/ (privado). Lo de abajo sólo lo puede hacer el dueño de las cuentas.
Las llaves se pegan en Supabase → Edge Functions → Secrets; **nunca** en el repo ni en un mensaje.

## A. Supabase (una vez)

1. **SQL 76.** Lab → Base de datos → «76 · Nuvoor IA: canales de Meta, bandeja y cotizaciones» → copiar y correr en Supabase → SQL Editor (después del 75).
2. **Secretos nuevos:**
   - `NUVOOR_IA_LLAVE`: 32 letras o más al azar (por ejemplo, de un generador de contraseñas). Cifra las llaves de cada canal. Si la cambias después, hay que volver a conectar los canales.
   - `NVIDIA_API_KEY`: la llave de la IA (build.nvidia.com). Sin ella, Nuvoor IA contesta sólo lo que está en la base y lo demás lo pasa a una persona.
   - Opcionales: `IA_MODELO` (el modelo de NVIDIA; si no se pone usa uno de Llama 70B), `IA_URL` (otra IA compatible con OpenAI), `IA_REVISOR` = `0` para apagar el revisor con IA (el revisor de precios y datos siempre está).
3. **Publicar la función `nuvoor-ia`** (carpeta `supabase/functions/nuvoor-ia`, un solo archivo) con **Verify JWT apagado**.

## B. Meta (developers.facebook.com), en paralelo

1. **Portafolio comercial** de tu empresa en Meta (business.facebook.com).
2. **Crear la app** (tipo negocio) con el caso de uso **WhatsApp**; agrega también **Messenger** e **Instagram**. Ligada al portafolio.
3. **Secretos de la app:** Configuración → Básica → copia el **App ID** y el **App Secret** → secretos `META_APP_ID` y `META_APP_SECRET`.
4. **Webhook** (Webhooks en el panel de la app):
   - Dirección: `https://<tu-proyecto>.supabase.co/functions/v1/nuvoor-ia` (también sale en Nuvoor IA → Canales y plan → «Lo que falta en Supabase»).
   - Verify token: una palabra que inventes → secreto `META_VERIFY_TOKEN` (la misma en los dos lados).
   - Suscribe: **WhatsApp Business Account** → `messages` y `account_update`; **Page** → `messages`, `messaging_postbacks`, `message_echoes`; **Instagram** → `messages`.
5. **Prueba rápida con el número de prueba de Meta** (no espera revisión):
   - WhatsApp → API Setup: agrega hasta 5 números a los que se puede escribir y copia el **Phone number ID**.
   - Crea un **usuario del sistema** en el portafolio con los permisos `whatsapp_business_messaging` y `whatsapp_business_management`, genera su llave y pégala en el secreto `WHATSAPP_TOKEN` (la llave temporal del panel vence en 24 horas).
   - En Nuvoor IA → Canales y plan → «Número de prueba de Meta» pega el Phone number ID.
6. **Conectar con botón (registro integrado de WhatsApp):**
   - Facebook Login for Business → Configuraciones → nueva configuración de **WhatsApp Embedded Signup** → copia el **Configuration ID** → secreto `META_ES_CONFIG_ID`.
   - Facebook Login for Business → Configuración → Client OAuth settings: agrega `https://app.nuvoor.mx` en **Allowed domains** y en **Valid OAuth redirect URIs**.
   - El número que conectes debe tener un método de pago en WhatsApp Manager (Meta cobra ahí sus mensajes).
7. **Messenger e Instagram:** tu página de Facebook con tu Instagram profesional ligado. Con la app en desarrollo funciona con las páginas de quien es administrador de la app. Opcional: una configuración de inicio para páginas → `META_LOGIN_CONFIG_ID`.
8. **Para que lo usen otros negocios (no sólo tus cuentas):** verificación del negocio, «Tech Provider onboarding» en el caso de uso de WhatsApp, política de privacidad pública, ícono y categoría de la app, y **revisión de la app** pidiendo acceso avanzado a `whatsapp_business_messaging`, `whatsapp_business_management`, `pages_messaging`, `pages_manage_metadata` e `instagram_manage_messages` (Meta pide videos de la app funcionando). Después pasa la app a modo **Live**.

## C. Probar de punta a punta

1. app.nuvoor.mx/nexus/ → **Mi negocio**: productos con precio, respuestas frecuentes y el **saludo** con sus botones.
2. **Canales y plan** → «Lo que falta en Supabase» todo en **Listo** (sólo lo ve el equipo de Nuvoor) → conecta el número de prueba o tu WhatsApp con el botón.
3. Desde uno de los números permitidos escribe:
   - «Hola, quiero más información» → llega el saludo con 3 botones; en la Bandeja queda como **Sólo info** y no cuenta en el límite.
   - «¿Cuánto cuesta…?» → contesta desde tu base, sin IA; ya es **Prospecto**.
   - «Me cotizas 2 … y 4 …» → la IA arma la cotización con folio y manda el PDF; queda **Cotizado**.
   - Algo que no está en tu base → no se manda nada; la plática aparece en **Necesitan persona** con la propuesta de la IA para revisarla.
4. Contesta tú desde la Bandeja: la IA deja esa plática hasta que pulses «Que siga Nuvoor IA».

## Reglas de Meta que hay que saber

- Sólo se puede contestar dentro de las **24 horas** después del último mensaje del cliente. Fuera de eso Meta pide una plantilla aprobada (todavía no está en Nuvoor IA).
- Lo que tu equipo contesta desde Messenger o Instagram (fuera de Nuvoor IA) también llega a la Bandeja y para a la IA en esa plática.
