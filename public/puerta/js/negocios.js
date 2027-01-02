/* Nuvoor · puerta única: entrar, escoger negocio, invitaciones, equipo y «mis datos».
   Regla: quien tiene un solo negocio entra directo; quien fue invitado ve sólo el suyo. */
"use strict";
let SV = null, NEG = [], INV = [], EQ = null, LIGA = new URLSearchParams(location.search);
const ROL = { admin: "Administrador|Administrator|Administrateur|Administrador", dueno: "Dueño|Owner|Propriétaire|Proprietário", ventas: "Ventas|Sales|Ventes|Vendas", diseno: "Diseño|Design|Design|Design", produccion: "Producción|Production|Production|Produção", gerente: "Gerente|Manager|Gérant|Gerente", mesero: "Mesero|Waiter|Serveur|Garçom", cajero: "Caja|Cashier|Caisse|Caixa", cocina: "Cocina|Kitchen|Cuisine|Cozinha" };
const rolN = (r) => T(ROL[r] || r || ""), marcoE = (t, s, cuerpo, pie) => `<div class="alta">${cabeza()}<div class="al-in uno"><section class="al-q mov-paso"><div class="g-t"><h1 tabindex="-1">${t}</h1>${s ? `<p>${s}</p>` : ""}</div>${cuerpo}</section></div><div class="al-pie"><footer class="g-pie">${pie}</footer></div></div>`;
const pon1 = (id, t) => { const e = document.getElementById(id); if (e) e.textContent = t; };
const sisN = (s) => "Nuvoor " + ((SISTEMAS[SV.SIS[s]] || {}).n || { salud: "Health" }[s] || s), abierto = (n) => n.plan !== "ninguno" && n.estado === "activa" && (!n.vence || new Date(n.vence) > new Date()), dias = (n) => Math.max(0, Math.ceil((new Date(n.vence) - Date.now()) / 864e5));

VISTAS.espera = () => `<div class="por"><div class="por-c mov-aparece"><img src="../marca/n-512.png" alt=""><i class="pal" role="img" aria-label="Nuvoor"></i><p role="status">${T("Abriendo…|Opening…|Ouverture…|Abrindo…")}</p></div></div>`;
VISTAS.falla = () => marcoE(T("No se pudo abrir|It did not open|Impossible d’ouvrir|Não foi possível abrir"), S.porque || "", "", btn("reintenta", T("Intentar otra vez|Try again|Réessayer|Tentar de novo"), { c: "pri" }) + (SV && SV.correo() ? btn("sale", T("Salir|Sign out|Se déconnecter|Sair")) : ""));
A.reintenta = () => location.reload();

