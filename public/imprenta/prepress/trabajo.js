/* Nuvoor Pre-Press · corre el motor de trazo aparte de la pantalla. Recibe {id, hace, img, o} y contesta {id, r} o {id, error}. */
'use strict';
importScripts('../../vendor/clipper-6.4.2.js', 'trazo.js' + self.location.search);
const T = self.NuvoorTrazo; let trazo = null;
const HACE = {
  mira: (img) => Object.assign({ fondo: T.fondoDe(img) }, { colores: T.sugiereColores(img) }),
  quita: (img, o) => T.quitaFondo(img, o),
  /* o.llave dice si es el mismo trazo de hace un momento: entonces sólo se vuelve a suavizar */
  lineas: (img, o) => { if (o.quita) T.quitaFondo(img, o.quita); if (img) { trazo = T.traza(img, o); } if (!trazo) throw Error('trazo'); return T.dibujoSvg(trazo, o.suave); },
  colores: (img, o) => { if (o.quita) T.quitaFondo(img, o.quita); return T.sugiereColores(img); },
  contorno: (img, o) => T.contorno(img, o),
  acomoda: (img, o) => T.acomoda(o)
};
self.onmessage = (e) => { const { id, hace, img, o } = e.data; try { const r = HACE[hace](img, o || {}), b = r && r.img ? [r.img.data.buffer] : []; self.postMessage({ id, r }, b); } catch (x) { self.postMessage({ id, error: String((x && x.message) || x) }); } };
