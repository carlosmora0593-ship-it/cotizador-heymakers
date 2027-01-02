/* Nuvoor Imprenta · el catálogo y los ajustes sin pisar lo de otro aparato (5 dic 2026).

   Antes, cada guardado subía el catálogo completo tal como este aparato lo tenía en memoria
   desde que se abrió. Una tablet o una pestaña abierta varios días regresaba los costos y
   precios viejos encima de los que se habían guardado en otro aparato.

   Ahora, al guardar:
     1. Si nada cambió desde la última vez que se leyó o se guardó, no se sube nada.
     2. Se lee lo que hay en la nube. Si alguien más guardó, se mezcla campo por campo
        con tres copias: la base (lo último que este aparato leyó), lo mío y lo de la nube.
        Lo que sólo cambió de un lado gana ese lado; si los dos cambiaron lo mismo, gana
        el aparato que está guardando en este momento.
     3. Se sube la mezcla y la pantalla queda con ella.
   Y al volver a la app (o cada pocos minutos) se revisa si la nube tiene algo más nuevo.

   Lo usan taller.html e index.html. No toca nada si la app corre sin nube. */
(function(){
  "use strict";
  const esObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const clon = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  /* La URL firmada de una foto o del logo se renueva en cada aparato: no es un cambio de nadie. */
  const VOLATIL = {foto: "fotoRef", logo: "logoRef"};
  const volatil = (o, k) => Object.prototype.hasOwnProperty.call(VOLATIL, k) && !!o[VOLATIL[k]];
  /* Existencias: se suman los movimientos de los dos lados en lugar de quedarse con uno. */
  const ACUMULA = {existencia: true};

  function canon(v, memo){
    if(v === undefined) return "~";
    if(v === null || typeof v !== "object") return JSON.stringify(v);
    if(memo && memo.has(v)) return memo.get(v);
    let s;
    if(Array.isArray(v)) s = "[" + v.map(x => canon(x === undefined ? null : x, memo)).join(",") + "]";
    else s = "{" + Object.keys(v).filter(k => v[k] !== undefined && !volatil(v, k)).sort()
      .map(k => JSON.stringify(k) + ":" + canon(v[k], memo)).join(",") + "}";
    if(memo) memo.set(v, s);
    return s;
  }

  /* Cómo se reconoce un renglón de una lista en las tres copias: por su id, por su folio, o
     (talla y color de una existencia, fecha y nombre del historial) por sus datos de texto.
     Si no hay forma segura de emparejarlos, regresa null. */
  function llaveLista(listas){
    const vivas = listas.filter(Array.isArray);
    if(!vivas.some(l => l.length)) return null;
    if(!vivas.every(l => l.every(esObj))) return null;
    const unica = f => vivas.every(l => { const v = new Set(); return l.every(x => { const k = f(x); if(k === null || v.has(k)) return false; v.add(k); return true; }); });
    for(const c of ["id", "folio"]){
      const f = x => (x[c] === undefined || x[c] === null || x[c] === "") ? null : c + ":" + String(x[c]);
      if(unica(f)) return f;
    }
    const porTexto = x => { const k = Object.keys(x).filter(c => typeof x[c] === "string").sort().map(c => c + "=" + x[c]).join("|"); return k || null; };
    return unica(porTexto) ? porTexto : null;
  }

  function mezclaLista(b, m, t, memo){
    if(!m.concat(t, b).some(x => x !== null && typeof x === "object")){
      /* Listas de textos o números: lo que yo quité se quita, lo que yo agregué se agrega, lo de la nube se queda. */
      const cs = l => l.map(x => canon(x, memo));
      const cb = cs(b), cm = cs(m), ct = cs(t);
      const quite = new Set(cb.filter(c => !cm.includes(c)));
      const sal = [], ya = new Set();
      t.forEach((x, i) => { if(!quite.has(ct[i]) && !ya.has(ct[i])){ sal.push(x); ya.add(ct[i]); } });
      m.forEach((x, i) => { if(!cb.includes(cm[i]) && !ya.has(cm[i])){ sal.push(x); ya.add(cm[i]); } });
      return sal;
    }
    const f = llaveLista([b, m, t]);
    if(!f) return m;                   // no se pueden emparejar sin riesgo de duplicar: gana quien guarda ahora
    const mapa = l => new Map(l.map(x => [f(x), x]));
    const B = mapa(b), M = mapa(m), sal = [];
    const T = mapa(t);
    const pon = id => { const r = mezcla3(B.get(id), M.get(id), T.get(id), memo); if(r !== undefined) sal.push(r); };
    m.forEach(x => pon(f(x)));
    t.forEach(x => { const id = f(x); if(!M.has(id)) pon(id); });
    return sal;
  }

  /* b = base (lo último que se leyó de la nube), m = este aparato, t = la nube ahora. undefined = no existe. */
  function mezcla3(b, m, t, memo){
    const cb = canon(b, memo), cm = canon(m, memo), ct = canon(t, memo);
    if(cm === ct) return m;
    if(cm === cb) return t;
    if(ct === cb) return m;
    if(m === undefined) return t;     // yo lo borré y la nube lo cambió: se conserva
    if(t === undefined) return m;     // la nube lo borró y yo lo cambié: se conserva
    if(esObj(m) && esObj(t)){
      const bb = esObj(b) ? b : {}, r = {};
      const llaves = Object.keys(m).concat(Object.keys(t).filter(x => !(x in m)));
      llaves.forEach(x => {
        if(volatil(m, x) || volatil(t, x)) return;
        const v = mezcla3(bb[x], m[x], t[x], memo);
        if(v !== undefined) r[x] = v;
      });
      /* La foto firmada va con su referencia: la de este aparato si es la misma foto. */
      Object.keys(VOLATIL).forEach(x => {
        const ref = VOLATIL[x]; if(!r[ref]) return;
        if(m[ref] === r[ref] && m[x] !== undefined) r[x] = m[x];
        else if(t[ref] === r[ref] && t[x] !== undefined) r[x] = t[x];
      });
      return r;
    }
    if(Array.isArray(m) && Array.isArray(t)) return mezclaLista(Array.isArray(b) ? b : [], m, t, memo);
    return m;                          // los dos cambiaron el mismo dato: gana quien guarda ahora
  }

  /* Existencias: si los dos aparatos movieron la misma, se suman los dos movimientos
     (dos ventas de una pieza en dos aparatos son dos piezas menos, no una). */
  const esNum = x => typeof x === "number" && isFinite(x);
  function cuentas(r, b, m, t){
    if(esObj(r)){
      Object.keys(r).forEach(k => {
        const bv = esObj(b) ? b[k] : undefined, mv = esObj(m) ? m[k] : undefined, tv = esObj(t) ? t[k] : undefined;
        if(ACUMULA[k]){
          if(esNum(bv) && esNum(mv) && esNum(tv) && mv !== bv && tv !== bv) r[k] = Math.round((tv + mv - bv) * 10000) / 10000;
          return;
        }
        if(r[k] && typeof r[k] === "object") cuentas(r[k], bv, mv, tv);
      });
    } else if(Array.isArray(r)){
      const f = llaveLista([r, b, m, t]); if(!f) return;
      const mapa = l => Array.isArray(l) ? new Map(l.map(x => [f(x), x])) : new Map();
      const B = mapa(b), M = mapa(m), T = mapa(t);
      r.forEach(x => { const id = f(x); cuentas(x, B.get(id), M.get(id), T.get(id)); });
    }
  }

  /* La mezcla completa. Regresa una copia nueva: no toca ni mi copia ni la de la nube. */
  function mezcla(b, m, t){
    const r = clon(mezcla3(b, m, t, new Map()));
    cuentas(r, b, m, t);
    return r;
  }

  /* Pone `src` dentro de `dest` sin cambiar los objetos que la app ya tiene agarrados
     (el editor abierto, el artículo de la cotización). Regresa el valor a usar. */
  function aplicaEnSitio(dest, src){
    if(esObj(dest) && esObj(src)){
      Object.keys(dest).forEach(k => {
        if(k in src) return;
        if(volatil(dest, k) && dest[VOLATIL[k]] === src[VOLATIL[k]]) return;   // la foto firmada de aquí sigue sirviendo
        delete dest[k];
      });
      Object.keys(src).forEach(k => {
        if(volatil(src, k) && dest[VOLATIL[k]] === src[VOLATIL[k]] && dest[k] !== undefined) return;
        dest[k] = aplicaEnSitio(dest[k], src[k]);
      });
      return dest;
    }
    if(Array.isArray(dest) && Array.isArray(src)){
      const f = llaveLista([dest, src]);
      const previos = f ? new Map(dest.map(x => [f(x), x])) : null;
      const nuevos = src.map(x => {
        const viejo = previos && previos.get(f(x));
        return viejo ? aplicaEnSitio(viejo, x) : clon(x);
      });
      dest.length = 0; nuevos.forEach(x => dest.push(x));
      return dest;
    }
    return clon(src);
  }

  /* ---------- el guardado con la nube ---------- */
  function crea(op){
    /* op: {db, docs:[{path, campo, lee(), pon(v)}], alCambiar(campos), aviso(texto), listo(), puedeGuardar()} */
    const estado = {};
    op.docs.forEach(d => { estado[d.path] = {conocido:false, base:undefined, cbase:"~", ver:null}; });
    /* Guardados y revisiones van en fila, uno tras otro, para que nunca se crucen. */
    let cadena = Promise.resolve(), fallando = false, porRed = false, reintento = null, ultimaRevision = 0, revisando = null;
    const enFila = fn => (cadena = cadena.then(fn).catch(e => console.warn(e)));

    function base(path, valor, version){
      const st = estado[path]; if(!st) return;
      st.base = clon(valor); st.cbase = canon(st.base); st.ver = version || null; st.conocido = true;
    }
    const cuerpoDe = (r, campo) => r && r.exists && r.data() ? r.data()[campo] : undefined;
    const pendiente = () => op.docs.some(d => { const st = estado[d.path]; return !st.conocido || canon(d.lee()) !== st.cbase; });

    /* 27 dic 2026 · Quien no es administrador sube sólo la parte que su puesto usa (existencias, vales,
       requisiciones) y la base revisa cada cambio. Lo demás del catálogo ni se manda. */
    async function guardaParte(d, parte, cambiados){
      const st = estado[d.path]; if(!st.conocido) return;
      const mio = clon(parte.toma(d.lee())), cmio = canon(mio);
      if(cmio === canon(parte.toma(st.base))) return;
      const ref = op.db.doc(d.path);
      let res, nube;
      for(let intento = 0; ; intento++){
        const r = await ref.get(); if(r.error) throw r.error;
        nube = clon(cuerpoDe(r, d.campo)); if(nube === undefined) return;
        res = await ref.guardaParte(mezcla(parte.toma(st.base), mio, parte.toma(nube)), intento < 3 ? r.version : null);
        if(res && res.conflicto) continue;
        break;
      }
      base(d.path, parte.pon(nube, res.parte), res.version);
      const ahora = clon(parte.toma(d.lee()));
      const final = canon(ahora) === cmio ? res.parte : mezcla(mio, ahora, res.parte);
      if(canon(final) !== canon(ahora)){ parte.pon(d.lee(), final); cambiados.push(d.campo); }
      if(res.fuera && op.aviso) op.aviso("Una parte de ese cambio no se guardó: sólo la puede hacer el administrador.");
    }

    async function guardaUno(d, cambiados){
      const parte = op.parte && op.parte(d.path);
      if(parte === null) return;            // este puesto no guarda nada de este documento
      if(parte) return guardaParte(d, parte, cambiados);
      const st = estado[d.path];
      const mio = clon(d.lee()), cmio = canon(mio);
      if(st.conocido && cmio === st.cbase) return;
      const ref = op.db.doc(d.path);
      let sube, res;
      for(let intento = 0; ; intento++){
        const r = await ref.get();
        if(r.error) throw r.error;
        const nube = clon(cuerpoDe(r, d.campo));
        const mismaVersion = st.conocido && !!r.version && r.version === st.ver;
        sube = (mismaVersion || nube === undefined) ? mio : mezcla(st.base, mio, nube);
        const cuerpo = {[d.campo]: sube};
        if(typeof ref.guarda !== "function"){ await ref.set(cuerpo); res = null; break; }
        /* Se escribe sólo si nadie guardó entre la lectura y este momento; si alguien sí, se vuelve a mezclar. */
        res = await ref.guarda(cuerpo, r.exists && r.version && intento < 3 ? r.version : null);
        if(res && res.conflicto){
          const v = typeof ref.version === "function" ? await ref.version() : null;
          if(v && !v.error && v.version && v.version !== r.version) continue;
          res = await ref.guarda(cuerpo, null);   // la versión no cambió: se guarda sin la condición
        }
        break;
      }
      base(d.path, sube, res && res.version);
      /* Lo que se tecleó mientras se guardaba también se queda. */
      const ahora = d.lee();
      const final = canon(ahora) === cmio ? sube : mezcla(mio, clon(ahora), sube);
      if(canon(final) !== canon(ahora)){ d.pon(aplicaEnSitio(ahora, final)); cambiados.push(d.campo); }
    }

    function guarda(){
      return enFila(async () => {
        if(op.listo && !op.listo()) return;
        if(op.puedeGuardar && !op.puedeGuardar()) return;
        const cambiados = [];
        try{
          for(const d of op.docs) await guardaUno(d, cambiados);
          if(fallando){ fallando = false; porRed = false; op.aviso && op.aviso("Listo: tus cambios ya quedaron guardados en la nube."); }
          clearTimeout(reintento); reintento = null;
        }catch(e){
          console.warn("No se pudo guardar el catálogo o los ajustes", e);
          const sinPermiso = e && (e.code === "42501" || /row-level|permission|permiso/i.test(String(e.message || "")));
          const delPlan = e && ["vencida", "sinplan", "rol", "pro", "limite"].includes(e.code) && e.message;
          if(!fallando){
            fallando = true;
            op.aviso && op.aviso(sinPermiso
              ? "Tu perfil no puede cambiar el catálogo ni los ajustes. Pídeselo al administrador."
              : delPlan ? delPlan + ". Tus cambios del catálogo no se guardaron en la nube."
              : "No se pudo guardar en la nube. Tus cambios siguen en este aparato y se vuelven a mandar solos en cuanto haya conexión.");
          }
          /* Sin conexión se reintenta solo; sin permiso o sin plan, hasta el siguiente cambio. */
          porRed = !sinPermiso && !delPlan;
          clearTimeout(reintento); reintento = porRed ? setTimeout(guarda, 20000) : null;
        }
        if(cambiados.length && op.alCambiar) op.alCambiar(cambiados);
      });
    }

    /* Al volver a la app: si la nube tiene algo más nuevo, se trae. */
    function revisa(forzar){
      if(revisando) return revisando;
      if(!forzar && Date.now() - ultimaRevision < 15000) return Promise.resolve();
      ultimaRevision = Date.now();
      revisando = enFila(async () => {
        if(op.listo && !op.listo()) return;
        const cambiados = [];
        for(const d of op.docs){
          const st = estado[d.path]; if(!st.conocido) continue;
          const ref = op.db.doc(d.path);
          try{
            const v = typeof ref.version === "function" ? await ref.version() : null;
            if(v && !v.error && v.version && v.version === st.ver) continue;
            const r = await ref.get(); if(r.error || !r.exists) continue;
            const nube = clon(cuerpoDe(r, d.campo)); if(nube === undefined) continue;
            const ahora = d.lee(), cahora = canon(ahora);
            const sinCambiosMios = cahora === st.cbase;
            const final = sinCambiosMios ? nube : mezcla(st.base, clon(ahora), nube);
            /* Si aquí había cambios sin subir, la base nueva es la nube y esos cambios se suben en el siguiente guardado. */
            base(d.path, nube, r.version);
            if(canon(final) !== cahora){ d.pon(aplicaEnSitio(ahora, final)); cambiados.push(d.campo); }
          }catch(e){ console.warn("No se pudo revisar la nube", e); }
        }
        if(cambiados.length && op.alCambiar) op.alCambiar(cambiados);
        if(fallando && porRed) guarda();     // volvió la conexión
      }).finally(() => { revisando = null; });
      return revisando;
    }

    return {db: op.db, base, guarda, revisa, pendiente, estado, sinSubir: () => fallando && pendiente()};
  }

  window.NuvoorConfigNube = {canon, mezcla, aplicaEnSitio, crea};
})();
