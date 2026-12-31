/* Nuvoor Pre-Press · corre el motor de trazo aparte de la pantalla. Recibe {id, hace, img, o} y contesta {id, r} o {id, error}. */
'use strict';
importScripts('../../vendor/clipper-6.4.2.js', 'trazo.js' + self.location.search);
self.onmessage = (e) => { const { id, hace, img, o } = e.data; try { const r = self.NuvoorTrazo.hace(hace, img, o), b = r && r.img ? [r.img.data.buffer] : []; self.postMessage({ id, r }, b); } catch (x) { self.postMessage({ id, error: String((x && x.message) || x) }); } };
