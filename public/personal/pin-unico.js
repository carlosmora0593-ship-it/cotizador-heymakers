/* PIN único · la pantalla de bloqueo que comparten Restaurant, Imprenta, Store y Health & Fitness (26 dic 2026, SQL 100).
   Pedido de Carlos: «cada empleado debe tener un pin único e irrepetible… sólo poniendo el pin pueden entrar y salir… poniendo una sola vez el pin».

   Qué hace: se pone el PIN una vez y Nuvoor sabe quién es. Sale su nombre, su horario y un botón grande con lo que sigue: checar o entrar.
     · Aparato del trabajo: al checar, la foto se toma sola. Sin cámara se sigue la regla del negocio.
     · Celular propio: el PIN abre Nuvoor; para checar se escanea el código de la pantalla del negocio (checkin.js).
     · Dos personas con el mismo PIN de antes: les pregunta cuál es. Nadie se queda fuera.
     · Sin internet: reconoce a quien ya entró en este aparato; a los demás los abre gerencia. Las checadas se guardan y se mandan solas.
   Ningún PIN ni su huella llega del servidor. Lo que se guarda en el aparato para cuando no hay internet se revuelve con una llave
   que el navegador no deja sacar.

   Cómo se usa (cada producto pone su propio contenido, no copia esta pantalla):
     const candado = await NuvoorPin.montar({
       client: () => supabase, cuenta, aparato, terminal,          // terminal: la clave de este checador, si lo es
       negocio: { nombre, lema }, puesto: p => 'Mesera',            // puesto(persona) escribe el rol con las palabras del producto
       alEntrar: persona => { … },                                  // { persona, nombre, rol, rolPos }
       anuncio: el => { … },                                        // opcional: pinta la publicidad en ese espacio
       oscuro: () => true|false, fondo: elemento (o lista) que se apaga detrás,
       olvide: () => NuvoorPinDueno.recuperar(),                    // opcional: el dueño recupera su PIN con su correo; sale tras fallar
       horario: persona => ({ entrada: '09:00', salida: '17:00' }), // opcional: si el servidor no lo tiene
       equipo: () => [{ id, nombre, rol, rolPos }],                 // sólo para que gerencia abra sin internet
       revisaLocal: async pin => persona|null,                      // opcional: cómo reconocía el producto un PIN sin internet
       soloChecar: () => false,                                     // aparato que nada más checa
       escanear: accion => { … }                                    // celular propio: abre el lector (NuvoorCheckin.escanear)
     });
     if (!candado) { …se queda la pantalla de antes: falta el SQL 100… } else candado.bloquea();
   candado.bloquea() cierra; candado.abierta() dice si está puesta; candado.checar('entrada') la abre con quien ya está adentro, sin PIN;
   candado.pendientes() cuántas checadas faltan por mandar; candado.quita() la desmonta. */
