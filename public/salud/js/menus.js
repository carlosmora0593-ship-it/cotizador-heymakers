/* Nuvoor Health & Fitness · menús, alimentos y platillos (etapa 3).
   La base decide (SQL 99): un menú de un paciente no se guarda, ni sale en PDF, si algo choca
   con sus alergias a alimentos. Esta pantalla avisa antes, con la misma lista de alérgenos
   (alergenos.js), y antes de cada PDF le pide a la base que lo revise otra vez.
   Nada del menú se guarda en el navegador. */
(function () {
  "use strict";
  window.HFMenus = function (X) {
    const { $, esc, API, toast, errorBonito, abreHoja, cierraHoja, pie, val, fechaC, diaDe } = X;
    const AL = window.HFAlergenos, CAT = () => window.HFCatalogo;
    const TIEMPOS = ["Desayuno", "Colación", "Comida", "Colación", "Cena"];
    const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
    const GC = { Cereales: "#e9b872", Leguminosas: "#b98b6e", "Origen animal": "#f28b82", "Lácteos": "#9cc3f0", Verduras: "#7fcf9f", Frutas: "#ff9e7a", Grasas: "#e6d36a", "Azúcares": "#f5a3c7", Bebidas: "#6fd3ff", Preparados: "#f7b267", Botanas: "#ffb4a2", Libres: "#a8b2d8", Platillos: "#79cce0" };
    const M = { pid: null, lista: [], plantillas: [], platillos: [], listo: false, cargando: null, ed: null, busca: { q: "", grupo: "", modo: "menu", tiempo: 0 }, plat: null, error: "" };

    /* ---------- cargar los catálogos (sólo cuando se usan) ---------- */
    const guion = (src) => new Promise((ok, mal) => { if (document.querySelector('script[data-hf="' + src + '"]')) return ok(); const s = document.createElement("script"); s.src = src; s.dataset.hf = src; s.onload = ok; s.onerror = () => mal(new Error("No se pudo cargar la base de alimentos.")); document.head.appendChild(s); });
    async function datos() {
      if (M.listo) return; if (M.cargando) return M.cargando;
      M.cargando = (async () => {
        await guion("js/datos/alimentos-usda.js"); await guion("js/datos/alimentos-base.js"); await guion("js/datos/alimentos-arte.js"); await guion("js/menus-catalogo.js");
        const [pr, pl] = await Promise.all([API.alimentosPropios(), API.platillos()]);
        CAT().ponPropios(pr); M.platillos = pl; M.listo = true;
      })();
      try { await M.cargando; } finally { M.cargando = null; }
    }
    async function abre(pid) {
      M.pid = pid; M.lista = []; M.error = "";
      try { const [l, pl] = await Promise.all([API.menus(pid), API.menus(null)]); if (M.pid !== pid) return; M.lista = l; M.plantillas = pl; } catch (e) { M.error = errorBonito(e); }
    }
    const olvida = () => { M.pid = null; M.lista = []; M.ed = null; pintaEd(); };

    /* ---------- cuentas ---------- */
    const r1 = (v) => Math.round(v * 10) / 10, gTxt = (v) => (v < 10 ? String(r1(v)) : String(Math.round(v)));
    const platDe = (ref) => M.platillos.find((q) => "q:" + q.id === ref) || null;
    function nutAl(a, g) { const f = g / (a.gr || 100); return { kcal: a.kcal * f, p: a.p * f, c: a.c * f, g: a.g * f }; }
    function nutPlat(q, g) { const t = { kcal: 0, p: 0, c: 0, g: 0, gr: 0 };
      q.ingredientes.forEach((i) => { const a = CAT().de(i.ref); t.gr += i.g; if (!a) return; const n = nutAl(a, i.g); t.kcal += n.kcal; t.p += n.p; t.c += n.c; t.g += n.g; });
      const f = t.gr ? g / t.gr : 0; return { kcal: t.kcal * f, p: t.p * f, c: t.c * f, g: t.g * f, porcion: t.gr / Math.max(1, q.porciones || 1) }; }
    function nutItem(it) { if (it.t === "p") { const q = platDe(it.ref); return q ? nutPlat(q, it.g) : { kcal: 0, p: 0, c: 0, g: 0 }; } const a = CAT().de(it.ref); return a ? nutAl(a, it.g) : { kcal: 0, p: 0, c: 0, g: 0 }; }
    const suma = (L) => L.reduce((t, it) => { const n = nutItem(it); t.kcal += n.kcal; t.p += n.p; t.c += n.c; t.g += n.g; return t; }, { kcal: 0, p: 0, c: 0, g: 0 });
    function fraccion(v) { const e = Math.floor(v + 1e-9), r = Math.round((v - e) * 4) / 4, F = { 0.25: "1/4", 0.5: "1/2", 0.75: "3/4" }; if (r === 1) return String(e + 1); return (e ? e + (F[r] ? " " : "") : "") + (F[r] || (e ? "" : "0")); }
    // «1/2 taza» de 40 g y le ponen 80 g → «1 taza»
    function cantDe(a, g) {
      if (!a || !a.porcion || !a.gr) return gTxt(g) + " g";
      const m = String(a.porcion).match(/^(\d+\/\d+|\d+(?:\.\d+)?)\s+(.*)$/), n = g / a.gr; if (!m) return n === 1 ? a.porcion : fraccion(n) + " × " + a.porcion;
      const base = m[1].includes("/") ? m[1].split("/").reduce((x, y) => x / y) : Number(m[1]), v = base * n, u = m[2];
      if (/^(g|ml|kcal)\b/.test(u)) return Math.round(v) + " " + u;
      const pl = v > 1 && !/s$/.test(u.split(" ")[0]) ? u.replace(/^(\S+?)([aeiou])(\b|$)/, "$1$2s$3") : u;
      return fraccion(v) + " " + pl;
    }
    // Alérgenos y nombres de un renglón (los de la base, los marcados y los del nombre), como la base.
    function detalle(it) {
      if (it.t === "p") { const q = platDe(it.ref); if (!q) return { al: AL.porNombre(it.nombre), nombres: [], fuentes: [], sinRevisar: false };
        const al = new Set(AL.porNombre(it.nombre).concat(AL.porNombre(q.nombre), AL.porNombre(q.preparacion || ""))), nombres = [q.nombre, q.preparacion || ""], fuentes = new Set(); let sr = false;
        q.ingredientes.forEach((i) => { const a = CAT().de(i.ref); nombres.push(i.nombre); AL.porNombre(i.nombre).forEach((x) => al.add(x)); if (a) { a.alergenos.forEach((x) => al.add(x)); AL.porNombre(a.nombre).forEach((x) => al.add(x)); fuentes.add(a.fuente); if (!a.revisado) sr = true; } });
        return { al: [...al], nombres, fuentes: [...fuentes], sinRevisar: sr }; }
      const a = CAT().de(it.ref), al = new Set(AL.porNombre(it.nombre));
      if (a) { a.alergenos.forEach((x) => al.add(x)); AL.porNombre(a.nombre).forEach((x) => al.add(x)); }
      return { al: [...al], nombres: a && a.origen === "propio" ? [a.nombre] : [], fuentes: a ? [a.fuente] : [], sinRevisar: !!a && !a.revisado };
    }
    const fuenteCorta = (it) => { if (it.t === "p") { const q = platDe(it.ref); return "Platillo del consultorio" + (q ? " · " + q.ingredientes.length + " ingredientes" : ""); }
      const a = CAT().de(it.ref); return !a ? "" : a.origen === "nuvoor" ? "Base Nuvoor (USDA)" : a.origen === "usda" ? "USDA, nombre traducido" : a.fuente; };
    const chocaItem = (it, alergias) => { const d = detalle(it); return AL.choca({ nombre: it.nombre, alergenos: d.al, nombres: d.nombres }, alergias); };
    const alergiasPac = () => (X.estado().alergias || []).filter((a) => a.tipo === "alimento" && !a.retirada_en);

    /* ---------- dibujos ---------- */
    let icoN = 0;
    // Para lo que no tiene dibujo propio: un plato con el color de su grupo (nunca una letra sola).
    const generico = (grupo) => { const c = GC[grupo] || "#a8b2d8"; return '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><ellipse cx="32" cy="50" rx="22" ry="4" fill="#000" opacity=".08"/><path d="M8 30h48c0 12-10.7 20-24 20S8 42 8 30z" fill="#fff" stroke="#c9d3e6" stroke-width="2"/><path d="M14 30c2-7 9-12 18-12s16 5 18 12z" fill="' + c + '"/><circle cx="24" cy="24" r="3" fill="#fff" opacity=".55"/><circle cx="36" cy="21" r="2.4" fill="#fff" opacity=".45"/><path d="M8 30h48" stroke="#c9d3e6" stroke-width="2"/></svg>'; };
    function ico(ref, nombre, grupo) {
      const a = ref && !ref.startsWith("q:") ? CAT().de(ref) : null, q = ref && ref.startsWith("q:") ? platDe(ref) : null;
      const arte = (id) => { const v = (window.HF_ARTE || {})[id]; if (!v) return ""; icoN++; return v.replace(/id="/g, 'id="m' + icoN + "-").replace(/url\(#/g, "url(#m" + icoN + "-"); };
      if (a && a.arte && (window.HF_ARTE || {})[a.arte]) return '<span class="m-ico" style="--gc:' + (GC[a.grupo] || "#a8b2d8") + '">' + arte(a.arte) + "</span>";
      if (q) { const ids = q.ingredientes.map((i) => (CAT().de(i.ref) || {}).arte).filter((id) => id && (window.HF_ARTE || {})[id]).slice(0, 3);
        if (ids.length) return '<span class="m-ico plato" style="--gc:#79cce0">' + ids.map((id) => "<i>" + arte(id) + "</i>").join("") + "</span>"; }
      const g = grupo || (a && a.grupo) || (q ? "Platillos" : ""); return '<span class="m-ico" style="--gc:' + (GC[g] || "#a8b2d8") + '">' + generico(g) + "</span>";
    }
    const chips = (al) => al.length ? '<span class="m-al">' + al.map((k) => '<i title="' + esc(AL.nombre(k)) + '">' + esc(AL.corto(k)) + "</i>").join("") + "</span>" : "";
    const badge = (a) => a.origen === "nuvoor" ? '<span class="m-fte n">Base Nuvoor</span>' : a.origen === "propio" ? '<span class="m-fte p">Del consultorio</span>' : '<span class="m-fte u">USDA · traducido</span>';

    /* ---------- en el expediente: la tarjeta de menús ---------- */
    function seccion(pac, yo) {
      const conF = !!pac.consentimiento_en;
      let h = '<section class="tarjeta" id="menus"><div class="sig-c"><h2>Menús</h2>' + (yo ? '<button class="btn chico pri" data-a="m-nuevo"' + (conF ? "" : " disabled") + ">+ Menú</button>" : "") + "</div>";
      if (M.error) h += '<div class="aviso alerta">' + esc(M.error) + "</div>";
      if (!M.lista.length) h += '<p class="vacio">' + (yo ? (conF ? "Todavía no tiene menú. Empieza de cero o desde una plantilla." : "Para hacer su menú, registra primero el consentimiento.") : "Todavía no tiene menú.") + "</p>";
      else h += '<div class="filas">' + M.lista.map((m) => '<div class="fp m-fila"><span class="fp-t"><b>' + esc(m.nombre) + "</b><small>" + (m.kcal_meta ? Number(m.kcal_meta).toLocaleString("es-MX") + " kcal · " : "") + (m.dias.length === 1 ? "mismo menú toda la semana" : m.dias.length + " días") + " · versión " + m.version + " · " + esc(fechaC(diaDe(m.actualizado))) + "</small></span>" +
        '<span class="m-acc">' + (yo ? '<button class="btn chico" data-a="m-abre" data-id="' + esc(m.id) + '">Abrir</button>' : "") + '<button class="btn chico" data-a="m-pdf" data-id="' + esc(m.id) + '">PDF</button></span></div>').join("") + "</div>";
      h += '<p class="mini">El menú se revisa contra sus alergias a alimentos al guardarlo y otra vez antes de cada PDF.</p></section>';
      return h;
    }

    /* ---------- editor ---------- */
    const vacio = () => TIEMPOS.map(() => []);
    async function nuevo(desde) {
      await datos(); const pac = X.paciente(M.pid), base = desde ? M.plantillas.find((m) => m.id === desde) || M.lista.find((m) => m.id === desde) : null;
      M.ed = { id: null, pid: M.pid, nombre: "Menú de " + pac.nombre.split(" ")[0] + (base && base.kcal_meta ? " · " + Number(base.kcal_meta).toLocaleString("es-MX") + " kcal" : ""), kcal: base ? base.kcal_meta : 1600, ind: base ? base.indicaciones : "",
        dias: base ? JSON.parse(JSON.stringify(base.dias)) : [vacio()], dia: 0, sucio: true, error: "", quitados: [] };
      if (base) { // Lo que choca con sus alergias no entra en la copia: se avisa qué se quitó.
        const al = alergiasPac(); M.ed.dias.forEach((d) => d.forEach((tm, i) => { d[i] = tm.filter((it) => { const c = chocaItem(it, al); if (c.length && !M.ed.quitados.some((x) => x[0] === it.nombre)) M.ed.quitados.push([it.nombre, c.map((a) => a.nombre).join(", ")]); return !c.length; }); })); }
      pintaEd();
    }
    async function edita(id) { await datos(); const m = M.lista.find((x) => x.id === id); if (!m) return;
      M.ed = { id: m.id, pid: m.paciente_id, version: m.version, nombre: m.nombre, kcal: m.kcal_meta, ind: m.indicaciones || "", dias: JSON.parse(JSON.stringify(m.dias)), dia: 0, sucio: false, error: "", quitados: [] }; pintaEd(); }
    function contenedor() { let el = $("#menued"); if (!el) { el = document.createElement("div"); el.id = "menued"; el.className = "flujo menued"; el.hidden = true; document.body.appendChild(el); } return el; }
    function leeCampos() { const el = $("#menued"); if (!el || !M.ed) return; const f = (n) => el.querySelector('[name="' + n + '"]');
      if (f("m-nombre")) M.ed.nombre = f("m-nombre").value; if (f("m-kcal")) M.ed.kcal = Number(f("m-kcal").value) || null; if (f("m-ind")) M.ed.ind = f("m-ind").value; }
    function pintaEd() {
      const el = contenedor(), E = M.ed; if (!E) { el.hidden = true; el.innerHTML = ""; document.body.classList.remove("con-flujo"); return; }
      el.hidden = false; document.body.classList.add("con-flujo");
      const pac = E.pid ? X.paciente(E.pid) : null, al = E.pid ? alergiasPac() : [], dia = E.dias[E.dia] || E.dias[0], T = suma(dia.flat()), meta = E.kcal || 0;
      const fuera = al.filter((a) => !AL.conocido(a.clave));
      let h = '<div class="flujo-cab"><button class="btn chico" data-a="m-cierra" aria-label="Cerrar">✕</button><div class="crece"><b>' + esc(E.id ? "Editar menú" : "Menú nuevo") + "</b><small>" + esc(pac ? pac.nombre : "Plantilla del consultorio") + (E.id ? " · versión " + E.version : "") + "</small></div>" +
        '<button class="btn pri" data-a="m-guarda">Guardar</button></div><div class="flujo-cuerpo m-ed">';
      if (E.error) h += '<div class="aviso alerta" role="alert">' + esc(E.error) + "</div>";
      if (E.quitados.length) h += '<div class="aviso">Se quitó de la plantilla lo que choca con sus alergias: ' + E.quitados.map((x) => "<b>" + esc(x[0]) + "</b> (" + esc(x[1]) + ")").join(", ") + ". Agrega algo en su lugar.</div>";
      if (pac) h += '<section class="tarjeta m-alergias"><div class="fila"><span class="al-ico" aria-hidden="true">!</span><div class="crece"><b>' + (al.length ? "Alergias a alimentos: " + esc(al.map((a) => a.nombre).join(", ")) : "Sin alergias a alimentos registradas") + "</b>" +
        '<small class="mini" style="display:block">' + (al.length ? "No se puede agregar nada que choque. Lo revisa la base al guardar y antes del PDF." : "Si tiene alguna, regístrala en su expediente antes de hacer el menú.") + "</small></div></div>" +
        (fuera.length ? '<p class="mini m-fuera">' + esc(fuera.map((a) => a.nombre).join(", ")) + " no " + (fuera.length > 1 ? "son" : "es") + " de los 8 grupos que se reconocen: sólo se detecta si el nombre del alimento o de un ingrediente lo dice. Revisa etiquetas y recetas.</p>" : "") +
        '<details class="cubre"><summary>Qué revisa el menú</summary><p class="mini">Reconoce 8 grupos: ' + AL.CLAVES.map((k) => esc(AL.nombre(k))).join(", ") + ". Un alimento lleva uno de estos si la base de alimentos lo marca, si lo marcó quien dio de alta el alimento, o si su nombre lo dice (por ejemplo «pan», «queso», «camarón»). Los alimentos de USDA tienen el nombre traducido y los alérgenos marcados solos: revísalos. No reemplaza revisar las etiquetas.</p></details></section>";
      h += '<section class="tarjeta"><div class="m-campos"><label>Nombre<input name="m-nombre" maxlength="80" value="' + esc(E.nombre) + '"></label><label>Meta del día (kcal)<input name="m-kcal" type="number" min="800" max="6000" step="50" value="' + esc(E.kcal || "") + '"></label></div>' +
        '<label>Indicaciones (van en el PDF)<textarea name="m-ind" maxlength="1500" rows="2" placeholder="Por ejemplo: toma 2 litros de agua al día">' + esc(E.ind) + "</textarea></label>" +
        '<div class="fila m-dias"><label class="chk"><input type="checkbox" data-a="m-igual"' + (E.dias.length === 1 ? " checked" : "") + ">Mismo menú toda la semana</label>" +
        (E.dias.length > 1 ? '<div class="chips">' + DIAS.map((d, i) => '<button class="chip" data-a="m-dia" data-v="' + i + '" aria-pressed="' + (i === E.dia) + '">' + d.slice(0, 3) + "</button>").join("") + "</div>" : "") + "</div></section>";
      const pct = meta ? Math.min(100, (T.kcal / meta) * 100) : 0, dif = meta ? Math.round(T.kcal - meta) : 0;
      h += '<section class="tarjeta m-tot"><div class="m-kcal"><b>' + Math.round(T.kcal).toLocaleString("es-MX") + "</b><span>kcal" + (meta ? " de " + meta.toLocaleString("es-MX") : "") + (E.dias.length > 1 ? " · " + DIAS[E.dia] : " al día") + "</span></div>" +
        (meta ? '<div class="m-barra' + (Math.abs(dif) > meta * 0.1 ? " lejos" : "") + '"><i style="width:' + pct.toFixed(1) + '%"></i></div><small class="mini">' + (Math.abs(dif) <= meta * 0.05 ? "En la meta." : dif > 0 ? "Pasa la meta por " + dif + " kcal." : "Faltan " + -dif + " kcal para la meta.") + "</small>" : "") +
        '<div class="m-mac"><span><b>' + gTxt(T.p) + " g</b> proteína</span><span><b>" + gTxt(T.c) + " g</b> carbohidratos</span><span><b>" + gTxt(T.g) + " g</b> grasa</span></div></section>";
      dia.forEach((tm, ti) => {
        const st = suma(tm);
        h += '<section class="tarjeta m-tiempo"><div class="sig-c"><h2>' + TIEMPOS[ti] + '</h2><small class="mini">' + (tm.length ? Math.round(st.kcal) + " kcal" : "") + "</small></div>";
        h += tm.length ? '<div class="m-items">' + tm.map((it, ii) => { const d = detalle(it), c = AL.choca({ nombre: it.nombre, alergenos: d.al, nombres: d.nombres }, al);
          return '<div class="m-item' + (c.length ? " choca" : "") + '">' + ico(it.ref, it.nombre) + '<div class="crece"><b>' + esc(it.nombre) + "</b>" + chips(d.al) +
            '<small class="mini">' + esc(it.cant || "") + (it.cant ? " · " : "") + Math.round(nutItem(it).kcal) + " kcal · " + esc(fuenteCorta(it)) + "</small>" +
            (c.length ? '<small class="m-choca">Choca con su alergia a ' + esc(c.map((a) => a.nombre).join(", ")) + ". Quítalo para poder guardar.</small>" : d.sinRevisar && al.length ? '<small class="m-rev">Alérgenos marcados solos (USDA): revísalo.</small>' : "") + "</div>" +
            '<label class="m-g"><input type="number" min="1" max="3000" step="1" inputmode="decimal" value="' + Math.round(it.g) + '" data-a="m-gramos" data-t="' + ti + '" data-i="' + ii + '" aria-label="Gramos de ' + esc(it.nombre) + '"><span>g</span></label>' +
            '<button class="btn chico m-x" data-a="m-quita" data-t="' + ti + '" data-i="' + ii + '" aria-label="Quitar ' + esc(it.nombre) + '">✕</button></div>'; }).join("") + "</div>" : '<p class="vacio">Nada todavía.</p>';
        h += '<button class="btn chico m-agrega" data-a="m-agrega" data-t="' + ti + '">+ Agregar a ' + TIEMPOS[ti].toLowerCase() + "</button></section>";
      });
      h += '<div class="m-pie">' + (E.id && !E.sucio ? '<button class="btn" data-a="m-pdf" data-id="' + esc(E.id) + '">Descargar PDF</button>' : "") + (E.id ? '<button class="btn" data-a="m-archiva">Archivar</button>' : "") + '<button class="btn" data-a="m-plantilla">Guardar como plantilla</button><button class="btn pri" data-a="m-guarda">Guardar</button></div></div>';
      el.innerHTML = h;
    }
    async function guarda(comoPlantilla) {
      leeCampos(); const E = M.ed; E.error = "";
      if (!E.nombre || E.nombre.trim().length < 2) { E.error = "Ponle nombre al menú."; return pintaEd(); }
      if (!E.dias.some((d) => d.some((t) => t.length))) { E.error = "El menú está vacío."; return pintaEd(); }
      const dias = E.dias.map((d) => d.map((t) => t.map((it) => ({ t: it.t, ref: it.ref, nombre: it.nombre, g: Math.round(it.g * 10) / 10, cant: String(it.cant || "").slice(0, 40) }))));
      try {
        if (comoPlantilla) { await API.guardaMenu({ paciente_id: null, nombre: E.nombre.replace(/ · [^·]*$/, "").trim() + " (plantilla)", kcal_meta: E.kcal, indicaciones: E.ind, dias }); M.plantillas = await API.menus(null); toast("Plantilla guardada. No lleva datos del paciente."); return; }
        const r = await API.guardaMenu({ id: E.id, paciente_id: E.pid, nombre: E.nombre.trim(), kcal_meta: E.kcal, indicaciones: E.ind, dias });
        E.id = r.id; E.version = r.version; E.sucio = false; E.quitados = [];
        M.lista = await API.menus(M.pid); pintaEd(); X.pinta(); toast("Menú guardado (versión " + r.version + ").");
      } catch (e) { E.error = errorBonito(e); pintaEd(); }
    }

    /* ---------- agregar: buscar alimentos y platillos ---------- */
    function hojaAgrega(ti, modo) {
      M.busca = { q: "", grupo: "", modo: modo || "menu", tiempo: ti, tab: "alimentos" };
      abreHoja('<h2>' + (modo === "platillo" ? "Ingrediente para el platillo" : "Agregar a " + esc(TIEMPOS[ti].toLowerCase())) + '</h2><input name="m-q" type="search" placeholder="Busca: avena, pollo, pan…" autocomplete="off" data-a="m-q">' +
        '<div class="chips m-tabs">' + (modo === "platillo" ? "" : '<button type="button" class="chip" data-a="m-tab" data-v="alimentos" aria-pressed="true">Alimentos</button><button type="button" class="chip" data-a="m-tab" data-v="platillos" aria-pressed="false">Platillos del consultorio</button>') + "</div>" +
        '<div class="chips m-grupos">' + ['<button type="button" class="chip" data-a="m-grupo" data-v="" aria-pressed="true">Todos</button>'].concat(CAT().GRUPOS.map((g) => '<button type="button" class="chip" data-a="m-grupo" data-v="' + esc(g) + '" aria-pressed="false">' + esc(g) + "</button>")).join("") + "</div>" +
        '<div id="m-res" class="m-res"></div><div class="hoja-pie"><button type="button" class="btn" data-a="m-alta">Dar de alta un alimento</button>' + (modo === "platillo" ? "" : '<button type="button" class="btn" data-a="m-plat-nuevo">Nuevo platillo</button>') + '<button type="button" class="btn" data-a="' + (modo === "platillo" ? "m-plat-vuelve" : "cierra") + '">Listo</button></div>');
      pintaRes();
    }
    function pintaRes() {
      const el = $("#m-res"); if (!el) return; const B = M.busca, al = M.ed && M.ed.pid ? alergiasPac() : [];
      if (B.tab === "platillos") {
        const L = M.platillos.filter((q) => !B.q || q.nombre.toLowerCase().includes(B.q.toLowerCase()));
        el.innerHTML = L.length ? L.map((q) => { const it = { t: "p", ref: "q:" + q.id, nombre: q.nombre, g: nutPlat(q, 1).porcion }, c = chocaItem(it, al), d = detalle(it), n = nutPlat(q, it.g);
          return '<button type="button" class="m-r' + (c.length ? " choca" : "") + '" data-a="m-pon" data-ref="q:' + esc(q.id) + '"' + (c.length ? " disabled" : "") + ">" + ico(it.ref, q.nombre, "Platillos") + '<span class="crece"><b>' + esc(q.nombre) + "</b>" + chips(d.al) + "<small>1 porción · " + Math.round(it.g) + " g · " + Math.round(n.kcal) + " kcal · " + q.ingredientes.length + " ingredientes</small>" + (c.length ? '<small class="m-choca">Choca con su alergia a ' + esc(c.map((a) => a.nombre).join(", ")) + "</small>" : "") + "</span></button>"; }).join("")
          : '<p class="vacio">' + (M.platillos.length ? "Ningún platillo con ese nombre." : "Todavía no hay platillos. Arma el primero con «Nuevo platillo».") + "</p>";
        return;
      }
      const L = CAT().busca(B.q, B.grupo, 30);
      el.innerHTML = (L.length ? L.map((a) => { const it = { t: "a", ref: a.ref, nombre: a.nombre, g: a.gr }, c = chocaItem(it, al), d = detalle(it);
        return '<button type="button" class="m-r' + (c.length ? " choca" : "") + '" data-a="m-pon" data-ref="' + esc(a.ref) + '"' + (c.length ? " disabled" : "") + ">" + ico(a.ref, a.nombre) + '<span class="crece"><b>' + esc(a.nombre) + "</b>" + chips(d.al) + badge(a) +
          "<small>" + esc(a.porcion) + " · " + gTxt(a.gr) + " g · " + Math.round(a.kcal) + " kcal · " + esc(a.fuente) + "</small>" + (c.length ? '<small class="m-choca">Choca con su alergia a ' + esc(c.map((x) => x.nombre).join(", ")) + "</small>" : !a.revisado && al.length ? '<small class="m-rev">Alérgenos marcados solos: revisa la etiqueta.</small>' : "") + "</span></button>"; }).join("")
        : '<p class="vacio">No está en la base. Dalo de alta con su fuente.</p>') + (L.length === 30 ? '<p class="mini">Escribe más para ver otros.</p>' : "");
    }
    function pon(ref) {
      const a = ref.startsWith("q:") ? null : CAT().de(ref), q = ref.startsWith("q:") ? platDe(ref) : null;
      if (M.busca.modo === "platillo") { if (!a) return; M.plat.ing.push({ ref: a.ref, nombre: a.nombre, g: a.gr }); cierraHoja(); return hojaPlatillo(); }
      const it = a ? { t: "a", ref, nombre: a.nombre, g: a.gr, cant: a.porcion } : { t: "p", ref, nombre: q.nombre, g: Math.round(nutPlat(q, 1).porcion), cant: "1 porción" };
      const c = M.ed.pid ? chocaItem(it, alergiasPac()) : []; if (c.length) return toast("No se puede: choca con su alergia a " + c.map((x) => x.nombre).join(", ") + ".");
      M.ed.dias[M.ed.dia][M.busca.tiempo].push(it); M.ed.sucio = true; cierraHoja(); pintaEd(); toast(it.nombre + " agregado.");
    }

    /* ---------- alta de un alimento propio, con su fuente ---------- */
    function hojaAlta() {
      const vuelve = M.busca.modo;
      abreHoja('<h2>Dar de alta un alimento</h2><p class="sub">Queda para todo el consultorio, con la fuente de sus datos.</p><label>Nombre<input name="nombre" maxlength="80" required placeholder="Por ejemplo: Tortilla de nopal"></label>' +
        '<div class="m-campos"><label>Grupo<select name="grupo">' + CAT().GRUPOS.map((g) => "<option>" + esc(g) + "</option>").join("") + '</select></label><label>Porción<input name="porcion" maxlength="40" placeholder="1 pieza"></label><label>Gramos de la porción<input name="gramos" type="number" min="1" max="2000" step="0.1" required></label></div>' +
        '<div class="m-campos"><label>kcal<input name="kcal" type="number" min="0" step="0.1"></label><label>Proteína (g)<input name="prot" type="number" min="0" step="0.1"></label><label>Carbohidratos (g)<input name="carb" type="number" min="0" step="0.1"></label><label>Grasa (g)<input name="grasa" type="number" min="0" step="0.1"></label></div>' +
        '<fieldset class="m-alg"><legend>Lleva</legend>' + AL.CLAVES.map((k) => '<label class="chk"><input type="checkbox" name="al-' + k + '">' + esc(AL.nombre(k)) + "</label>").join("") + "</fieldset>" +
        '<p class="mini">Si el nombre lo dice («pan», «queso»…), se marca aunque no lo marques. Un alérgeno marcado ya no se quita.</p>' +
        '<label>Dibujo<select name="dibujo"><option value="">Plato del color de su grupo</option>' + (window.HF_ALIMENTOS || []).filter((a) => (window.HF_ARTE || {})[a.id]).map((a) => '<option value="' + esc(a.id) + '">' + esc(a.nombre) + "</option>").join("") + "</select></label>" +
        '<div class="m-campos"><label>Fuente de los datos<select name="fuente"><option value="etiqueta">Etiqueta del producto</option><option value="tabla">Tabla de composición</option><option value="propio">Receta o medición propia</option></select></label><label>Detalle de la fuente<input name="detalle" maxlength="120" placeholder="Marca, edición de la tabla…"></label></div>' + pie("Dar de alta"),
        async () => {
          const n = (k) => Number(val(k)) || 0, f = $("#hform");
          if (val("nombre").length < 2 || !(n("gramos") > 0)) return toast("Escribe el nombre y los gramos de la porción.");
          const x = await API.altaAlimento({ nombre: val("nombre"), grupo: val("grupo"), porcion: val("porcion") || n("gramos") + " g", gramos: n("gramos"), kcal: n("kcal"), prot: n("prot"), carb: n("carb"), grasa: n("grasa"),
            alergenos: AL.CLAVES.filter((k) => f.elements["al-" + k].checked), fuente: val("fuente"), fuente_detalle: val("detalle"), dibujo: val("dibujo") });
          CAT().ponPropios(await API.alimentosPropios()); cierraHoja(); toast(x.nombre + " dado de alta.");
          if (vuelve === "platillo") hojaAgrega(0, "platillo"); else if (M.ed) { hojaAgrega(M.busca.tiempo); const q = $('#hform [name="m-q"]'); if (q) { q.value = x.nombre; M.busca.q = x.nombre; pintaRes(); } }
        });
    }

    /* ---------- platillos ---------- */
    // Lo que nombra la preparación y no está en los ingredientes: no se revisaría ni entraría al súper.
    const COMUNES = ["pepino", "cebolla", "ajo", "chile", "cilantro", "limon", "queso", "crema", "mantequilla", "tomate", "jitomate", "lechuga", "aguacate", "pimiento", "champinon", "elote", "epazote", "perejil", "ajonjoli", "cacahuate", "nuez", "almendra", "pan", "tortilla", "huevo", "leche", "yogur", "frijol", "arroz", "pollo", "atun", "camaron", "zanahoria", "espinaca", "nopal", "calabacita", "papa", "platano", "manzana", "fresa", "mango", "miel", "avena", "chia", "tofu", "soya", "harina", "salsa de soya", "mayonesa"];
    function faltanEnPrep(P) {
      const prep = AL.texto(P.prep || ""); if (!prep) return [];
      const ing = P.ing.map((i) => AL.texto(i.nombre + " " + ((CAT().de(i.ref) || {}).nombre || ""))).join("_");
      const sing = (w) => w.replace(/(es|s)$/, "");
      const pal = [...new Set(COMUNES.concat((window.HF_ALIMENTOS || []).map((a) => AL.texto(a.nombre).split("_")[0]).filter((w) => w.length >= 4), CAT().propios().map((a) => AL.texto(a.nombre).split("_")[0]).filter((w) => w.length >= 4)))].map(AL.texto);
      const falta = pal.filter((w) => new RegExp("(^|_)" + w + "(s|es)?(_|$)").test(prep) && !new RegExp("(^|_)" + sing(w)).test(ing));
      const alIng = new Set(P.ing.flatMap((i) => detalle({ t: "a", ref: i.ref, nombre: i.nombre }).al));
      AL.porNombre(P.prep).filter((k) => !alIng.has(k)).forEach((k) => { if (!falta.some((w) => AL.porNombre(w).includes(k))) falta.push(AL.corto(k)); });
      return [...new Set(falta)];
    }
    function hojaPlatillo() {
      const P = M.plat, n = P.ing.reduce((t, i) => { const a = CAT().de(i.ref); if (a) { const z = nutAl(a, i.g); t.kcal += z.kcal; } t.g += i.g; return t; }, { kcal: 0, g: 0 });
      abreHoja('<h2>' + (P.id ? "Editar platillo" : "Nuevo platillo") + '</h2><label>Nombre<input name="p-nombre" maxlength="80" value="' + esc(P.nombre) + '" placeholder="Por ejemplo: Enfrijoladas de pollo"></label><label>Rinde (porciones)<input name="p-porc" type="number" min="1" max="20" value="' + P.porciones + '"></label>' +
        '<div class="m-ing">' + (P.ing.length ? P.ing.map((i, k) => '<div class="m-item">' + ico(i.ref, i.nombre) + '<div class="crece"><b>' + esc(i.nombre) + "</b>" + chips(detalle({ t: "a", ref: i.ref, nombre: i.nombre }).al) + '</div><label class="m-g"><input type="number" min="1" max="3000" value="' + Math.round(i.g) + '" data-a="p-gramos" data-i="' + k + '"><span>g</span></label><button type="button" class="btn chico m-x" data-a="p-quita" data-i="' + k + '">✕</button></div>').join("") : '<p class="vacio">Agrega sus ingredientes en gramos.</p>') + "</div>" +
        '<button type="button" class="btn chico" data-a="p-agrega">+ Ingrediente</button><p class="mini">' + Math.round(n.g) + " g en total · " + Math.round(n.kcal / Math.max(1, P.porciones)) + ' kcal por porción. Sus alergias salen de cada ingrediente y de lo que diga la preparación.</p>' +
        '<label>Preparación (va en el PDF)<textarea name="p-prep" maxlength="2000" rows="3" data-a="p-prep">' + esc(P.prep) + '</textarea></label><div id="p-falta" role="status">' + avisoPrep(P) + "</div>" + pie("Guardar platillo"),
        async () => { leePlat(); if (P.nombre.trim().length < 2 || !P.ing.length) return toast("Ponle nombre y al menos un ingrediente.");
          const fp = faltanEnPrep(P); if (fp.length && !confirm("La preparación nombra " + fp.join(", ") + ", que no está en los ingredientes. Así no se revisa en el súper. ¿Guardar de todos modos?")) return;
          const q = await API.guardaPlatillo({ id: P.id, nombre: P.nombre.trim(), porciones: P.porciones, preparacion: P.prep, ingredientes: P.ing.map((i) => ({ ref: i.ref, nombre: i.nombre, g: Math.round(i.g * 10) / 10 })) });
          M.platillos = await API.platillos(); M.plat = null; cierraHoja(); toast(q.nombre + " guardado.");
          if (M.ed) { hojaAgrega(M.vuelveT != null ? M.vuelveT : M.busca.tiempo); M.busca.tab = "platillos"; pintaRes(); document.querySelectorAll('[data-a="m-tab"]').forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === "platillos"))); } });
    }
    const avisoPrep = (P) => { const f = faltanEnPrep(P); return f.length ? '<div class="aviso alerta">La preparación nombra <b>' + esc(f.join(", ")) + "</b>, que no " + (f.length > 1 ? "están" : "está") + " en los ingredientes. " + (f.length > 1 ? "Agrégalos para que entren" : "Agrégalo para que entre") + " a la lista del súper. Contra las alergias sí se revisa lo que dice la preparación.</div>" : ""; };
    function leePlat() { const f = $("#hform"); if (!f || !M.plat) return; if (f.elements["p-nombre"]) M.plat.nombre = f.elements["p-nombre"].value; if (f.elements["p-porc"]) M.plat.porciones = Math.max(1, Math.min(20, Number(f.elements["p-porc"].value) || 1)); if (f.elements["p-prep"]) M.plat.prep = f.elements["p-prep"].value; }

    /* ---------- PDF ---------- */
    async function pdf(id) {
      await datos(); let r;
      try { r = await API.revisaMenu(id); } catch (e) { return toast(errorBonito(e)); }
      if (!r.ok) {
        return abreHoja('<h2>El PDF no sale todavía</h2><p class="sub">Desde que se guardó, el paciente tiene alergias que chocan con el menú:</p><ul class="m-lista">' + r.choques.map((c) => "<li><b>" + esc(c.item) + "</b> choca con su alergia a " + esc(c.alergia) + "</li>").join("") + '</ul><p class="mini">Abre el menú, cambia esos alimentos y guárdalo. Después sale el PDF.</p>' +
          '<div class="hoja-pie"><button type="button" class="btn" data-a="cierra">Cerrar</button><button type="button" class="btn pri" data-a="m-abre" data-id="' + esc(id) + '">Abrir el menú</button></div>');
      }
      await guion("lib/jspdf.umd.min.js"); await guion("js/datos/alimentos-png.js"); await logo(); await genericos();
      (r.platillos || []).forEach((q) => { if (!platDe("q:" + q.id)) M.platillos.push(q); });
      const pac = r.menu.paciente_id ? X.paciente(r.menu.paciente_id) : null, doc = hazPdf(r.menu, pac, r);
      const nom = ("Menu " + (pac ? pac.nombre : r.menu.nombre)).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/-+$/, "") + ".pdf";
      M.ultimoPdf = { nombre: nom, paginas: doc.getNumberOfPages(), datos: doc.output("datauristring") };
      doc.save(nom); toast("PDF listo: " + nom + ". Se revisó contra sus alergias en este momento.");
    }
    let LOGO = null; const GEN = {};
    // Los platos genéricos en PNG, para el PDF (se dibujan una vez en el navegador).
    async function genericos() { const gs = Object.keys(GC).filter((g) => !GEN[g]);
      await Promise.all(gs.map((g) => new Promise((ok) => { const im = new Image(); im.onload = () => { try { const c = document.createElement("canvas"); c.width = c.height = 96; c.getContext("2d").drawImage(im, 0, 0, 96, 96); GEN[g] = c.toDataURL("image/png"); } catch (e) { /* sin dibujo */ } ok(); }; im.onerror = () => ok(); im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(generico(g)); }))); }
    function logo() { if (LOGO) return Promise.resolve(); return new Promise((ok) => { const im = new Image(); im.onload = () => { try { const c = document.createElement("canvas"); c.width = c.height = 128; c.getContext("2d").drawImage(im, 0, 0, 128, 128); LOGO = c.toDataURL("image/png"); } catch (e) { LOGO = null; } ok(); }; im.onerror = () => ok(); im.src = "../marca/n-192.png"; }); }
    // Lo que se compra para la semana, en gramos (los platillos se abren en sus ingredientes).
    function compra(m) {
      const k = m.dias.length === 1 ? 7 : 1, tot = new Map();
      const sumaRef = (ref, nombre, g) => { const a = CAT().de(ref); const c = a && a.compraDe && a.compraDe.junta ? CAT().de("c:" + a.compraDe.junta) || a : a; const key = c ? c.ref : ref;
        const f = tot.get(key) || { a: c, nombre: c ? c.compra || c.nombre : nombre, g: 0, pz: 0, ml: 0, latas: 0 }; const cd = (a && a.compraDe) || { u: "kg" };
        if (cd.u === "pz") f.pz += g / cd.pieza; else if (cd.u === "lata") f.latas += g / cd.pieza; else if (cd.u === "l") f.ml += g * (cd.ml || 1);
        else { let x = cd.factor ? g * cd.factor : g; if (cd.merma) x = x / (1 - cd.merma / 100); f.g += x; if (cd.pieza) f.pz += g / cd.pieza; f.nota = cd.factor ? (c && (c.grupo === "Leguminosas" || c.ref === "c:arroz") ? "seco, sin cocer" : "en crudo") : cd.merma ? "incluye lo que se tira" : f.nota || ""; }
        tot.set(key, f); };
      m.dias.forEach((d) => d.forEach((tm) => tm.forEach((it) => {
        if (it.t === "p") { const q = platDe(it.ref); if (!q) return; const tg = q.ingredientes.reduce((s, i) => s + i.g, 0) || 1; q.ingredientes.forEach((i) => sumaRef(i.ref, i.nombre, i.g * (it.g / tg) * k)); }
        else sumaRef(it.ref, it.nombre, it.g * k); })));
      const red = (g) => (g < 1000 ? Math.max(50, Math.ceil(g / 50) * 50) + " g" : (Math.ceil(g / 250) * 0.25).toLocaleString("es-MX") + " kg");
      const out = {};
      tot.forEach((f) => { const a = f.a, cd = (a && a.compraDe) || { u: "kg" }; if (a && a.grupo === "Libres") return; let txt;
        if (cd.u === "pz") txt = Math.ceil(f.pz - 1e-6) + " " + (cd.nom || "piezas"); else if (cd.u === "lata") { const n = Math.ceil(f.latas - 1e-6); txt = n + (n === 1 ? " lata" : " latas"); }
        else if (cd.u === "l") txt = f.ml < 1000 ? Math.max(250, Math.ceil(f.ml / 250) * 250) + " ml" : (Math.ceil(f.ml / 500) * 0.5).toLocaleString("es-MX") + " L";
        else { txt = red(f.g); if (cd.pieza) txt += " · " + Math.ceil(f.pz - 1e-6) + " piezas"; }
        (out[(a && a.grupo) || "Otros"] = out[(a && a.grupo) || "Otros"] || []).push({ a, nom: f.nombre, txt, nota: f.nota || "" }); });
      return out;
    }
    function hazPdf(m, pac, rev) {
      const J = window.jspdf.jsPDF, doc = new J({ unit: "pt", format: "letter", compress: true }), W = 612, Hh = 792, M0 = 44, FIN = Hh - 60, PNG = window.HF_ARTE_PNG || {};
      const t = (x) => String(x == null ? "" : x).replace(/−/g, "-").replace(/[“”]/g, '"').replace(/·/g, "·");
      const negocio = (X.S.cuenta && X.S.cuenta.nombre) || "Consultorio";
      let y = 0; const nueva = () => { doc.addPage(); y = M0 + 8; };
      const pngDe = (a) => (a && a.arte && PNG[a.arte] ? ["al-" + a.arte, PNG[a.arte]] : a && GEN[a.grupo] ? ["gen-" + a.grupo, GEN[a.grupo]] : null);
      const icono = (ref, x, yy, s) => { doc.setFillColor(241, 244, 252); doc.roundedRect(x, yy, s, s, 5, 5, "F");
        if (ref && ref.startsWith("q:")) { const q = platDe(ref); // un platillo: sus ingredientes principales, juntos
          const L = q ? q.ingredientes.slice().sort((u, v) => v.g - u.g).map((i) => pngDe(CAT().de(i.ref))).filter(Boolean).filter((v, k, A) => A.findIndex((w) => w[0] === v[0]) === k).slice(0, 4) : [];
          if (L.length === 1) { doc.addImage(L[0][1], "PNG", x + 1.5, yy + 1.5, s - 3, s - 3, L[0][0], "FAST"); return; }
          if (L.length) { const c = (s - 4) / 2; L.forEach((v, k) => doc.addImage(v[1], "PNG", x + 2 + (k % 2) * c + (L.length === 3 && k === 2 ? c / 2 : 0), yy + 2 + Math.floor(k / 2) * c, c, c, v[0], "FAST")); return; }
          if (GEN.Platillos) doc.addImage(GEN.Platillos, "PNG", x + 1.5, yy + 1.5, s - 3, s - 3, "gen-Platillos", "FAST"); return; }
        const v = pngDe(ref ? CAT().de(ref) : null); if (v) doc.addImage(v[1], "PNG", x + 1.5, yy + 1.5, s - 3, s - 3, v[0], "FAST"); };
      // portada
      doc.setFillColor(23, 32, 66); doc.rect(0, 0, W, 118, "F"); doc.setFillColor(68, 88, 164); doc.rect(0, 118, W, 4, "F");
      if (LOGO) { doc.setFillColor(242, 246, 251); doc.roundedRect(W - M0 - 52, 30, 52, 52, 12, 12, "F"); doc.addImage(LOGO, "PNG", W - M0 - 46, 36, 40, 40, "logo-n", "FAST"); }
      doc.setTextColor(158, 180, 240); doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.text(t(negocio.toUpperCase()), M0, 40);
      doc.setTextColor(255, 255, 255); doc.setFontSize(26); doc.text("Plan de alimentación", M0, 74);
      doc.setFont("helvetica", "normal"); doc.setFontSize(12);
      doc.text(t((pac ? pac.nombre + "  ·  " : "") + "versión " + m.version + "  ·  " + new Date(rev.revisado || Date.now()).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Mexico_City" })), M0, 98);
      y = 146;
      // alergias: siempre a la vista
      const al = rev.alergias || [], fuera = al.filter((a) => !AL.conocido(a.clave));
      const lineasAl = doc.splitTextToSize(t(al.length ? "Alergias a alimentos: " + al.map((a) => a.nombre).join(", ") + ". Este menú se revisó contra ellas al sacar este PDF y no lleva nada que choque." : "Sin alergias a alimentos registradas al sacar este PDF."), W - 2 * M0 - 28);
      const lineasF = fuera.length ? doc.splitTextToSize(t(fuera.map((a) => a.nombre).join(", ") + " se revisó sólo por el nombre de los alimentos: revisa las etiquetas."), W - 2 * M0 - 28) : [];
      const altoAl = 22 + (lineasAl.length + lineasF.length) * 12;
      doc.setFillColor(al.length ? 255 : 241, al.length ? 244 : 244, al.length ? 230 : 252); doc.roundedRect(M0 - 6, y, W - 2 * M0 + 12, altoAl, 8, 8, "F");
      doc.setTextColor(al.length ? 150 : 61, al.length ? 80 : 70, al.length ? 10 : 110); doc.setFont("helvetica", "bold"); doc.setFontSize(10); let yy = y + 16; lineasAl.forEach((l) => { doc.text(l, M0 + 8, yy); yy += 12; });
      doc.setFont("helvetica", "normal"); lineasF.forEach((l) => { doc.text(l, M0 + 8, yy); yy += 12; }); y += altoAl + 14;
      doc.setTextColor(70, 76, 100); doc.setFontSize(10);
      const totDia = m.dias.map((d) => suma(d.flat()).kcal), prom = Math.round(totDia.reduce((a, b) => a + b, 0) / totDia.length);
      // La meta y lo que suma el menú, dichos por separado.
      doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(23, 32, 66);
      doc.text(t((m.kcal_meta ? "Meta: " + Number(m.kcal_meta).toLocaleString("es-MX") + " kcal al día.  " : "") + (m.dias.length === 1 ? "Este menú suma " : "Este menú suma en promedio ") + prom.toLocaleString("es-MX") + " kcal al día."), M0, y); y += 18; doc.setFont("helvetica", "normal"); doc.setFontSize(10);
      const tips = ["Las cantidades van en medidas de tu cocina y en gramos, por si usas báscula.", "La lista del súper dice cuánto comprar para la semana."];
      if (m.indicaciones) tips.unshift(m.indicaciones);
      tips.forEach((l) => doc.splitTextToSize(t("•  " + l), W - 2 * M0).forEach((z) => { doc.text(z, M0, y); y += 14; })); y += 6;
      const colW = (W - 2 * M0 - 18) / 2;
      const altoT = (tm) => 18 + tm.length * 29 + 6;
      const pintaT = (tm, nom, x, yy0) => { let yy = yy0; doc.setTextColor(68, 88, 164); doc.setFontSize(9.5); doc.setFont("helvetica", "bold"); doc.text(t(nom.toUpperCase()), x, yy + 10); yy += 18;
        for (const it of tm) { icono(it.ref, x, yy - 1, 23); doc.setTextColor(20, 24, 40); doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.text(doc.splitTextToSize(t(it.nombre), colW - 34)[0], x + 31, yy + 8.5);
          doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(61, 70, 110); doc.text(t((it.cant && !/\bg$/.test(it.cant) ? it.cant + "  ·  " : "") + Math.round(it.g) + " g"), x + 31, yy + 19.5); yy += 29; }
        return yy + 6; };
      const dias = m.dias.length === 1 ? [["Tu menú de cada día", m.dias[0]]] : m.dias.map((d, i) => [DIAS[i], d]);
      for (const [titulo, d] of dias) {
        const T = d.map((tm, i) => [tm, TIEMPOS[i]]).filter(([tm]) => tm.length), hs = T.map(([tm]) => altoT(tm)); if (!T.length) continue;
        let k = 1, mejor = Infinity; for (let i = 1; i < T.length; i++) { const a = hs.slice(0, i).reduce((s, v) => s + v, 0), b = hs.slice(i).reduce((s, v) => s + v, 0), mx = Math.max(a, b); if (mx < mejor) { mejor = mx; k = i; } }
        if (T.length === 1) { k = 1; mejor = hs[0]; }
        if (y + 36 + mejor > FIN) nueva();
        doc.setFillColor(241, 244, 252); doc.roundedRect(M0 - 6, y, W - 2 * M0 + 12, 26, 7, 7, "F"); doc.setTextColor(23, 32, 66); doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.text(t(titulo), M0 + 4, y + 18);
        const kc = Math.round(suma(d.flat()).kcal); doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(90, 96, 120); doc.text(t("Suma " + kc.toLocaleString("es-MX") + " kcal" + (m.kcal_meta ? " · meta " + Number(m.kcal_meta).toLocaleString("es-MX") : "")), W - M0 - 4, y + 17, { align: "right" }); y += 36;
        let y1 = y, y2 = y; T.slice(0, k).forEach(([tm, nom]) => { y1 = pintaT(tm, nom, M0, y1); }); T.slice(k).forEach(([tm, nom]) => { y2 = pintaT(tm, nom, M0 + colW + 18, y2); }); y = Math.max(y1, y2) + 8;
      }
      // recetas de los platillos
      const qs = [...new Set(m.dias.flat(2).filter((it) => it.t === "p").map((it) => it.ref))].map(platDe).filter(Boolean);
      const cabeza = (txt, alto) => { if (y > M0 + 20) y += 18; if (y + alto > FIN) nueva(); doc.setTextColor(23, 32, 66); doc.setFont("helvetica", "bold"); doc.setFontSize(19); doc.text(t(txt), M0, y + 6); y += 26; };
      if (qs.length) { cabeza("Tus recetas", 26 + 112);
        for (const q of qs) { doc.setFontSize(9); const pasos = doc.splitTextToSize(t(q.preparacion || "Sin pasos escritos."), W - 2 * M0 - 110), alto = Math.max(96, 40 + q.ingredientes.length * 12 + pasos.length * 11); if (y + alto > FIN) nueva();
          icono("q:" + q.id, M0, y, 90); const x0 = M0 + 104; doc.setTextColor(20, 24, 40); doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.text(t(q.nombre), x0, y + 12);
          doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(110, 116, 140); doc.text(t("Rinde " + (q.porciones || 1) + (q.porciones > 1 ? " porciones" : " porción")), x0, y + 25);
          let z = y + 40; doc.setTextColor(61, 70, 110); q.ingredientes.forEach((i) => { doc.text(t("•  " + i.nombre + "  " + Math.round(i.g) + " g"), x0, z); z += 12; });
          z += 4; doc.setTextColor(70, 76, 100); pasos.forEach((l) => { doc.text(l, x0, z); z += 11; }); y += alto + 16; } }
      // súper
      const filas = []; Object.entries(compra(m)).forEach(([gr, xs]) => { filas.push({ gr }); xs.forEach((x) => filas.push(x)); });
      let corte = Math.ceil(filas.length / 2); while (corte < filas.length && filas[corte - 1].gr) corte++;
      const altoCol = (L) => L.reduce((a, f) => a + (f.gr ? 20 : 27), 0);
      cabeza("Lista del súper de la semana", 50 + Math.max(altoCol(filas.slice(0, corte)), altoCol(filas.slice(corte)))); y -= 4;
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(110, 116, 140);
      doc.splitTextToSize(t("Cantidades de la semana en gramos, redondeadas hacia arriba a lo que se compra. Arroz y leguminosas se compran secos: rinden unas tres veces al cocerse."), W - 2 * M0).forEach((l) => { doc.text(l, M0, y); y += 11; }); y += 10;
      const y0 = y; let yFin = y; [filas.slice(0, corte), filas.slice(corte)].forEach((L, ci) => { let z = y0; const x = M0 + ci * (colW + 18);
        for (const f of L) { if (z > FIN - 20) break; if (f.gr) { z += 4; doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.setTextColor(68, 88, 164); doc.text(t(f.gr.toUpperCase()), x, z + 8); z += 16; continue; }
          doc.setDrawColor(150, 156, 180); doc.rect(x, z + 6, 9, 9); icono(f.a ? f.a.ref : "", x + 15, z, 22); doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(20, 24, 40); doc.text(doc.splitTextToSize(t(f.nom), colW - 120)[0], x + 43, z + 10);
          doc.setTextColor(61, 70, 110); doc.text(t(f.txt), x + colW, z + 10, { align: "right" }); if (f.nota) { doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(130, 136, 160); doc.text(t(f.nota), x + 43, z + 20); } z += 27; } yFin = Math.max(yFin, z); });
      y = yFin;
      // fuentes
      const F = new Set(); m.dias.flat(2).forEach((it) => detalle(it).fuentes.forEach((f) => F.add(f)));
      y += 14; if (y + 60 + F.size * 11 > FIN) nueva(); doc.setTextColor(23, 32, 66); doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.text("De dónde salen los datos", M0, y + 6); y += 22;
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(70, 76, 100);
      [...F].sort().forEach((f) => doc.splitTextToSize(t("•  " + f), W - 2 * M0).forEach((l) => { doc.text(l, M0, y); y += 11; }));
      y += 8; doc.splitTextToSize(t("USDA SR28: base de composición de alimentos del Departamento de Agricultura de Estados Unidos (dominio público). Los nombres en español de esa base se tradujeron automáticamente. La revisión de alergias reconoce 8 grupos (" + AL.CLAVES.map((k) => AL.nombre(k)).join(", ") + ") y no reemplaza revisar las etiquetas."), W - 2 * M0).forEach((l) => { doc.text(l, M0, y); y += 11; });
      const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8.5); doc.setTextColor(140, 146, 170); doc.setFont("helvetica", "normal"); doc.text(t(negocio + "  ·  Hecho con Nuvoor Health & Fitness  ·  Página " + i + " de " + n), W / 2, Hh - 26, { align: "center" }); }
      return doc;
    }

    /* ---------- clics y escritura ---------- */
    async function clic(a, b, id) {
      if (!a.startsWith("m-") && !a.startsWith("p-")) return false;
      switch (a) {
        case "m-nuevo": { await datos(); const P = M.plantillas;
          if (!P.length) { await nuevo(null); return true; }
          abreHoja('<h2>Menú nuevo</h2><p class="sub">Empieza de cero o desde una plantilla del consultorio. De una plantilla se quita lo que choque con sus alergias.</p><div class="filas"><button type="button" class="fp" data-a="m-desde" data-id=""><span class="fp-t"><b>Desde cero</b><small>Un menú vacío</small></span></button>' +
            P.map((m) => '<button type="button" class="fp" data-a="m-desde" data-id="' + esc(m.id) + '"><span class="fp-t"><b>' + esc(m.nombre) + "</b><small>" + (m.kcal_meta ? Number(m.kcal_meta).toLocaleString("es-MX") + " kcal · " : "") + (m.dias.length === 1 ? "mismo menú toda la semana" : m.dias.length + " días") + "</small></span></button>").join("") + "</div>" + pie(""));
          return true; }
        case "m-desde": cierraHoja(); await nuevo(id || null); return true;
        case "m-abre": cierraHoja(); await edita(id); return true;
        case "m-cierra": if (M.ed && M.ed.sucio && !confirm("¿Cerrar sin guardar? Se pierden los cambios.")) return true; M.ed = null; pintaEd(); return true;
        case "m-guarda": await guarda(false); return true;
        case "m-plantilla": await guarda(true); return true;
        case "m-archiva": if (!confirm("¿Archivar este menú? Se conserva en el expediente.")) return true; await API.archivaMenu(M.ed.id); M.ed = null; pintaEd(); M.lista = await API.menus(M.pid); X.pinta(); toast("Menú archivado."); return true;
        case "m-igual": leeCampos(); if (b.checked) { M.ed.dias = [M.ed.dias[M.ed.dia] || M.ed.dias[0]]; M.ed.dia = 0; } else { M.ed.dias = DIAS.map(() => JSON.parse(JSON.stringify(M.ed.dias[0]))); } M.ed.sucio = true; pintaEd(); return true;
        case "m-dia": leeCampos(); M.ed.dia = Number(b.dataset.v); pintaEd(); return true;
        case "m-agrega": leeCampos(); hojaAgrega(Number(b.dataset.t)); return true;
        case "m-quita": leeCampos(); M.ed.dias[M.ed.dia][Number(b.dataset.t)].splice(Number(b.dataset.i), 1); M.ed.sucio = true; pintaEd(); return true;
        case "m-tab": { M.busca.tab = b.dataset.v; document.querySelectorAll('[data-a="m-tab"]').forEach((x) => x.setAttribute("aria-pressed", String(x === b))); const g = document.querySelector(".m-grupos"); if (g) g.hidden = M.busca.tab === "platillos"; pintaRes(); return true; }
        case "m-grupo": M.busca.grupo = b.dataset.v; document.querySelectorAll('[data-a="m-grupo"]').forEach((x) => x.setAttribute("aria-pressed", String(x === b))); pintaRes(); return true;
        case "m-pon": pon(b.dataset.ref); return true;
        case "m-alta": hojaAlta(); return true;
        case "m-plat-nuevo": M.vuelveT = M.busca.tiempo; M.plat = { id: null, nombre: "", porciones: 1, prep: "", ing: [] }; cierraHoja(); hojaPlatillo(); return true;
        case "p-agrega": leePlat(); cierraHoja(); hojaAgrega(0, "platillo"); return true;
        case "m-plat-vuelve": cierraHoja(); hojaPlatillo(); return true;
        case "p-quita": leePlat(); M.plat.ing.splice(Number(b.dataset.i), 1); cierraHoja(); hojaPlatillo(); return true;
        case "m-pdf": cierraHoja(); await pdf(id); return true;
      }
      return false;
    }
    document.addEventListener("input", (ev) => {
      const t = ev.target; if (!t.dataset) return;
      if (t.dataset.a === "m-q") { M.busca.q = t.value; pintaRes(); return; }
      if (t.dataset.a === "m-gramos" && M.ed) { const it = M.ed.dias[M.ed.dia][Number(t.dataset.t)][Number(t.dataset.i)], g = Number(t.value); if (!(g > 0)) return;
        it.g = g; const a = it.t === "a" ? CAT().de(it.ref) : null; it.cant = a ? cantDe(a, g) : (it.t === "p" ? fraccion(g / Math.max(1, nutPlat(platDe(it.ref) || { ingredientes: [], porciones: 1 }, 1).porcion || g)) + " porción" : it.cant); M.ed.sucio = true; }
      if (t.dataset.a === "p-prep" && M.plat) { M.plat.prep = t.value; const el = $("#p-falta"); if (el) el.innerHTML = avisoPrep(M.plat); return; }
      if (t.dataset.a === "p-gramos" && M.plat) { const g = Number(t.value); if (g > 0) M.plat.ing[Number(t.dataset.i)].g = g; }
      if (M.ed && t.closest && t.closest("#menued") && ["m-nombre", "m-kcal", "m-ind"].includes(t.name)) M.ed.sucio = true;
    });
    document.addEventListener("change", (ev) => { const t = ev.target; if (t.dataset && t.dataset.a === "m-gramos" && M.ed) { leeCampos(); pintaEd(); } if (t.dataset && t.dataset.a === "p-gramos" && M.plat) { leePlat(); cierraHoja(); hojaPlatillo(); } });
    return { abre, olvida, seccion, clic, datos, estado: M, pdf, _hazPdf: (m, p, r) => hazPdf(m, p, r), _compra: compra };
  };
})();
