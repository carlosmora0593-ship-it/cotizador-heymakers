# Uso y visitas: de dónde llegan y si es persona, robot o IA (24 dic 2026)

## Qué cambia
- **nuvoor.mx** (repo `nuvoo-web`, rama `visitas-origen`): cada visita pasa por la función `visita`. Si la función no contesta, se usa el contador de antes.
- **Función `visita`**: saca el lugar aproximado y el tipo de visita. La dirección IP se usa un instante y no se guarda ni se manda a nadie.
- **SQL 93**: agrega lugar y tipo a `visitas_web`. No borra nada.
- **Lab → Uso y visitas**: pantalla nueva (`lab-uso.js`, `lab-uso.css`). El mapa se acerca con los botones, dos toques, los dedos o tocando un estado, y ahí salen las ciudades (`lab-mapa.js` tiene los contornos; `lab-ciudades.js`, dónde va cada ciudad).

## Orden para publicar
1. Pasar `visitas-origen` a `main` en este repo. La función se publica sola con Actions.
2. Lab → Base de datos: correr el SQL 93.
3. Pasar `visitas-origen` a `main` en `nuvoo-web`.
4. Entrar a nuvoor.mx desde un celular, tocar la página y revisar en el Lab que salga el lugar.

El orden no rompe nada: si falta un paso, las visitas se siguen contando como antes.

## Qué tan seguro es cada dato
| Dato | Qué tan seguro |
|---|---|
| País | Casi siempre acierta, salvo con VPN |
| Estado y ciudad | Aproximado; con datos del celular puede salir otra ciudad |
| Robot de IA u otro robot | Es lo que él mismo dice ser |
| Persona probable | Navegador normal que además tocó, deslizó o se quedó 10 segundos |
| Sin confirmar | No hay cómo saberlo |

Cuando sólo se supo el estado, la visita sale como «Sin ciudad»: marca hueca al centro del estado y renglón aparte. Las localidades chicas se anotan con la ciudad de 15 mil habitantes o más que tienen cerca.

## Qué queda fuera
- Las visitas de antes: no se anotó lugar ni tipo.
- La mayoría de los robots de ChatGPT, Claude y Perplexity: leen la página sin correr su código y GitHub Pages no entrega su bitácora. Para verlos habría que poner nuvoor.mx detrás de Cloudflare, que tiene plan gratis, y mover ahí el DNS que hoy está en GoDaddy.
- Asistentes que manejan un navegador normal: pueden pasar por persona.
- Las páginas de Aprende no tienen contador.

## Aviso de privacidad (propuesta, falta que la revise el abogado)
nuvoor.mx no enlaza hoy a ningún aviso. Propuesta: poner la liga al pie de nuvoor.mx y agregar al punto 7 del aviso:

> En nuvoor.mx contamos las visitas para saber cuánta gente entra y desde dónde. Guardamos en tu navegador un número al azar y registramos la página que viste, el sitio que te trajo, el tiempo que estuviste, si hubo actividad en la página, y el país, estado y ciudad aproximados. Usamos tu dirección IP sólo para calcular ese lugar y no la guardamos en el registro de visitas. No sabemos tu nombre ni tu correo. Puedes borrar ese número al borrar los datos del sitio en tu navegador.

## Renovar la base de lugares
Cada 2 o 3 meses, con `supabase/functions/visita/hacer-lugares.mjs`. Es gratis; pide dejar visibles las ligas a DB-IP y GeoNames, que ya están en el Lab. El mismo paso escribe `lugares.ts` y `public/lab-ciudades.js`: van siempre juntos en el mismo commit.