/* ---- entrar con una cuenta que ya existe ---- */
VISTAS.entrar = () => { const m = S.modo || "pw", g = `<button type="button" class="btn g todo" data-a="google" id="v-google">${GOOGLE}<span>${T("Continuar con Google|Continue with Google|Continuer avec Google")}</span></button>`;
  return marcoE(T("Entra a Nuvoor|Sign in to Nuvoor|Connexion à Nuvoor"), T("Con el mismo correo entras a todos tus negocios.|The same email opens all your businesses.|Le même courriel ouvre tous vos commerces."),
  `<form class="tj forma" id="fEnt" novalidate>${m === "cod2" ? `<p>${T("Si ese correo tiene cuenta, le llegó un código. Escríbelo aquí.|If that email has an account, a code is on its way. Type it here.|Si ce courriel a un compte, un code arrive. Inscrivez-le ici.|Se esse e-mail tem conta, um código chegou. Digite aqui.")} <b>${esc(S.a.correo)}</b></p>` : campo("eMail", "Correo electrónico|Email|Courriel", S.a.correo, { ty: "email", im: "email", k: "correo", ac: "username", m: 120, p: "tu@negocio.com|you@business.com|vous@commerce.com" })}${m === "pw" ? `<label class="campo"><span>${T("Contraseña|Password|Mot de passe")}</span><span class="pw"><input id="fPw" type="password" autocomplete="current-password" maxlength="72"><button type="button" class="ib" data-a="ve-pw" aria-label="${T("Mostrar u ocultar|Show or hide|Afficher ou masquer")}">${ic("ojo")}</button></span></label>` : m === "cod2" ? campo("eCod", "Código del correo|Code from the email|Code reçu", "", { im: "numeric", k: "nada", m: 10, ac: "one-time-code" }) : ""}<small class="err" id="e-ent" role="alert"></small>
  <button type="submit" class="btn pri g todo" id="bEnt"><span>${m === "cod" ? T("Mandarme un código|Email me a code|M’envoyer un code") : T("Entrar|Sign in|Se connecter")}</span></button><button type="button" class="lig" data-a="modoE" data-x="${m === "pw" ? "cod" : "pw"}">${m === "pw" ? T("Entrar con un código por correo|Sign in with an emailed code|Me connecter avec un code par courriel") : T("Entrar con mi contraseña|Sign in with my password|Me connecter avec mon mot de passe")}</button></form>${CON_GOOGLE ? g : ""}
  ${aviso(`<b>${T("¿Te invitó tu jefe?|Did your boss invite you?|Votre patron vous a invité?")}</b> ${T("Entra aquí con tu propio correo. Nuvoor ya sabe en qué negocio trabajas y abre tu menú.|Sign in here with your own email. Nuvoor already knows where you work and opens your menu.|Connectez-vous ici avec votre propre courriel. Nuvoor sait déjà où vous travaillez et ouvre votre menu.")}`)}`,
  btn("portada", T("Atrás|Back|Retour")) + btn("empieza", T("Crear una cuenta|Create an account|Créer un compte"))); };
A.modoE = (k) => { S.modo = k; pinta(true); };
document.addEventListener("submit", (e) => { e.preventDefault(); if (e.target.id === "fEnt") entraYa(); if (e.target.id === "fClave") ponClave(); if (e.target.id === "fInv") invita(); });
const entraYa = () => ocupa("bEnt", T("Un momento…|One moment…|Un instant…"), async () => {
  const m = S.modo || "pw", c = S.a.correo; pon1("e-ent", ""); const mal = (t) => pon1("e-ent", T(t));
  try {
    if (m === "cod2") { const k = $("#eCod").value.replace(/\D/g, ""); if (!/^\d{6,10}$/.test(k)) return mal("Escribe el código completo.|Enter the whole code.|Inscrivez le code complet."); await SV.confirma(c, k); return await trasEntrar(); }
    if (!correoOk(c)) return mal("Escribe un correo completo.|Enter a full email address.|Inscrivez un courriel complet.");
    if (m === "cod") { await SV.mandaCodigo(c); S.modo = "cod2"; return pinta(true); }
    const w = $("#fPw").value; if (!w) return mal("Escribe tu contraseña.|Enter your password.|Inscrivez votre mot de passe."); await SV.entra(c, w); await trasEntrar();
  } catch (e) { if (e.message === "SIN_CONFIRMAR") { try { await SV.mandaCodigo(c); } catch (x) { } S.modo = "cod2"; pinta(true); return pon1("e-ent", T("Falta confirmar tu correo. Te mandamos un código.|Your email is not confirmed yet. We sent you a code.|Votre courriel n’est pas confirmé. Un code a été envoyé.|Falta confirmar seu e-mail. Enviamos um código.")); } pon1("e-ent", e.message === "El correo o la contraseña no coinciden." ? T("El correo o la contraseña no coinciden.|The email or password does not match.|Le courriel ou le mot de passe ne correspond pas.|O e-mail ou a senha não confere.") : falla(e)); }
});
A.sale = async () => { A.cierra(); await SV.sale(); olvida(); location.replace("./"); };
A.deNuevo = () => { olvida(); if (SV.correo()) return A.sale(); const t = S.tema; S = nuevoS(); S.tema = t; pinta(true); };

