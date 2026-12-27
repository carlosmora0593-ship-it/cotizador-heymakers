# Pruebas de guardado (27 dic 2026)

La app publicada contra un Postgres de verdad, con todos los SQL, a través de PostgREST (lo mismo que usa Supabase) y con el tope de 1,000 filas por lectura. Nada sale a internet ni toca cuentas reales.

1. Un Postgres local (`PGHOST`, `PGPORT`, `PGUSER`) y `node tests/pin-unico-sql.mjs` una vez (arma `pin_unico_base`).
2. `node tests/revision-guardado/base.mjs` arma `lab_base` (con `SIN=131` se arma sin ese SQL).
3. Variables: `POSTGREST` (el programa), `CHROME`, `PLAYWRIGHT_MODULE`, `SUPABASE_UMD` (supabase.js de npm), `PORT` y `TAG` para correr varias a la vez.
4. `node tests/revision-guardado/restaurant.mjs A2` corre un caso. El segundo argumento es otra carpeta `public`, para comparar con la versión anterior.
