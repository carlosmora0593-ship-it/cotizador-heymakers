/* Nuvoor Health & Fitness · expediente por área (etapa 2).
   La base decide quién ve y quién escribe cada área (SQL 97): esta pantalla sólo
   enseña lo que la base regresa. Nada del expediente se guarda en el navegador:
   vive en memoria mientras está abierta la ficha y se borra al salir de ella. */
(function () {
  "use strict";
  window.HFExpediente = function (X) {
    const { $, $$, esc, API, S, AREAS, toast, errorBonito, abreHoja, cierraHoja, pie, val, diaDe, fechaC, hm, minDe, hoy } = X;
    let MENUS = null;
    const E = { pac: null, areas: [], area: null, datos: null, alergias: [], meds: null, flujo: null, error: "" };

    /* ---------- catálogos ---------- */
    const DIENTE_E = { sano: ["Sano", "#e8f1ff"], caries: ["Caries", "#ff7a70"], obturado: ["Resina u obturación", "#49a6de"], endodoncia: ["Endodoncia", "#9b93e3"], corona: ["Corona", "#e9d65b"], extraer: ["Extracción indicada", "#f2a65a"], ausente: ["Ausente", "#8794b0"] };
    const FILAS_FDI = [[18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28], [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]];
    const PROCS = ["Limpieza", "Resina", "Extracción", "Endodoncia", "Corona", "Guarda", "Blanqueamiento", "Sellador", "Otro"];
    const SUGIERE = { caries: "Resina", extraer: "Extracción", endodoncia: "Corona" };
    const PHQ9 = ["Poco interés o gusto por hacer las cosas", "Se siente decaído, deprimido o sin esperanza", "Problemas para dormir, o duerme demasiado", "Cansancio o poca energía", "Poco apetito o come de más", "Se siente mal consigo mismo o que ha fallado", "Le cuesta concentrarse", "Se mueve o habla muy lento, o está muy inquieto", "Ha pensado que estaría mejor muerto o en hacerse daño"];
    const GAD7 = ["Nervioso, ansioso o con los nervios de punta", "No puede dejar de preocuparse", "Se preocupa demasiado por distintas cosas", "Le cuesta relajarse", "Tan inquieto que le cuesta quedarse quieto", "Se molesta o se irrita con facilidad", "Siente miedo de que algo terrible pase"];
    const RESP = ["Nunca", "Varios días", "Más de la mitad", "Casi diario"];
    const bandaPhq = (n) => n == null ? "" : n < 5 ? "mínima" : n < 10 ? "leve" : n < 15 ? "moderada" : n < 20 ? "moderada a grave" : "grave";
    const bandaGad = (n) => n == null ? "" : n < 5 ? "mínima" : n < 10 ? "leve" : n < 15 ? "moderada" : "grave";
    const CIE10 = [["J00", "Rinofaringitis aguda (resfriado común)"], ["J02.9", "Faringitis aguda"], ["J03.9", "Amigdalitis aguda"], ["J06.9", "Infección aguda de vías respiratorias superiores"], ["J20.9", "Bronquitis aguda"], ["J30.4", "Rinitis alérgica"], ["J45.9", "Asma"],
      ["A09", "Diarrea y gastroenteritis de presunto origen infeccioso"], ["K29.7", "Gastritis"], ["K21.9", "Reflujo gastroesofágico sin esofagitis"], ["K59.0", "Constipación"], ["R10.4", "Dolor abdominal"], ["N39.0", "Infección de vías urinarias"],
      ["I10", "Hipertensión esencial"], ["E11.9", "Diabetes mellitus tipo 2 sin complicación"], ["E78.5", "Hiperlipidemia"], ["E66.9", "Obesidad"], ["E03.9", "Hipotiroidismo"], ["M54.5", "Lumbago"], ["M25.5", "Dolor en articulación"], ["R51", "Cefalea"], ["G43.9", "Migraña"],
      ["R50.9", "Fiebre"], ["L30.9", "Dermatitis"], ["H10.9", "Conjuntivitis"], ["T78.4", "Alergia no especificada"], ["F41.1", "Trastorno de ansiedad generalizada"], ["F32.9", "Episodio depresivo"], ["G47.0", "Insomnio"], ["Z00.0", "Examen médico general"]];
    const AL = window.HFAlergias, GRUPOS = Object.fromEntries(Object.entries(AL.FAMILIAS).map(([k, [t]]) => [k, t]));
    const TIPO_N = { consulta: "Consulta", receta: "Receta", escala: "Escala", nota: "Nota", medicion: "Medición", plan: "Plan", correccion: "Corrección" };
    const PASOS = { nutricion: ["Medidas", "Nota y plan", "Revisar"], odontologia: ["Motivo", "Odontograma", "Plan de tratamiento", "Revisar"], psicologia: ["Escalas", "Nota de la sesión", "Revisar"], medicina: ["Signos vitales", "Diagnóstico", "Receta", "Revisar"] };
    const pasosDe = (a) => PASOS[a] || ["Valoración", "Revisar"];
    const NOMBRE_CONSULTA = { psicologia: "sesión" };
    const slug = (t) => window.HFAlergias.slug(t);
    const num = (v) => { const n = Number(String(v).replace(",", ".")); return v === "" || v == null || !isFinite(n) ? null : n; };
    const fh = (t) => fechaC(diaDe(t)) + " " + hm(minDe(t));
    const kb = (b) => b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";

    /* ---------- permisos (los mismos que en la base) ---------- */
    const misFilas = () => (S.info && S.info.yo) || [];
    const soyDe = (a) => misFilas().some((p) => p.cargo === "profesional" && p.area === a && p.activo !== false);
    const alergiaMed = (m) => AL.choca(m, E.alergias, E.meds);
    const precaucionMed = (m) => AL.precaucion(m, E.alergias, E.meds);

    /* ---------- abrir la ficha ---------- */
    async function abre(pid) {
      Object.assign(E, { pac: pid, areas: [], area: null, datos: null, alergias: [], flujo: null, error: "" });
      if (!S.info || !S.info.ve_expediente) return;
      try {
        const [areas, alergias] = await Promise.all([API.areasQueVeo(pid), API.alergias(pid)]);
        if (E.pac !== pid) return;
        E.areas = areas; E.alergias = alergias;
        const mia = areas.find(soyDe); E.area = mia || areas[0] || null;
        if (E.area) E.datos = await API.expediente(pid, E.area);
      } catch (e) { E.error = errorBonito(e); }
    }
    async function cambiaArea(a) { E.area = a; E.datos = null; X.pinta(); try { E.datos = await API.expediente(E.pac, a); } catch (e) { E.error = errorBonito(e); } X.pinta(); }
    async function recarga() { E.datos = await API.expediente(E.pac, E.area); E.alergias = await API.alergias(E.pac); }
    function olvida() { Object.assign(E, { pac: null, areas: [], area: null, datos: null, alergias: [], flujo: null }); }

    /* ---------- dibujos ---------- */
    function grafica(puntos, campo, color, unidad) {
      const P = puntos.filter((m) => m[campo] != null); if (P.length < 2) return '<p class="vacio">Con dos mediciones o más aquí se ve la curva.</p>';
      const W = 420, Hh = 200, vs = P.map((m) => Number(m[campo])), mx = Math.max(...vs), mn = Math.min(...vs), pad = (mx - mn) * 0.3 || 1, ult = P.length - 1;
      const x = (i) => 34 + i * (W - 68) / ult, y = (v) => 40 + (mx + pad - v) / (mx - mn + 2 * pad) * (Hh - 84);
      const d = P.map((m, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(m[campo]).toFixed(1)).join(" ");
      const etq = (i) => i === 0 || i === ult || P.length <= 4, ancla = (i) => i === 0 ? "start" : i === ult ? "end" : "middle";
      return '<svg class="grafica" viewBox="0 0 ' + W + " " + Hh + '" role="img" aria-label="' + esc(campo) + " de " + vs[0] + " a " + vs[ult] + " " + unidad + '"><line class="eje" x1="20" x2="' + (W - 20) + '" y1="' + (Hh - 36) + '" y2="' + (Hh - 36) + '"/><path class="linea" d="' + d + '" stroke="' + color + '" style="--l:1200"/>' +
        P.map((m, i) => '<circle cx="' + x(i) + '" cy="' + y(m[campo]) + '" r="' + (i === ult ? 6 : 4.5) + '" fill="' + (i === ult ? color : "var(--fondo-punto,#fff)") + '" stroke="' + color + '" stroke-width="2.5"/>' +
          (etq(i) ? '<text class="valor" x="' + x(i) + '" y="' + (y(m[campo]) - 14) + '" text-anchor="' + ancla(i) + '">' + esc(m[campo]) + " " + unidad + '</text><text x="' + x(i) + '" y="' + (Hh - 12) + '" text-anchor="' + ancla(i) + '">' + esc(fechaC(diaDe(m.creado))) + "</text>" : "")).join("") + "</svg>";
    }
    function diente(n, est, activo) {
      const e = DIENTE_E[est] || DIENTE_E.sano, arriba = n < 30, molar = n % 10 >= 6, aus = est === "ausente";
      const cor = molar ? '<rect x="4" y="' + (arriba ? 22 : 4) + '" width="28" height="22" rx="7"/>' : '<rect x="7" y="' + (arriba ? 22 : 4) + '" width="22" height="22" rx="8"/>';
      const raiz = arriba ? '<path d="M' + (molar ? "9 24 12 4 16 24M20 24 24 4 27 24" : "13 24 18 3 23 24") + '"/>' : '<path d="M' + (molar ? "9 24 12 46 16 24M20 24 24 46 27 24" : "13 24 18 47 23 24") + '"/>';
      return '<button type="button" class="diente' + (aus ? " aus" : "") + '"' + (activo ? ' data-a="x-diente" data-n="' + n + '"' : ' tabindex="-1"') + ' aria-label="Pieza ' + n + ": " + e[0] + '" style="--dc:' + e[1] + '">' + (arriba ? "<small>" + n + "</small>" : "") +
        '<svg viewBox="0 0 36 50"><g class="raiz">' + raiz + '</g><g class="corona">' + cor + "</g>" + (aus ? '<path d="M6 8 30 42M30 8 6 42" stroke="#c9403a" stroke-width="3"/>' : "") + (est === "extraer" ? '<path d="M8 10 28 40M28 10 8 40" stroke="#0b1024" stroke-width="2.5"/>' : "") + "</svg>" + (arriba ? "" : "<small>" + n + "</small>") + "</button>";
    }
    const odontograma = (od, activo) => '<div class="odonto' + (activo ? " edita" : "") + '"><div class="odonto-in"><div class="odonto-fila">' + FILAS_FDI[0].map((n) => diente(n, od[n], activo)).join("") + '</div><div class="odonto-linea"></div><div class="odonto-fila">' + FILAS_FDI[1].map((n) => diente(n, od[n], activo)).join("") + "</div></div></div>" +
      (activo ? "" : '<div class="leyenda">' + Object.entries(DIENTE_E).map(([, [t, col]]) => '<span><i style="background:' + col + '"></i>' + t + "</span>").join("") + "</div>");
    const kpi = (t, v, s) => '<div class="kx"><small>' + esc(t) + "</small><b>" + v + "</b>" + (s ? "<span>" + s + "</span>" : "") + "</div>";

    /* ---------- lo que se ve en la ficha ---------- */
    const notasDe = (tipo) => ((E.datos && E.datos.notas) || []).filter((n) => !tipo || n.tipo === tipo);
    function resumen(a) {
      const C = notasDe("consulta");
      if (a === "nutricion") {
        const M = C.filter((n) => n.cuerpo.peso != null).map((n) => ({ ...n.cuerpo, creado: n.creado })); if (!M.length) return '<p class="vacio">Sin mediciones todavía.</p>';
        const u = M[M.length - 1], dif = M.length > 1 ? Math.round((u.peso - M[0].peso) * 10) / 10 : null, imc = u.talla ? (u.peso / Math.pow(u.talla / 100, 2)).toFixed(1) : null;
        return '<div class="kxs">' + kpi("Peso", u.peso + " kg", dif != null ? (dif > 0 ? "+" : "") + dif + " kg desde " + fechaC(diaDe(M[0].creado)) : "") + kpi("IMC", imc || "—", "") + kpi("Cintura", u.cintura != null ? u.cintura + " cm" : "—", "") + kpi("Grasa", u.grasa != null ? u.grasa + " %" : "—", "") + "</div>" +
          '<div class="graf-c"><b>Peso por consulta</b>' + grafica(M, "peso", "#4458a4", "kg") + "</div>" + (u.plan ? '<p class="sub"><b>Plan actual:</b> ' + esc(u.plan) + "</p>" : "");
      }
      if (a === "odontologia") {
        const u = C.filter((n) => n.cuerpo.dientes).pop(); if (!u) return '<p class="vacio">Sin odontograma todavía.</p>';
        const T = (u.cuerpo.tratamiento || []), pend = T.filter((t) => !t.hecho);
        return '<div class="graf-c"><b>Odontograma al ' + esc(fechaC(diaDe(u.creado))) + "</b>" + odontograma(u.cuerpo.dientes, false) + "</div>" +
          '<div class="graf-c"><b>Plan de tratamiento</b>' + (T.length ? '<div class="filas">' + T.map((t) => '<div class="fp"><span class="fp-t"><b>' + esc(t.proc) + "</b><small>" + (t.diente ? "Pieza " + esc(t.diente) : "General") + '</small></span><span class="est ' + (t.hecho ? "v" : "m") + '">' + (t.hecho ? "Hecho" : "Pendiente") + "</span></div>").join("") + "</div>" : '<p class="vacio">Sin tratamientos.</p>') + (pend.length ? '<p class="mini">' + pend.length + (pend.length === 1 ? " tratamiento pendiente." : " tratamientos pendientes.") + "</p>" : "") + "</div>";
      }
      if (a === "psicologia") {
        const M = C.filter((n) => n.cuerpo.escalas).map((n) => ({ phq9: n.cuerpo.escalas.phq9, gad7: n.cuerpo.escalas.gad7, creado: n.creado }));
        const u = M[M.length - 1];
        return '<div class="kxs">' + kpi("Sesiones", String(C.length), "") + kpi("PHQ-9 · ánimo", u && u.phq9 != null ? String(u.phq9) : "—", u && u.phq9 != null ? bandaPhq(u.phq9) : "") + kpi("GAD-7 · ansiedad", u && u.gad7 != null ? String(u.gad7) : "—", u && u.gad7 != null ? bandaGad(u.gad7) : "") + "</div>" +
          (M.length > 1 ? '<div class="graf-c"><b>PHQ-9 por sesión</b>' + grafica(M, "phq9", "#7a6fc8", "") + "</div>" : "") + '<p class="mini">Las escalas ayudan a seguir el avance. No son un diagnóstico.</p>';
      }
      if (a === "medicina") {
        const u = C.filter((n) => n.cuerpo.signos).pop(), dx = new Map(); C.forEach((n) => (n.cuerpo.dx || []).forEach((d) => dx.set(d.clave, d.nombre)));
        const s = u ? u.cuerpo.signos : {};
        return (u ? '<div class="kxs">' + kpi("Presión", s.ta || "—", "") + kpi("Frecuencia", s.fc ? s.fc + " lpm" : "—", "") + kpi("Temperatura", s.temp ? s.temp + " °C" : "—", "") + kpi("Oxigenación", s.spo2 ? s.spo2 + " %" : "—", "") + "</div><p class=\"mini\">Signos del " + esc(fechaC(diaDe(u.creado))) + ".</p>" : '<p class="vacio">Sin signos vitales todavía.</p>') +
          (dx.size ? '<div class="graf-c"><b>Diagnósticos</b><div class="chips">' + [...dx].map(([k, n]) => '<span class="chip">' + esc(k) + " · " + esc(n) + "</span>").join("") + "</div></div>" : "");
      }
      const u = C[C.length - 1]; return u ? '<p class="sub"><b>Última valoración:</b> ' + esc(u.cuerpo.valoracion || u.cuerpo.motivo || "") + "</p>" + (u.cuerpo.plan ? '<p class="sub"><b>Plan:</b> ' + esc(u.cuerpo.plan) + "</p>" : "") : '<p class="vacio">Sin consultas todavía.</p>';
    }
    function textoNota(n) {
      const c = n.cuerpo || {};
      if (n.tipo === "receta") return (c.medicamentos || []).map((m) => m.nombre + (m.indicacion ? ": " + m.indicacion : "")).join(" · ") + (c.indicaciones ? ". " + c.indicaciones : "");
      if (n.tipo === "correccion") return c.nota || "";
      const partes = [];
      if (c.motivo) partes.push(c.motivo);
      if (c.peso != null) partes.push(c.peso + " kg" + (c.cintura != null ? ", cintura " + c.cintura + " cm" : ""));
      if (c.escalas) partes.push("PHQ-9 " + (c.escalas.phq9 ?? "—") + ", GAD-7 " + (c.escalas.gad7 ?? "—"));
      if (c.signos) partes.push("TA " + (c.signos.ta || "—"));
      if (c.dx && c.dx.length) partes.push(c.dx.map((d) => d.clave).join(", "));
      if (c.valoracion) partes.push(c.valoracion);
      if (c.nota) partes.push(c.nota);
      return partes.join(" · ");
    }
    function historial(a) {
      const T = notasDe(), corr = T.filter((n) => n.tipo === "correccion"), L = T.filter((n) => n.tipo !== "correccion").slice().reverse();
      if (!L.length) return '<p class="vacio">Todavía no hay notas en esta área.</p>';
      return '<div class="filas">' + L.map((n) => {
        const cs = corr.filter((c) => c.corrige_a === n.id);
        return '<div class="nota-x" data-nota="' + esc(n.id) + '"><div class="nota-cab"><span class="et">' + esc(TIPO_N[n.tipo] || n.tipo) + '</span><small>' + esc(fh(n.creado)) + " · " + esc(n.autor_nombre || "") + "</small>" + (n.privada ? '<span class="est i">Sólo tú la ves</span>' : "") + "</div><p>" + esc(textoNota(n)) + "</p>" +
          cs.map((c) => '<p class="corr">Corregido el ' + esc(fh(c.creado)) + " por " + esc(c.autor_nombre || "") + ": " + esc(c.cuerpo.nota || "") + "</p>").join("") +
          '<div class="fila nota-acc">' + (soyDe(a) ? '<button class="btn chico" data-a="x-corrige" data-id="' + esc(n.id) + '">Corregir</button>' : "") + (n.tipo === "receta" ? '<button class="btn chico" data-a="x-imprime" data-id="' + esc(n.id) + '">Imprimir receta</button>' : "") + "</div></div>";
      }).join("") + "</div>";
    }
    function seccion(p) {
      if (!S.info || !S.info.ve_expediente) return '<section class="tarjeta"><div class="sig-c"><h2>Expediente</h2></div><p class="sub">El expediente sólo lo ven el dueño y los profesionales de cada área.</p></section>';
      if (E.pac !== p.id) return '<section class="tarjeta"><div class="sig-c"><h2>Expediente</h2></div><p class="vacio">Abriendo expediente…</p></section>';
      let h = '<section class="tarjeta" id="alergias"><div class="sig-c"><h2>Alergias</h2><button class="btn chico" data-a="x-alergia" data-id="' + esc(p.id) + '">+ Alergia</button></div>' +
        (E.alergias.length ? '<div class="filas">' + E.alergias.map((a) => '<div class="fp"><span class="al-ico" aria-hidden="true">!</span><span class="fp-t"><b>' + esc(a.nombre) + "</b><small>" + ({ medicamento: "Medicamento", alimento: "Alimento", otro: "Otra" }[a.tipo] || "") + (a.nota ? " · " + esc(a.nota) : "") + (a.tipo === "medicamento" && !AL.conocida(a.clave) ? " · la receta la reconoce sólo por su nombre" : "") + '</small></span><button class="btn chico" data-a="x-retira" data-id="' + esc(a.id) + '">Quitar</button></div>').join("") + "</div>" : '<p class="vacio">Sin alergias registradas.</p>') + "</section>";
      const tiene = X.areasDe(p.id), oculta = tiene.filter((a) => !E.areas.includes(a));
      h += '<section class="tarjeta" id="expediente"><div class="sig-c"><h2>Expediente</h2></div>';
      if (E.error) h += '<div class="aviso alerta">' + esc(E.error) + "</div>";
      if (!E.areas.length) h += '<p class="vacio">' + (tiene.length ? "Las áreas de este paciente las ven sólo sus profesionales." : "Agrega al paciente a un área para abrir su expediente.") + "</p>";
      else {
        if (E.areas.length > 1) h += '<div class="chips tabs-area">' + E.areas.map((a) => '<button class="chip" data-a="x-area" data-v="' + a + '" aria-pressed="' + (a === E.area) + '"><i class="pt" style="background:' + AREAS[a][1] + '"></i>' + esc(AREAS[a][0]) + "</button>").join("") + "</div>";
        const a = E.area, yo = soyDe(a), conF = !!p.consentimiento_en;
        h += '<div class="fila area-cab"><div class="crece"><b>' + esc(AREAS[a][0]) + "</b><small class=\"mini\" style=\"display:block\">" + (yo ? "Tú escribes en esta área." : "Sólo lectura: escribe el profesional del área.") + "</small></div>" +
          (yo ? '<button class="btn pri" data-a="x-inicia" data-v="' + a + '"' + (conF ? "" : " disabled") + ">Iniciar " + (NOMBRE_CONSULTA[a] || "consulta") + "</button>" : "") + "</div>";
        if (yo && !conF) h += '<p class="mini">Para iniciar, registra primero el consentimiento.</p>';
        h += E.datos ? resumen(a) : '<p class="vacio">Abriendo…</p>';
        h += "</section>";
        if (a === "nutricion" && E.datos && MENUS) h += MENUS.seccion(p, yo);
        if (E.datos) {
          h += '<section class="tarjeta"><div class="sig-c"><h2>Notas de ' + esc(AREAS[a][0].toLowerCase()) + "</h2></div>" + historial(a) + "</section>";
          const F = E.datos.archivos || [];
          h += '<section class="tarjeta"><div class="sig-c"><h2>Archivos</h2>' + (yo ? '<label class="btn chico">Subir archivo<input type="file" data-a="x-sube" accept="application/pdf,image/jpeg,image/png,image/webp" hidden></label>' : "") + "</div>" +
            (F.length ? '<div class="filas">' + F.map((f) => '<button class="fp" data-a="x-archivo" data-id="' + esc(f.id) + '"><span class="fp-t"><b>' + esc(f.nombre) + "</b><small>" + kb(f.bytes) + " · " + esc(fechaC(diaDe(f.creado))) + '</small></span><span class="est i">Abrir</span></button>').join("") + "</div>" : '<p class="vacio">Sin archivos. PDF o fotos de hasta 10 MB.</p>') +
            '<p class="mini">Se guardan en un espacio privado. Cada enlace vence a los 5 minutos.</p></section>';
          const B = E.datos.accesos || [];
          h += '<section class="tarjeta"><div class="sig-c"><h2>Quién lo abrió</h2></div>' + (B.length ? '<div class="filas">' + B.slice(0, 8).map((x) => '<div class="fp"><span class="fp-t"><b>' + esc(x.quien) + "</b><small>" + ({ abrir: "Abrió", escribir: "Escribió", imprimir: "Imprimió", archivo: "Abrió un archivo" }[x.accion] || x.accion) + " · " + esc(fh(x.creado)) + "</small></span></div>").join("") + "</div>" : '<p class="vacio">Nadie más lo ha abierto.</p>') + "</section>";
        }
        return h;
      }
      if (oculta.includes("psicologia")) h += '<p class="mini">Las notas de psicología sólo las ven los psicólogos.</p>';
      return h + "</section>";
    }

    /* ---------- consulta paso a paso ---------- */
    function citaDeHoy(pid, a) {
      const mias = misFilas().filter((p) => p.area === a).map((p) => p.id);
      return (S.citasHoy || []).find((c) => c.paciente_id === pid && mias.includes(c.profesional_id) && !["cancelada", "falto", "atendida"].includes(c.estado)) || null;
    }
    function inicia(pid, a, citaId) {
      const C = notasDe("consulta");
      const d = { nota: "", plan: "" };
      if (a === "nutricion") { const u = C.filter((n) => n.cuerpo.peso != null).pop(); Object.assign(d, { peso: u ? u.cuerpo.peso : "", talla: u ? u.cuerpo.talla : "", cintura: u ? u.cuerpo.cintura : "", grasa: u ? u.cuerpo.grasa : "", plan: u ? u.cuerpo.plan || "" : "" }); }
      if (a === "odontologia") { const u = C.filter((n) => n.cuerpo.dientes).pop(); Object.assign(d, { motivo: "", dientes: u ? { ...u.cuerpo.dientes } : {}, tratamiento: u ? (u.cuerpo.tratamiento || []).filter((t) => !t.hecho).map((t) => ({ ...t })) : [], pincel: "caries" }); }
      if (a === "psicologia") Object.assign(d, { aplica: true, phq: Array(9).fill(null), gad: Array(7).fill(null), privada: "" });
      if (a === "medicina") Object.assign(d, { signos: { ta: "", fc: "", temp: "", peso: "", spo2: "" }, motivo: "", dx: [], busca: "", meds: [], indicaciones: "", aMano: "" });
      if (!PASOS[a]) Object.assign(d, { motivo: "", valoracion: "" });
      const cita = citaId ? (S.citasHoy || []).find((c) => c.id === citaId) : citaDeHoy(pid, a);
      E.flujo = { pid, area: a, paso: 0, d, cita: cita ? cita.id : null, atendida: !!cita, error: "" };
      if (a === "medicina" && !E.meds) API.medicamentos().then((m) => { E.meds = m; if (E.flujo) pintaFlujo(); }).catch(() => (E.meds = []));
      pintaFlujo();
    }
    const suma0 = (L) => L.every((v) => v != null) ? L.reduce((s, v) => s + v, 0) : null;
    const campoN = (k, t, u, v, paso) => '<label class="med-x">' + esc(t) + '<span class="paso-num"><button type="button" data-a="x-mas" data-k="' + k + '" data-v="-' + paso + '" aria-label="Menos">−</button><input name="' + k + '" inputmode="decimal" value="' + esc(v ?? "") + '"><button type="button" data-a="x-mas" data-k="' + k + '" data-v="' + paso + '" aria-label="Más">+</button></span><small>' + esc(u) + "</small></label>";
    function cuerpoFlujo() {
      const f = E.flujo, d = f.d, a = f.area, paso = pasosDe(a)[f.paso], p = X.paciente(f.pid);
      let h = '<p class="mini">' + esc(p.nombre) + " · " + esc(AREAS[a][0]) + '</p><h1 class="titulo">' + esc(paso) + "</h1>";
      if (f.error) h += '<div class="aviso alerta">' + esc(f.error) + "</div>";
      const alM = E.alergias.filter((x) => x.tipo === "medicamento");
      if (paso === "Revisar") {
        h += '<div class="tarjeta"><p>' + esc(textoNota({ tipo: "consulta", cuerpo: armaCuerpo() })) + "</p>" + (a === "medicina" && d.meds.length ? '<p><b>Receta:</b> ' + esc(d.meds.map((m) => m.nombre + (m.indicacion ? ": " + m.indicacion : "")).join(" · ")) + "</p>" : "") + (a === "psicologia" && d.privada.trim() ? '<p class="mini">Más una nota privada que sólo tú verás.</p>' : "") + "</div>";
        if (f.cita) h += '<label class="casilla"><input type="checkbox" name="atendida"' + (f.atendida ? " checked" : "") + "> Marcar la cita de hoy como atendida</label>";
        return h + '<p class="mini">Al guardar queda en el expediente con tu nombre y la hora. No se puede borrar; si algo sale mal, se corrige con una nota.</p>';
      }
      if (a === "nutricion" && paso === "Medidas") {
        const imc = num(d.peso) && num(d.talla) ? (num(d.peso) / Math.pow(num(d.talla) / 100, 2)).toFixed(1) : null;
        return h + '<div class="meds-x">' + campoN("peso", "Peso", "kg", d.peso, 0.1) + campoN("talla", "Talla", "cm", d.talla, 1) + campoN("cintura", "Cintura", "cm", d.cintura, 0.5) + campoN("grasa", "Grasa corporal", "%", d.grasa, 0.1) + "</div>" + (imc ? '<p class="sub">IMC: <b>' + imc + "</b></p>" : "");
      }
      if (a === "nutricion") return h + '<label>Cómo va<textarea name="nota" maxlength="2000" rows="5" placeholder="Lo que contó, cómo le fue con el plan">' + esc(d.nota) + '</textarea></label><label>Plan<input name="plan" maxlength="200" value="' + esc(d.plan) + '" placeholder="Por ejemplo: menú de 1,600 kcal"></label><p class="mini">El menú personalizado y su PDF se agregan en la siguiente etapa.</p>';
      if (a === "odontologia" && paso === "Motivo") return h + '<label>Motivo de la consulta<input name="motivo" maxlength="200" value="' + esc(d.motivo) + '" placeholder="Por ejemplo: dolor al masticar"></label>';
      if (a === "odontologia" && paso === "Odontograma") return h + '<p class="sub">Elige qué marcar y toca las piezas.</p><div class="chips">' + Object.entries(DIENTE_E).map(([k, [t, col]]) => '<button type="button" class="chip" data-a="x-pincel" data-v="' + k + '" aria-pressed="' + (d.pincel === k) + '"><i class="pt" style="background:' + col + '"></i>' + t + "</button>").join("") + '</div><p class="mini odonto-hint">Desliza para ver todas las piezas.</p>' + odontograma(d.dientes, true);
      if (a === "odontologia" && paso === "Plan de tratamiento") {
        const sug = Object.entries(d.dientes).filter(([n, e]) => SUGIERE[e] && !d.tratamiento.some((t) => t.diente === String(n) && t.proc === SUGIERE[e]));
        return h + (sug.length ? '<div class="aviso informativo">Según el odontograma: ' + sug.map(([n, e]) => SUGIERE[e] + " en " + n).join(", ") + '.<div class="acciones"><button type="button" class="btn chico" data-a="x-sugiere">Agregar al plan</button></div></div>' : "") +
          (d.tratamiento.length ? '<div class="filas">' + d.tratamiento.map((t, i) => '<div class="fp"><span class="fp-t"><b>' + esc(t.proc) + "</b><small>" + (t.diente ? "Pieza " + esc(t.diente) : "General") + '</small></span><label class="casilla"><input type="checkbox" data-a="x-hecho" data-i="' + i + '"' + (t.hecho ? " checked" : "") + '> Hecho hoy</label><button type="button" class="btn chico" data-a="x-quita-t" data-i="' + i + '" aria-label="Quitar">✕</button></div>').join("") + "</div>" : '<p class="vacio">Sin tratamientos en el plan.</p>') +
          '<div class="rejilla"><label>Tratamiento<select name="proc">' + PROCS.map((x) => "<option>" + x + "</option>").join("") + '</select></label><label>Pieza (opcional)<input name="pieza" inputmode="numeric" maxlength="2" placeholder="16"></label></div><button type="button" class="btn" data-a="x-agrega-t">Agregar</button>' +
          '<label>Nota (opcional)<textarea name="nota" maxlength="2000" rows="3">' + esc(d.nota) + "</textarea></label>";
      }
      if (a === "psicologia" && paso === "Escalas") {
        const ph = suma0(d.phq), ga = suma0(d.gad), tabla = (k, L) => L.map((t, i) => '<div class="esc-f"><span>' + (i + 1) + ". " + esc(t) + '</span><div class="chips">' + RESP.map((x, v) => '<button type="button" class="chip" data-a="x-esc" data-e="' + k + '" data-i="' + i + '" data-v="' + v + '" aria-pressed="' + (d[k][i] === v) + '" title="' + x + '">' + v + "</button>").join("") + "</div></div>").join("");
        h += '<label class="casilla"><input type="checkbox" name="aplica"' + (d.aplica ? " checked" : "") + "> Aplicar PHQ-9 y GAD-7 en esta sesión</label>";
        if (!d.aplica) return h;
        h += '<p class="mini">0 = ' + RESP[0] + " · 1 = " + RESP[1] + " · 2 = " + RESP[2] + " · 3 = " + RESP[3] + " (últimas dos semanas)</p>";
        if (d.phq[8] > 0) h += '<div class="aviso alerta">Respondió ' + d.phq[8] + " en la pregunta 9. Valora el riesgo en esta sesión antes de terminar.</div>";
        return h + '<div class="tarjeta"><div class="fila"><b class="crece">PHQ-9 · ánimo</b><span class="est ' + (ph == null ? "m" : ph >= 10 ? "r" : "v") + '">' + (ph == null ? "Faltan respuestas" : ph + " · " + bandaPhq(ph)) + "</span></div>" + tabla("phq", PHQ9) + '</div><div class="tarjeta"><div class="fila"><b class="crece">GAD-7 · ansiedad</b><span class="est ' + (ga == null ? "m" : ga >= 10 ? "r" : "v") + '">' + (ga == null ? "Faltan respuestas" : ga + " · " + bandaGad(ga)) + "</span></div>" + tabla("gad", GAD7) + "</div>";
      }
      if (a === "psicologia") return h + '<label>Nota de la sesión<textarea name="nota" maxlength="4000" rows="6" placeholder="La ven los psicólogos del consultorio">' + esc(d.nota) + '</textarea></label><label>Nota privada (opcional)<textarea name="privada" maxlength="4000" rows="4" placeholder="Sólo tú la verás">' + esc(d.privada) + '</textarea></label><p class="mini">Ni el dueño ni otras áreas ven estas notas.</p>';
      if (a === "medicina" && paso === "Signos vitales") {
        const s = d.signos; return h + '<div class="rejilla"><label>Presión arterial<input name="ta" value="' + esc(s.ta) + '" placeholder="120/80" maxlength="7"></label><label>Frecuencia cardiaca (lpm)<input name="fc" inputmode="numeric" value="' + esc(s.fc) + '"></label></div><div class="rejilla"><label>Temperatura (°C)<input name="temp" inputmode="decimal" value="' + esc(s.temp) + '"></label><label>Oxigenación (%)<input name="spo2" inputmode="numeric" value="' + esc(s.spo2) + '"></label></div><label>Peso (kg)<input name="speso" inputmode="decimal" value="' + esc(s.peso) + '"></label>';
      }
      if (a === "medicina" && paso === "Diagnóstico") {
        const q = slug(d.busca), L = CIE10.filter((c) => !d.dx.some((x) => x.clave === c[0]) && (!q || slug(c[0] + " " + c[1]).includes(q))).slice(0, 8);
        return h + '<label>Motivo de la consulta<input name="motivo" maxlength="200" value="' + esc(d.motivo) + '"></label>' + (d.dx.length ? '<div class="chips">' + d.dx.map((c) => '<button type="button" class="chip" aria-pressed="true" data-a="x-dx-q" data-v="' + esc(c.clave) + '">' + esc(c.clave) + " · " + esc(c.nombre) + " ✕</button>").join("") + "</div>" : "") +
          '<label>Buscar diagnóstico (CIE-10)<input name="busca" data-a="x-busca" value="' + esc(d.busca) + '" placeholder="Por ejemplo: faringitis o J02"></label><div class="filas">' + L.map((c) => '<button type="button" class="fp" data-a="x-dx" data-v="' + esc(c[0]) + '"><span class="fp-t"><b>' + esc(c[0]) + "</b><small>" + esc(c[1]) + "</small></span><span class=\"est i\">Agregar</span></button>").join("") + '</div><label>Nota (opcional)<textarea name="nota" maxlength="2000" rows="3">' + esc(d.nota) + "</textarea></label>";
      }
      if (a === "medicina" && paso === "Receta") {
        const porNombre = alM.filter((x) => !AL.conocida(x.clave)), pre = [...new Set(d.meds.flatMap((m) => precaucionMed(m).map((x) => x.nombre + " y " + m.nombre)))];
        h += alM.length ? '<div class="aviso alerta">Alérgico a ' + esc(alM.map((x) => x.nombre).join(", ")) + ". No se guarda una receta con un medicamento de esa familia." + (porNombre.length ? " " + esc(porNombre.map((x) => x.nombre).join(", ")) + (porNombre.length === 1 ? " no está" : " no están") + " en una familia conocida: sólo se detecta si el medicamento lleva ese nombre." : "") + "</div>" : '<div class="aviso ok">Sin alergias a medicamentos registradas.</div>';
        if (pre.length) h += '<div class="aviso cuidado">Precaución: ' + esc(pre.join("; ")) + ". Penicilinas y cefalosporinas a veces cruzan. Valóralo antes de recetar.</div>";
        h += '<details class="cubre"><summary>Qué familias revisa la receta</summary><p class="mini">' + esc(Object.values(GRUPOS).join(", ")) + ', por nombre genérico y algunos nombres comerciales. Un nombre comercial que no está en la lista, o una alergia fuera de estas familias con otro nombre, no se reconoce: revisa tú la receta.</p></details>';
        const M = E.meds || [];
        h += d.meds.length ? '<div class="filas">' + d.meds.map((m, i) => '<div class="fp"><span class="fp-t"><b>' + esc(m.nombre) + '</b><input name="ind' + i + '" data-a="x-ind" data-i="' + i + '" value="' + esc(m.indicacion) + '" placeholder="Indicación: 1 cada 8 horas por 5 días" maxlength="160"></span><button type="button" class="btn chico" data-a="x-quita-m" data-i="' + i + '" aria-label="Quitar">✕</button></div>').join("") + "</div>" : '<p class="vacio">Sin medicamentos. Si no hace falta receta, sigue.</p>';
        h += '<div class="rejilla"><label>Medicamento<select name="med"><option value="">Elige…</option>' + M.map((m) => { const c = alergiaMed({ clave: m.clave, nombre: m.nombre }); return '<option value="' + esc(m.clave) + '"' + (c.length ? " disabled" : "") + ">" + esc(m.nombre) + (c.length ? " · alérgico" : "") + "</option>"; }).join("") + '</select></label><label>O escríbelo<input name="amano" maxlength="120" value="' + esc(d.aMano) + '" placeholder="Nombre, dosis y forma"></label></div><button type="button" class="btn" data-a="x-agrega-m">Agregar a la receta</button>';
        return h + '<label>Indicaciones generales (opcional)<textarea name="indicaciones" maxlength="600" rows="2">' + esc(d.indicaciones) + "</textarea></label>";
      }
      return h + '<label>Motivo<input name="motivo" maxlength="200" value="' + esc(d.motivo) + '"></label><label>Valoración<textarea name="valoracion" maxlength="2000" rows="4">' + esc(d.valoracion) + '</textarea></label><label>Plan<textarea name="plan" maxlength="1000" rows="3">' + esc(d.plan) + "</textarea></label>";
    }
    function lee() {
      const f = E.flujo; if (!f) return; const d = f.d, el = $("#flujo"), v = (n) => { const e = el.querySelector('[name="' + n + '"]'); return e ? (e.type === "checkbox" ? e.checked : e.value) : undefined; };
      ["peso", "talla", "cintura", "grasa", "motivo", "nota", "plan", "valoracion", "privada", "indicaciones"].forEach((k) => { const x = v(k); if (x !== undefined) d[k] = x; });
      const ap = v("aplica"); if (ap !== undefined) d.aplica = ap; const at = v("atendida"); if (at !== undefined) f.atendida = at;
      if (d.signos) { ["ta", "fc", "temp", "spo2"].forEach((k) => { const x = v(k); if (x !== undefined) d.signos[k] = x; }); const sp = v("speso"); if (sp !== undefined) d.signos.peso = sp; }
      if (d.meds) d.meds.forEach((m, i) => { const x = v("ind" + i); if (x !== undefined) m.indicacion = x; });
      const am = v("amano"); if (am !== undefined) d.aMano = am; const bq = v("busca"); if (bq !== undefined) d.busca = bq;
    }
    function armaCuerpo() {
      const f = E.flujo, d = f.d, a = f.area, t = (x) => String(x || "").trim();
      if (a === "nutricion") return { peso: num(d.peso), talla: num(d.talla), cintura: num(d.cintura), grasa: num(d.grasa), nota: t(d.nota), plan: t(d.plan) };
      if (a === "odontologia") return { motivo: t(d.motivo), dientes: d.dientes, tratamiento: d.tratamiento, nota: t(d.nota) };
      if (a === "psicologia") return { escalas: d.aplica ? { phq9: suma0(d.phq), gad7: suma0(d.gad), phq_9: d.phq[8] } : null, nota: t(d.nota) };
      if (a === "medicina") return { signos: { ta: t(d.signos.ta), fc: num(d.signos.fc), temp: num(d.signos.temp), peso: num(d.signos.peso), spo2: num(d.signos.spo2) }, motivo: t(d.motivo), dx: d.dx, nota: t(d.nota) };
      return { motivo: t(d.motivo), valoracion: t(d.valoracion), plan: t(d.plan) };
    }
    function valida() {
      const f = E.flujo, d = f.d, a = f.area, paso = pasosDe(a)[f.paso];
      if (a === "nutricion" && paso === "Medidas") { const p = num(d.peso); if (p == null || p < 2 || p > 400) return "Escribe el peso en kilos."; if (d.talla !== "" && (num(d.talla) == null || num(d.talla) < 40 || num(d.talla) > 250)) return "La talla va en centímetros."; }
      if (a === "medicina" && paso === "Signos vitales" && d.signos.ta && !/^\d{2,3}\/\d{2,3}$/.test(String(d.signos.ta).trim())) return "Escribe la presión como 120/80.";
      if (a === "psicologia" && paso === "Escalas" && d.aplica && (suma0(d.phq) == null || suma0(d.gad) == null)) return "Faltan respuestas en las escalas. Puedes quitar la casilla si hoy no se aplican.";
      if (a === "psicologia" && paso === "Nota de la sesión" && !String(d.nota).trim()) return "Escribe la nota de la sesión.";
      if (!PASOS[a] && paso === "Valoración" && !String(d.valoracion).trim()) return "Escribe la valoración.";
      return "";
    }
    function pintaFlujo() {
      const el = $("#flujo"), f = E.flujo; if (!f) { el.hidden = true; el.innerHTML = ""; document.body.classList.remove("con-flujo"); return; }
      const P = pasosDe(f.area), ult = f.paso === P.length - 1;
      el.hidden = false; document.body.classList.add("con-flujo");
      el.innerHTML = '<div class="flujo-cab"><button class="btn chico" data-a="x-cierra" aria-label="Cerrar">✕</button><div class="pasos">' + P.map((_, i) => '<i class="' + (i < f.paso ? "hecho" : i === f.paso ? "ahora" : "") + '"></i>').join("") + '</div><span class="mini">' + (f.paso + 1) + " de " + P.length + '</span></div><div class="flujo-cuerpo">' + cuerpoFlujo() + '</div><div class="flujo-pie"><button class="btn" data-a="x-atras"' + (f.paso === 0 ? " disabled" : "") + ">Atrás</button>" + '<button class="btn pri" data-a="' + (ult ? "x-guarda" : "x-sig") + '">' + (ult ? "Guardar en el expediente" : "Siguiente") + "</button></div>";
    }
    async function guarda() {
      const f = E.flujo, a = f.area, d = f.d, cuerpo = armaCuerpo();
      const base = { paciente_id: f.pid, area: a, cita_id: f.cita || null };
      // Primero la receta: si choca con una alergia, no se guarda nada.
      if (a === "medicina" && d.meds.length) {
        const choca = [...new Set(d.meds.flatMap((m) => alergiaMed(m).map((x) => x.nombre)))];
        if (choca.length) { f.error = "No se guardó: el paciente es alérgico a " + choca.join(", ") + "."; f.paso = pasosDe(a).indexOf("Receta"); return pintaFlujo(); }
        await API.escribeNota({ ...base, tipo: "receta", cuerpo: { medicamentos: d.meds.map((m) => ({ clave: m.clave || "", nombre: m.nombre, indicacion: String(m.indicacion || "").trim() })), indicaciones: String(d.indicaciones || "").trim() } });
      }
      await API.escribeNota({ ...base, tipo: "consulta", cuerpo });
      if (a === "psicologia" && String(d.privada).trim()) await API.escribeNota({ ...base, tipo: "nota", privada: true, cuerpo: { nota: String(d.privada).trim() } });
      if (f.cita && f.atendida) { await API.estadoCita(f.cita, "atendida"); await X.cargaHoy(); await X.cargaCitasPac(); }
      E.flujo = null; pintaFlujo(); await recarga(); X.pinta(); toast("Guardado en el expediente.");
    }

    /* ---------- hojas ---------- */
    function hojaCorrige(nid) {
      const n = notasDe().find((x) => x.id === nid); if (!n) return;
      abreHoja('<h2>Corregir nota</h2><p class="sub">La nota original se queda como está. La corrección aparece debajo, con tu nombre y la hora.</p><div class="tarjeta"><p class="mini">' + esc(fh(n.creado)) + "</p><p>" + esc(textoNota(n)) + '</p></div><label>Qué se corrige<textarea name="nota" required minlength="3" maxlength="2000" rows="4"></textarea></label>' + pie("Guardar corrección"),
        async () => { if (val("nota").length < 3) return toast("Escribe la corrección."); await API.escribeNota({ paciente_id: E.pac, area: E.area, tipo: "correccion", corrige_a: nid, cuerpo: { nota: val("nota") } }); cierraHoja(); await recarga(); X.pinta(); toast("Corrección guardada."); });
    }
    function hojaAlergia(pid) {
      abreHoja('<h2>Registrar alergia</h2><label>Tipo<select name="tipo"><option value="medicamento">Medicamento</option><option value="alimento">Alimento</option><option value="otro">Otra</option></select></label>' +
        '<label data-solo="medicamento">Grupo<select name="grupo">' + Object.entries(GRUPOS).map(([k, t]) => '<option value="' + k + '">' + esc(t) + "</option>").join("") + '<option value="">Otro medicamento</option></select></label><p class="mini" data-solo="otro-med" hidden>Fuera de estas familias, la receta sólo la detecta si el medicamento lleva este mismo nombre. Escribe el nombre genérico.</p>' +
        '<label data-solo="alimento" hidden>Grupo<select name="grupoal">' + window.HFAlergenos.CLAVES.map((k) => '<option value="' + k + '">' + esc(window.HFAlergenos.nombre(k)) + "</option>").join("") + '<option value="">Otro alimento</option></select></label><p class="mini" data-solo="otro-al" hidden>Fuera de estos 8 grupos, el menú sólo lo detecta si el alimento o un ingrediente lleva este nombre. Escríbelo como se llama el alimento.</p>' +
        '<label>Nombre<input name="nombre" maxlength="80" placeholder="Por ejemplo: ajonjolí"></label><label>Nota (opcional)<input name="nota" maxlength="200" placeholder="Qué le pasa, desde cuándo"></label><p class="mini">Una alergia no se borra: si fue un error, se quita con el motivo y queda registrado quién lo hizo.</p>' + pie("Registrar"),
        async () => {
          const tipo = val("tipo"), gal = tipo === "alimento" ? val("grupoal") : "", grupo = tipo === "medicamento" ? val("grupo") : "", nombre = grupo ? GRUPOS[grupo] : gal ? window.HFAlergenos.nombre(gal) : val("nombre"), clave = grupo || gal || slug(nombre);
          if (!nombre || nombre.length < 2 || clave.length < 2) return toast("Escribe a qué es alérgico.");
          await API.agregaAlergia(pid, { tipo, clave, nombre, nota: val("nota") }); cierraHoja(); E.alergias = await API.alergias(pid); X.pinta(); toast("Alergia registrada.");
        });
      sincronizaAlergia();
    }
    function sincronizaAlergia() { const f = $("#hform"); if (!f || !f.elements.grupo) return; const tipo = f.elements.tipo.value, med = tipo === "medicamento", ali = tipo === "alimento", g = f.elements.grupo.value, ga = f.elements.grupoal.value;
      f.querySelector('[data-solo="medicamento"]').hidden = !med; f.querySelector('[data-solo="alimento"]').hidden = !ali; f.elements.nombre.closest("label").hidden = (med && !!g) || (ali && !!ga);
      f.querySelector('[data-solo="otro-med"]').hidden = !(med && !g); f.querySelector('[data-solo="otro-al"]').hidden = !(ali && !ga); }
    function hojaRetira(aid) {
      const a = E.alergias.find((x) => x.id === aid); if (!a) return;
      abreHoja("<h2>Quitar alergia a " + esc(a.nombre) + '</h2><p class="sub">Queda en el historial quién la quitó, cuándo y por qué.</p><label>Motivo<input name="motivo" required minlength="3" maxlength="200" placeholder="Por ejemplo: se registró en el paciente equivocado"></label>' + pie("Quitar"),
        async () => { if (val("motivo").length < 3) return toast("Escribe el motivo."); await API.retiraAlergia(aid, val("motivo")); cierraHoja(); E.alergias = await API.alergias(E.pac); X.pinta(); toast("Alergia quitada."); });
    }
    async function imprime(nid) {
      const n = notasDe().find((x) => x.id === nid); if (!n) return;
      const yo = (S.equipo || []).find((p) => p.nombre === n.autor_nombre) || {}, p = X.paciente(E.pac), c = n.cuerpo;
      const w = window.open("", "_blank"); if (!w) return toast("Tu navegador bloqueó la ventana. Permite ventanas emergentes para imprimir.");
      await API.registra(E.pac, E.area, "imprimir").catch(() => {});
      w.document.write('<!doctype html><html lang="es"><meta charset="utf-8"><title>Receta</title><style>body{font:15px/1.5 system-ui,sans-serif;color:#0d1530;margin:40px;max-width:680px}h1{font-size:20px;margin:0}small{color:#5a6584}.l{border-top:1px solid #d5dbea;margin:16px 0}li{margin:6px 0}.f{margin-top:60px;border-top:1px solid #0d1530;width:240px;padding-top:6px;text-align:center}</style>' +
        "<h1>" + esc(n.autor_nombre) + "</h1><small>" + esc(yo.especialidad || "") + (yo.cedula ? " · Cédula profesional " + esc(yo.cedula) : " · Cédula profesional: falta registrarla en Ajustes › Equipo") + "<br>" + esc((S.cuenta && S.cuenta.nombre) || "") + '</small><div class="l"></div><p><b>Paciente:</b> ' + esc(p.nombre) + "<br><b>Fecha:</b> " + esc(fechaC(diaDe(n.creado))) + " " + new Date(n.creado).getFullYear() + "</p>" +
        (E.alergias.length ? "<p><b>Alergias:</b> " + esc(E.alergias.map((a) => a.nombre).join(", ")) + "</p>" : "") + "<ol>" + (c.medicamentos || []).map((m) => "<li><b>" + esc(m.nombre) + "</b><br>" + esc(m.indicacion || "") + "</li>").join("") + "</ol>" + (c.indicaciones ? "<p>" + esc(c.indicaciones) + "</p>" : "") + '<div class="f">Firma</div><script>print()<\/script></html>');
      w.document.close();
    }
    async function sube(input) {
      const a = input.files && input.files[0]; input.value = ""; if (!a) return;
      if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(a.type)) return toast("Sube un PDF o una foto (JPG, PNG o WebP).");
      if (a.size > 10485760) return toast("El archivo pesa más de 10 MB.");
      toast("Subiendo…"); await API.subeArchivo(E.pac, E.area, a); await recarga(); X.pinta(); toast("Archivo guardado.");
    }
    async function abreArchivo(fid) {
      const f = ((E.datos && E.datos.archivos) || []).find((x) => x.id === fid); if (!f) return;
      const url = await API.abreArchivo(E.pac, E.area, f.ruta); await recarga(); X.pinta();
      if (!url) return toast("En la demostración los archivos de ejemplo no se abren.");
      window.open(url, "_blank", "noopener");
    }

    /* ---------- clics ---------- */
    async function clic(a, b, id) {
      const f = E.flujo, d = f && f.d;
      switch (a) {
        case "x-area": await cambiaArea(b.dataset.v); return true;
        case "x-inicia": inicia(E.pac, b.dataset.v, b.dataset.cita); return true;
        case "x-corrige": hojaCorrige(id); return true;
        case "x-imprime": await imprime(id); return true;
        case "x-alergia": hojaAlergia(id); return true;
        case "x-retira": hojaRetira(id); return true;
        case "x-archivo": await abreArchivo(id); return true;
        case "x-sube": return true;
        case "x-cierra": if (confirm("¿Salir sin guardar? Lo escrito en esta consulta se pierde.")) { E.flujo = null; pintaFlujo(); } return true;
        case "x-atras": lee(); f.error = ""; f.paso = Math.max(0, f.paso - 1); pintaFlujo(); $("#flujo .flujo-cuerpo").scrollTop = 0; return true;
        case "x-sig": { lee(); const e = valida(); if (e) { f.error = e; return pintaFlujo(), true; } f.error = ""; f.paso++; pintaFlujo(); $("#flujo .flujo-cuerpo").scrollTop = 0; return true; }
        case "x-guarda": lee(); b.disabled = true; try { await guarda(); } catch (e) { if (E.flujo) { E.flujo.error = errorBonito(e); pintaFlujo(); } } return true;
        case "x-mas": { lee(); const k = b.dataset.k, v = num(d[k]) || 0, paso = Number(b.dataset.v); d[k] = Math.max(0, Math.round((v + paso) * 10) / 10); pintaFlujo(); return true; }
        case "x-pincel": lee(); d.pincel = b.dataset.v; pintaFlujo(); return true;
        case "x-diente": { lee(); const n = b.dataset.n; if (d.pincel === "sano") delete d.dientes[n]; else d.dientes[n] = d.dientes[n] === d.pincel ? undefined : d.pincel; if (!d.dientes[n]) delete d.dientes[n]; const sc = $("#flujo .odonto").scrollLeft; pintaFlujo(); $("#flujo .odonto").scrollLeft = sc; return true; }
        case "x-sugiere": lee(); Object.entries(d.dientes).forEach(([n, e]) => { if (SUGIERE[e] && !d.tratamiento.some((t) => t.diente === String(n) && t.proc === SUGIERE[e])) d.tratamiento.push({ diente: String(n), proc: SUGIERE[e], hecho: false }); }); pintaFlujo(); return true;
        case "x-agrega-t": { lee(); const el = $("#flujo"), proc = el.querySelector('[name="proc"]').value, pieza = el.querySelector('[name="pieza"]').value.trim(); if (pieza && !FILAS_FDI.flat().includes(Number(pieza))) { f.error = "La pieza va con su número de dos cifras, como 16 o 46."; return pintaFlujo(), true; } f.error = ""; d.tratamiento.push({ diente: pieza, proc, hecho: false }); pintaFlujo(); return true; }
        case "x-quita-t": lee(); d.tratamiento.splice(Number(b.dataset.i), 1); pintaFlujo(); return true;
        case "x-hecho": d.tratamiento[Number(b.dataset.i)].hecho = b.checked; return true;
        case "x-esc": lee(); f.error = ""; d[b.dataset.e][Number(b.dataset.i)] = Number(b.dataset.v); pintaFlujo(); return true;
        case "x-dx": { lee(); const c = CIE10.find((x) => x[0] === b.dataset.v); if (c) d.dx.push({ clave: c[0], nombre: c[1] }); d.busca = ""; pintaFlujo(); return true; }
        case "x-dx-q": lee(); d.dx = d.dx.filter((x) => x.clave !== b.dataset.v); pintaFlujo(); return true;
        case "x-agrega-m": {
          lee(); const el = $("#flujo"), k = el.querySelector('[name="med"]').value, M = (E.meds || []).find((m) => m.clave === k), m = M ? { clave: M.clave, nombre: M.nombre } : d.aMano.trim() ? { clave: "", nombre: d.aMano.trim() } : null;
          if (!m) { f.error = "Elige un medicamento o escríbelo."; return pintaFlujo(), true; }
          const c = alergiaMed(m); if (c.length) { f.error = "No se puede recetar " + m.nombre + ": el paciente es alérgico a " + c.map((x) => x.nombre).join(", ") + "."; return pintaFlujo(), true; }
          f.error = ""; d.meds.push({ ...m, indicacion: "" }); d.aMano = ""; pintaFlujo(); return true;
        }
        case "x-quita-m": lee(); d.meds.splice(Number(b.dataset.i), 1); pintaFlujo(); return true;
      }
      return false;
    }
    document.addEventListener("change", (ev) => {
      const t = ev.target;
      if (t.dataset && t.dataset.a === "x-sube") { sube(t).catch((e) => toast(errorBonito(e))); return; }
      if (t.name === "aplica" && E.flujo) { lee(); pintaFlujo(); return; }
      if (t.closest && t.closest("#hform") && (t.name === "tipo" || t.name === "grupo" || t.name === "grupoal")) sincronizaAlergia();
    });
    document.addEventListener("input", (ev) => {
      const t = ev.target; if (!E.flujo || t.dataset.a !== "x-busca") return;
      E.flujo.d.busca = t.value; const pos = t.selectionStart; lee(); pintaFlujo(); const n = $('#flujo [data-a="x-busca"]'); n.focus(); n.setSelectionRange(pos, pos);
    });
    return { abre, olvida, seccion, clic, inicia, citaDeHoy, soyDe, estado: E, abierto: () => !!E.flujo, conMenus: (m) => { MENUS = m; } };
  };
})();