/* ---- con la sesión abierta: a dónde va esta persona ---- */
async function trasEntrar() {
  const elige = LIGA.get("elige") === "1", quiere = LIGA.get("cuenta"), lig = LIGA.get("invitacion");
  INV = (await SV.invitacionesMias()) || []; if (lig) INV.sort((x) => (x.id === lig ? -1 : 0));
  if (INV.length && !S.noInv) { S.parte = "invitado"; return pinta(true); }
  NEG = (await SV.empresas()).filter((n) => !n.guardado || elige); ordena();
  if (!NEG.length) return sigueAlta();
  const uno = quiere ? NEG.find((n) => n.id === quiere) : NEG.length === 1 ? NEG[0] : null;
  if (uno && uno.completa && abierto(uno) && !elige && !uno.varios) return abre(uno);
  if (uno && !uno.completa && uno.rol === "admin" && !uno.personal) return terminaAlta(uno);
  S.parte = "negocios"; pinta(true);
}
const ordena = () => NEG.sort((x, y) => (x.guardado ? 1 : 0) - (y.guardado ? 1 : 0) || (y.activa ? 1 : 0) - (x.activa ? 1 : 0) || x.nombre.localeCompare(y.nombre));
async function abre(n, sis) { const q = espera(T("Abriendo|Opening|Ouverture de|Abrindo") + " " + esc(n.nombre) + "…"); try { location.replace(await SV.destino(n, sis)); } catch (e) { q(); error(falla(e)); } }
/* cuenta sin negocio: sigue donde se quedó, aquí o en otro aparato */
async function sigueAlta() {
  const a = S.a, antes = a.persona; if (!a.sis) retoma(await SV.borrador()); a.cta = true; a.correo = SV.correo(); a.via = SV.via() === "google" ? "google" : "correo"; if (!a.persona) a.persona = antes || SV.nombre();
  S.parte = "alta"; S.modo = ""; const f = falta(); S.paso = f ? camino(a).indexOf(f) : camino(a).length - 1; pinta(true);
}
/* negocio que se abrió con el registro de antes y le falta su alta */
async function terminaAlta(n) { const a = S.a; try { const m = await SV.misDatos(n.id); Object.assign(a, SV.respuestas(m)); } catch (e) { } a.nombre = a.nombre || n.nombre; a.sis = a.sis || SV.SIS[n.sis] || ""; S.cuenta = n.id; a.cta = true; a.correo = SV.correo(); S.parte = "alta"; const f = falta(); S.paso = f ? camino(a).indexOf(f) : camino(a).length - 1; pinta(true); }

/* ---- invitación ---- */
VISTAS.invitado = () => { const i = INV[0]; return marcoE(esc(i.negocio), T("Te invitó a trabajar en su Nuvoor.|invited you to work in their Nuvoor.|vous invite à travailler dans son Nuvoor.|convidou você para trabalhar no Nuvoor dele."), `<section class="tj cta-ok"><span class="ok-g">${ic("personal")}</span><div><h2>${rolN(i.rol)}</h2><p>${esc(sisN(i.sistema))} · ${esc(SV.correo())}</p></div></section>${LIGA.get("clave") ? `<form class="tj forma" id="fClave" novalidate><label class="campo"><span>${T("Crea tu contraseña|Create your password|Créez votre mot de passe|Crie sua senha")} <em>${T("opcional|optional|facultatif")}</em></span><span class="pw"><input id="fPw" type="password" autocomplete="new-password" maxlength="72"><button type="button" class="ib" data-a="ve-pw" aria-label="${T("Mostrar u ocultar|Show or hide|Afficher ou masquer")}">${ic("ojo")}</button></span><small class="err" id="e-clave" role="alert"></small><small>${T("Sólo tú la sabes: tu jefe no la ve. Sin contraseña, entras con un código a tu correo.|Only you know it: your boss cannot see it. Without one, you sign in with an emailed code.|Vous seul le connaissez. Sans mot de passe, un code vous est envoyé par courriel.|Só você sabe: seu chefe não vê. Sem senha, você entra com um código no e-mail.")}</small></label></form>` : ""}`, btn("invNo", T("Ahora no|Not now|Plus tard|Agora não")) + btn("invSi", T("Entrar a trabajar|Start working|Commencer|Entrar para trabalhar"), { c: "pri", id: "bInv" })); };
A.invNo = () => { S.noInv = 1; S.parte = "espera"; pinta(); arranca2(); };
A.invSi = () => ponClave();
const ponClave = () => ocupa("bInv", T("Entrando…|Signing in…|Connexion…|Entrando…"), async () => {
  const w = $("#fPw") ? $("#fPw").value : ""; pon1("e-clave", ""); if (w && w.length < 8) return pon1("e-clave", T("Usa al menos 8 caracteres.|Use at least 8 characters.|Utilisez au moins 8 caractères."));
  try { if (w) await SV.ponClave(w); const r = await SV.acepta(INV[0].id); olvida(); location.replace(await SV.destino({ id: r.cuenta, sis: r.sistema, activa: false })); } catch (e) { error(falla(e)); }
});

