# Aviso por cada registro nuevo · 22 dic 2026

Cada negocio que se registra en Nuvoor (con correo, con Google o con «Agregar un negocio») te llega por correo y aparece en **Lab → Registros nuevos**.

## Qué hace Carlos (una sola vez)

1. **SQL 74.** Lab → Base de datos → «74 · Aviso por cada registro nuevo» → copiar y correr en Supabase → SQL Editor. Activa `pg_net` (viene en Supabase) y pone el aviso en la base.
2. **Secreto con tu correo.** Supabase → Edge Functions → Secrets → **Add new secret**:
   - Name: `AVISO_ALTAS_PARA`
   - Value: el correo donde quieres los avisos (puedes poner varios separados por coma).
   La llave de Resend y el remitente ya existen (`RESTAURANT_EMAIL_KEY` y `RESTAURANT_EMAIL_FROM`); no hay que crear otros.
3. **Publicar la función `aviso-alta`** (carpeta `supabase/functions/aviso-alta`) con **Verify JWT apagado**, igual que las demás.
4. **Probar.** Lab → Registros nuevos → «Mandarme un correo de prueba». Debe llegar un correo que dice «[Prueba] Nuevo registro en Nuvoor».

## Cómo funciona

- La base apunta cada negocio nuevo en `avisos_altas` y llama a la función con `pg_net`. La función revisa los avisos pendientes y los manda por Resend.
- Si el correo falla, el aviso queda pendiente y se reintenta con el siguiente registro o con el botón «Reintentar correos» del Lab.
- **Un problema con el aviso nunca detiene un registro.**
- El correo lleva negocio, sistema, plan, nombre y correo de quien lo abrió, cómo entró (correo, Google, código) y la fecha. No lleva teléfonos ni datos fiscales. Si respondes el correo, le llega a quien se registró.
- Para dejar de recibir correos: Lab → Registros nuevos → apagar «Avisarme por correo». La lista del Lab sigue llenándose.
