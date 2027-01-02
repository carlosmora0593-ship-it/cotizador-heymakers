/* Dibujos de las opciones de un platillo: cortes, término, tortilla, lo que se le quita, extras, tamaños y sabores (2 ene 2027).
   Propios, con las mismas piezas de dibujos-tanda.js. Salen del nombre que escribió cada negocio. Si en una pregunta alguna opción
   no tiene dibujo, ninguna lo lleva: mejor parejas con letra que unas sí y otras no. */
window.NVOpciones = (() => {
  'use strict';
  const T = window.NVTanda, K = T && T.kit; if (!K) return { de: () => null, defs: '' };
  const { c, p, l, r, e, g, u, V, VE, azar, som, con, veta, costi, bloque, bife, hebras, monte, puntos, hojita, cebolla, limon, tazon, taco, rBar, BAR, PAS } = K, S = T.S;
  const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="nv-ner" x1=".1" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#fff3cf"/><stop offset=".5" stop-color="#eccb8c"/><stop offset="1" stop-color="#b98443"/></linearGradient><linearGradient id="nv-cal" x1=".1" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset=".55" stop-color="#f0dcc0"/><stop offset="1" stop-color="#c49f78"/></linearGradient><linearGradient id="nv-dor" x1=".1" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#ffd98a"/><stop offset=".5" stop-color="#e8a440"/><stop offset="1" stop-color="#a5621b"/></linearGradient></defs></svg>`;
  const cocido = (x, y, a, k, s) => bloque(x, y, a, k, 'coc', 'coc', 0, '#dcae86', s);
  /* ---- cortes de barbacoa y de taquería ---- */
  const maciza = som(48) + cocido(38, 66, -8, 1.02, 7) + cocido(82, 67, 9, 1, 19) + con(60, 52, 30, 7) + cocido(60, 41, -4, 1.12, 29) + hebras(12, 16, 60, 84, 34, 8, BAR, 2, 9);
  const surtido = som(50) + monte(46, 36, 41, 120, 60, 78, BAR) + cocido(88, 64, 14, .62, 11) + g('translate(36 60) rotate(-24) scale(.95)', costi(0, 0, 0, .95)) + V('M56 42C60 34 76 34 80 41c2 6-6 9-12 9s-13-3-12-8z', u('gra'), .9, .6) + hojita(44, 44, -14, .8);
  const montes = (pal, s) => som(50) + monte(46, 40, s, 130, 60, 78, pal);
  const pastor = montes(PAS, 53) + [[44, 46, -14], [66, 40, 10], [80, 56, 24]].map(([x, y, a]) => g(`translate(${x} ${y}) rotate(${a})`, p('M-8-3L6-6l4 7-13 5z', '#f7cf45') + p('M-3 6L10 1v4L-3 10z', '#c9931c'))).join('');
  const bistec = som(48) + [[40, 66, -12, 17], [80, 66, 10, 23], [60, 46, 2, 31]].map(([x, y, a, s]) => bife(x, y, a, .98, 1, s)).join('');
  const chorizo = som(50) + monte(46, 38, 61, 90, 60, 78, ['#6e1508', '#9c2410', '#c23a1a', '#de5a2c', '#f0814e']).replace(/stroke-width="[\d.]+"/g, (m) => `stroke-width="${Math.min(4.6, parseFloat(m.slice(14)) * 1.8)}"`);
  const campechano = som(50) + monte(28, 36, 41, 80, 38, 78, BAR) + monte(28, 34, 61, 70, 82, 79, ['#6e1508', '#9c2410', '#c23a1a', '#de5a2c', '#f0814e']);
  const suadero = som(48) + [[40, 66, -10, 7], [82, 66, 8, 13], [61, 45, -3, 21]].map(([x, y, a, s]) => bloque(x, y, a, 1.02, 'coc', 'coc', 1, '#f3dcc6', s)).join('');
  /* ---- menudo ---- */
  const hex = (x, y, q) => `M${x - q} ${y - q * .55}l${q}-${q * .6} ${q} ${q * .6}v${q * 1.1}l-${q} ${q * .6}-${q}-${q * .6}z`;
  const trozo = 'M-44 6C-46-16-22-28 4-26 30-26 48-12 44 6 42 22 18 26-6 24-28 24-42 20-44 6z';
  const panza = (x, y, a, k) => g(`translate(${x} ${y}) rotate(${a}) scale(${k})`, p(trozo, '#b08a63', 'transform="translate(1 6)"') + V(trozo, u('cal'), .8, .6) + `<g fill="#fff8ea" stroke="#c39c70" stroke-width="1.5">${[-18, -6, 6, 18].map((Y, i) => (i % 2 ? [-26, -12, 2, 16, 30] : [-33, -19, -5, 9, 23]).filter((X) => (X / 40) ** 2 + (Y / 23) ** 2 < .93).map((X) => `<path d="${hex(X, Y, 6.2)}"/>`).join('')).join('')}</g>` + p('M-34-8C-24-22 2-26 22-20 4-19-16-14-30 0z', '#fff', 'opacity=".35"'));
  const callo = (x, y, a, k) => g(`translate(${x} ${y}) rotate(${a}) scale(${k})`, p(trozo, '#a97e55', 'transform="translate(1 8)"') + V(trozo, u('cal'), .8, .5) + (() => { const R = azar(31); let d = ''; for (let i = 0; i < 90; i++) { const t = R() * 6.28, q = Math.sqrt(R()) * .9, X = Math.cos(t) * 40 * q, Y = Math.sin(t) * 21 * q; d += `M${X.toFixed(1)} ${Y.toFixed(1)}q1.500-2.500 3-.5`; } return l(d, '#c29a6c', 1.3, 'opacity=".8"'); })() + l('M-30 2C-14-10 8-12 30-6', '#b98d5f', 2, 'opacity=".55"') + p('M-36-6C-26-20 0-25 20-20 2-18-18-12-31 2z', '#fff', 'opacity=".4"'));
  const tendon = (x, y, a, k) => g(`translate(${x} ${y}) rotate(${a}) scale(${k})`, p('M-34 2C-36-9-22-12-8-9 8-6 20-13 31-9 40-5 38 7 28 10 14 14 4 8-10 11-22 14-33 12-34 2z', '#9a6a33', 'transform="translate(0 4)" opacity=".65"') + V('M-34 2C-36-9-22-12-8-9 8-6 20-13 31-9 40-5 38 7 28 10 14 14 4 8-10 11-22 14-33 12-34 2z', u('ner'), 1, .6) + l('M-26-2C-12-5 4-1 26-4M-24 5C-10 3 6 6 26 3', '#fff6dc', 1.6, 'opacity=".8"') + l('M-20 2C-6 0 8 3 22 0', '#b9874a', 1, 'opacity=".6"'));
  const nervio = som(46) + tendon(54, 74, 6, 1.1) + tendon(68, 54, -14, 1.05) + tendon(52, 35, 9, 1);
  const librillo = som(46) + [-34, -22, -10, 2, 14, 26, 38].map((a, i) => g(`translate(60 88) rotate(${a})`, V('M-7 0C-12-22-10-50 0-64 10-50 12-22 7 0z', u('cal'), .7, .5) + puntos([[0, -50], [-3, -40], [3, -36], [-4, -26], [4, -20], [0, -12], [1, -30]], 1.1, '#b08a63') + l('M-6-2C-10-22-9-46 0-62', '#a97e55', 1))).join('');
  /* ---- término de la carne: lo que cambia es el centro ---- */
  const termino = (borde, centro) => som(46) + p('M14 58C12 34 36 20 64 21c26 1 44 14 42 34-1 20-22 31-48 31-25 0-43-9-44-28z', '#2c130b') + V('M14 52C12 29 36 16 64 17c26 1 44 13 42 32-1 20-22 31-48 31-25 0-43-9-44-28z', '#53291a', .5, .5) + p('M23 51C22 33 41 23 64 24c20 1 35 10 33 25-1 15-19 23-39 23-20 0-34-7-35-21z', borde) + p('M32 50C32 37 46 30 64 31c15 1 26 8 25 18-1 11-15 16-30 16-16 0-27-5-27-15z', centro) + veta(9, 16, 60, 48, 24, 13, '#fff', 1.2, 8).replace('.75', '.35') + p('M26 42C32 30 48 25 66 26 50 28 36 33 28 46z', '#fff', 'opacity=".25"');
  /* ---- tortilla y taco ---- */
  const tortillas = (fondo, canto, mancha) => som(42) + [76, 68, 60, 52].map((y, i) => e(60 + (i % 2), y + 4, 42, 14, canto) + e(60 + (i % 2), y, 42, 14, fondo)).join('') + `<g fill="${mancha}" opacity=".6"><ellipse cx="44" cy="50" rx="6" ry="2.600"/><ellipse cx="70" cy="55" rx="8" ry="2.800"/><ellipse cx="78" cy="47" rx="4" ry="1.700"/><ellipse cx="56" cy="58" rx="4" ry="1.600"/></g>` + e(48, 47, 20, 4, '#fff', 'opacity=".3"');
  const suave = som(44) + taco(60, 54, -8, rBar, 2.45);
  const dorado = som(46) + V('M20 76C18 40 44 20 72 24c22 3 34 20 32 42-.5 5-4 8-8 8z', '#9a5c1d', .2, .5) + g('translate(0 -2)', monte(36, 26, 41, 90, 60, 52, BAR) + cebolla([[44, 34, 20], [58, 28, -30], [72, 31, 50], [84, 42, 10]]) + hojita(50, 32, -20, .8) + hojita(76, 34, 20, .8)) + V('M14 80C12 50 36 34 62 36c24 2 40 20 40 42 0 6-4 9-10 9H24c-6 0-10-2-10-7z', u('dor'), .9, .6) + puntos([[34, 62, 2.6], [50, 52, 2], [66, 60, 3], [80, 70, 2.4], [44, 74, 2], [60, 76, 2.4], [28, 76, 1.800]], 2, '#a5621b') + l('M19 76C20 54 40 40 62 41', '#fff3cf', 2.400, 'opacity=".7"');
  /* ---- verdura, salsas y lo demás ---- */
  const cilantro = som(30) + l('M60 92C56 70 46 56 34 44M60 92C60 66 60 50 62 28M60 92C64 72 76 58 88 48M58 74C48 66 38 64 26 64M62 72c8-8 20-10 32-10', '#5d8f34', 3) + [[24, 44, -30, 1.5], [44, 34, -60, 1.5], [60, 26, -40, 1.7], [76, 36, -10, 1.5], [88, 46, 10, 1.4], [18, 62, -10, 1.3], [90, 62, 20, 1.3], [42, 54, -30, 1.3], [68, 52, -10, 1.3]].map(([x, y, a, k]) => hojita(x, y, a, k)).join('');
  const verdura = som(46) + V('M14 78C22 50 40 36 62 36s38 16 44 42q-46 18-92 0z', '#dfe6ee', .6, .6) + (() => { const R = azar(23); let o = ''; for (let i = 0; i < 64; i++) { const x = (R() * 2 - 1) * .92, h = R(), X = 60 + x * 44, Y = 80 - (Math.sqrt(1 - x * x) * 40) * h * .98; o += g(`translate(${X.toFixed(1)} ${Y.toFixed(1)}) rotate(${Math.round(R() * 180)})`, r(-3.600, -2.500, 7.200, 5, 1.300, '#fff', 'stroke="#c3cad9" stroke-width=".8"')); if (i % 5 === 1) o += hojita(+(X - 6).toFixed(1), +(Y + 2).toFixed(1), Math.round(R() * 90 - 45), .95); } return o; })();
  const frijoles = som(40) + tazon('#4a2418', (() => { const R = azar(17); let o = ''; for (let i = 0; i < 26; i++) { const a = R() * 6.28, q = Math.sqrt(R()); o += g(`translate(${(60 + Math.cos(a) * 36 * q).toFixed(1)} ${(43 + Math.sin(a) * 8 * q).toFixed(1)}) rotate(${Math.round(R() * 90 - 45)})`, VE(0, 0, 5.200, 3.400, '#6b3322', .8, .5)); } return o; })());
  const guaca = som(40) + tazon('#5d7f35', V('M20 42C28 24 46 22 62 24s34 6 38 18q-40 14-80 0z', '#9cc25c', .8, .5) + cebolla([[40, 34, 20], [60, 30, -30], [78, 36, 40]]) + puntos([[48, 32], [70, 32], [86, 40], [34, 40]], 2.200, '#d8402d') + hojita(54, 38, 0, .8), 'metv');
  const limones = som(40) + limon(42, 62, 24, -14) + limon(82, 64, 20, 24);
  /* ---- vasos: el color dice el sabor ---- */
  const vaso = (liq, k = 1, hielo = 1) => g(`translate(60 92) scale(${k}) translate(-60 -92)`, som(26) + p('M34 12h52l-7 74q-.6 6-7 6H48q-6.400 0-7-6z', '#eef4fa', 'opacity=".9"') + p('M36.500 28h47L78 84q-.5 5-6 5H48q-5.500 0-6-5z', liq) + p('M36.500 28h47L78 84q-.5 5-6 5H48q-5.500 0-6-5z', u('sh'), 'opacity=".7"') + e(60, 28, 23.500, 4.600, '#fff', 'opacity=".35"') + (hielo ? [[50, 36, -14], [68, 40, 18], [56, 54, 8]].map(([x, y, a]) => g(`translate(${x} ${y}) rotate(${a})`, r(-8, -8, 16, 16, 3.500, '#fff', 'opacity=".55"') + r(-8, -8, 16, 5, 3, '#fff', 'opacity=".45"'))).join('') : '') + e(60, 12, 26, 5, 'none', 'stroke="#b9c8da" stroke-width="1.800"') + p('M40 18l6 66h4l-5-66z', '#fff', 'opacity=".55"'));
  const SABOR = [['jamaica|granada|betabel|arandano|mora|uva', '#a3173e'], ['horchata|arroz|coco|vainilla|guanabana|yogur', '#f0e4cf'], ['tamarindo|te helado|te frio', '#9a5a26'], ['mango|maracuya|naranja|durazno', '#f6a124'], ['pina', '#f5d14b'], ['fresa|sandia|guayaba|frambuesa|ponche', '#e65f66'], ['pepino|kiwi|melon verde|menta', '#a9cf7a'], ['melon|papaya', '#f4a06a'], ['chocolate|cocoa', '#6a3d26'], ['limon', '#dfeaa8'], ['cola\\b|refresco|sidral', '#4a2012'], ['natural|mineral', '#d5e9f6']];
  /* ---- «sin» algo: lo mismo, tachado ---- */
  const tacha = l('M22 88L98 12', '#fff', 11) + l('M22 88L98 12', '#cf3a30', 5.500), sin = (x) => g('translate(0 0)', x) + tacha;
  const ins = (k) => () => g('translate(7 1) scale(1.100)', window.NVInsumos.D[k]);
  const TAM = (k) => som(40 * k) + g(`translate(60 92) scale(${k}) translate(-60 -92)`, S.t_cons || tazon('#c39a53', ''));
  const D = {
    maciza, surtido, pastor, bistec, chorizo, campechano, suadero, nervio, librillo, suave, dorado, cilantro, verdura, frijoles, guaca, limones,
    panza: som(48) + panza(60, 54, -6, 1.12), callo: som(48) + callo(60, 54, -6, 1.12), callopanza: som(50) + callo(44, 66, -10, .84) + con(70, 50, 26, 6) + panza(76, 40, 10, .84),
    rojo: termino('#8a3a33', '#c2202f'), medio: termino('#8f5140', '#d9606a'), tres: termino('#8f5f48', '#dca093'), bien: termino('#8a5f45', '#a3775a'),
    maiz: () => S.n_tor, harina: tortillas('#fbf1dc', '#cdb48b', '#b98a4e'), azul: tortillas('#6b7596', '#3d4560', '#2c3348')
  };
  const X = (k) => () => S[k];
  Object.assign(D, { costilla: X('b_costilla'), pierna: X('b_pierna'), tripa: X('b_tripaS'), pollo: X('b_pollo1'), camaron: X('b_camaronM'), menudo: X('t_men'), tostada: X('n_tos'), queso: X('n_que'), aguacate: X('n_agu'), cebolla: X('n_ceb'), jitomate: X('n_jit'), chile: X('n_chi'), pina: X('n_pin'), crema: X('n_cre'), verde: X('n_ver'), roja: X('n_sal'), arroz: X('n_arr'), papa: X('n_pap'), pan: X('n_tel'), elote: X('b_elote1'), garbanzo: X('n_gar'), mayonesa: X('n_may'), tocino: ins('tocino'), huevo: ins('huevo'), lechuga: ins('lechuga'), hielo: ins('hielo'), leche: ins('leche'), azucar: ins('azucar') });
  const llano = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ/ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const COSAS = [['cebolla y cilantro|cilantro y cebolla|verdura|con todo|con copia', 'verdura'], ['cilantro|perejil', 'cilantro'], ['cebolla', 'cebolla'], ['guaca', 'guaca'], ['aguacate', 'aguacate'], ['jitomate|tomate', 'jitomate'], ['salsa verde|^verde$', 'verde'], ['salsa|^roja$', 'roja'], ['queso|gratinad', 'queso'], ['tocino', 'tocino'], ['crema', 'crema'], ['mayonesa', 'mayonesa'], ['lechuga', 'lechuga'], ['pina', 'pina'], ['limon', 'limones'], ['chile|picante|jalapeno|habanero', 'chile'], ['frijol', 'frijoles'], ['arroz', 'arroz'], ['papa', 'papa'], ['huevo', 'huevo'], ['hielo', 'hielo'], ['azucar', 'azucar'], ['leche', 'leche'], ['elote', 'elote']];
  const CORTES = [['callo ?/ ?panza|panza ?/ ?callo|callo (y|con) (panza|pancita)|(panza|pancita) (y|con) callo', 'callopanza'], ['pancita|panza|panal', 'panza'], ['callo|cuajo', 'callo'], ['nervio|tendon', 'nervio'], ['librillo|libro', 'librillo'], ['maciza', 'maciza'], ['costilla', 'costilla'], ['pierna', 'pierna'], ['pastor|adobada', 'pastor'], ['campechan', 'campechano'], ['bistec|bistek|\\bres\\b|asada|arrachera', 'bistec'], ['chorizo|longaniza', 'chorizo'], ['suadero', 'suadero'], ['tripa', 'tripa'], ['pollo', 'pollo'], ['camaron', 'camaron']];
  const TERM = [['tres cuartos|3/4|termino tres', 'tres'], ['bien cocid|bien asad|bien hech', 'bien'], ['medio rojo|rojo|ingles|sellad', 'rojo'], ['^(termino )?medio$', 'medio']];
  const TORT = [['harina', 'harina'], ['azul', 'azul'], ['tostada', 'tostada'], ['maiz', 'maiz']];
  const busca = (L, t) => (L.find(([k]) => new RegExp(k).test(t)) || [])[1];
  const tam = (t) => /^(muy )?(chic[oa]s?|pequen[oa]s?|ch)$/.test(t) ? .6 : /^(median[oa]s?|regular|med)$/.test(t) ? .78 : /^(grandes?|gde|jumbo|familiar)$/.test(t) ? 1 : 0;
  function una(t, ctx) {
    const bebida = !/helado|nieve|paleta|pastel|postre|gelatina/.test(ctx) && /\bagua\b|\baguas\b|jugo|licuad|bebida|refresco|limonada|malteada|sabor|\bte\b|frapp|smoothie|vaso|cerveza/.test(ctx), k = tam(t);
    if (k) return bebida ? vaso('#8fc3e0', k) : TAM(k);
    const s = /^(sin|no) (.+)$/.exec(t); if (s) { const q = busca(COSAS, s[2]); return q ? sin(val(q)) : null; }
    if (/^(surtid|mixt|revuelt|combinad)/.test(t)) return val(/menudo|pancita|mondongo/.test(ctx) ? 'menudo' : /barbacoa|carne|taco|corte/.test(ctx) ? 'surtido' : '') || null;
    if (/^(suaves?|bland[oa]s?)$/.test(t) && /taco|dorad|tortilla/.test(ctx)) return val('suave');
    if (/^dorad[oa]s?$/.test(t) && /taco|suave|tortilla/.test(ctx)) return val('dorado');
    if (/termino|coccion|arrachera|corte|hamburguesa|carne/.test(ctx)) { const q = busca(TERM, t); if (q) return val(q); }
    if (/tortilla/.test(ctx + ' ' + t)) { const q = busca(TORT, t); if (q) return val(q); }
    const corte = busca(CORTES, t); if (corte) return val(corte);
    if (bebida) { const z = busca(SABOR, t); if (z) return vaso(z); }
    const q = busca(COSAS, t); return q ? val(q) : null;
  }
  const val = (k) => { const v = D[k]; return typeof v === 'function' ? v() : v; };
  /* recibe los nombres de las opciones, la pregunta y el platillo; devuelve un dibujo por opción, o null si a alguna le falta */
  function de(nombres, pregunta, platillo) {
    const ctx = llano(pregunta) + ' ' + (/menudo|pancita|mondongo|barbacoa|taco/.test(llano(pregunta)) ? '' : llano(platillo)), todas = nombres.map(llano).join(' '), L = nombres.map((n) => una(llano(n), ctx + ' ' + todas));
    return L.length && L.every(Boolean) && new Set(L).size === L.length ? L.map((x) => `<svg viewBox="0 0 120 100" aria-hidden="true">${x}</svg>`) : null;
  }
  return { de, D, defs: T.defs + defs, una: (k) => `<svg viewBox="0 0 120 100" aria-hidden="true">${val(k)}</svg>` };
})();