/* ---- mis negocios ---- */
VISTAS.negocios = () => marcoE(NEG.length > 1 ? T("Tus negocios|Your businesses|Vos commerces|Seus negócios") : T("Tu negocio|Your business|Votre commerce"), esc(SV.correo()),
  `<div class="negs">${NEG.map((n, i) => { const d = n.rol === "admin" && !n.personal, ab = abierto(n), lis = n.varios || [n.sis]; return `<section class="tj neg${n.guardado ? " gua" : ""}"><div class="leg-t"><i class="mini">${NN.de((SISTEMAS[SV.SIS[n.sis]] || { d: ["caja"] }).d[0])}</i><span class="crece"><b>${esc(n.nombre)}</b><small>${esc(sisN(n.sis))} · ${rolN(n.rol)}</small></span>${n.guardado ? eti(T("Guardado|Kept|Conservé|Guardado")) : !n.completa ? eti(T("Faltan datos|Details missing|Données manquantes|Faltam dados"), "a") : ab ? (n.plan === "prueba" ? eti(T("Prueba|Trial|Essai|Teste") + ": " + dias(n) + " " + T("días|days|jours|dias")) : "") : eti(T("Sin plan activo|No active plan|Sans forfait actif|Sem plano ativo"), "r")}</div><div class="neg-b">${n.guardado ? `<p class="ch">${T("Aquí siguen tus datos de antes de cambiar de sistema.|Your data from before the system change stays here.|Vos données d’avant le changement restent ici.|Seus dados de antes da mudança continuam aqui.")}</p>` : !n.completa && d ? btn("termina", T("Terminar mi alta|Finish sign-up|Terminer l’inscription|Terminar meu cadastro"), { x: i, c: "pri" }) : lis.map((s) => btn("abreN", T("Abrir|Open|Ouvrir") + (lis.length > 1 ? " " + sisN(s).slice(7) : ""), { x: i, y: s, c: "pri" })).join("")}${d && n.completa && !n.guardado ? btn("misDatos", T("Mis datos|My details|Mes données|Meus dados"), { x: i }) + btn("equipo", T("Equipo|Team|Équipe|Equipe"), { x: i }) + btn("plan", T("Plan|Plan|Forfait|Plano"), { x: i }) : ""}</div></section>`; }).join("")}</div>`,
  btn("sale", T("Salir|Sign out|Se déconnecter|Sair")) + (NEG.some((n) => n.rol === "admin" && !n.personal) ? btn("otroNeg", T("Abrir otro negocio|Open another business|Ouvrir un autre commerce|Abrir outro negócio"), { i: "suma" }) : ""));