(function () {
  'use strict';
  const AQUI = (document.currentScript && document.currentScript.src) || location.href, URLDE = (r) => { try { return new URL(r, AQUI).href; } catch (e) { return r; } };
  const TZ = 'America/Mexico_City', DIA = 864e5;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const falta = (e) => !!e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function|does not exist/i.test(e.message || ''));
  const sinRed = (e) => navigator.onLine === false || (!!e && !e.code && /fetch|network|load failed|conexi|timeout|tardó|aborted/i.test((e.name || '') + ' ' + (e.message || e)));
  const IC = { reloj: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', comer: 'M7 3v18M4 3v4a3 3 0 0 0 6 0V3M17 21V3c-2 1-3.5 4-3.5 8H17', sale: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9', ve: 'M5 12h14M13 6l6 6-6 6', escanea: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10', nube: 'M4 4l16 16M8.5 8.3A6 6 0 0 0 7 19h10.5M11 6.1A6 6 0 0 1 17.5 10a4.5 4.5 0 0 1 3 7' };
  const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${IC[n]}"/></svg>`;
  const PALOMA = '<svg class="chk" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="25"/><path d="M17 29l8 8 15-17"/></svg>';
  const MOM = { entrada: 'Entrada', comida_salida: 'Salida a comer', comida_regreso: 'Regreso de comer', salida: 'Salida' };
  const HAZ = { entrada: 'Checar entrada', comida_salida: 'Salir a comer', comida_regreso: 'Regresé de comer', salida: 'Checar salida' };
  const ICO = { entrada: 'reloj', comida_salida: 'comer', comida_regreso: 'comer', salida: 'sale' };
  const nom1 = (n) => { const p = String(n || '').trim().split(/\s+/); return (/^(dra?|lic|ing|arq|mtr[oa]|profa?|sra?|srta|lcda?|enf|psic|nut)\.?$/i.test(p[0]) && p[1] ? p[0] + ' ' + p[1] : p[0]) || 'Hola'; }, ini = (n) => { const p = String(n || '').trim().split(/\s+/); return ((p[0] || '')[0] || '').toUpperCase() + ((p[1] || '')[0] || '').toUpperCase(); };
  const hora = (t) => { const p = new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TZ }).split(' '); return p[0] + ' ' + (p[1] === 'AM' ? 'am' : 'pm'); };
  const h12 = (hm) => { const m = /^(\d{1,2}):(\d{2})/.exec(hm || ''); if (!m) return hm || ''; const h = +m[1]; return (h % 12 || 12) + (m[2] === '00' ? '' : ':' + m[2]) + (h < 12 ? ' am' : ' pm'); };
  const lapso = (m) => { m = Math.max(0, Math.round(m)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''); };
  const minutoMX = (t) => { const p = new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).split(':'); return +p[0] * 60 + +p[1]; };
  const diaMX = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ });
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
  const carga = {}, script = (n) => carga[n] || (carga[n] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = URLDE('../vendor/' + n); s.onload = ok; s.onerror = () => { delete carga[n]; no(Error('No se pudo cargar ' + n)); }; document.head.append(s); }));

  /* ---- lo que se queda en el aparato: quién ya entró aquí y las checadas sin mandar ---- */
  const base = (() => {
    let p = null;
    const abre = () => p || (p = new Promise((ok, no) => { const r = indexedDB.open('nuvoor-pin', 1); r.onupgradeneeded = () => { ['llave', 'gente', 'cola'].forEach((n) => r.result.createObjectStore(n)); }; r.onsuccess = () => ok(r.result); r.onerror = () => { p = null; no(r.error); }; }));
    const op = async (alm, modo, fn) => { const d = await abre(); return new Promise((ok, no) => { const t = d.transaction(alm, modo), q = fn(t.objectStore(alm)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); };
    return { lee: (a, k) => op(a, 'readonly', (s) => s.get(k)), pon: (a, k, v) => op(a, 'readwrite', (s) => s.put(v, k)), quita: (a, k) => op(a, 'readwrite', (s) => s.delete(k)), todo: (a) => op(a, 'readonly', (s) => s.getAll()) };
  })();
  async function llave() { let k = await base.lee('llave', 'k'); if (!k) { k = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); await base.pon('llave', 'k', k); } return k; }
  async function huella(cuenta, pin) { const b = await crypto.subtle.sign('HMAC', await llave(), new TextEncoder().encode(cuenta + ':' + pin)); return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join(''); }

  async function montar(op) {
    if (!op || !op.cuenta || !op.aparato || !op.client) return null;
    const val = (x) => (typeof x === 'function' ? x() : x), LS = (k) => 'nuvoor_pin_' + k + '_' + op.cuenta;
    const guardado = (k, d) => { try { const v = localStorage.getItem(LS(k)); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, guarda = (k, v) => { try { v == null ? localStorage.removeItem(LS(k)) : localStorage.setItem(LS(k), JSON.stringify(v)); } catch (e) { /* sin espacio: no pasa nada */ } };
    /* dónde se configura en cada producto: op.lugar = 'en Personal', 'en Ajustes, PIN y checador'… Sin eso, el texto no dice lugar. */
    const donde = () => { const l = val(op.lugar); return l ? ' ' + esc(l) : ''; };
    const args = (x) => ({ p_cuenta: op.cuenta, p_aparato: String(val(op.aparato)), ...x });
    async function rpc(f, a) {
      if (navigator.onLine === false) throw Error('Sin conexión');
      const c = op.client(); if (!c) throw Error('Sin conexión');
      let t; const r = await Promise.race([Promise.resolve(c.rpc(f, a)), new Promise((_, no) => { t = setTimeout(() => no(Error('El servidor tardó mucho')), 12000); })]).finally(() => clearTimeout(t));
      if (r.error) throw r.error; return r.data;
    }
    const term = () => val(op.terminal) || null;
    let est = guardado('estado', null);
    async function estado() { est = await rpc('nuvoor_pin_estado', args({ p_terminal: term() })); guarda('estado', est); return est; }
    /* si este aparato ya la había abierto, sale de inmediato con lo que recuerda y se pone al día por detrás */
    let deAntes = !!est;
    if (deAntes) estado().then(() => { if (B && B.modo === 'pin' && !B.pin) { esqueleto(); pinta(); if (est.qr) qrNuevo(); } }).catch(() => {});
    else try { await estado(); } catch (e) { if (falta(e) || (e && e.code === '42501')) return null; if (!est) { if (!sinRed(e)) return null; est = { largo: 4, solo: false, modo: 'negocio', terminal: !!term(), letras: false, sinCamara: 'revisar', qr: false, aprox: true }; } }

    /* ---- armado ---- */
    estilo();
    const ov = document.createElement('div'); ov.className = 'npk'; ov.hidden = true; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Pantalla de bloqueo');
    ov.style.setProperty('--npk-pal', 'url("' + URLDE('../marca/palabra-96.png') + '")'); (op.donde || document.body).append(ov);
    const $ = (s) => ov.querySelector(s);
    let B = null, timers = [], apagados = [], volver = 0, paso = 0, cam = null, camQue = null, ocupado = false, accionPedida = '', adentro = false, espera = guardado('espera', 0), qrVivo = null, primera = true;
    const vacio = (bien) => ({ modo: 'pin', pin: '', mal: '', bien: bien || '' });
    const enLinea = () => navigator.onLine !== false;
    const kio = () => !!(op.soloChecar && op.soloChecar()) && checaAqui(), checaAqui = () => !!est.terminal && (est.modo === 'negocio' || est.modo === 'propio'),
      propio = () => est.modo !== 'negocio' && !checaAqui(), conCodigo = () => propio() && est.qr && !!op.escanear;   /* sólo un aparato registrado como checador checa con PIN; el celular, con el código */
    const segs = () => Math.ceil((espera - Date.now()) / 1000);
    const ponEspera = (s) => { espera = Date.now() + s * 1000; guarda('espera', espera); };

    function esqueleto() {
      const n = val(op.negocio) || {}; ov.classList.toggle('osc', !!(op.oscuro && op.oscuro())); ov.classList.toggle('cel', !checaAqui()); ov.classList.toggle('sin-an', !op.anuncio);
      ov.innerHTML = `<div class="npk-in"><header><img src="${URLDE('../marca/n-192.png')}" alt=""><div><i class="pal" role="img" aria-label="Nuvoor"></i><small>${esc(n.lema || 'Tu negocio, en orden')}</small></div><span class="corta">${esc(n.nombre || '')}</span></header>
<div class="npk-g"><section class="npk-l"><div class="npk-h"><strong class="corta">${esc(n.nombre || '')}</strong><b></b><span></span></div>${checaAqui() && est.qr ? '<div class="npk-qr" hidden><div class="q"></div><div><b>¿Con tu celular?</b><small>Escanea el código y confirma. Cambia cada 20 segundos.</small></div></div>' : ''}</section><section class="npk-t" tabindex="-1"></section>${op.anuncio ? '<aside class="npk-an" aria-label="Publicidad"></aside>' : ''}</div><p class="npk-red" role="status"></p></div>`;
      if (op.anuncio) try { op.anuncio($('.npk-an')); } catch (e) { $('.npk-an').remove(); ov.classList.add('sin-an'); }
      reloj(); red();
    }
    function reloj() { const b = $('.npk-h b'); if (!b) return; const t = Date.now(), [a, m] = hora(t).split(' '); b.innerHTML = a + '<i>' + m + '</i>'; const f = new Date(t).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ }).replace(',', ''); $('.npk-h span').textContent = f[0].toUpperCase() + f.slice(1); }
    async function red() { const e = $('.npk-red'); if (!e) return; const c = $('.npk-qr'); if (c && !enLinea()) c.hidden = true; let n = 0; try { n = (await base.todo('cola')).filter((q) => q.cuenta === op.cuenta).length; } catch (x) { /* sin base local */ } const t = enLinea() ? (n ? (n === 1 ? 'Falta mandar 1 checada' : 'Faltan mandar ' + n + ' checadas') : '') : 'Sin internet. Tus checadas se guardan aquí' + (n ? ' (' + n + ')' : '') + '.'; e.innerHTML = t ? ic('nube') + '<span>' + t + '</span>' : ''; }

    /* ---- lo que se ve a la derecha ---- */
    const boton = (a, t, o) => { o = o || {}; return `<button type="button" class="b ${o.c || ''}" data-a="${a}"${o.x ? ` data-x="${esc(o.x)}"` : ''}>${o.i ? ic(o.i) : ''}<span>${t}</span></button>`; };
    const grande = (a, t, i, o) => { o = o || {}; return `<button type="button" class="gr ${o.c || ''}" data-a="${a}"${o.x ? ` data-x="${esc(o.x)}"` : ''}>${ic(i)}<b>${t}</b></button>`; };
    const rotulo = (p) => { let r = ''; try { r = op.puesto ? op.puesto(p) : ''; } catch (e) { r = ''; } return r || { gerente: 'Gerencia', cajero: 'Caja', mesero: 'Equipo', cocina: 'Equipo' }[p.rol] || ''; };
    const cara = (p) => `<div class="yo"><i class="av">${esc(ini(p.nombre))}</i><div><h2>Hola, ${esc(nom1(p.nombre))}</h2><small>${esc(rotulo(p))}</small></div></div>`;
    function datos(t) {
      if (!t) return ''; const D = [], H = t.horario, k = t.estado;
      if (H) D.push(['Tu horario', H.libre ? 'Hoy descansas' : h12(H.entrada) + ' a ' + h12(H.salida)]);
      if (k === 'fuera') { const tarde = H && H.entrada ? minutoMX(Date.now()) - (+H.entrada.slice(0, 2) * 60 + +H.entrada.slice(3, 5)) : 0; D.push(['Entrada', tarde > 10 && tarde < 720 ? 'Vas ' + lapso(tarde) + ' tarde' : 'Sin checar']); }
      else { const u = t.ultima && t.ultima.instante; D.push(k === 'comida' ? ['Saliste', u ? hora(u) : ''] : k === 'salio' ? ['Salida', u ? hora(u) : ''] : ['Entrada', t.entrada ? hora(t.entrada) : u ? hora(u) : '']); D.push(['Trabajado', lapso(t.minutos || 0)]); }
      return `<dl>${D.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`;
    }
    const letrero = { repetido: 'Alguien más tiene tu mismo PIN. Elige uno nuevo.', largo: () => 'Tu PIN ahora lleva ' + (B.largo || est.largo) + ' números. Elige uno nuevo.' };
    function pinta() {
      const c = $('.npk-t'); if (!c || !B) return; ov.dataset.f = B.modo; const p = B.p, t = B.turno || {}; let h = '';
      if (B.modo === 'pin' || B.modo === 'aval') {
        const L = B.largo2 || est.largo, n = est.solo && B.modo === 'pin' ? L : Math.max(L, B.pin.length), s = segs(), aval = B.modo === 'aval';
        h = `<div class="tt"><h2>${aval ? 'PIN de gerencia' : 'Pon tu PIN'}</h2><small>${aval ? 'Para abrir sin internet a alguien que no ha entrado en este aparato.' : propio() ? 'Con él abres Nuvoor.' : kio() ? 'Con él checas tu turno.' : checaAqui() ? (est.modo === 'propio' ? 'Con él checas tu turno.' : 'Con él checas y entras.') : 'Con él entras.'}</small></div>` +
          (B.letras ? `<input class="cl" type="password" autocomplete="off" maxlength="64" aria-label="Tu clave" value="${esc(B.pin)}">` : `<div class="bol${B.mal ? ' mal' : ''}" role="img" aria-label="${B.pin.length} números escritos">${Array.from({ length: n }, (_, i) => `<i class="${i < B.pin.length ? 'si' : ''}"></i>`).join('')}</div>`) +
          `<p role="alert" class="m ${B.mal || s > 0 ? 'mal' : B.bien ? 'bien' : ''}">${s > 0 ? 'Espera ' + (s > 90 ? Math.ceil(s / 60) + ' minutos' : s + ' segundos') + ' para volver a intentar' : esc(B.mal || B.bien) || '&nbsp;'}</p>` +
          (B.letras ? '' : `<div class="tec">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'b', 0, '<'].map((k) => `<button type="button" data-a="k" data-x="${k}"${k === 'b' || k === '<' ? ' class="p"' : ''}${k === '<' ? ' aria-label="Borrar un número"' : ''}>${k === 'b' ? 'Borrar' : k === '<' ? 'Atrás' : k}</button>`).join('')}</div>`) +
          (est.solo && !B.letras && !aval ? '' : boton('listo', est.sinPin && !B.pin && !aval ? 'Entrar' : 'Listo', { c: 'pri todo' })) +
          (conCodigo() ? boton('qr', 'Escanear código para checar', { c: 'todo', i: 'escanea' }) : '') +
          (aval ? `<div class="x">${boton('otra', 'Volver')}</div>` : est.letras ? `<div class="x">${boton('letras', B.letras ? 'Mi PIN es de números' : 'Mi clave tiene letras')}</div>` : B.pideAval ? `<div class="x">${boton('aval', 'Que me abra gerencia')}</div>` : op.olvide && !propio() && (B.mal || s > 0) && enLinea() ? `<div class="x">${boton('olvide', 'Soy el dueño y olvidé mi PIN')}</div>` : '');
      } else if (B.modo === 'quien') h = `<div class="tt"><h2>¿Quién eres?</h2><small>Dos personas tienen este mismo PIN. Avísale a gerencia para que te ponga uno nuevo.</small></div><div class="li">${B.quienes.map((q) => `<button type="button" data-a="soy" data-x="${esc(q.persona)}"><i class="av">${esc(ini(q.nombre))}</i><b>${esc(q.nombre)}</b></button>`).join('')}</div><div class="x">${boton('otra', 'Volver')}</div>`;
      else if (B.modo === 'lista') h = `<div class="tt"><h2>¿A quién le abres?</h2><small>Queda anotado que le abriste tú.</small></div><div class="li">${B.gente.map((q) => `<button type="button" data-a="abrele" data-x="${esc(q.id)}"><i class="av">${esc(ini(q.nombre))}</i><b>${esc(q.nombre)}</b></button>`).join('')}</div><div class="x">${boton('otra', 'Volver')}</div>`;
      else if (B.modo === 'foto') h = `<div class="ft"><div class="cam"><i></i></div><h2>Mira a la cámara, ${esc(nom1(p.nombre))}</h2><small>Tu foto se toma sola.</small></div>`;
      else if (B.modo === 'ofrece') h = `<div class="of">${ic('reloj')}<h2>¿Aquí va a checar tu equipo?</h2><p>Cada quien pone su PIN en este aparato y se le toma una foto. Desde su celular sólo se checa con el código del negocio.</p>${B.mal ? `<p role="alert" class="m mal">${esc(B.mal)}</p>` : ''}${boton('aqui', 'Usar este aparato para checar', { c: 'pri todo' })}${boton('luego', 'Ahora no', { c: 'todo' })}<small>Puedes cambiarlo cuando quieras${donde()}.</small></div>`;
      else if (B.modo === 'espera') h = `<div class="ft"><h2>Un momento…</h2></div>`;
      else if (B.modo === 'op') {
        const k = t.estado, ops = t.opciones || ['entrada'], aqui = checaAqui() || conCodigo(), solo = kio() || B.soloCheca, abre = (c) => grande('entrar', 'Entrar a Nuvoor', 've', { c }), G = (o, c) => grande('haz', o === 'entrada' && k === 'salio' ? 'Checar entrada otra vez' : HAZ[o], ICO[o], { x: o, c });
        const L = !aqui ? [abre('pri')] : k === 'dentro' ? [...(solo ? [] : [abre('pri')]), ...ops.map((o) => G(o, o === 'salida' ? 'sal' : ''))] : k === 'comida' ? ops.map((o) => G(o, 'pri')) : k === 'salio' ? [...(solo ? [] : [abre('pri')]), ...ops.map((o) => G(o))] : ops.map((o) => G(o, 'pri'));
        h = cara(p) + datos(t) + (B.cambiar ? `<button type="button" class="av-n" data-a="nuevo"><span>${typeof letrero[B.cambiar] === 'function' ? letrero[B.cambiar]() : letrero[B.cambiar]}</span><b>Cambiar</b></button>` : '') + (B.mal ? `<p role="alert" class="m mal">${esc(B.mal)}</p>` : '') + `<div class="g2${L.length === 2 && solo ? ' par' : ''}">${L.join('')}</div>` +
          (propio() && aqui ? '<small class="c">Para checar, escaneas el código de la pantalla del negocio.</small>' : !aqui ? `<small class="c">${propio() ? 'Desde tu celular se checa con el código del negocio. Gerencia lo activa' + donde() + '.' : 'Este aparato no es checador. Gerencia lo activa' + donde() + '.'}</small>` : '') +
          `<div class="x">${aqui && !solo && (k === 'fuera' || k === 'comida') ? boton('entrar', 'Entrar sin checar') : ''}${kio() && p.rol === 'gerente' ? boton('usar', 'Usar Nuvoor en este aparato') : ''}${boton('otra', 'No soy yo')}</div>`;
      } else if (B.modo === 'nuevo') { const L = B.largo || est.largo;
        h = `<div class="tt"><h2>${B.uno ? 'Repítelo' : 'Tu PIN nuevo'}</h2><small>${B.uno ? 'Escríbelo otra vez para confirmar.' : 'De ' + L + ' números. Sólo tú lo debes saber.'}</small></div><div class="bol${B.mal ? ' mal' : ''}" role="img" aria-label="${B.pin.length} de ${L} números">${Array.from({ length: L }, (_, i) => `<i class="${i < B.pin.length ? 'si' : ''}"></i>`).join('')}</div><p role="alert" class="m ${B.mal ? 'mal' : ''}">${esc(B.mal) || '&nbsp;'}</p><div class="tec">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'b', 0, '<'].map((k) => `<button type="button" data-a="k" data-x="${k}"${k === 'b' || k === '<' ? ' class="p"' : ''}>${k === 'b' ? 'Borrar' : k === '<' ? 'Atrás' : k}</button>`).join('')}</div><div class="x">${boton('despues', 'Después')}</div>`; }
      else if (B.modo === 'listo') h = `<div class="fin">${B.foto ? `<span class="fo"><img alt="" src="${B.foto}">${PALOMA}</span>` : PALOMA}<h2>${esc(B.t)}</h2><b>${esc(B.s)}</b><small class="${B.av ? 'ojo' : ''}">${esc(B.av || B.d) || '&nbsp;'}</small></div><i class="ba" style="--d:${B.ms}ms"></i>${B.abre ? boton('entrar', 'Entrar a Nuvoor', { c: 'pri todo' }) : ''}<div class="x">${B.deshace ? boton('deshacer', B.m === 'entrada' ? 'No soy yo' : 'Deshacer') : ''}${kio() && p && p.rol === 'gerente' ? boton('usar', 'Usar Nuvoor en este aparato') : ''}${B.abre ? '' : boton('otra', propio() ? 'Listo' : 'Siguiente persona')}</div>`;
      c.innerHTML = h; if (B.modo === 'foto' && cam) { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = cam; v.play().catch(() => {}); c.querySelector('.cam').prepend(v); }
      const f = B.letras && c.querySelector('.cl'); if (f) f.focus(); else if (['quien', 'op', 'listo', 'lista'].includes(B.modo)) { const b = c.querySelector('.gr,.li button,.b.pri'); (b || c).focus({ preventScroll: true }); }
    }
    const luego = (ms, fn) => { clearTimeout(volver); volver = setTimeout(() => { if (B && !ocupado) fn(); }, ms); };
    const otra = (bien) => { clearTimeout(volver); clearTimeout(paso); apagaCam(); B = vacio(typeof bien === 'string' ? bien : ''); pinta(); };
    const mal = (t, m) => { B = { ...vacio(), mal: t, ...(m || {}) }; pinta(); };

    /* ---- el PIN ---- */
    function tecla(k) {
      if (!B || ocupado || !['pin', 'aval', 'nuevo'].includes(B.modo) || B.letras) return; if (B.modo !== 'nuevo' && segs() > 0) return pinta();
      const tope = B.modo === 'nuevo' ? (B.largo || est.largo) : est.solo && B.modo === 'pin' ? est.largo : 12;
      B.mal = B.bien = ''; B.pin = k === 'b' ? '' : k === '<' ? B.pin.slice(0, -1) : (B.pin + k).slice(0, tope); pinta();
      if (B.pin.length === tope && k !== 'b' && k !== '<' && (B.modo === 'nuevo' || (est.solo && B.modo === 'pin'))) B.modo === 'nuevo' ? nuevo() : manda();
    }
    const yaVa = async (fn) => { if (ocupado) return; ocupado = true; ov.setAttribute('aria-busy', 'true'); try { await fn(); } finally { ocupado = false; ov.removeAttribute('aria-busy'); } };
    const manda = (quien) => yaVa(async () => {
      const pin = quien ? B.guardado : B.pin, aval = B.modo === 'aval';
      if (!pin) { if (est.sinPin && !aval) { if (op.sinPin) return op.sinPin(); } B.mal = 'Escribe tu PIN'; return pinta(); }
      if (segs() > 0) return pinta();
      let r; try { r = await rpc('nuvoor_pin_entra', args({ p_pin: pin, p_terminal: term(), p_quien: quien || null })); if (est.aprox) await estado().catch(() => {}); }
      catch (e) { if (sinRed(e)) return aval ? avalLocal(pin) : local(pin); if (e && e.code === '42501') return mal(e.message || 'No tienes acceso.'); return mal('No se pudo revisar. Inténtalo otra vez.'); }
      if (!B) return;
      if (!r.ok) {
        if (r.codigo === 'quien') { B = { modo: 'quien', guardado: pin, quienes: r.quienes || [] }; pinta(); return luego(20000, otra); }
        if (r.codigo === 'correo' && op.pideCorreo) { op.pideCorreo(); return mal(r.error); }
        if (r.espera > 0) ponEspera(r.espera);
        return mal(r.codigo === 'pin' || r.codigo === 'espera' ? 'Ese PIN no es correcto' : r.error || 'No se pudo revisar.', B.letras ? { letras: true } : null);
      }
      recuerda(pin, r); if (aval) return listaAval(r); recibe({ ...r, pinRep: r.cambiar === 'repetido' });
    });
    function recibe(r) {
      guarda('fallos', null); const p = { persona: r.persona, nombre: r.nombre, rol: r.rol, rolPos: r.rolPos };
      if ('terminal' in r && !r.local && est.terminal !== r.terminal) { est.terminal = r.terminal; guarda('estado', est); }
      B = { modo: 'op', p, pase: r.pase, turno: r.turno, cambiar: r.pase ? r.cambiar : null, soloCheca: !!r.soloCheca, largo: r.largo, local: !!r.local, aval: r.aval || null };
      if (r.turno && !r.turno.horario && op.horario) try { r.turno.horario = op.horario(p) || null; } catch (e) { /* sin horario */ }
      /* si aquí no va a checar (no es checador, o no lleva asistencia), con el PIN entra directo, como siempre */
      const puede = checaAqui() || conCodigo();
      if (!kio() && !accionPedida && !B.cambiar && !adentro && (r.noCheca || !puede)) { B.modo = 'espera'; pinta(); setTimeout(() => { if (B && B.p === p) entra(); }, 0); return; }
      adentro = false;
      if (accionPedida) { const a = accionPedida; accionPedida = ''; if ((r.turno.opciones || []).includes(a)) { B.modo = 'espera'; pinta(); setTimeout(() => { if (B && B.p === p) haz(a); }, 0); return; } }
      pinta(); luego(25000, otra); ov.scrollTop = 0;
    }

    /* ---- sin internet ---- */
    async function recuerda(pin, r) { try { const v = await huella(op.cuenta, pin), G = await base.todo('gente'); for (const g of G) if (g.cuenta === op.cuenta && g.persona === r.persona && g.v !== v) await base.quita('gente', g.v); if (r.cambiar === 'repetido') return; await base.pon('gente', v, { v, cuenta: op.cuenta, persona: r.persona, nombre: r.nombre, rol: r.rol, rolPos: r.rolPos, turno: r.turno, en: Date.now() }); } catch (e) { /* navegador sin base local: sólo no habrá PIN sin internet */ } }
    /* lo que acaba de checar queda en el aparato: si se va el internet, ya sabe que está adentro */
    async function alDia(persona, turno) { try { for (const g of await base.todo('gente')) if (g.cuenta === op.cuenta && g.persona === persona) await base.pon('gente', g.v, { ...g, turno }); } catch (e) { /* sin base local */ } }
    async function buscaLocal(pin) {
      try { const g = await base.lee('gente', await huella(op.cuenta, pin)); if (g && g.cuenta === op.cuenta && Date.now() - g.en < 30 * DIA) return g; } catch (e) { /* sigue */ }
      try { const g = op.revisaLocal && await op.revisaLocal(pin); if (g) return { persona: g.persona || g.id, nombre: g.nombre, rol: g.rol, rolPos: g.rolPos }; } catch (e) { /* sigue */ }
      return null;
    }
    /* su último movimiento conocido, contando lo que está guardado aquí sin mandar */
    async function turnoLocal(g) {
      let u = g.turno && g.turno.ultima, ent = g.turno && g.turno.entrada; const col = (await base.todo('cola').catch(() => [])).filter((q) => q.cuenta === op.cuenta && q.persona === g.persona && !q.quitada).sort((a, b) => a.instante.localeCompare(b.instante));
      let min = 0, ab = null; col.forEach((q) => { if (q.accion === 'entrada') ent = q.instante; if (q.accion === 'entrada' || q.accion === 'comida_regreso') ab = ab || q.instante; else if (ab) { min += (Date.parse(q.instante) - Date.parse(ab)) / 6e4; ab = null; } });
      if (col.length) { const q = col[col.length - 1]; u = { momento: q.accion, tipo: q.accion === 'entrada' || q.accion === 'comida_regreso' ? 'entrada' : 'salida', instante: q.instante }; }
      const viejo = !u || Date.now() - Date.parse(u.instante) > 18 * 36e5, m = u && (u.momento || u.tipo), hoy = u && diaMX(u.instante) === diaMX(Date.now());
      const k = viejo ? 'fuera' : m === 'comida_salida' ? 'comida' : u.tipo === 'salida' ? (hoy ? 'salio' : 'fuera') : 'dentro';
      const H = g.turno && g.turno.ahora && diaMX(g.turno.ahora) === diaMX(Date.now()) ? g.turno.horario : null, cache = !col.length && g.turno ? g.turno.minutos + (k === 'dentro' ? (Date.now() - Date.parse(g.turno.ahora)) / 6e4 : 0) : min + (ab ? (Date.now() - Date.parse(ab)) / 6e4 : 0);
      return { estado: k, opciones: k === 'dentro' ? ['comida_salida', 'salida'] : k === 'comida' ? ['comida_regreso'] : ['entrada'], ultima: u, entrada: ent, minutos: k === 'fuera' ? 0 : cache, horario: H, aprox: true };
    }
    async function local(pin) {
      const g = await buscaLocal(pin); if (!B) return;
      if (!g) { const f = guardado('fallos', { n: 0, v: 0, t: 0 }); if (Date.now() - f.t > 36e5) f.v = 0; f.n++; f.t = Date.now(); if (f.n >= 5) { f.n = 0; f.v = Math.min(3, f.v + 1); ponEspera([30, 120, 600][f.v - 1]); } guarda('fallos', f); return mal('Sin internet no reconozco ese PIN en este aparato', { pideAval: !!op.equipo && !propio() }); }
      recibe({ ...g, local: true, turno: await turnoLocal(g) });
    }
    async function avalLocal(pin) { const g = await buscaLocal(pin); if (!g || g.rol !== 'gerente') return mal('Ese no es un PIN de gerencia que ya haya entrado aquí', { pideAval: true }); listaAval(g); }
    function listaAval(g) { if (g.rol !== 'gerente') return mal('Ese no es un PIN de gerencia'); B = { modo: 'lista', quien: g.persona, gente: (op.equipo ? op.equipo() : []).filter((q) => q.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre)) }; pinta(); luego(40000, otra); }

    /* ---- checar ---- */
    async function abreCam() { if (cam) return cam; if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return null; camQue = camQue || Promise.race([navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'user' }, width: { ideal: 640 } }, audio: false }), new Promise((ok) => setTimeout(() => ok(null), 9000))]).catch(() => null); const s = await camQue; camQue = null; cam = s; return s; }
    function apagaCam() { if (cam) { cam.getTracks().forEach((t) => t.stop()); cam = null; } }
    function retrata() { const v = $('.cam video'); if (!v || !v.videoWidth) return ''; try { const c = document.createElement('canvas'), w = Math.min(480, v.videoWidth), h = Math.round(w * v.videoHeight / v.videoWidth); c.width = w; c.height = h; c.getContext('2d').drawImage(v, 0, 0, w, h); return c.toDataURL('image/jpeg', .6); } catch (e) { return ''; } }
    const pausa = (ms) => new Promise((ok) => { paso = setTimeout(ok, ms); });
    async function haz(a) {
      if (!B || !B.p) return; if (propio()) { if (conCodigo()) op.escanear(a); else { B.modo = 'op'; B.mal = 'Desde tu celular se checa con el código de la pantalla del negocio.'; pinta(); } return; }
      await yaVa(async () => {
        clearTimeout(volver); const X = B; let foto = '';
        if (op.foto !== false) { if (await abreCam()) { if (B !== X) return apagaCam(); B.modo = 'foto'; pinta(); for (let i = 0; i < 40 && !(($('.cam video') || {}).videoWidth); i++) await pausa(100); await pausa(1300); foto = retrata(); const f = $('.cam>i'); if (f && foto) f.className = 'fl'; await pausa(180); apagaCam(); if (B !== X) return; } else { B.modo = 'espera'; pinta(); } }
        if (X.local) return hazLocal(a, foto);
        let r; try { r = await rpc('nuvoor_pin_checa', args({ p_pase: X.pase, p_accion: a, p_terminal: term(), p_foto: foto })); }
        catch (e) { if (sinRed(e)) return hazLocal(a, foto); B.modo = 'op'; B.mal = (e && e.message) || 'No se pudo registrar.'; return pinta(); }
        if (!B) return; if (!r.ok) { if (r.codigo === 'pase') return mal(r.error); if (r.turno) B.turno = r.turno; B.modo = 'op'; B.mal = r.error; pinta(); return luego(15000, otra); }
        B.turno = r.turno; alDia(X.p.persona, r.turno); listo(a, r.instante, foto, r.sinFoto ? (est.sinCamara === 'revisar' ? 'Quedó sin foto. Gerencia la va a revisar.' : 'Quedó sin foto porque no hay cámara.') : '');
      });
    }
    async function hazLocal(a, foto) {
      const q = { id: uuid(), cuenta: op.cuenta, persona: B.p.persona, accion: a, instante: new Date().toISOString(), foto: foto || '' };
      try { const col = (await base.todo('cola')).filter((k) => k.cuenta === op.cuenta && k.persona === q.persona); if (col.some((k) => Date.now() - Date.parse(k.instante) < 15000)) { B.modo = 'op'; B.mal = 'Acabas de checar. Espera unos segundos.'; return pinta(); } await base.pon('cola', q.id, q); }
      catch (e) { B.modo = 'op'; B.mal = 'Este aparato no puede guardar tu checada sin internet. Avisa a gerencia.'; return pinta(); }
      B.colaId = q.id; B.turno = await turnoLocal({ persona: B.p.persona, turno: B.turno && !B.turno.aprox ? B.turno : null }); red(); listo(a, q.instante, foto, 'Sin internet: se guardó aquí y se manda sola.');
    }
    function listo(a, t, foto, av) {
      const n = nom1(B.p.nombre), dentro = a === 'entrada' || a === 'comida_regreso', H = B.turno && B.turno.horario;
      B = { ...B, modo: 'listo', mal: '', m: a, foto, av, abre: dentro && !kio() && !propio() && !B.soloCheca, deshace: !propio(), ms: dentro ? 5000 : 7000, t: { entrada: 'Buen turno, ', comida_salida: 'Provecho, ', comida_regreso: 'Listo, ', salida: 'Hasta mañana, ' }[a] + n, s: MOM[a] + ' a las ' + hora(t), d: a === 'salida' ? 'Hoy trabajaste ' + lapso((B.turno || {}).minutos || 0) : a === 'entrada' && H && H.salida ? 'Tu turno termina a las ' + h12(H.salida) : '' };
      pinta(); ov.scrollTop = 0; luego(B.ms, () => (B.abre ? entra() : otra())); if (op.alChecar) try { op.alChecar({ ...B.p, accion: a, instante: t, foto: foto || '', sinInternet: !!B.colaId }); } catch (e) { /* aviso opcional */ }
    }
    const deshacer = () => yaVa(async () => { clearTimeout(volver); const a = B.m, quitada = () => { if (op.alDeshacer) try { op.alDeshacer({ ...B.p, accion: a }); } catch (e) { /* aviso opcional */ } }; if (B.colaId) { await base.quita('cola', B.colaId).catch(() => {}); quitada(); red(); return otra(a === 'entrada' ? 'No se marcó nada. Pon tu PIN otra vez.' : 'Se quitó la ' + MOM[a].toLowerCase() + '.'); } let r; try { r = await rpc('nuvoor_pin_deshace', args({ p_pase: B.pase })); } catch (e) { r = { error: 'No se pudo deshacer. Avisa a gerencia.' }; } if (r.ok) { quitada(); await alDia(B.p.persona, r.turno || null); } if (r.ok) return otra(a === 'entrada' ? 'No se marcó nada. Pon tu PIN otra vez.' : 'Se quitó la ' + MOM[a].toLowerCase() + '.'); B.av = r.error; B.deshace = false; pinta(); luego(5000, otra); });
    let mandando = false;
    async function mandaCola() {
      if (mandando || !enLinea()) return; mandando = true;
      try { const L = (await base.todo('cola')).filter((q) => q.cuenta === op.cuenta && Date.now() - Date.parse(q.instante) > 65000).slice(0, 20); if (L.length && term()) { const r = await rpc('nuvoor_pin_atrasadas', args({ p_terminal: term(), p_lista: L.map(({ id, persona, accion, instante, foto }) => ({ id, persona, accion, instante, foto })) })); for (const id of [...(r.hechas || []), ...(r.rechazadas || [])]) await base.quita('cola', id); } }
      catch (e) { /* se intenta otra vez en un minuto */ } finally { mandando = false; red(); }
    }

    /* ---- entrar ---- */
    async function entra() {
      if (!B || !B.p) return; const X = B; clearTimeout(volver);
      const pasa = async () => { apagaCam(); const p = X.p, a = X.aval; cierra(); if (op.alEntrar) await op.alEntrar(p, { sinInternet: !!X.local, aval: a }); };
      if (X.local) return pasa();
      await yaVa(async () => { let r; try { r = await rpc('nuvoor_pin_abre', args({ p_pase: X.pase, p_recordar: false })); } catch (e) { if (sinRed(e)) return pasa(); return mal((e && e.message) || 'No se pudo abrir.'); } if (!r.ok) return mal(r.error);
        /* primera vez de gerencia y el negocio no tiene ningún checador: se ofrece éste. Se puede dejar para después */
        if (est.sinChecador && !est.terminal && r.rol === 'gerente' && term() && Date.now() - guardado('despues', 0) > 7 * DIA) { B.modo = 'ofrece'; B.mal = ''; B.pasa = pasa; pinta(); return luego(120000, otra); }
        await pasa(); });
    }
    const ofrecido = (si) => yaVa(async () => {
      const X = B; if (!X || !X.pasa) return; clearTimeout(volver); if (!si) { guarda('despues', Date.now()); return X.pasa(); }
      try { await rpc('nuvoor_pin_terminal', args({ p_terminal: term(), p_activo: true, p_nombre: null })); await estado(); } catch (e) { X.mal = sinRed(e) ? 'Sin internet no se puede registrar. Hazlo después' + donde() + '.' : (e && e.message) || 'No se pudo registrar.'; pinta(); return luego(120000, otra); }
      if (op.mensaje) op.mensaje('Listo: aquí ya puede checar tu equipo'); await X.pasa();
    });
    const nuevo = () => yaVa(async () => {
      if (!B.uno) { B.uno = B.pin; B.pin = ''; return pinta(); } if (B.uno !== B.pin) { B.uno = ''; B.pin = ''; B.mal = 'No coinciden. Empieza otra vez.'; return pinta(); }
      const pin = B.pin; let r; try { r = await rpc('nuvoor_pin_guarda', args({ p_persona: B.p.persona, p_pin: pin, p_pase: B.pase })); } catch (e) { r = { error: sinRed(e) ? 'Sin internet no se puede cambiar. Inténtalo después.' : (e && e.message) || 'No se pudo guardar.' }; }
      if (!B) return; if (!r.ok) { if (r.codigo === 'pase') return mal(r.error); B.uno = ''; B.pin = ''; B.mal = r.error; return pinta(); }
      recuerda(pin, { ...B.p, turno: B.turno }); estado().catch(() => {}); B.modo = 'op'; B.cambiar = null; B.pin = B.uno = B.mal = ''; pinta(); luego(25000, otra); if (op.mensaje) op.mensaje('Tu PIN nuevo ya quedó');
    });

    /* ---- el código para quien checa con su celular ---- */
    async function qrNuevo() {
      const c = $('.npk-qr'); if (!c || document.hidden || !enLinea()) { if (c && !enLinea()) c.hidden = true; return; }
      try { await script('qrcode-generator-1.4.4.js'); const r = await rpc('nuvoor_qr_emitir', { p_cuenta: op.cuenta, p_sucursal: op.sucursal || 'principal' }); const q = window.qrcode(0, 'M'); q.addData(location.origin + location.pathname + '#nqr=' + encodeURIComponent(r.token), 'Byte'); q.make(); if (!$('.npk-qr .q')) return; $('.npk-qr .q').innerHTML = q.createSvgTag({ scalable: true, margin: 2 }); c.hidden = false; qrVivo = { nonce: r.nonce, en: Date.now() }; } catch (e) { c.hidden = true; }
    }
    async function qrUsado() { const m = qrVivo; if (!m || document.hidden || !enLinea()) return; try { const r = await rpc('nuvoor_qr_token_estado', { p_cuenta: op.cuenta, p_nonce: m.nonce }); if (r && r.usado && qrVivo === m) { qrVivo = null; if (B && B.modo === 'pin' && !B.pin) { B.bien = nom1(r.nombre) + ' checó con su celular'; B.mal = ''; pinta(); luego(6000, otra); } qrNuevo(); } } catch (e) { /* la próxima vuelta */ } }

    /* ---- abrir y cerrar ---- */
    function bloquea(o) {
      if (!ov.hidden) return; apagados = [].concat(op.fondo ? val(op.fondo) : []).filter((f) => f && !f.inert); if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      ov.hidden = false; apagados.forEach((f) => { f.inert = true; }); document.documentElement.classList.add('npk-abierta'); B = vacio(); accionPedida = (o && o.accion) || ''; esqueleto(); pinta(); ov.scrollTop = 0;
      timers = [setInterval(reloj, 5000), setInterval(() => { if (espera && B && (B.modo === 'pin' || B.modo === 'aval')) { if (segs() <= 0) { espera = 0; guarda('espera', null); B.mal = ''; } if (segs() > 0 || !espera) pinta(); } }, 1000), setInterval(mandaCola, 60000)];
      if (est.qr && checaAqui()) { qrNuevo(); timers.push(setInterval(qrNuevo, 20000), setInterval(qrUsado, 2000)); }
      if (!primera) estado().then(() => { if (B && B.modo === 'pin' && !B.pin) { esqueleto(); pinta(); if (est.qr) qrNuevo(); } }).catch(() => {}); primera = false; mandaCola();
    }
    function cierra() { timers.forEach(clearInterval); timers = []; clearTimeout(volver); clearTimeout(paso); apagaCam(); B = null; qrVivo = null; ov.hidden = true; ov.innerHTML = ''; apagados.forEach((f) => { f.inert = false; }); apagados = []; document.documentElement.classList.remove('npk-abierta'); }

    /* desde adentro ya se sabe quién es: no se le pide el PIN otra vez */
    async function checar(accion) { bloquea({ accion: accion || '' }); if (!accion) accionPedida = ''; await yaVa(async () => { let r; try { r = await rpc('nuvoor_pin_adentro', args({ p_terminal: term() })); } catch (e) { r = null; } if (!B || B.modo !== 'pin' || B.pin) return; if (r && r.ok) { adentro = true; recibe(r); } }); }

    const A = { k: tecla, listo: () => manda(), otra: () => otra(), aqui: () => ofrecido(true), luego: () => ofrecido(false), olvide: () => op.olvide(), haz, entrar: entra, deshacer, soy: (x) => manda(x), qr: () => op.escanear && op.escanear(''), nuevo: () => { clearTimeout(volver); B.modo = 'nuevo'; B.pin = B.uno = B.mal = ''; pinta(); luego(90000, otra); }, despues: () => { B.modo = 'op'; B.cambiar = null; B.pin = B.mal = ''; pinta(); luego(25000, otra); },
      letras: () => { B = { ...vacio(), letras: !B.letras }; pinta(); }, aval: () => { B = { ...vacio(), modo: 'aval' }; pinta(); luego(60000, otra); }, usar: () => { if (op.dejaKiosco) op.dejaKiosco(); entra(); },
      abrele: async (x) => { const q = B.gente.find((k) => k.id === x), por = B.quien; if (!q) return; const g = { persona: q.id, nombre: q.nombre, rol: q.rol, rolPos: q.rolPos }; recibe({ ...g, local: true, aval: por, turno: await turnoLocal(g) }); } };
    const clic = (e) => { const b = e.target.closest('[data-a]'); if (b && ov.contains(b) && A[b.dataset.a]) { e.preventDefault(); A[b.dataset.a](b.dataset.x); } };
    const teclado = (e) => {
      if (ov.hidden || !B || document.querySelector('.qrOv')) return; const t = e.target; if (t && t.tagName === 'INPUT' && !ov.contains(t)) return;
      if (t && t.classList && t.classList.contains('cl')) { if (e.key === 'Enter') { e.preventDefault(); B.pin = t.value; manda(); } e.stopPropagation(); return; }
      if (['pin', 'aval', 'nuevo'].includes(B.modo)) { if (/^[0-9]$/.test(e.key)) { e.preventDefault(); tecla(e.key); } else if (e.key === 'Backspace') { e.preventDefault(); tecla('<'); } else if (e.key === 'Enter' && B.modo !== 'nuevo' && !(t && t.closest && t.closest('.x'))) { e.preventDefault(); manda(); } }
      else if (e.key === 'Escape') otra();
      if (e.key === 'Tab') { const L = [...ov.querySelectorAll('button,input,a[href]')].filter((q) => q.offsetParent); if (L.length) { const i = L.indexOf(document.activeElement); if (i < 0 || (e.shiftKey && i === 0) || (!e.shiftKey && i === L.length - 1)) { e.preventDefault(); L[e.shiftKey ? L.length - 1 : 0].focus(); } } }
      e.stopPropagation();
    };
    const vuelta = () => { red(); if (enLinea()) { mandaCola(); if (!ov.hidden && $('.npk-qr')) qrNuevo(); } };
    const conCel = (e) => { const d = e.detail || {}; if (ov.hidden || !B || !propio()) return; if (!B.p) B.p = { nombre: d.nombre || '' }; B.turno = { ...(B.turno || {}), horario: null }; listo(d.accion || 'entrada', Date.now(), '', d.revision === 'pendiente' ? 'Tu encargado la va a revisar.' : ''); };
    ov.addEventListener('click', clic); ov.addEventListener('input', (e) => { if (B && e.target.classList.contains('cl')) B.pin = e.target.value; });
    document.addEventListener('keydown', teclado, true); window.addEventListener('online', vuelta); window.addEventListener('offline', vuelta); window.addEventListener('nuvoor:checkin', conCel);
    mandaCola();
    return {
      bloquea, checar, cierra, abierta: () => !ov.hidden, estado: () => ({ ...est }), refresca: estado, quita: () => { cierra(); ov.remove(); document.removeEventListener('keydown', teclado, true); window.removeEventListener('online', vuelta); window.removeEventListener('offline', vuelta); window.removeEventListener('nuvoor:checkin', conCel); },
      pendientes: async () => (await base.todo('cola').catch(() => [])).filter((q) => q.cuenta === op.cuenta).length, manda: mandaCola, elemento: ov,
      /* para la lista de equipo de cada producto */
      equipo: () => rpc('nuvoor_pin_equipo', args()), libre: () => rpc('nuvoor_pin_libre', args()), guarda: (persona, pin) => rpc('nuvoor_pin_guarda', args({ p_persona: persona, p_pin: pin, p_pase: null })), registra: (activo, nombre) => rpc('nuvoor_pin_terminal', args({ p_terminal: term(), p_activo: activo !== false, p_nombre: nombre || null })).then((r) => estado().then(() => r)), quitaPin: (persona) => rpc('nuvoor_pin_quita', args({ p_persona: persona })), ajustes: (d) => rpc('nuvoor_pin_ajustes', args({ p_datos: d })).then((r) => { estado().catch(() => {}); return r; })
    };
  }

  function estilo() { if (document.getElementById('npkCss')) return; const l = document.createElement('link'); l.id = 'npkCss'; l.rel = 'stylesheet'; l.href = URLDE('pin-unico.css'); document.head.append(l); }
  window.NuvoorPin = { montar };
})();
