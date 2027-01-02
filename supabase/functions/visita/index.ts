/* ------------------------------------------------------------------
   visita · Nuvoor · 24 dic 2026 (SQL 93)

   Cuenta cada visita a nuvoor.mx diciendo de qué lugar llega y si parece
   persona, robot o inteligencia artificial.

   Quién la llama: la página nuvoor.mx, sin sesión.
   · POST (texto con JSON): la página, en cuanto abre.
   · GET ?p=/ : una imagen invisible para quien no corre JavaScript.
     Regresa un punto transparente. Así se alcanza a ver a algunos robots.

   Qué NO guarda: la dirección IP, el texto completo del navegador ni la
   dirección completa de donde viene. La IP se usa un instante, en memoria,
   para buscar el lugar en una base que va aquí adentro (lugares.ts); no se
   manda a nadie. A la base sólo llegan país, estado, ciudad aproximada,
   tipo de visita y el nombre del robot si dijo ser uno.

   Si algo falla contesta 503 y la página usa el contador de antes
   (cuenta_visita), así que ninguna visita se pierde.

   SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY las pone Supabase sola.
   ------------------------------------------------------------------ */
import { LUGARES_GZ } from "./lugares.ts";
import { atiende } from "./atiende.js";
import { fetch, llaveServidor } from "../_shared/llaves.ts";

Deno.serve(atiende({
  url: Deno.env.get("SUPABASE_URL") || "",
  llave: llaveServidor(),
  pide: fetch,
  lugares: LUGARES_GZ,
}));