A.abreN = (i, s) => { const n = NEG[i]; if (!abierto(n) && n.rol !== "admin") return error(T("El plan de este negocio está suspendido. Avísale al dueño.|This business’s plan is suspended. Tell the owner.|Le forfait est suspendu. Avisez le propriétaire.|O plano deste negócio está suspenso. Avise o dono.")); if (!abierto(n) && !n.personal) return A.plan(i); abre(n, s); };
A.plan = (i) => { location.href = "../acceso.html?gestion=1&cuenta=" + encodeURIComponent(NEG[i].id); }; A.termina = (i) => { S.a = nuevoS().a; S.a.idioma = S.idi || 0; terminaAlta(NEG[i]); };
A.negocios = async () => { S.edita = ""; S.otro = 0; S.modo = ""; S.cuenta = ""; S.vuelve = ""; S.parte = "espera"; pinta(); try { NEG = (await SV.empresas()); ordena(); S.parte = "negocios"; } catch (e) { S.porque = falla(e); S.parte = "falla"; } pinta(true); };
/* otro negocio con la misma cuenta: ya no se repite idioma, edad ni documentos */
A.otroNeg = async () => { const n = NEG.find((x) => x.rol === "admin" && !x.personal && !x.guardado) || NEG.find((x) => x.rol === "admin"), q = espera(T("Un momento…|One moment…|Un instant…")); try { const m = await SV.misDatos(n.id), v = SV.respuestas(m), a = nuevoS().a; Object.assign(a, { idioma: v.idioma, idOk: v.idOk, persona: v.persona, tel: v.tel, cta: true, correo: SV.correo(), via: SV.via(), edadYa: !(m.faltan || []).includes("nacimiento"), acepta: Object.fromEntries(Object.keys(OPC.documentos).map((k) => [k, OPC.documentos[k].version])) }); S.a = a; S.cuenta = ""; S.edita = ""; S.otro = 1; S.parte = "alta"; S.paso = Math.max(0, camino(a).indexOf(falta(a))); q(); pinta(true); } catch (e) { q(); error(falla(e)); } };

/* ---- mis datos ---- */
A.misDatos = async (i) => { const n = NEG[i], q = espera(T("Abriendo…|Opening…|Ouverture…")); try { const m = await SV.misDatos(n.id), a = nuevoS().a; Object.assign(a, SV.respuestas(m), { cta: true, correo: SV.correo(), edadYa: !(m.faltan || []).includes("nacimiento"), acepta: Object.fromEntries(Object.keys(OPC.documentos).map((k) => [k, OPC.documentos[k].version])) }); S.a = a; S.edita = n.id; S.otro = 0; S.cuenta = n.id; S.sis0 = a.sis; S.fijo = !m.puede_cambiar_sistema; S.paisFijo = !!m.pais_fijo; S.vuelve = ""; S.parte = "alta"; const f = falta(a); S.vuelve = f ? "listo" : ""; S.paso = f ? camino(a).indexOf(f) : camino(a).length - 1; q(); pinta(true); } catch (e) { q(); error(falla(e)); } };
async function guardaEdita() {
  const a = S.a, d = SV.datos({ ...a, giroTexto: giroTexto(arma(a)) }, {}), cambia = a.sis !== S.sis0;
  if (cambia && !S.seguro) return hoja(T("¿Cambiar de sistema?|Change system?|Changer de système?|Mudar de sistema?"), "", `<p>${T("Se abre|This opens|Cela ouvre|Será aberto")} <b>${esc(sisN(SV.PRO[a.sis]))}</b> ${T("con los días de prueba que te quedan. Lo que ya capturaste se queda guardado en el sistema anterior y puedes regresar.|with the trial days you have left. What you entered stays in the previous system and you can go back.|avec les jours d’essai restants. Vos données restent dans l’ancien système et vous pouvez y revenir.|com os dias de teste que restam. O que você já registrou fica guardado no sistema anterior e você pode voltar.")}</p>`, btn("cierra", T("No|No|Non")) + btn("cambiaSi", T("Sí, cambiar|Yes, change|Oui, changer|Sim, mudar"), { c: "pri" }));
  const q = espera(T("Guardando…|Saving…|Enregistrement…|Salvando…")); S.seguro = 0;
  try { if (cambia) { const r = await SV.cambiaSistema(S.edita, d); marcaNuevo(r.cuenta, a); location.replace(await SV.destino({ id: r.cuenta, sis: r.sistema, activa: true })); return; } delete d.sistema; await SV.guardaDatos(S.edita, d); q(); await A.negocios(); toast(T("Datos guardados|Details saved|Données enregistrées|Dados salvos")); } catch (e) { q(); error(falla(e)); }
}
A.cambiaSi = () => { A.cierra(); S.seguro = 1; guardaEdita(); };

