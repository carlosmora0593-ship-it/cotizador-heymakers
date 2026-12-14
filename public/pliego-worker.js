/* Nuvoor · Armador de pliegos · Worker.
   Acomoda en segundo plano para que la pantalla no se congele. Cada mensaje trae un tope de
   tiempo (limiteMs): si se agota, devuelve lo que alcanzó y lo marca con `agotado`.
   Entra:  { id, op:'layout'|'cabenMas', st, mat, o }       Sale:  { id, ok, L | n | error } */
importScripts('pliego-motor.js');
const M = self.PliegoMotor;
self.onmessage = (e) => {
  const { id, op, st, mat, o } = e.data || {};
  try {
    // los diseños llegan como datos: se vuelve a poner el objeto `d` de cada uno
    st.designs.forEach(D => { D.d = D.d || { id: D.dsId, alfa: D.alfa, px: D.px }; });
    if (op === 'layout') {
      const L = M.computeLayout(st, mat, o);
      self.postMessage({ id, ok: true, L: M.liviano(L) });
    } else if (op === 'cabenMas') {
      const L = M.computeLayout(st, mat, Object.assign({ soloSil: true }, o));
      const n = {}; st.designs.forEach(D => { n[D.uid] = M.cabenMas(L, D); });
      self.postMessage({ id, ok: true, n });
    } else self.postMessage({ id, ok: false, error: 'operación desconocida' });
  } catch (err) { self.postMessage({ id, ok: false, error: String(err && err.message || err) }); }
};