/* ---- equipo ---- */
A.equipo = async (i) => { const n = NEG[i], q = espera(T("Abriendo…|Opening…|Ouverture…")); try { EQ = { n, d: await SV.equipo(n.id) }; S.parte = "equipo"; q(); pinta(true); } catch (e) { q(); error(falla(e)); } };
const PUES = { taller: ["ventas", "diseno", "produccion", "admin"], tiendita: ["admin"] };
VISTAS.equipo = () => { const { n, d } = EQ, L = PUES[n.sis], lleno = d.limite > 0 && d.usados + d.pendientes >= d.limite, fila = (ini, b, s, x) => `<div class="fp"><span class="mini ico g">${ic("personal")}</span><span class="fp-t"><b>${b}</b><small>${s}</small></span>${x}</div>`;
  return marcoE(T("Equipo de|Team at|Équipe de|Equipe de") + " " + esc(n.nombre), T("Cada quien entra con su propio correo y sólo ve este negocio.|Everyone signs in with their own email and only sees this business.|Chacun se connecte avec son courriel et ne voit que ce commerce.|Cada pessoa entra com o próprio e-mail e só vê este negócio."),
  `<section class="tj"><div class="filas">${d.equipo.map((p) => fila("", esc(p.nombre), rolN(p.rol) + " · " + esc(p.correo), p.yo ? eti(T("Tú|You|Vous")) : btn("quitaE", T("Quitar|Remove|Retirer|Remover"), { x: p.usuario, c: "ch" }))).join("")}${d.invitados.map((p) => fila("", esc(p.nombre || p.correo), rolN(p.rol) + " · " + esc(p.correo), `<span class="eq-b">${eti(p.vencida ? T("Vencida|Expired|Expirée") : T("Pendiente|Pending|En attente|Pendente"), p.vencida ? "r" : "a")}${btn("cancelaE", T("Cancelar|Cancel|Annuler"), { x: p.id, c: "ch" })}</span>`)).join("")}</div></section>
  ${!L ? aviso(T("En Restaurant invitas a tu gente desde Personal, con su puesto y su PIN.|In Restaurant you invite people from Staff, with their role and PIN.|Dans Restaurant, invitez votre équipe depuis Personnel, avec leur poste et leur NIP.|No Restaurant você convida sua equipe em Personal, com cargo e PIN.")) + btn("abreR", T("Abrir Restaurant|Open Restaurant|Ouvrir Restaurant|Abrir Restaurant"), { c: "g todo" }) : lleno ? aviso(T("Tu plan ya no tiene lugar para más personas.|Your plan has no room for more people.|Votre forfait est complet.|Seu plano não tem lugar para mais pessoas."), "a") : `<form class="tj forma" id="fInv" novalidate><h2>${T("Invitar a alguien|Invite someone|Inviter quelqu’un|Convidar alguém")}</h2>${campo("iNom", "Nombre|Name|Nom|Nome", "", { k: "nada", m: 80 })}${campo("iMail", "Su correo|Their email|Son courriel|E-mail da pessoa", "", { k: "nada", ty: "email", im: "email", m: 120 })}<label class="campo"><span>${T("Puesto|Role|Poste|Cargo")}</span><select id="iRol">${L.map((r) => `<option value="${r}">${rolN(r)}</option>`).join("")}</select></label><button type="submit" class="btn pri g todo" id="bInvi"><span>${T("Mandar invitación|Send invitation|Envoyer l’invitation|Enviar convite")}</span></button></form>`}
  ${aviso(`<b>${T("En la tableta del local|On the shop tablet|Sur la tablette du commerce|No tablet da loja")}:</b> ${T("tú entras una sola vez y cada quien trabaja con su PIN.|you sign in once and each person works with their PIN.|connectez-vous une seule fois et chacun utilise son NIP.|você entra uma vez só e cada pessoa trabalha com o PIN dela.")}`)}`,
  btn("negocios", T("Atrás|Back|Retour"))); };
A.abreR = () => abre(EQ.n);
const refresca = async () => { EQ.d = await SV.equipo(EQ.n.id); pinta(true); };
const invita = () => ocupa("bInvi", T("Mandando…|Sending…|Envoi…|Enviando…"), async () => { const c = $("#iMail").value.trim().toLowerCase(), x = { correo: c, nombre: $("#iNom").value.trim(), rol: $("#iRol").value }; pon1("e-iMail", ""); if (!correoOk(c)) return pon1("e-iMail", T("Escribe un correo completo.|Enter a full email address.|Inscrivez un courriel complet.")); try { await SV.invita(EQ.n.id, x); await refresca(); toast(T("Invitación enviada|Invitation sent|Invitation envoyée|Convite enviado")); } catch (e) { const t = falla(e); await refresca().catch(() => 0); error(t); } });
A.cancelaE = async (id) => { try { await SV.cancela(id); await refresca(); } catch (e) { error(falla(e)); } };
A.quitaE = (u) => { const p = EQ.d.equipo.find((x) => x.usuario === u); hoja(T("¿Quitar a|Remove|Retirer|Remover") + " " + esc(p.nombre) + "?", "", `<p>${T("Deja de entrar a este negocio en ese momento. Lo que hizo se queda.|They lose access to this business right away. Their work stays.|Cette personne perd l’accès immédiatement. Son travail reste.|A pessoa perde o acesso na hora. O que ela fez fica.")}</p>`, btn("cierra", T("No|No|Non")) + btn("quitaSi", T("Sí, quitar|Yes, remove|Oui, retirer|Sim, remover"), { x: u, c: "pri" })); };
A.quitaSi = async (u) => { A.cierra(); try { await SV.quita(EQ.n.id, u); await refresca(); } catch (e) { error(falla(e)); } };

/* ---- arranque ---- */
async function arranca2() { try { await trasEntrar(); } catch (e) { S.porque = falla(e); S.parte = "falla"; pinta(true); } }
(async function arranca() {
  S.tema = temaDe(); S.parte = "espera"; pinta();
  const C = window.CONFIG || {}; try {
    if (!window.supabase || !C.SUPABASE_URL) throw new Error("failed to fetch");
    const base = new URL("../", location.href).href, app = LIGA.get("app") || (window.MakersPrinter ? "android" : "");
    SV = NuvoorPuerta.crea(window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY), { base, url: C.SUPABASE_URL, llave: C.SUPABASE_ANON_KEY, app, sinGoogle: app === "android" });
    if (!(await SV.disponible())) { if (navigator.onLine === false) throw new Error("failed to fetch"); return location.replace("../acceso.html" + location.search); }
    const o = await SV.opciones(), L = o.opciones || []; OPC = { altas: o.altas !== false, documentos: o.documentos || {}, abre: (t, k) => L.some((x) => x.tipo === t && x.clave === k && x.abierto) };
    try { const s = JSON.parse(sessionStorage.getItem(LLAVE) || "null"); if (s && retoma(s.a)) { S.paso = s.paso || 0; S.sigue = 1; } } catch (e) { }
    SV.google().then((g) => { CON_GOOGLE = g; if (g && (S.parte === "entrar" || S.parte === "alta" && paso() === "cuenta")) pinta(); });
    const ses = await SV.sesion(); if (/access_token|error/.test(location.hash)) { const h = new URLSearchParams(location.hash.slice(1)); history.replaceState(null, "", location.pathname + location.search); if (h.get("error_description") && !ses) { S.parte = "entrar"; S.modo = "cod"; pinta(true); return error(T("Ese enlace ya se usó o venció. Pide un código con tu correo.|That link was used or expired. Ask for a code with your email.|Ce lien a expiré. Demandez un code avec votre courriel.|Esse link já foi usado ou venceu. Peça um código com seu e-mail.")); } }
    if (ses) return await trasEntrar();
    if (LIGA.get("codigo")) { S.a.cod = LIGA.get("codigo").toUpperCase().slice(0, 64); }
    S.parte = S.sigue && S.a.idOk ? "alta" : LIGA.get("invitacion") || LIGA.get("entrar") ? "entrar" : LIGA.get("alta") || LIGA.get("codigo") ? "alta" : "portada"; if (LIGA.get("invitacion")) S.modo = "cod"; if (S.parte === "alta") S.paso = Math.max(0, camino(S.a).indexOf(falta()));
  } catch (e) { S.porque = falla(e); S.parte = "falla"; }
  pinta(true);
})();
