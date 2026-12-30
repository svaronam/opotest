/* OpoTest TIC — interfaz web (se usa dentro de la APK y en el navegador) */
"use strict";

const $app = document.getElementById("app");
const isAndroid = typeof window.Android !== "undefined";
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const token = () => LS.get("token", "");
const L = ["a", "b", "c", "d"];

async function api(path, opts = {}) {
  const o = { method: opts.method || (opts.body ? "POST" : "GET"), headers: {} };
  const ctrl = new AbortController(); o.signal = ctrl.signal;
  const tmr = setTimeout(() => ctrl.abort(), opts.timeout || 90000);
  if (opts.body) { o.body = JSON.stringify(opts.body); o.headers["Content-Type"] = "application/json"; }
  if (token()) o.headers["X-Token"] = token();
  let r;
  try { r = await fetch("/api" + path, o); }
  catch (e) {
    clearTimeout(tmr);
    if (e.name === "AbortError") throw new Error("La Raspberry tarda demasiado en responder. Inténtalo de nuevo en un momento.");
    throw new Error("Sin conexión con la Raspberry. Comprueba que Tailscale está activo.");
  }
  clearTimeout(tmr);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || ("Error " + r.status));
  return data;
}
const tokq = () => (token() ? "token=" + encodeURIComponent(token()) : "");

function toast(msg, ms = 2600) {
  const t = document.createElement("div");
  t.className = "toast"; t.setAttribute("role", "status"); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}
function modal(html, onMount) {
  const m = document.createElement("div");
  m.className = "sheetmodal";
  m.innerHTML = `<div class="box" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  m.addEventListener("click", (e) => { if (e.target === m) m.remove(); });
  document.body.appendChild(m);
  onMount && onMount(m.querySelector(".box"), () => m.remove());
  return m;
}
function topbar(title, { back = false, right = "" } = {}) {
  // la rueda de Ajustes está siempre, menos mientras haces un test o un supuesto (y en el propio Ajustes)
  const h = location.hash;
  const busy = /^#\/(t|sp)\/\d+/.test(h) || /^#\/test\/(repaso|nuevas|rapido|5min|infinito)$/.test(h) || h === "#/vf" || h.startsWith("#/ajustes");
  const gear = busy || right.includes('href="#/ajustes"') ? "" : `<a class="iconbtn" href="#/ajustes" aria-label="Ajustes">${ICON.gear}</a>`;
  const srch = busy || h.startsWith("#/buscar") ? "" : `<a class="iconbtn" href="#/buscar" aria-label="Buscar">${ICON.search}</a>`;
  const r = right || gear || srch ? `<span class="topr">${srch}${right}${gear}</span>` : "";
  return `<header class="top">${back ? `<button class="back" aria-label="Volver" onclick="goBack()">‹</button>` : ""}<h1>${esc(title)}</h1>${r}</header>`;
}
const loading = () => `<div class="empty"><span class="spinner"></span></div>`;
const errBox = (e) => `<main><div class="empty err">${esc(e.message || e)}</div></main>`;
const pctClass = (p) => (p == null ? "" : p >= 70 ? "" : p >= 50 ? "mid" : "low");
const fmtDate = (s) => { if (!s) return ""; const d = new Date(s.replace(" ", "T")); return d.toLocaleDateString("es-ES", { day: "numeric", month: "short" }) + " " + d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }); };
const temaLabel = (id) => !id ? "" : id.startsWith("SP-") ? "Supuestos" : id.startsWith("A1-") ? "A1 · tema " + parseInt(id.slice(3)) : "A2 · " + id.slice(3).replace("-", " tema ").replace(/ tema 0/, " tema ");
const ICON = {
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
  gear: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>`,
  book: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 5c3-1 6-1 10 1 4-2 7-2 10-1v14c-3-1-6-1-10 1-4-2-7-2-10-1z"/><path d="M12 6v14"/></svg>`,
  web: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/></svg>`,
  ai: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>`,
  hist: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="9"/></svg>`,
};

/* ------------------------------------------------------------------ router */
const routes = [];
const route = (re, fn, tab) => routes.push({ re, fn, tab });
let homeCache = null;

/* Salir de un test sin terminar: se pide confirmación (enlaces, botón ‹, atrás del navegador y de Android) */
let guard = null;          // { hash, sim, onFinish }
let tickTimer = null;
function askExit(go) {
  if (!guard) return go();
  const g = guard;
  modal(`<h2>${g.sp ? "¿Salir del supuesto?" : "¿Salir del test?"}</h2>
    <p class="small muted">${g.sp ? "Lo que has escrito está guardado, pero <b>el tiempo sigue corriendo</b>. Cuando se acabe, se entregará solo para corregirlo." : g.sim ? "Es un simulacro: <b>el tiempo sigue corriendo</b> aunque salgas. Cuando se acabe, se corregirá solo con lo que hayas respondido." : "Tus respuestas se guardan y podrás seguir donde lo dejaste desde «Hoy»."}</p>
    <div class="stack" style="margin-top:14px"><button class="btn block" id="stay">${g.sp ? "Seguir escribiendo" : "Seguir con el test"}</button>
    <button class="btn ghost block" id="fin">${g.sp ? "Entregar y corregir" : g.exam ? "Corregir ahora" : "Terminar ahora"}</button>
    <button class="btn quiet block" id="out">Salir sin terminar</button></div>`, (box, close) => {
    box.querySelector("#stay").onclick = close;
    box.querySelector("#out").onclick = () => { close(); guard = null; go(); };
    box.querySelector("#fin").onclick = () => { close(); g.onFinish && g.onFinish(); };
  });
}
function goBack() { askExit(() => history.back()); }
window.opoBack = () => {               // lo llama la APK al pulsar «atrás»
  if (document.querySelector(".sheetmodal")) { document.querySelectorAll(".sheetmodal").forEach((m) => m.remove()); return true; }
  if (!guard) return false;
  askExit(() => history.length > 1 ? history.back() : (location.hash = "#/"));
  return true;
};
document.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest('a[href^="#"]');
  if (!a || !guard || a.getAttribute("href") === guard.hash) return;
  e.preventDefault();
  const to = a.getAttribute("href");
  askExit(() => { location.hash = to; });
}, true);

async function render() {
  const h = location.hash.replace(/^#/, "") || "/";
  document.querySelectorAll(".sheetmodal").forEach((m) => m.remove());
  if (guard && "#" + h !== guard.hash) {          // atrás del navegador: se vuelve al test y se pregunta
    const to = location.hash;
    history.pushState(null, "", guard.hash);
    askExit(() => { location.hash = to; });
    return;
  }
  guard = null;
  if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
  document.body.classList.remove("testing");
  for (const r of routes) {
    const m = h.match(r.re);
    if (m) {
      document.querySelectorAll("#tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === r.tab));
      window.scrollTo(0, 0);
      try { await r.fn(...m.slice(1).map((x) => (x === undefined ? undefined : decodeURIComponent(x)))); }
      catch (e) { console.error(e); $app.innerHTML = topbar("OpoTest") + errBox(e); }
      refreshBadge();
      return;
    }
  }
  location.hash = "#/";
}
window.addEventListener("hashchange", render);
async function refreshBadge() {
  try {
    homeCache = await api("/home");
    const b = document.getElementById("badge-rep");
    b.hidden = !homeCache.review_due; b.textContent = homeCache.review_due;
  } catch (e) {}
}

/* ------------------------------------------------------------------ inicio */
route(/^\/$/, async () => {
  $app.innerHTML = topbar("Hoy") + loading();
  const d = await api("/home");
  const done = d.answered >= d.goal;
  const seq = (d.today_seq || "").slice(-60);
  const ringPct = Math.min(1, d.answered / Math.max(1, d.goal));
  const R = 34, C = 2 * Math.PI * R;
  const pct = d.answered ? Math.round(100 * d.correct / d.answered) : null;
  const tem = d.temario || {};
  $app.innerHTML = topbar("Hoy", { right: `<a class="iconbtn" href="#/ajustes" aria-label="Ajustes">${ICON.gear}</a>` }) + `<main>
    ${heatCard(d.constancia)}
    <section class="sheet goal ${done ? "done" : ""}">
      <div class="goalrow">
        <svg class="ring" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="${R}" class="trk"/>
          <circle cx="40" cy="40" r="${R}" class="val" stroke-dasharray="${(C * ringPct).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 40 40)"/>
          <text x="40" y="38" text-anchor="middle" class="big">${d.answered}</text><text x="40" y="53" text-anchor="middle" class="sm">de ${d.goal}</text></svg>
        <div class="goalinfo">
          <b>${done ? "Mínimo cumplido" : `Te faltan ${d.goal - d.answered}`}</b>
          <span>${pct != null ? `${pct}% de acierto hoy` : "Aún no has respondido hoy"}</span>
          <span>${d.streak ? `Mínimo cumplido ${d.streak} día${d.streak > 1 ? "s" : ""} seguido${d.streak > 1 ? "s" : ""}` : "Mínimo sin cumplir ayer"}</span>
        </div>
      </div>
      ${seq ? `<div class="seq" aria-label="Respuestas de hoy">${[...seq].map((c) => `<i class="${c === "1" ? "ok" : "ko"}"></i>`).join("")}</div>` : ""}
    </section>
    <section class="todo">
      ${d.open_test && !sesTestIds(d.sesion).includes(d.open_test.id) ? `<a href="#/t/${d.open_test.id}" class="hot"><span class="n">›</span><span class="t"><b>${d.open_test.kind === "simulacro" ? "Seguir con el simulacro" : d.open_test.kind === "infinito" ? "Seguir en modo infinito" : "Seguir con el test"}</b><span>${esc(d.open_test.title)} · ${d.open_test.kind === "infinito" ? "sin final" : d.open_test.n + " preguntas"}${d.open_test.kind === "simulacro" ? " · el tiempo corre" : ""}</span></span></a>` : ""}
      ${d.open_sp ? `<a href="#/sp/${d.open_sp.id}" class="hot"><span class="n">›</span><span class="t"><b>Seguir con el supuesto</b><span>${esc(d.open_sp.title)} · el tiempo corre</span></span></a>` : ""}
      ${appCode() && d.apk_latest > appCode() ? `<a href="#/ajustes" class="hot"><span class="n">↑</span><span class="t"><b>Hay una versión nueva de la app</b><span>Instálala desde Ajustes con un toque</span></span></a>` : ""}
      ${(d.salud || []).map((x) => `<a href="${x.link}" class="hot warn"><span class="n">!</span><span class="t"><b>${esc(x.title)}</b><span>${esc(x.body)}</span></span></a>`).join("")}
      ${d.update_available ? `<a href="#/ajustes" class="hot"><span class="n">↑</span><span class="t"><b>Hay una versión nueva de OpoTest</b><span>Actualízala desde Ajustes con un toque</span></span></a>` : ""}
    </section>
    ${d.novedades ? `<section class="sheet nov"><div class="row"><b class="grow">Novedades de esta versión</b><span class="tiny">${esc(d.novedades.at.slice(8, 10) + "/" + d.novedades.at.slice(5, 7))}</span></div>
      <ul class="small">${d.novedades.items.slice(0, 8).map((x) => `<li>${esc(x.text)}</li>`).join("")}</ul>
      <button class="btn small quiet" id="novok">Entendido</button></section>` : ""}
    ${sesionCard(d.sesion)}
    <h2 class="sub">Más opciones</h2>
    <section class="grid3">
      <a class="chipbtn hot2" href="#/test/infinito"><b>∞</b>Infinito</a>
      <a class="chipbtn" href="#/vf"><b>V/F</b>Verdadero o falso</a>
      <a class="chipbtn" href="#/test/rapido"><b>20</b>Test rápido</a>
      <a class="chipbtn" href="#/test/5min"><b>5′</b>5 minutos</a>
      <a class="chipbtn" href="#/test/repaso"><b>${d.review_due}</b>Falladas</a>
      <a class="chipbtn" href="#/test/nuevas"><b>${d.new_questions > 999 ? (d.new_questions / 1000).toFixed(1).replace(".", ",") + "k" : d.new_questions}</b>Nuevas</a>
      <a class="chipbtn" href="#/fichas"><b>${d.fichas_due}</b>Fichas</a>
      <a class="chipbtn" href="#/simulacro">Simulacro</a>
      <a class="chipbtn" href="#/supuesto">Supuesto</a>
      <a class="chipbtn" href="#/leyes">Leyes</a>
    </section>
    <section class="grid2"><a class="btn quiet" href="#/mapa">Mapa de temas</a><a class="btn quiet" href="#/estado-ia">Estado de la IA</a></section>
    ${!d.ai_ready ? `<section class="sheet"><h3>Activa la IA</h3><p class="small muted">Para generar preguntas nuevas y explicaciones, añade tu API key de Gemini.</p><a class="btn small" href="#/ajustes">Ir a ajustes</a></section>` : ""}
    ${tem.work || tem.nopdf ? `<section class="small muted">Temario: ${tem.ok} de ${tem.n} documentos indexados${tem.work ? ", leyendo escaneados con OCR" : ""}${tem.nopdf ? `, ${tem.nopdf} sin PDF en la Raspberry` : ""}.</section>` : ""}
    <section class="row"><a class="btn quiet small" href="#/historial">${ICON.hist} Historial</a><span class="grow"></span><span class="tiny">${d.total_questions.toLocaleString("es-ES")} preguntas · ${d.ia_questions} de IA</span></section>
  </main>`;
  wireHeat(d.constancia);
  const nk = $app.querySelector("#novok");
  nk && (nk.onclick = async () => { nk.closest("section").remove(); try { await api("/novedades/seen", { body: {} }); } catch (e) { } });
}, "home");

/* ------------------------------------------------------------------ constancia (estilo GitHub) */
const DOW = ["L", "M", "X", "J", "V", "S", "D"];
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
function heatLevel(x, goal) {
  const t = x.n + x.vf;
  if (!t) return 0;
  const r = t / Math.max(1, goal);
  return r >= 1 ? 4 : r >= 0.5 ? 3 : r >= 0.25 ? 2 : 1;
}
function heatCard(c) {
  if (!c || !c.days) return "";
  const avail = Math.min(window.innerWidth, 720) - 32 - 28 - 18;
  const weeks = Math.max(8, Math.min(26, Math.floor((avail + 3) / 17)));
  const days = c.days.slice(-(weeks * 7 - (6 - ((new Date().getDay() + 6) % 7))));
  const first = new Date(days[0].day);
  const pad = (first.getDay() + 6) % 7;                       // los días empiezan en lunes
  const cells = Array(pad).fill(null).concat(days);
  const cols = Math.ceil(cells.length / 7);
  const today = new Date().toISOString().slice(0, 10);
  let months = "", lastM = -1;
  for (let i = 0; i < cols; i++) {
    const d = cells.slice(i * 7, i * 7 + 7).find(Boolean);
    const m = d ? new Date(d.day).getMonth() : lastM;
    months += `<span>${m !== lastM && d && new Date(d.day).getDate() <= 7 ? MES[m] : ""}</span>`;
    lastM = m;
  }
  return `<section class="sheet heat"><div class="row"><b class="grow">${c.streak ? `${c.streak} día${c.streak > 1 ? "s" : ""} seguido${c.streak > 1 ? "s" : ""} estudiando` : "Empieza tu racha hoy"}</b><span class="tiny">mejor: ${c.best}</span></div>
    <div class="hwrap"><div class="hdow"><span></span>${DOW.map((x, i) => `<span>${i % 2 ? "" : x}</span>`).join("")}</div>
    <div><div class="hmon" style="grid-template-columns:repeat(${cols},1fr)">${months}</div>
    <div class="hgrid" style="grid-template-columns:repeat(${cols},1fr)">${cells.map((x) => x ? `<button class="hc l${heatLevel(x, c.goal)} ${x.day === today ? "today" : ""}" data-d="${x.day}" aria-label="${x.day}: ${x.n + x.vf}"></button>` : `<i></i>`).join("")}</div></div></div>
    <div class="row hfoot"><span class="tiny grow" id="hinfo">Toca un día para ver qué hiciste</span><span class="hleg tiny">menos ${[0, 1, 2, 3, 4].map((l) => `<i class="hc l${l}"></i>`).join("")} más</span></div></section>`;
}
function wireHeat(c) {
  const g = document.querySelector(".hgrid"); if (!g || !c) return;
  // las letras de los días, a la misma altura que las filas de cuadros
  const fit = () => {
    const cell = g.querySelector(".hc"), dow = document.querySelector(".hdow");
    if (cell && dow) dow.style.gridTemplateRows = `14px repeat(7, ${cell.getBoundingClientRect().height}px)`;
  };
  fit(); window.addEventListener("resize", fit, { once: true });
  const by = Object.fromEntries(c.days.map((x) => [x.day, x]));
  g.onclick = (e) => {
    const b = e.target.closest(".hc"); if (!b) return;
    g.querySelectorAll(".hc.sel").forEach((x) => x.classList.remove("sel")); b.classList.add("sel");
    const x = by[b.dataset.d];
    const f = new Date(x.day).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "short" });
    const parts = [];
    if (x.n) parts.push(`<b>${x.n}</b> pregunta${x.n > 1 ? "s" : ""} · ${Math.round((100 * x.ok) / x.n)}% de acierto`);
    if (x.vf) parts.push(`<b>${x.vf}</b> verdadero/falso`);
    document.getElementById("hinfo").innerHTML = `${f[0].toUpperCase() + f.slice(1)}: ${parts.join(" · ") || "sin actividad"}${x.n + x.vf >= c.goal ? " · mínimo cumplido" : ""}`;
  };
}

/* ------------------------------------------------------------------ buscador global */
const BUS_SRC = [["", "Todo"], ["preguntas", "Preguntas"], ["fichas", "Fichas"], ["definiciones", "Definiciones"], ["leyes", "Leyes"], ["temario", "Temario"]];
let busState = { q: "", solo: "" };
route(/^\/buscar$/, async () => {
  $app.innerHTML = topbar("Buscar", { back: true }) + `<main>
    <div class="busbox">${ICON.search}<input id="busq" type="search" placeholder="silencio administrativo, ENS, RPO…" autocomplete="off" value="${esc(busState.q)}"></div>
    <div class="chips" id="bussrc">${BUS_SRC.map(([k, t]) => `<button class="chip" data-s="${k}" aria-pressed="${busState.solo === k}">${t}<span class="bn" data-n="${k}"></span></button>`).join("")}</div>
    <div id="busres"><p class="small muted">Busca a la vez en preguntas, fichas, definiciones, artículos de leyes y temario. Sin tildes ni mayúsculas, con las palabras en cualquier orden.</p></div>
  </main>`;
  const inp = $app.querySelector("#busq"), res = $app.querySelector("#busres");
  let timer = null, seq = 0;
  const NAMES = { preguntas: "Preguntas", fichas: "Fichas", definiciones: "Definiciones", leyes: "Artículos de leyes", temario: "Temario" };
  const item = (src, x) => {
    if (src === "preguntas") return `<a class="list-item" href="#/q/${x.id}"><div class="small">${hl(x.title)}</div>${x.snip ? `<div class="small muted">${hl(x.snip)}</div>` : ""}<div class="tiny">${[x.escala, x.tema && temaLabel(x.tema), x.ia && "IA"].filter(Boolean).join(" · ")}</div></a>`;
    if (src === "fichas") return `<div class="list-item bx"><div class="small"><b>${hl(x.title)}</b></div><div class="small muted">${hl(x.snip)}</div><div class="tiny">${x.tema ? temaLabel(x.tema) : ""}${x.qid ? ` · <a href="#/q/${x.qid}">pregunta original</a>` : ""}</div></div>`;
    if (src === "definiciones") return `<div class="list-item bx"><div class="small"><b>${esc(x.title)}</b></div><div class="small">${hl(x.snip)}</div>${x.ejemplo ? `<div class="tiny">Ejemplo: ${esc(x.ejemplo)}</div>` : ""}</div>`;
    if (src === "leyes") return `<a class="list-item" href="#/ley/${encodeURIComponent(x.law_id)}/${encodeURIComponent(x.num)}"><div class="small"><b>${esc(x.title)}</b></div><div class="small muted">${hl(x.snip)}</div></a>`;
    return `<a class="list-item" href="${jumpHref(x.doc, x.page, x.snip)}"><div class="small"><b>${esc(x.title)}</b></div><div class="small muted">${hl(x.snip)}</div></a>`;
  };
  const run = async () => {
    const q = inp.value.trim(); busState.q = q;
    if (q.length < 2) { res.innerHTML = ""; $app.querySelectorAll(".bn").forEach((b) => (b.textContent = "")); return; }
    const my = ++seq;
    res.innerHTML = `<div class="empty"><span class="spinner"></span></div>`;
    let r; try { r = await api("/buscar?q=" + encodeURIComponent(q) + (busState.solo ? "&solo=" + busState.solo : "")); } catch (e) { if (my === seq) res.innerHTML = `<p class="small err">${esc(e.message)}</p>`; return; }
    if (my !== seq) return;
    $app.querySelectorAll(".bn").forEach((b) => { const g = r.groups[b.dataset.n]; b.textContent = b.dataset.n === "" ? (r.total ? " " + r.total : "") : g ? " " + g.total : ""; });
    const groups = Object.entries(r.groups).filter(([, g]) => g.items.length);
    res.innerHTML = groups.length ? groups.map(([src, g]) => `<section><h2 class="sub">${NAMES[src]} <span class="tiny">${g.total > g.items.length ? `${g.items.length} de ${g.total}` : g.total}</span></h2><div class="sheet">${g.items.map((x) => item(src, x)).join("")}</div></section>`).join("")
      : `<div class="empty">Nada con «${esc(q)}». Prueba con menos palabras.</div>`;
  };
  inp.oninput = () => { clearTimeout(timer); timer = setTimeout(run, 350); };
  $app.querySelector("#bussrc").onclick = (e) => { const b = e.target.closest("[data-s]"); if (!b) return; busState.solo = b.dataset.s; $app.querySelectorAll("#bussrc .chip").forEach((x) => x.setAttribute("aria-pressed", x === b)); run(); };
  if (busState.q) run();
  setTimeout(() => inp.focus(), 50);
});

/* ------------------------------------------------------------------ verdadero o falso */
route(/^\/vf$/, async () => {
  $app.innerHTML = topbar("Verdadero o falso", { back: true }) + loading();
  let items = (await api("/vf")).items, i = 0, okN = 0, n = 0, answered = null;
  const draw = () => {
    const it = items[i];
    if (!it) { $app.innerHTML = topbar("Verdadero o falso", { back: true }) + `<main><div class="empty">No hay más afirmaciones ahora.</div></main>`; return; }
    $app.innerHTML = topbar("Verdadero o falso", { back: true, right: `<span class="small muted">${okN}/${n}</span>` }) + `<main>
      <div class="qmeta">${it.escala ? `<span class="tag">${it.escala}</span>` : ""}${it.tema ? `<span class="tag">${temaLabel(it.tema)}</span>` : ""}</div>
      <div class="vfcard ${answered ? (answered.ok ? "ok" : "ko") : ""}">
        <p class="vfq">${/\?\s*$/.test(it.text) ? esc(it.text) : esc(it.text.replace(/[:.…\s]+$/, "")) + "…"}</p>
        <p class="vfa">${esc(it.option)}</p>
      </div>
      ${answered ? `<div class="verdict ${answered.ok ? "ok" : "ko"}">${answered.ok ? "¡Bien!" : "No"} Es ${answered.truth ? "verdadero" : "falso"}.</div>
        ${!answered.truth ? `<p class="small">Lo correcto: <b>${esc(answered.correct_text)}</b></p>` : ""}
        ${answered.explanation ? `<div class="note expl small">${esc(answered.explanation)}</div>` : ""}
        ${!answered.ok ? `<p class="tiny">Entra en tu repaso de falladas.</p>` : ""}
        <button class="btn block" id="vfn" style="margin-top:12px">Siguiente</button>`
      : `<div class="vfbtns"><button class="btn okb" data-v="1">Verdadero</button><button class="btn ko" data-v="0">Falso</button></div>`}
      <p class="tiny" style="text-align:center;margin-top:14px">Cuenta para tu calendario de constancia, no para tus estadísticas de test.</p>
    </main>`;
    $app.querySelectorAll("[data-v]").forEach((b) => b.onclick = async () => {
      $app.querySelectorAll("[data-v]").forEach((x) => (x.disabled = true));
      try {
        answered = await api("/vf/answer", { body: { id: it.id, shown: it.shown, value: b.dataset.v === "1" } });
        n++; if (answered.ok) okN++;
        draw();
        if (answered.ok && !answered.explanation) setTimeout(() => { if (items[i] === it) next(); }, 900);
      } catch (e) { toast(e.message); $app.querySelectorAll("[data-v]").forEach((x) => (x.disabled = false)); }
    });
    const nb = $app.querySelector("#vfn"); nb && (nb.onclick = next);
  };
  const next = async () => {
    i++; answered = null;
    if (i >= items.length - 3) { try { const more = (await api("/vf")).items; items = items.concat(more.filter((m) => !items.some((x) => x.id === m.id))); } catch (e) { } }
    draw();
  };
  draw();
});

/* ------------------------------------------------------------------ sesión del día */
const SES_LBL = { repaso: "Falladas por repasar", fichas: "Fichas de conceptos", nuevas: "Preguntas nuevas" };
const SES_SUB = { repaso: "Lo que toca antes de que se olvide", fichas: "Las más urgentes de hoy", nuevas: "De tus temas más flojos" };
const SES_SHORT = { repaso: "Falladas", fichas: "Fichas", nuevas: "Nuevas" };
const sesTestIds = (s) => (s && s.steps ? s.steps.map((x) => x.test_id).filter(Boolean) : []);
function sesSeg(s) {
  return `<div class="sseg">${s.steps.filter((x) => x.n).map((x) => `<i><b style="width:${Math.min(100, Math.round((100 * (x.done ? x.n : x.done_n || 0)) / x.n))}%"></b></i>`).join("")}</div>`;
}
function sesionCard(s) {
  if (!s) return "";
  const live = s.steps.filter((x) => x.n);
  if (!live.length) return `<section class="sheet ses"><div class="row"><b class="grow">Sesión de hoy</b></div><p class="small muted">Hoy no tienes nada pendiente. Aprovecha el modo infinito si te apetece seguir.</p><a class="btn guide block" href="#/test/infinito">Modo infinito</a></section>`;
  if (s.finished) return `<section class="sheet ses done"><div class="row"><b class="grow">Sesión de hoy completada</b><span class="okc">✓</span></div>${sesSeg(s)}
    <p class="small muted">${s.summary ? `${s.summary.ok} aciertos y ${s.summary.ko} fallos en las preguntas. ` : ""}Lo fallado volverá cuando toque.</p>
    <a class="btn guide block" href="#/test/infinito">Seguir en modo infinito</a></section>`;
  const mins = Math.max(5, Math.round((s.minutes || 25) * (1 - s.done_total / Math.max(1, s.total))));
  return `<section class="sheet ses"><div class="row"><b class="grow">Sesión de hoy</b><span class="small muted">~${mins} min</span></div>${sesSeg(s)}
    ${live.map((x) => `<div class="sstep ${x.done ? "fin" : s.current === x.k ? "cur" : ""}"><span class="sn">${x.done ? "✓" : x.n}</span><span class="t"><b>${SES_LBL[x.k]}</b><span>${x.done ? "Hecho" : x.done_n ? `${x.done_n} de ${x.n}` : SES_SUB[x.k]}</span></span></div>`).join("")}
    <button class="btn guide block" id="sesgo" onclick="sesionNext(this)">${s.started ? `Seguir · ${s.done_total} de ${s.total}` : "Empezar"}</button>
    <p class="tiny" style="text-align:center;margin-top:8px">Puedes parar cuando quieras: se guarda por dónde vas</p></section>`;
}
async function sesionNext(btn) {
  if (btn) { btn.disabled = true; btn.innerHTML = `<span class="spinner"></span>`; }
  try {
    const r = await api("/sesion/next", { body: {} });
    if (r.go === "test") location.hash = "#/t/" + r.test_id;
    else if (r.go === "fichas") location.hash = "#/fichas/sesion";
    else location.hash = "#/sesion/fin";
  } catch (e) { toast(e.message); if (btn) { btn.disabled = false; btn.textContent = "Reintentar"; } }
}
function sesStrip(s) {
  if (!s) return "";
  return `<div class="sstrip">${s.steps.filter((x) => x.n).map((x) => `<span class="${x.done ? "fin" : s.current === x.k ? "cur" : ""}">${SES_SHORT[x.k]}${x.done ? " ✓" : s.current === x.k ? ` ${x.done_n}/${x.n}` : ""}</span>`).join("")}</div>`;
}
route(/^\/sesion\/fin$/, async () => {
  $app.innerHTML = topbar("Sesión de hoy", { back: true }) + loading();
  const s = await api("/sesion");
  const sm = s.summary || { ok: 0, ko: 0 };
  const fi = s.steps.find((x) => x.k === "fichas");
  $app.innerHTML = topbar("Sesión de hoy", { back: true }) + `<main>
    <section class="sheet goal done"><div class="count">✓ <small>Sesión completada</small></div>
      <p class="small" style="margin:8px 0 0">${sm.ok} aciertos y ${sm.ko} fallos en ${sm.ok + sm.ko} preguntas${fi && fi.n ? ` · ${fi.n} fichas repasadas` : ""}.</p>
      <p class="small muted" style="margin:4px 0 0">Lo que has fallado vuelve cuando toque, no tienes que apuntarlo.</p></section>
    <section class="stack"><a class="btn guide block" href="#/test/infinito">Seguir en modo infinito</a><a class="btn quiet block" href="#/">Volver a Hoy</a></section>
  </main>`;
});

/* ------------------------------------------------------------------ crear test */
const defaultCfg = { temario: "", bloques: [], temas: [], escalas: [], origen: "todas", solo_examen: false, no_vistas: false, priorizar_no_vistas: true, n: 20, mode: "practica" };
let catalog = null;
async function getCatalog() { if (!catalog) catalog = await api("/catalog"); return catalog; }

route(/^\/test\/(repaso|nuevas|rapido|5min|infinito)$/, async (kind) => {
  $app.innerHTML = topbar("Preparando test", { back: true }) + loading();
  try {
    const t = kind === "infinito" ? await api("/infinito", { body: {} })
      : kind === "rapido" ? await api("/quick", { body: { n: 20, title: "Test rápido" } })
      : kind === "5min" ? await api("/quick", { body: { n: 10 } })
      : await api("/tests", { body: { kind, n: kind === "repaso" ? 100 : 50 } });
    location.replace("#/t/" + t.id);
  } catch (e) {
    $app.innerHTML = topbar(kind === "repaso" ? "Repaso" : "Nuevas", { back: true }) + `<main><div class="empty">${kind === "repaso" ? "No tienes falladas pendientes para hoy." : kind === "nuevas" ? "No hay preguntas nuevas sin hacer." : esc(e.message)}<br><a class="btn" href="#/test">Crear un test</a></div></main>`;
  }
});

route(/^\/test$/, async () => {
  const cfg = Object.assign({}, defaultCfg, LS.get("cfg", {}));
  const [cat, escs] = await Promise.all([getCatalog(), api("/escalas").catch(() => ({ blocked: [] }))]);
  const locked = escs.blocked || [];
  cfg.escalas = cfg.escalas.filter((v) => !locked.includes(v));
  const draw = () => {
    const bl = cfg.temario === "A1" ? cat.bloques_a1 : cfg.temario === "A2" ? cat.bloques_a2 : null;
    const blKeys = bl ? Object.keys(bl) : [];
    const temasTxt = cfg.temas.length ? `${cfg.temas.length} tema${cfg.temas.length > 1 ? "s" : ""} elegido${cfg.temas.length > 1 ? "s" : ""}` : "Todos los temas";
    $app.innerHTML = topbar("Nuevo test", { right: `<a class="iconbtn" href="#/historial" aria-label="Historial">${ICON.hist}</a>` }) + `<main>
      <section class="grid2"><a class="btn" href="#/simulacro">Simulacro GSI</a><a class="btn" href="#/supuesto">Supuesto práctico</a><a class="btn ghost" href="#/leyes">Leyes por artículos</a><a class="btn ghost" href="#/test/5min">5 minutos</a></section>
      <section class="sheet stack">
        <div><h3>Temario</h3><div class="chips" data-k="temario">
          ${[["", "Aleatorio"], ["A1", "A1 · CSSTIC"], ["A2", "A2 · GSI"]].map(([v, t]) => `<button class="chip" data-v="${v}" aria-pressed="${cfg.temario === v}">${t}</button>`).join("")}</div></div>
        ${bl ? `<div><h3>Bloque</h3><div class="chips" data-k="bloques">${blKeys.map((k) => `<button class="chip" data-v="${k}" aria-pressed="${cfg.bloques.includes(k)}" title="${esc(bl[k])}">${cfg.temario === "A2" ? "Bloque " + k : k}</button>`).join("")}</div>
          <p class="tiny" style="margin-top:6px">${cfg.bloques.map((k) => esc(bl[k])).join(" · ") || "Sin elegir: todos los bloques"}</p></div>
        <div><h3>Temas</h3><button class="btn quiet small" id="pick">${temasTxt}</button></div>` : ""}
        <div><h3>Escala</h3><div class="chips" data-k="escalas">${["A1", "A2", "C1"].map((v) => locked.includes(v) ? `<button class="chip locked" data-locked="1" aria-disabled="true" title="Bloqueada en Ajustes">${v}</button>` : `<button class="chip" data-v="${v}" aria-pressed="${cfg.escalas.includes(v)}">${v}</button>`).join("")}</div>
          <p class="tiny" style="margin-top:6px">Según el examen de origen. Sin elegir: todas${locked.length ? ` menos ${locked.join(" y ")}, que tienes bloqueada${locked.length > 1 ? "s" : ""} (desbloquéala en <a href="#/ajustes">Ajustes</a>)` : ""}.</p></div>
        <div><h3>Origen</h3><div class="chips" data-k="origen">${[["todas", "Todas"], ["preparatic", "Banco PreparaTIC"], ["ia", "Generadas IA"]].map(([v, t]) => `<button class="chip" data-v="${v}" aria-pressed="${cfg.origen === v}">${t}</button>`).join("")}</div></div>
        <div>
          <label class="check"><input type="checkbox" data-c="solo_examen" ${cfg.solo_examen ? "checked" : ""}> Solo preguntas de exámenes oficiales</label>
          <label class="check"><input type="checkbox" data-c="no_vistas" ${cfg.no_vistas ? "checked" : ""}> Solo las que nunca he hecho</label>
          <label class="check"><input type="checkbox" data-c="priorizar_no_vistas" ${cfg.priorizar_no_vistas ? "checked" : ""}> Priorizar las que menos he visto</label>
        </div>
        <div class="nrow"><label class="field"><span>Preguntas</span><input type="number" id="n" min="1" max="200" value="${cfg.n}"></label>
          <div class="field"><span>Corrección</span><div class="seg" id="mode">
            <button data-v="practica" aria-pressed="${cfg.mode === "practica"}">Al momento</button><button data-v="examen" aria-pressed="${cfg.mode === "examen"}">Al final</button></div></div></div>
        <p class="small muted" id="count">Contando preguntas…</p>
        <button class="btn block" id="go">Empezar test</button>
      </section>
      <section class="sheet">
        <h2>Generar preguntas con IA</h2>
        <p class="small muted">Crea preguntas nuevas con los filtros de arriba, a partir del temario, del banco y de tus fallos.</p>
        <div class="row"><input type="number" id="gn" min="1" max="100" value="10" style="max-width:110px" aria-label="Número de preguntas a generar"><button class="btn ghost grow" id="gen">Generar</button></div>
        <p class="small" id="genst"></p>
      </section>
    </main>`;
    const filters = () => ({ temario: cfg.temario || null, bloques: cfg.bloques, temas: cfg.temas, escalas: cfg.escalas, origen: cfg.origen, solo_examen: cfg.solo_examen, no_vistas: cfg.no_vistas, priorizar_no_vistas: cfg.priorizar_no_vistas });
    const save = () => LS.set("cfg", cfg);
    $app.querySelectorAll(".chips").forEach((g) => g.addEventListener("click", (e) => {
      const b = e.target.closest(".chip"); if (!b) return;
      if (b.dataset.locked) return toast("Esa escala está bloqueada. Desbloquéala en Ajustes.");
      const k = g.dataset.k, v = b.dataset.v;
      if (Array.isArray(cfg[k])) cfg[k] = cfg[k].includes(v) ? cfg[k].filter((x) => x !== v) : [...cfg[k], v];
      else cfg[k] = v;
      if (k === "temario") { cfg.bloques = []; cfg.temas = []; }
      if (k === "bloques") cfg.temas = [];
      save(); draw();
    }));
    $app.querySelectorAll("[data-c]").forEach((c) => c.addEventListener("change", () => { cfg[c.dataset.c] = c.checked; save(); count(); }));
    $app.querySelector("#n").addEventListener("change", (e) => { cfg.n = +e.target.value || 20; save(); });
    $app.querySelector("#mode").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; cfg.mode = b.dataset.v; save(); draw(); });
    const pick = $app.querySelector("#pick");
    pick && pick.addEventListener("click", () => pickTemas(cat, cfg, () => { save(); draw(); }));
    async function count() {
      try { const r = await api("/tests/count", { body: { filters: filters() } }); $app.querySelector("#count").textContent = `${r.count.toLocaleString("es-ES")} preguntas cumplen estos filtros.`; }
      catch (e) { $app.querySelector("#count").textContent = e.message; }
    }
    count();
    $app.querySelector("#go").addEventListener("click", async (e) => {
      e.target.disabled = true;
      try { const t = await api("/tests", { body: { kind: "normal", n: cfg.n, mode: cfg.mode, filters: filters() } }); location.hash = "#/t/" + t.id; }
      catch (err) { toast(err.message); e.target.disabled = false; }
    });
    $app.querySelector("#gen").addEventListener("click", async (e) => {
      const n = +$app.querySelector("#gn").value || 10;
      e.target.disabled = true;
      try { const j = await api("/generate", { body: { n, filters: filters() } }); watchJob(j.id, $app.querySelector("#genst"), e.target); }
      catch (err) { toast(err.message); e.target.disabled = false; }
    });
  };
  draw();
}, "test");

function watchJob(id, el, btn) {
  const tick = async () => {
    if (!document.body.contains(el)) return;
    try {
      const j = await api("/generate/" + id);
      if (j.status === "ok") { el.innerHTML = `Listas ${j.generated} preguntas nuevas. <a href="#/test/nuevas">Hacerlas ahora</a>`; btn && (btn.disabled = false); return; }
      if (j.status === "error") { el.innerHTML = `<span class="err">No se generaron: ${esc((j.error || "").slice(0, 200))}</span>`; btn && (btn.disabled = false); return; }
      el.innerHTML = `<span class="spinner"></span> Generando… ${j.generated} de ${j.requested}`;
      setTimeout(tick, 2500);
    } catch (e) { el.textContent = e.message; }
  };
  tick();
}

function pickTemas(cat, cfg, done) {
  const bl = cfg.temario === "A1" ? cat.bloques_a1 : cat.bloques_a2;
  const list = cat.docs[cfg.temario].filter((d) => d.kind === "tema" && (!cfg.bloques.length || cfg.bloques.includes(d.bloque)));
  const sel = new Set(cfg.temas);
  const norm = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const code = (d) => (cfg.temario === "A2" ? d.bloque + "." : "") + d.num;
  const groups = Object.keys(bl).map((k) => [k, list.filter((d) => d.bloque === k)]).filter(([, l]) => l.length);
  const m = modal(`<div class="pk-top">
      <div class="row"><h2 class="grow" id="pkt">Elige temas</h2><button class="iconbtn" id="x" aria-label="Cerrar sin guardar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      <input type="search" id="f" placeholder="Buscar por título o número" aria-label="Buscar tema">
    </div>
    <div class="pk-list" id="l" tabindex="-1"></div>
    <div class="pk-foot"><button class="btn ghost" id="none">Quitar todos</button><button class="btn grow" id="ok"></button></div>`, (box, close) => {
    box.classList.add("picker");
    box.setAttribute("aria-labelledby", "pkt");
    const l = box.querySelector("#l"), f = box.querySelector("#f"), ok = box.querySelector("#ok"), none = box.querySelector("#none");
    const match = (d) => { const q = norm(f.value.trim()); return !q || norm(d.title).includes(q) || String(d.num) === q || norm(code(d)) === q; };
    const sync = () => {
      ok.textContent = sel.size ? `Usar ${sel.size} tema${sel.size > 1 ? "s" : ""}` : "Usar todos los temas";
      none.disabled = !sel.size;
      l.querySelectorAll("[data-all]").forEach((b) => {
        const g = groups.find(([k]) => k === b.dataset.all)[1].filter(match);
        b.textContent = g.every((d) => sel.has(d.id)) ? "Quitar" : "Marcar todos";
      });
    };
    const paint = () => {
      l.innerHTML = groups.map(([k, g]) => {
        const v = g.filter(match);
        return !v.length ? "" : `<section class="pk-group"><div class="pk-h"><span class="grow"><b>${cfg.temario === "A2" ? "Bloque " + esc(k) : esc(k)}</b> · ${esc(bl[k].startsWith(k + ". ") ? bl[k].slice(k.length + 2) : bl[k])}</span><button class="btn quiet small" data-all="${esc(k)}"></button></div>
          ${v.map((d) => `<label class="pk-item"><input type="checkbox" value="${d.id}" ${sel.has(d.id) ? "checked" : ""}>
            <b class="pk-n">${esc(code(d))}</b><span class="grow pk-t">${esc(d.title)}</span><span class="tiny pk-q">${d.questions} preg.</span></label>`).join("")}</section>`;
      }).join("") || `<div class="empty">Ningún tema coincide con la búsqueda.</div>`;
      sync();
    };
    paint();
    f.addEventListener("input", () => { paint(); l.scrollTop = 0; });
    l.addEventListener("change", (e) => { e.target.checked ? sel.add(e.target.value) : sel.delete(e.target.value); sync(); });
    l.addEventListener("click", (e) => {
      const b = e.target.closest("[data-all]"); if (!b) return;
      const g = groups.find(([k]) => k === b.dataset.all)[1].filter(match), quitar = g.every((d) => sel.has(d.id));
      g.forEach((d) => quitar ? sel.delete(d.id) : sel.add(d.id));
      l.querySelectorAll("input").forEach((c) => { c.checked = sel.has(c.value); });
      sync();
    });
    none.addEventListener("click", () => { sel.clear(); l.querySelectorAll("input").forEach((c) => { c.checked = false; }); sync(); });
    box.querySelector("#x").addEventListener("click", close);
    ok.addEventListener("click", () => { cfg.temas = [...sel]; close(); done(); });
    // en el móvil no se abre el teclado solo; en el PC el foco va a la lista para mover con las flechas
    l.focus({ preventScroll: true });
  });
  m.addEventListener("keydown", (e) => { if (e.key === "Escape") m.remove(); });
}

/* ------------------------------------------------------------------ hacer test */
route(/^\/t\/(\d+)$/, async (id) => {
  $app.innerHTML = topbar("Test", { back: true }) + loading();
  let t = await api("/tests/" + id);
  if (t.finished_at) return results(t);
  const key = "pos-" + id;
  let pos = sessionStorage.getItem(key);
  pos = pos == null ? Math.max(0, t.items.findIndex((x) => x.chosen == null)) : +pos;
  let t0 = Date.now();
  document.body.classList.add("testing");
  guard = { hash: "#/t/" + id, sim: t.kind === "simulacro", exam: t.mode === "examen", onFinish: () => finish(true) };
  const deadline = t.time_left != null ? Date.now() + t.time_left * 1000 : null;
  const clock = () => {
    const el = document.getElementById("clock"); if (!deadline) return;
    const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
    if (el) { el.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`; el.classList.toggle("low", left < 600); }
    if (left <= 0 && guard) { clearInterval(tickTimer); tickTimer = null; toast("Se acabó el tiempo", 3500); finish(true); }
  };
  if (deadline) tickTimer = setInterval(clock, 1000);

  const answered = () => t.items.filter((x) => x.chosen != null).length;
  const inf = t.kind === "infinito";
  let seenQ; try { seenQ = new Set(JSON.parse(sessionStorage.getItem(key + "s") || "[]")); } catch (e) { seenQ = new Set(); }
  t.items.forEach((x, i) => { if (x.chosen != null) seenQ.add(i); });
  // cuadraditos para ir a cualquier pregunta: verde bien, rojo mal, apagadas las que no has visto, marcada la actual
  const qnav = () => t.items.map((x, i) => {
    let c = x.chosen == null ? (seenQ.has(i) ? "vis" : "unseen") : "ans";
    if (t.mode === "practica" && x.is_correct != null) c = x.is_correct ? "ok" : "ko";
    return `<button class="qn ${c} ${i === pos ? "cur" : ""}" data-qi="${i}" aria-label="Pregunta ${i + 1}">${i + 1}</button>`;
  }).join("");
  let loadingMore = false;
  const moreIfNeeded = async () => {
    if (!inf || loadingMore || pos < t.items.length - 3) return;
    loadingMore = true;
    try {
      const nt = await api(`/tests/${id}/more`, { body: {} });
      nt.items.forEach((x, i) => { if (t.items[i]) nt.items[i] = Object.assign(t.items[i], x.chosen == null ? {} : x); });
      t.items = nt.items; t.n = nt.n;
      const nx = $app.querySelector("#next"); if (nx) nx.disabled = pos >= t.items.length - 1;
    } catch (e) { }
    loadingMore = false;
  };
  const draw = () => {
    moreIfNeeded();
    sessionStorage.setItem(key, pos);
    seenQ.add(pos); try { sessionStorage.setItem(key + "s", JSON.stringify([...seenQ])); } catch (e) { }
    const it = t.items[pos];
    const shown = t.mode === "practica" && it.chosen != null;
    const tags = [
      it.origin === "ia" ? `<span class="tag ia">IA</span>` : "",
      it.law_short ? `<span class="tag exam">${esc(it.law_short)}${it.law_art ? " · " + esc(it.law_art.toLowerCase().replace("artículo", "art.")) : ""}</span>` : "",
      it.is_exam ? `<span class="tag exam">Examen</span>` : "",
      it.escala ? `<span class="tag">${it.escala}</span>` : "",
      it.a1_doc ? `<span class="tag">${temaLabel(it.a1_doc)}</span>` : "",
      it.a2_doc ? `<span class="tag">${temaLabel(it.a2_doc)}</span>` : "",
    ].join("");
    const okN = t.items.filter((x) => x.is_correct === 1).length;
    $app.innerHTML = topbar(t.session ? "Sesión de hoy" : t.title || "Test", { back: true, right: `${deadline ? `<span class="clock" id="clock" aria-label="Tiempo restante"></span>` : ""}<button class="btn small quiet" id="nav">${inf ? `∞ ${answered()}` : `${pos + 1}/${t.n}`}</button>` }) + `<main>
      ${inf ? `<p class="tiny infline">${answered()} respondidas${answered() ? ` · ${Math.round((100 * okN) / answered())}% de acierto` : ""} · sin final, termina cuando quieras</p>` : `<div class="progress" aria-hidden="true"><i style="width:${(100 * answered()) / t.n}%"></i></div>`}
      ${sesStrip(t.session && Object.assign(t.session, { steps: t.session.steps.map((x) => (x.test_id === t.id ? Object.assign(x, { done_n: answered() }) : x)) }))}
      <div class="qmeta">${tags}</div>
      <div class="qstrip" id="qstrip">${qnav()}</div>
      <div class="qtext">${glText(it.text, (it.gl || {}).text)}</div>
      <div class="opts" role="radiogroup">${L.filter((k) => it[k]).map((k) => {
        let c = "";
        if (shown) { if (k === it.correct) c = "right"; else if (k === it.chosen) c = "wrong"; }
        else if (k === it.chosen) c = "sel";
        return `<div class="opt ${c}" data-k="${k}" role="radio" tabindex="0" aria-checked="${k === it.chosen}" ${shown ? 'aria-disabled="true"' : ""}><span class="bub">${k}</span><span class="txt">${glText(it[k], (it.gl || {})[k])}</span></div>`;
      }).join("")}</div>
      <div id="after">${shown ? (it.pending ? `<div class="verdict ${it.is_correct ? "ok" : "ko"}">${it.is_correct ? "Correcta" : `Incorrecta. Es la ${it.correct.toUpperCase()}`}</div><p class="tiny"><span class="spinner"></span></p>` : afterAnswer(it)) : t.mode === "practica" ? "" : `<p class="tiny" style="margin-top:12px">Modo examen: verás las soluciones al corregir. Acierto +1, fallo −1/3, en blanco 0.${it.chosen ? " Toca otra vez tu respuesta para dejarla en blanco." : ""}</p>`}</div>
    </main>
    <aside class="qside"><p class="tiny">${inf ? `${answered()} respondidas` : `${answered()} de ${t.n} respondidas`}</p><div class="qgrid">${qnav()}</div>
      <p class="tiny qleg"><i class="qn ok"></i>bien <i class="qn ko"></i>mal <i class="qn unseen"></i>sin ver</p></aside>
    <div class="testbar"><div class="in">
      <button class="btn quiet" id="prev" ${pos === 0 ? "disabled" : ""} aria-label="Anterior">‹</button>
      ${inf ? `<button class="btn grow" id="next" ${pos >= t.items.length - 1 ? "disabled" : ""}>${it.chosen == null ? "Saltar" : "Siguiente"}</button><button class="btn quiet" id="fin">Terminar</button>`
        : pos < t.n - 1 ? `<button class="btn grow" id="next">${it.chosen == null ? "Saltar" : "Siguiente"}</button>` : `<button class="btn grow guide" id="fin">${t.mode === "examen" ? "Corregir test" : t.session ? "Terminar bloque" : "Terminar"}</button>`}
    </div></div>`;
    $app.querySelectorAll(".opts .opt").forEach((b) => {
      const go = () => { if (b.getAttribute("aria-disabled") !== "true") choose(b.dataset.k); };
      b.addEventListener("click", go);
      b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
    $app.querySelector("#prev").onclick = () => { pos--; t0 = Date.now(); draw(); };
    const nx = $app.querySelector("#next"); nx && (nx.onclick = () => { pos++; t0 = Date.now(); draw(); });
    const fn = $app.querySelector("#fin"); fn && (fn.onclick = finish);
    $app.querySelector("#nav").onclick = navigator;
    $app.querySelectorAll(".qstrip, .qgrid").forEach((g) => g.addEventListener("click", (e) => {
      const b = e.target.closest("[data-qi]"); if (!b || +b.dataset.qi === pos) return;
      pos = +b.dataset.qi; t0 = Date.now(); draw(); window.scrollTo(0, 0);
    }));
    const qs = $app.querySelector("#qstrip .cur");
    if (qs) { const st = qs.parentElement; st.style.scrollBehavior = "auto"; st.scrollLeft = qs.offsetLeft - st.clientWidth / 2 + qs.clientWidth / 2; }
    if (shown && !it.pending) wireAfter(it);
    clock();
  };
  async function choose(k) {
    const it = t.items[pos];
    if (t.mode === "examen" && it.chosen === k) k = null;           // segunda pulsación: en blanco
    const myPos = pos;
    // corrección al instante: el resultado se pinta ya y la explicación llega cuando responde el servidor
    if (t.mode === "practica" && it.ck != null && it.chosen == null && k) {
      const right = "abcd"[(((it.ck - it.id * 7 - 3) % 4) + 4 * 100) % 4];
      Object.assign(it, { chosen: k, correct: right, is_correct: k === right ? 1 : 0, pending: true });
      draw();
    }
    try {
      const r = await api(`/tests/${id}/answer`, { body: { pos: myPos, chosen: k, ms: Date.now() - t0 } });
      if (t.mode === "practica") { Object.assign(it, r); delete it.pending; } else it.chosen = k;
      if (pos !== myPos) return;                                      // ya pasó a otra pregunta: no repintar
      draw();
      if (t.mode === "examen" && k && pos < t.n - 1) setTimeout(() => { pos++; t0 = Date.now(); draw(); }, 180);
    } catch (e) {
      if (it.pending) { Object.assign(it, { chosen: null, is_correct: null, pending: false }); if (pos === myPos) draw(); }
      toast(e.message);
    }
  }
  async function finish(force) {
    const left = t.n - answered();
    if (!inf && !force && left && !confirm(`Te quedan ${left} sin responder. ¿Corregir igualmente?`)) return;
    let r;
    try { r = await api(`/tests/${id}/finish`, { body: {} }); } catch (e) { return toast(e.message); }
    if (r.deleted) { sessionStorage.removeItem(key); guard = null; document.body.classList.remove("testing"); location.hash = "#/"; return; }
    t = r;
    sessionStorage.removeItem(key);
    guard = null; if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    results(t);
  }
  function navigator() {
    modal(`<h2>Ir a la pregunta</h2><div class="navgrid">${t.items.map((x, i) => {
      let c = x.chosen != null ? "ans" : ""; if (t.mode === "practica" && x.is_correct != null) c = x.is_correct ? "ok" : "ko";
      return `<button class="${c} ${i === pos ? "cur" : ""}" data-i="${i}">${i + 1}</button>`; }).join("")}</div>
      <div class="hr"></div><button class="btn guide block" id="mf">${t.mode === "examen" ? "Corregir test" : "Terminar test"}</button>`, (box, close) => {
      box.querySelector(".navgrid").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; pos = +b.dataset.i; close(); draw(); });
      box.querySelector("#mf").onclick = () => { close(); finish(); };
    });
  }
  draw();
}, "test");

function afterAnswer(it) {
  const ok = it.chosen === it.correct;
  return `<div class="verdict ${ok ? "ok" : "ko"}">${ok ? "Correcta" : `Incorrecta. Es la ${it.correct.toUpperCase()}`}</div>
    ${it.overridden ? `<p class="tiny">Corregida por ti (el banco decía ${it.correct_bank.toUpperCase()}).</p>` : ""}
    ${it.explanation ? `<div class="note expl">${esc(it.explanation)}</div>` : ""}
    ${it.comments ? `<p class="tiny" style="margin-top:8px">Fuente: ${esc(it.comments)}</p>` : ""}
    ${it.law_id ? `<p class="small" style="margin-top:6px"><a href="#/ley/${encodeURIComponent(it.law_id)}/${encodeURIComponent(it.law_art || "")}">Leer el ${esc((it.law_art || "artículo").toLowerCase())} en el BOE consolidado</a></p>` : ""}
    ${it.origin === "ia" ? rateBlock(it) : ""}
    ${readyLine(it)}
    ${sourcesBlock(it)}`;
}
/* qué IA se usa ahora: se enseña en pequeño en los tests */
const IA_ACT = { t: 0, v: null, p: null };
async function iaActive() {
  if (IA_ACT.v && Date.now() - IA_ACT.t < 30000) return IA_ACT.v;
  if (!IA_ACT.p) IA_ACT.p = api("/ia/activa").then((v) => { IA_ACT.v = v; IA_ACT.t = Date.now(); return v; }).finally(() => { IA_ACT.p = null; });
  return IA_ACT.p;
}
async function fillEngine(root = document) {
  const els = root.querySelectorAll(".ia-engine:not([data-done])");
  if (!els.length) return;
  let a; try { a = await iaActive(); } catch (e) { return; }
  const html = a.engine === "local" ? `<span class="eng on"></span>IA: portátil (${esc(a.model || "local")})`
    : a.engine === "gemini" ? `<span class="eng on"></span>IA: Gemini`
    : a.engine === "local-parcial" ? `<span class="eng warn"></span>IA: el portátil solo hace definiciones y fichas · <a href="#/estado-ia">enciende Gemini</a>`
    : `<span class="eng off"></span>Ninguna IA encendida · <a href="#/estado-ia">enciende una</a>`;
  els.forEach((e) => { e.innerHTML = html; e.dataset.done = "1"; e.classList.toggle("err", a.engine === "none"); });
}
function readyLine(it) {
  setTimeout(() => fillEngine(), 0);
  return readyLine0(it) + `<p class="tiny ia-engine"></p>`;
}
function readyLine0(it) {
  const r = it.ready || {};
  const have = [r.ia && "IA", r.internet && "Internet"].filter(Boolean);
  if (!have.length) return `<p class="tiny ready-line">Sin precargar: IA e Internet tardarán unos segundos.</p>`;
  const miss = [!r.ia && "IA", !r.internet && "Internet"].filter(Boolean);
  const txt = have.length > 1 ? "Precargadas las respuestas de IA e Internet" : `Precargada la respuesta de ${have[0]}`;
  return `<p class="tiny ready-line"><span class="dot"></span>${txt}${miss.length ? ` · ${miss[0]} tardará unos segundos` : ""}.</p>`;
}
function rateBlock(it) {
  const b = (v, t) => `<button class="chip" data-rate="${v}" aria-pressed="${it.rating === v}">${t}</button>`;
  return `<div class="row wrap" data-rq="${it.id}" style="margin-top:10px"><span class="small muted">¿Nivel de examen?</span>
    ${b("facil", "Demasiado fácil")}${b("bien", "Nivel adecuado")}</div>`;
}
const readyDot = (it, k) => (it.ready && it.ready[k] ? `<span class="ready" title="Ya preparada: sale al instante">lista</span>` : "");
function sourcesBlock(it) {
  return `<div class="srcs" data-q="${it.id}" data-ch="${it.chosen || ""}">
      <button data-s="temario">${ICON.book}Temario</button><button data-s="internet">${ICON.web}Internet${readyDot(it, "internet")}</button><button data-s="ia">${ICON.ai}IA${readyDot(it, "ia")}</button></div>
    <div class="srcpanel" id="sp-${it.id}"></div>
    <p class="row wrap" style="margin-top:12px"><button class="btn quiet small" data-fix="${it.id}">La correcta es otra</button><button class="btn quiet small" data-rep="${it.id}">Esta pregunta está mal</button></p>`;
}
function wireAfter(it, root = $app, onFix) {
  root.querySelectorAll(`[data-rq="${it.id}"]`).forEach((g) => g.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-rate]"); if (!b) return;
    const v = it.rating === b.dataset.rate ? "" : b.dataset.rate;
    try {
      const r = await api(`/questions/${it.id}/rate`, { body: { rating: v } });
      it.rating = v || null;
      g.querySelectorAll("[data-rate]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.rate === it.rating));
      if (v === "facil") toast(`Anotado. Las próximas saldrán más difíciles (nivel ${r.level} de 3)`);
      else if (v) toast("Anotado");
    } catch (err) { toast(err.message); }
  }));
  root.querySelectorAll(`.srcs[data-q="${it.id}"]`).forEach((g) => g.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    g.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    loadSource(it, b.dataset.s, root.querySelector("#sp-" + it.id));
  }));
  const rp = root.querySelector(`[data-rep="${it.id}"]`);
  rp && rp.addEventListener("click", () => reportQuestion(it, rp));
  const fx = root.querySelector(`[data-fix="${it.id}"]`);
  fx && fx.addEventListener("click", () => fixCorrect(it, (q) => { Object.assign(it, q, { is_correct: it.chosen === q.correct ? 1 : 0 }); onFix ? onFix() : render(); }));
}
const MOTIVOS = ["Ambigua", "Hay más de una correcta", "Ninguna es correcta", "La solución está mal", "Dato desactualizado", "Repetida", "Mal redactada"];
function reportQuestion(it, btn) {
  const picked = new Set();
  modal(`<h2>¿Qué le pasa?</h2><p class="small muted">Se retira de tus tests al momento. La IA la revisa en segundo plano: si tiene arreglo vuelve corregida, si estaba bien vuelve y te explica por qué.</p>
    <div class="chips" id="mot">${MOTIVOS.map((m) => `<button class="chip" data-m="${esc(m)}" aria-pressed="false">${esc(m)}</button>`).join("")}</div>
    <label class="field"><span>Detalle (opcional)</span><textarea id="motx" rows="3" placeholder="Por ejemplo: desde 2023 el plazo es de 10 días"></textarea></label>
    <p class="small err" id="moterr" hidden>Elige un motivo o escribe el detalle</p>
    <button class="btn guide block" id="motok">Retirar y revisar</button>`, (box, close) => {
    box.querySelector("#mot").onclick = (e) => { const b = e.target.closest("[data-m]"); if (!b) return; const m = b.dataset.m; picked.has(m) ? picked.delete(m) : picked.add(m); b.setAttribute("aria-pressed", picked.has(m)); box.querySelector("#moterr").hidden = true; };
    box.querySelector("#motx").oninput = () => { box.querySelector("#moterr").hidden = true; };
    box.querySelector("#motok").onclick = async () => {
      const txt = box.querySelector("#motx").value.trim();
      if (!picked.size && !txt) { box.querySelector("#moterr").hidden = false; return; }
      try {
        await api(`/questions/${it.id}/report`, { body: { motivo: [...picked].join(", ") + (txt ? (picked.size ? ". " : "") + txt : "") } });
        close(); toast("Retirada. La IA la revisará y te avisará", 3500);
        if (btn) { btn.disabled = true; btn.textContent = "Reportada"; }
      } catch (e) { toast(e.message); }
    };
  });
}
route(/^\/calidad$/, async () => {
  $app.innerHTML = topbar("Preguntas reportadas", { back: true }) + loading();
  const r = await api("/calidad");
  const ST = { pendiente: ["", "Pendiente de revisar"], bien: ["ok", "Estaba bien: ha vuelto"], corregida: ["ok", "Corregida y devuelta"], descartada: ["ia", "Descartada"], restaurada: ["", "La devolviste tú"] };
  $app.innerHTML = topbar("Preguntas reportadas", { back: true }) + `<main>
    <section class="sheet"><p class="small">${r.pending} pendientes de revisar · ${r.duplicates} duplicadas retiradas automáticamente</p>
      <p class="tiny">La IA revisa una cada pocos minutos cuando hay alguna encendida. Las duplicadas son preguntas de IA casi iguales a otra que ya tenías; las que ya habías respondido se quedan.</p></section>
    <section class="sheet">${r.items.length ? r.items.map((x) => `<div class="list-item"><div class="small">${esc((x.text || "").slice(0, 160))}</div>
      <div class="tiny"><span class="tag ${ST[x.status][0]}">${ST[x.status][1]}</span> · ${esc(x.motivo || "")} · ${fmtDate(x.created_at)}</div>
      ${x.resultado ? `<p class="small muted" style="margin:6px 0 0">${esc(x.resultado)}</p>` : ""}
      ${x.status === "pendiente" || x.status === "descartada" ? `<button class="btn quiet small" data-undo="${x.id}" style="margin-top:6px">Devolverla a mis tests</button>` : ""}
      ${x.question_id ? ` <a class="small" href="#/q/${x.question_id}">Ver</a>` : ""}</div>`).join("") : `<p class="small muted">No has reportado ninguna pregunta.</p>`}</section>
  </main>`;
  $app.querySelectorAll("[data-undo]").forEach((b) => b.onclick = async () => { try { await api(`/calidad/${b.dataset.undo}/undo`, { body: {} }); toast("Devuelta"); render(); } catch (e) { toast(e.message); } });
});
function fixCorrect(it, cb) {
  modal(`<h2>¿Cuál es la correcta?</h2><p class="small muted">Se guardará en el banco y se recalcularán tus resultados de esta pregunta.</p>
    <div class="opts">${L.filter((k) => it[k]).map((k) => `<button class="opt ${k === it.correct ? "right" : ""}" data-k="${k}"><span class="bub">${k}</span><span class="txt">${esc(it[k])}</span></button>`).join("")}</div>`,
    (box, close) => box.querySelectorAll(".opt").forEach((b) => b.addEventListener("click", async () => {
      try { const q = await api(`/questions/${it.id}/correct`, { body: { letter: b.dataset.k } }); close(); toast("Respuesta corregida"); cb(q); }
      catch (e) { toast(e.message); }
    })));
}
const hl = (s) => esc(s).replace(/\{\{/g, '<mark class="ans">').replace(/\}\}/g, "</mark>").replace(/\[\[/g, "<mark>").replace(/\]\]/g, "</mark>");
/* Enlace al tema que salta al párrafo del fragmento y lo resalta */
function jumpHref(doc, page, snip) {
  const terms = [...new Set([...(snip || "").matchAll(/\{\{(.+?)\}\}|\[\[(.+?)\]\]/g)].map((m) => m[1] || m[2]))].slice(0, 14);
  const passage = (snip || "").replace(/\[\[|\]\]|\{\{|\}\}/g, "").replace(/^…|…$/g, "").trim().slice(0, 600);
  return `#/tema/${doc}/p/${page}/h/${encodeURIComponent(JSON.stringify({ t: terms, s: passage }))}`;
}
const reEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function markPage(text, hlInfo) {
  const termRe = hlInfo.t && hlInfo.t.length
    ? new RegExp("(?<![\\p{L}\\p{N}])(" + hlInfo.t.map((w) => reEsc(esc(w))).join("|") + ")(?![\\p{L}\\p{N}])", "giu") : null;
  const terms = (h) => (termRe ? h.replace(termRe, "<mark>$1</mark>") : h);
  let a = -1, b = -1;
  if (hlInfo.s && hlInfo.s.length > 8) {
    const words = hlInfo.s.split(/\s+/).filter(Boolean).map(reEsc);
    const m = new RegExp(words.join("\\s+")).exec(text);
    if (m) { a = m.index; b = m.index + m[0].length; }
  }
  if (a < 0) return { html: terms(esc(text)), found: false };
  return { html: esc(text.slice(0, a)) + `<mark class="jump" tabindex="-1">${terms(esc(text.slice(a, b)))}</mark>` + esc(text.slice(b)), found: true };
}
/* ---- términos con definición: subrayado rosa (el servidor dice dónde aparecen) */
const glOn = () => LS.get("gloss", true);
function setGloss(on, quiet) {
  LS.set("gloss", !!on);
  document.querySelectorAll(".glbox").forEach((b) => b.remove());
  if (on) { if (!quiet) render(); }
  else document.querySelectorAll(".glt").forEach((t) => t.replaceWith(document.createTextNode(t.textContent)));
  toast(on ? "Subrayados activados" : "Subrayados desactivados. Puedes volver a activarlos en Ajustes", 3000);
}
function glText(s, spans) {
  s = s || "";
  if (!spans || !spans.length || !glOn()) return esc(s);
  let out = "", i = 0;
  for (const [a, b, k] of [...spans].sort((x, y) => x[0] - y[0])) {
    if (a < i) continue;
    out += esc(s.slice(i, a)) + `<span class="glt" data-k="${esc(k)}" role="button" tabindex="0">${esc(s.slice(a, b))}</span>`;
    i = b;
  }
  return out + esc(s.slice(i));
}
const glCache = {};
document.addEventListener("click", async (e) => {
  const t = e.target.closest && e.target.closest(".glt");
  if (!t) return;
  e.preventDefault(); e.stopPropagation();                   // tocar un término no marca la opción
  const opt = t.closest(".opt");
  const anchor = opt || t.closest(".qtext");
  if (!anchor) return;
  const k = t.dataset.k;
  const next = anchor.nextElementSibling;
  if (next && next.classList.contains("glbox")) {
    const same = next.dataset.k === k;
    next.remove(); anchor.querySelectorAll(".glt.on").forEach((x) => x.classList.remove("on"));
    if (same) return;
  }
  anchor.querySelectorAll(".glt.on").forEach((x) => x.classList.remove("on"));
  t.classList.add("on");
  const box = document.createElement("div");
  box.className = "glbox" + (opt ? " underopt" : ""); box.dataset.k = k;
  box.innerHTML = `<div class="row"><b class="grow">${esc(t.textContent)}</b><button class="x" aria-label="Cerrar">×</button></div><div class="glb"><span class="spinner"></span></div>`;
  anchor.after(box);
  box.querySelector(".x").onclick = (ev) => { ev.stopPropagation(); box.remove(); t.classList.remove("on"); };
  try {
    const r = glCache[k] || (glCache[k] = await api("/glosario/t/" + encodeURIComponent(k)));
    box.querySelector(".glb").innerHTML = `${r.siglas ? `<p class="tiny">${esc(r.siglas)}</p>` : ""}<p class="small">${esc(r.definicion)}</p>${r.ejemplo ? `<p class="small muted"><b>Ejemplo:</b> ${esc(r.ejemplo)}</p>` : ""}<p class="tiny" style="margin-top:6px"><a href="javascript:void 0" class="gloff">Quitar subrayados y definiciones</a></p>`;
    box.querySelector(".gloff").onclick = (ev) => { ev.stopPropagation(); setGloss(false); };
  } catch (err) { box.querySelector(".glb").innerHTML = `<p class="small err">${esc(err.message)}</p>`; }
}, true);

/* ---- esquemas visuales (Mermaid en local, con el CDN de reserva) */
let mermaidP = null, mmN = 0;
function loadMermaid() {
  if (!mermaidP) mermaidP = new Promise((res, rej) => {
    const add = (src, fail) => { const t = document.createElement("script"); t.src = src; t.onload = () => window.mermaid ? res(window.mermaid) : fail(); t.onerror = fail; document.head.appendChild(t); };
    add("/static/vendor/mermaid.min.js", () => add("https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js", () => { mermaidP = null; rej(new Error("No se pudo cargar el dibujante de esquemas")); }));
  });
  return mermaidP;
}
const isDark = () => { const t = LS.get("theme", "auto"); return t === "dark" || (t === "auto" && matchMedia("(prefers-color-scheme: dark)").matches); };
function grafoToMermaid(e) {
  const q = (t) => '"' + String(t || "").replace(/"/g, "#quot;").replace(/[\r\n]+/g, " ").slice(0, 90) + '"';
  const id = (x) => "n_" + String(x || "").replace(/[^A-Za-z0-9_]/g, "_");
  const nodes = (e.nodos || []).slice(0, 24);
  if (nodes.length < 2) return "";
  const known = new Set(nodes.map((n) => id(n.id)));
  const lines = [`flowchart ${e.direccion === "LR" ? "LR" : "TD"}`];
  for (const n of nodes) {
    const t = q(n.texto);
    const shape = n.forma === "rombo" ? `{${t}}` : n.forma === "redondo" ? `(${t})` : `[${t}]`;
    lines.push(`  ${id(n.id)}${shape}${n.marca === "ok" ? ":::ok" : n.marca === "ko" ? ":::ko" : ""}`);
  }
  for (const a of (e.aristas || []).slice(0, 40)) {
    if (!known.has(id(a.de)) || !known.has(id(a.a))) continue;
    lines.push(`  ${id(a.de)} -->${a.texto ? "|" + q(a.texto) + "|" : ""} ${id(a.a)}`);
  }
  return lines.join("\n");
}
function esquemaHtml(e) {
  if (!e || e.tipo === "ninguno") return "";
  const cap = e.titulo ? `<figcaption>${esc(e.titulo)}</figcaption>` : "";
  const tabla = e.tabla || (e.filas ? { columnas: e.columnas, filas: e.filas } : null);
  if (e.tipo === "tabla" && tabla && (tabla.filas || []).length) {
    const cols = tabla.columnas || [];
    const rows = tabla.filas.map((f) => (Array.isArray(f) ? f : String(f).split("|").map((c) => c.trim())));
    return `<figure class="diagram">${cap}<div class="tblwrap"><table class="tbl cmp">${cols.length ? `<thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>` : ""}<tbody>${rows.map((f) => `<tr>${f.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></figure>`;
  }
  const code = e.tipo === "grafo" ? grafoToMermaid(e) : e.mermaid;
  if (!code) return "";
  return `<figure class="diagram">${cap}<div class="mm" data-code="${esc(code)}"><span class="spinner"></span></div><p class="tiny mmhint">${/:::(ok|ko)/.test(code) ? `<span class="lg ok"></span>correcta <span class="lg ko"></span>opciones falsas · ` : ""}toca para ampliar</p></figure>`;
}
function mmPrepare(code) {
  // colores de la app para la respuesta correcta (:::ok) y las falsas (:::ko)
  if (/^\s*(flowchart|graph)\b/.test(code) && /:::(ok|ko)\b/.test(code)) {
    const v = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    code = code.replace(/^\s*(classDef|style|linkStyle)\b.*$/gm, "");
    code += `\nclassDef ok fill:${v("--ok-soft")},stroke:${v("--ok")},stroke-width:2.5px,color:${v("--ink")}`;
    code += `\nclassDef ko fill:${v("--ko-soft")},stroke:${v("--ko")},stroke-width:1.5px,color:${v("--ink")}`;
  }
  return code.replace(/\s*[-–(]\s*(correcta|incorrecta)\s*\)?(?=["\]])/gi, "");
}
function mmTheme() {
  const v = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const font = getComputedStyle(document.body).fontFamily;
  return { startOnLoad: false, securityLevel: "strict", theme: "base", fontFamily: font,
    flowchart: { htmlLabels: false, curve: "basis", padding: 12, nodeSpacing: 28, rankSpacing: 42 },
    themeVariables: { darkMode: isDark(), background: v("--paper"), fontFamily: font, fontSize: "14px",
      primaryColor: v("--sheet"), primaryTextColor: v("--ink"), primaryBorderColor: v("--line"),
      secondaryColor: v("--sheet"), tertiaryColor: v("--paper"), lineColor: v("--ink-3"), textColor: v("--ink"),
      mainBkg: v("--sheet"), nodeBorder: v("--ink-3"), clusterBkg: v("--paper"), edgeLabelBackground: v("--paper"),
      actorBkg: v("--sheet"), actorBorder: v("--ink-3"), actorTextColor: v("--ink"), signalColor: v("--ink-2"), signalTextColor: v("--ink"),
      noteBkgColor: v("--guide-soft"), noteTextColor: v("--ink"), noteBorderColor: v("--guide") } };
}
async function drawDiagrams(root) {
  const nodes = [...root.querySelectorAll(".mm[data-code]")];
  if (!nodes.length) return;
  let m;
  try { m = await loadMermaid(); } catch (e) { nodes.forEach((n) => n.closest("figure").remove()); return; }
  m.initialize(mmTheme());
  for (const n of nodes) {
    const code = mmPrepare(n.dataset.code); n.removeAttribute("data-code");
    try {
      const { svg } = await m.render("mm" + (++mmN), code);
      n.innerHTML = svg;
      n.onclick = () => modal(`<div class="mmbig">${svg}</div>`, () => {});
    } catch (e) {
      document.getElementById("dmm" + mmN)?.remove();
      n.closest("figure").remove();                     // si la IA escribió mal el diagrama, no se enseña
    }
  }
}

async function loadSource(it, which, el, refresh = false) {
  const markReady = () => { it.ready = Object.assign({}, it.ready, { [which]: true }); };
  el.innerHTML = `<div class="sheet"><span class="spinner"></span> ${which === "ia" ? "Preguntando a la IA…" : which === "internet" ? "Buscando en Internet…" : "Buscando en el temario…"}</div>`;
  try {
    const r = await api(`/questions/${it.id}/sources/${which}?chosen=${it.chosen || ""}${refresh ? "&refresh=1" : ""}`, { timeout: which === "ia" ? 100000 : 45000 });
    if (which !== "temario") markReady();
    if (which === "temario") {
      const strong = r.hits.some((h) => h.has_answer);
      el.innerHTML = `<div class="sheet">${r.hits.length ? (strong ? "" : `<p class="small muted" style="margin-bottom:6px">El temario no recoge la respuesta de forma literal; estos son los párrafos más relacionados. Contrasta con la IA o Internet.</p>`)
        + r.hits.map((h) => `<div class="hit"><div class="where">${h.has_answer ? `<span class="tag ok">Contiene la respuesta</span> ` : ""}<a href="${jumpHref(h.doc_id, h.page, h.snip)}">${h.temario} · ${h.temario === "A2" ? "Bloque " + h.bloque + ", " : ""}tema ${h.num} · pág. ${h.page}</a> — ${esc(h.title.slice(0, 70))}</div><div class="snip">${hl(h.snip)}</div></div>`).join("")
        : `<p class="muted small">No hay coincidencias en el temario indexado (${r.indexed_pages} páginas).</p>`}
        ${r.negative ? `<p class="tiny" style="margin-top:6px">Pregunta en negativo: se muestran los párrafos donde aparecen las opciones que sí son ciertas.</p>` : ""}</div>`;
    } else if (which === "internet") {
      const eng = (r.engines || []).filter(Boolean);
      el.innerHTML = `<div class="sheet">${r.results.length ? r.results.map((x) => `<div class="hit"><div class="where"><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>${x.engine ? ` <span class="tiny">· ${esc(x.engine)}</span>` : ""}</div><div class="snip">${esc(x.snippet)}</div></div>`).join("")
        : `<p class="muted small">No he encontrado resultados que hablen de esta pregunta. Prueba con los enlaces de abajo.</p>`}
        ${[...(r.notes || []), ...(r.errors || [])].length ? `<p class="tiny" style="margin-top:6px">Aviso: ${esc([...(r.notes || []), ...(r.errors || [])].join(" · "))}</p>` : ""}
        <p class="tiny" style="margin-top:8px"><a href="${esc(r.search_url)}" target="_blank" rel="noopener">Buscar en Google</a> · <a href="${esc(r.wiki_url || "https://es.wikipedia.org")}" target="_blank" rel="noopener">Buscar en Wikipedia</a> · <a href="javascript:void 0" id="nr">Buscar de nuevo</a>${eng.length ? ` <span>· vía ${esc(eng.join(", "))}${r.cached ? " (precargado)" : ""}</span>` : ""}</p></div>`;
      const nr = el.querySelector("#nr"); nr && (nr.onclick = () => loadSource(it, which, el, true));
    } else {
      const agree = r.coincide && r.respuesta_ia === r.respuesta_banco;
      el.innerHTML = `<div class="sheet"><div class="ai-head"><b>La IA marca la ${String(r.respuesta_ia).toUpperCase()}</b>
        <span class="tag ${agree ? "" : "ia"}">${agree ? "Coincide con el banco" : "No coincide con el banco"}</span></div>
        <p>${esc(r.explicacion)}</p>
        ${(r.por_que_no || []).length ? `<ul class="small" style="padding-left:18px;margin:0 0 8px">${r.por_que_no.map((p) => `<li><b>${esc(p.letra.toUpperCase())}</b>: ${esc(p.motivo)}</li>`).join("")}</ul>` : ""}
        ${r.referencia ? `<p class="small muted">Referencia: ${esc(r.referencia)}</p>` : ""}
        ${r.truco ? `<p class="small"><b>Truco:</b> ${esc(r.truco)}</p>` : ""}
        ${esquemaHtml(r.esquema)}
        ${r.esquema && r.esquema.tipo && r.esquema.tipo !== "ninguno" ? `<p class="tiny" style="margin:-4px 0 8px"><a href="javascript:void 0" id="redoesq">¿El esquema está mal? Rehacerlo con Gemini</a></p>` : ""}
        ${!r.esquema ? `<p class="small"><button class="btn quiet small" id="addesq">${ICON.ai} Añadir esquema</button></p>` : ""}
        <p class="tiny">La IA puede equivocarse; contrástalo con el temario. ${r.cached ? `<a href="javascript:void 0" id="rf">Volver a preguntar</a>` : ""}</p></div>`;
      const rf = el.querySelector("#rf"); rf && (rf.onclick = () => loadSource(it, which, el, true));
      drawDiagrams(el);
      const re = el.querySelector("#redoesq");
      re && (re.onclick = async () => {
        re.outerHTML = `<span id="redoesq"><span class="spinner"></span> Rehaciendo el esquema con Gemini…</span>`;
        try { await api(`/questions/${it.id}/esquema`, { body: { rehacer: true }, timeout: 90000 }); loadSource(it, which, el); }
        catch (e) { toast(e.message, 4000); loadSource(it, which, el); }
      });
      const ae = el.querySelector("#addesq");
      ae && (ae.onclick = async () => {
        ae.disabled = true; ae.innerHTML = `<span class="spinner"></span> Dibujando…`;
        try { await api(`/questions/${it.id}/esquema`, { body: {}, timeout: 60000 }); loadSource(it, which, el); }
        catch (e) { toast(e.message); ae.disabled = false; ae.innerHTML = `${ICON.ai} Añadir esquema`; }
      });
    }
  } catch (e) { el.innerHTML = `<div class="sheet err small">${esc(e.message)}</div>`; }
}

/* resultados */
const BLOQUES_GSI = { I: "Organización del Estado y AAPP", II: "Tecnología básica", III: "Desarrollo de sistemas", IV: "Sistemas y comunicaciones" };
function simBlock(t) {
  if (!t.breakdown) return "";
  const rows = Object.entries(t.breakdown).filter(([, v]) => v.ok + v.ko + v.blank);
  const hist = (t.history || []).filter((x) => x.nota10 != null);
  return `<section><h2>Por bloque</h2><div class="sheet"><table class="tbl"><thead><tr><th>Bloque</th><th>✓</th><th>✗</th><th>–</th><th>Puntos</th></tr></thead><tbody>
    ${rows.map(([b, v]) => `<tr><td><b>${b}</b> <span class="tiny">${esc(BLOQUES_GSI[b] || "")}</span></td><td>${v.ok}</td><td>${v.ko}</td><td>${v.blank}</td><td><b>${v.score}</b></td></tr>`).join("")}</tbody></table>
    <p class="tiny" style="margin-top:8px">Puntos = aciertos − fallos/3. Los blancos no restan: si dudas entre más de dos opciones, en blanco suele salir a cuenta.</p></div></section>
    ${hist.length > 1 ? `<section><h2>Tu evolución en simulacros</h2><div class="sheet">${barChart(hist.slice().reverse().map((x) => ({ label: x.finished_at, ok: x.ok, ko: x.ko, n: x.ok + x.ko })), { labels: (r) => new Date(r.label.replace(" ", "T")).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) })}
      <p class="small" style="margin-top:8px">Notas: ${hist.slice(0, 8).map((x) => `<b>${x.nota10.toFixed(2)}</b>`).join(" · ")}</p></div></section>` : ""}`;
}
function results(t) {
  document.body.classList.remove("testing");
  guard = null;
  const total10 = t.n ? (Math.max(0, t.score) * 10 / t.n).toFixed(2) : "0";
  let filter = "ko";
  const draw = () => {
    const items = t.items.filter((x) => filter === "all" || (filter === "ko" ? x.is_correct !== 1 : x.is_correct === 1));
    $app.innerHTML = topbar(t.title || "Resultado", { back: true }) + `<main>
      <section class="sheet"><div class="score">
        <div class="ok"><b>${t.ok}</b><span>aciertos</span></div><div class="ko"><b>${t.ko}</b><span>fallos</span></div>
        <div><b>${t.blank}</b><span>en blanco</span></div><div><b>${total10}</b><span>nota /10</span></div></div>
        <p class="tiny" style="margin:10px 0 0;text-align:center">Puntuación ${t.score} (acierto +1, fallo −1/3) · ${fmtDate(t.finished_at)}</p></section>
      ${t.session ? `<section><button class="btn guide block" onclick="sesionNext(this)">${t.session.finished ? "Ver resumen de la sesión" : "Continuar la sesión"}</button>${sesStrip(t.session)}</section>` : ""}
      <section class="row wrap">
        ${t.ko + t.blank && !t.session ? `<button class="btn grow" id="retry">Repetir los ${t.ko + t.blank} fallos</button>` : ""}
        <a class="btn ghost grow" href="${t.kind === "simulacro" ? "#/simulacro" : "#/test"}">${t.kind === "simulacro" ? "Otro simulacro" : "Otro test"}</a></section>
      ${simBlock(t)}
      <section><div class="seg" id="f"><button data-v="ko" aria-pressed="${filter === "ko"}">Fallos y blancos</button><button data-v="ok" aria-pressed="${filter === "ok"}">Aciertos</button><button data-v="all" aria-pressed="${filter === "all"}">Todas</button></div></section>
      <section class="reslist sheet">${items.length ? items.map((x) => `<div class="item" data-i="${x.pos}">
        <span class="mk ${x.is_correct === 1 ? "ok" : x.chosen == null ? "blank" : "ko"}">${x.is_correct === 1 ? "✓" : x.chosen == null ? "–" : "✗"}</span>
        <b>${x.pos + 1}.</b> ${esc(x.text)}<div class="detail" hidden></div></div>`).join("") : `<p class="muted small">Nada que mostrar.</p>`}</section>
    </main>`;
    $app.querySelector("#f").onclick = (e) => { const b = e.target.closest("button"); if (b) { filter = b.dataset.v; draw(); } };
    const rt = $app.querySelector("#retry"); rt && (rt.onclick = async () => { const n = await api(`/tests/${t.id}/retry`, { body: {} }); location.hash = "#/t/" + n.id; });
    $app.querySelectorAll(".item").forEach((el) => el.addEventListener("click", (e) => {
      if (e.target.closest(".detail")) return;
      const d = el.querySelector(".detail"); const x = t.items[+el.dataset.i];
      if (!d.hidden) { d.hidden = true; return; }
      d.hidden = false;
      d.innerHTML = `<div class="opts" style="margin-top:10px">${L.filter((k) => x[k]).map((k) => `<div class="opt ${k === x.correct ? "right" : k === x.chosen ? "wrong" : ""}"><span class="bub">${k}</span><span class="txt">${esc(x[k])}</span></div>`).join("")}</div>${afterAnswer(x)}`;
      wireAfter(x, d, () => api("/tests/" + t.id).then((nt) => { t = nt; draw(); }));
    }));
  };
  draw();
}

/* ------------------------------------------------------------------ repaso / historial / pregunta */
route(/^\/repaso$/, async () => {
  $app.innerHTML = topbar("Repaso") + loading();
  const r = await api("/failed?limit=200");
  $app.innerHTML = topbar("Repaso") + `<main>
    <section class="sheet"><div class="count" style="font-size:2.2rem;font-weight:800;line-height:1">${r.due} <small class="muted" style="font-size:1rem;font-weight:600">para hoy</small></div>
      <p class="small muted" style="margin:6px 0 12px">Repaso inteligente: cada fallada vuelve justo antes de que se te olvide. Si la aciertas, el siguiente repaso se aleja (días, semanas, meses); si la vuelves a fallar, vuelve pronto. ${r.total} en seguimiento.</p>
      <div class="row wrap"><a class="btn grow ${r.due ? "" : "ghost"}" href="#/test/repaso">${r.due ? "Repasar ahora" : "Nada pendiente hoy"}</a>
      ${r.total ? `<button class="btn ghost grow" id="all">Test con todas las falladas</button>` : ""}</div></section>
    <section><h2>Falladas</h2><div class="sheet">${r.items.length ? r.items.map((x) => `<a class="list-item" href="#/q/${x.id}">
      <div class="small">${esc(x.text)}</div><div class="tiny">${x.fails} fallo${x.fails > 1 ? "s" : ""} · ${x.due <= new Date().toISOString().slice(0, 10) ? "<b style='color:var(--guide)'>toca hoy</b>" : "próximo repaso " + new Date(x.due).toLocaleDateString("es-ES", { day: "numeric", month: "short" })} · ${temaLabel(x.a1_doc || x.a2_doc)}</div></a>`).join("")
      : `<p class="muted small">Cuando falles una pregunta aparecerá aquí.</p>`}</div></section>
    <section><a class="btn quiet small" href="#/historial">${ICON.hist} Historial de tests</a></section></main>`;
  const all = $app.querySelector("#all");
  all && (all.onclick = async () => { const t = await api("/tests", { body: { kind: "falladas", n: 200, filters: { solo_falladas: true }, title: "Todas las falladas" } }); location.hash = "#/t/" + t.id; });
}, "repaso");

route(/^\/historial$/, async () => {
  $app.innerHTML = topbar("Historial", { back: true }) + loading();
  const r = await api("/history?limit=100");
  $app.innerHTML = topbar("Historial", { back: true }) + `<main><div class="sheet">${r.tests.length ? r.tests.map((t) => {
    const nota = t.finished_at && t.n ? (Math.max(0, t.score) * 10 / t.n).toFixed(1) : null;
    return `<a class="list-item row" href="#/t/${t.id}"><div class="grow"><b class="small">${esc(t.title)}</b><div class="tiny">${fmtDate(t.created_at)} · ${t.n} preguntas · ${t.mode === "examen" ? "examen" : "práctica"}</div></div>
      <div style="text-align:right">${nota != null ? `<b>${nota}</b><div class="tiny"><span style="color:var(--ok)">${t.ok}</span> / <span style="color:var(--ko)">${t.ko}</span></div>` : `<span class="tag">sin terminar</span>`}</div></a>`; }).join("")
    : `<div class="empty">Aún no has hecho ningún test.<br><a class="btn" href="#/test">Crear test</a></div>`}</div></main>`;
}, "test");

route(/^\/q\/(\d+)$/, async (id) => {
  $app.innerHTML = topbar("Pregunta", { back: true }) + loading();
  const q = await api("/questions/" + id);
  q.chosen = (q.attempts.find((a) => !a.is_correct) || {}).chosen || null;
  const draw = () => {
    $app.innerHTML = topbar("Pregunta", { back: true }) + `<main>
      <div class="qmeta">${q.origin === "ia" ? `<span class="tag ia">IA</span>` : ""}${q.is_exam ? `<span class="tag exam">Examen</span>` : ""}<span class="tag">${q.escala}</span>
        ${Object.entries(q.titles || {}).map(([k, v]) => `<a class="tag" href="#/tema/${q[k]}">${temaLabel(q[k])}</a>`).join("")}</div>
      <div class="qtext">${glText(q.text, (q.gl || {}).text)}</div>
      <div class="opts">${L.filter((k) => q[k]).map((k) => `<div class="opt ${k === q.correct ? "right" : k === q.chosen ? "wrong" : ""}"><span class="bub">${k}</span><span class="txt">${glText(q[k], (q.gl || {})[k])}</span></div>`).join("")}</div>
      ${q.explanation ? `<div class="note expl" style="margin-top:12px">${esc(q.explanation)}</div>` : ""}
      ${q.comments ? `<p class="tiny" style="margin-top:8px">Fuente: ${esc(q.comments)}</p>` : ""}
      ${readyLine(q)}
      ${sourcesBlock(q)}
      <section><h3>Tus intentos</h3><p class="small">${q.attempts.length ? q.attempts.map((a) => `<span class="mk ${a.is_correct ? "ok" : "ko"}" style="display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;color:#fff;font-size:.75rem;margin:2px">${a.chosen.toUpperCase()}</span>`).join("") : "Nunca la has respondido."}</p>
        ${q.review && !q.review.mastered ? `<p class="tiny">Próximo repaso: ${q.review.due}</p>` : ""}</section>
      <section><button class="btn quiet small" id="dis">Ocultar esta pregunta de los tests</button></section></main>`;
    wireAfter(q, $app, draw);
    $app.querySelector("#dis").onclick = async () => { if (!confirm("¿Ocultar esta pregunta? No volverá a salir en los tests.")) return; await api(`/questions/${q.id}/disable`, { body: { disabled: true } }); toast("Pregunta ocultada"); history.back(); };
  };
  draw();
}, "repaso");

/* ------------------------------------------------------------------ temario */
route(/^\/temario$/, async () => {
  const tem = LS.get("temario", "A2");
  $app.innerHTML = topbar("Temario") + loading();
  const cat = await getCatalog();
  catalog = null; // refresca el estado del OCR la próxima vez
  const docs = cat.docs[tem] || [];
  let groups;
  if (tem === "SP") {
    const K = [["sp-real", "Exámenes reales del tribunal"], ["sp-enun", "Enunciados de academias y simulacros"], ["sp-sol", "Soluciones y esquemas"],
      ["sp-feedback", "Correcciones de tu profesor"], ["sp-teoria", "Teoría y plantillas de las sesiones"], ["sp-otro", "Otros"]];
    groups = K.map(([k, name]) => [k, name, docs.filter((d) => d.kind === k).sort((a, b) => (a.bloque || "Z").localeCompare(b.bloque || "Z") || a.title.localeCompare(b.title))]).filter((g) => g[2].length);
  } else {
    const bl = tem === "A1" ? cat.bloques_a1 : cat.bloques_a2;
    groups = Object.keys(bl).map((k) => [k, bl[k], docs.filter((d) => d.bloque === k)]);
    if (tem === "A2") groups.push(["Otros", "Otros documentos", docs.filter((d) => d.bloque === "Otros")]);
  }
  const status = (d) => d.status === "ok" ? (d.questions ? `${d.questions} preg.` : "indexado") : d.status === "ocr" || d.status === "procesando" ? `OCR ${d.progress}%` : d.status === "sin_pdf" ? "sin PDF" : d.status === "error" ? "error" : "en cola";
  $app.innerHTML = topbar("Temario") + `<main>
    <section><div class="seg" id="tm"><button data-v="A2" aria-pressed="${tem === "A2"}">A2 · GSI</button><button data-v="A1" aria-pressed="${tem === "A1"}">A1 · CSSTIC</button><button data-v="SP" aria-pressed="${tem === "SP"}">Supuestos</button></div></section>
    <section><form id="sf" role="search"><input type="search" id="sq" placeholder="Buscar en ${tem === "SP" ? "tus supuestos y apuntes" : "todo el temario " + tem}" aria-label="Buscar en el temario"></form><div id="sr"></div></section>
    ${tem === "SP" && !docs.length ? `<section class="sheet small muted">Aún no hay documentos de supuestos en la Raspberry. Cópialos con <b>instalar.ps1 -SoloSupuestos</b> desde el PC.</section>` : ""}
    <section>${groups.map(([k, name, list]) => `<details class="bloque"><summary>${tem === "A2" && k !== "Otros" ? "Bloque " : ""}${esc(name)}<span class="tiny" style="margin-left:6px">${list.length}</span></summary>
      <ul class="temas">${list.map((d) => `<li><a href="#/tema/${d.id}"><span class="num">${d.kind === "tema" ? d.num : tem === "SP" ? (d.bloque || "·") : "·"}</span>
        <span class="tt">${esc(d.title)}${d.accuracy != null ? `<div class="pct ${pctClass(d.accuracy)}"><i style="width:${d.accuracy}%"></i></div>` : ""}</span>
        <span class="st">${status(d)}${d.accuracy != null ? `<br>${d.accuracy}%` : ""}</span></a></li>`).join("")}</ul></details>`).join("")}</section></main>`;
  $app.querySelector("#tm").onclick = (e) => { const b = e.target.closest("button"); if (b) { LS.set("temario", b.dataset.v); render(); } };
  $app.querySelector("#sf").onsubmit = async (e) => {
    e.preventDefault();
    const q = $app.querySelector("#sq").value.trim(); const sr = $app.querySelector("#sr");
    if (!q) { sr.innerHTML = ""; return; }
    sr.innerHTML = loading();
    const r = await api(`/temario/search?temario=${tem}&q=${encodeURIComponent(q)}&limit=25`);
    sr.innerHTML = `<div class="sheet" style="margin-top:10px">${r.hits.length ? r.hits.map((h) => `<div class="hit"><div class="where"><a href="${jumpHref(h.doc_id, h.page, h.snip)}">${h.num ? "Tema " + h.num : "Documento"} · pág. ${h.page}</a> — ${esc(h.title.slice(0, 60))}</div><div class="snip">${hl(h.snip)}</div></div>`).join("") : `<p class="muted small">Sin resultados.</p>`}</div>`;
  };
}, "temario");

route(/^\/tema\/([^/]+)(?:\/p\/(\d+))?(?:\/h\/(.+))?$/, async (id, page, hjson) => {
  let hlInfo = null;
  try { hlInfo = hjson ? JSON.parse(hjson) : null; } catch (e) { hlInfo = null; }
  $app.innerHTML = topbar("Tema", { back: true }) + loading();
  const d = await api("/temario/" + id);
  const name = d.kind === "tema" ? (d.temario === "A2" ? `Bloque ${d.bloque} · Tema ${d.num}` : `Tema ${d.num}`) : d.temario === "SP" ? "Supuestos" : "Documento";
  let from = page ? Math.max(1, +page - 1) : 1;
  $app.innerHTML = topbar(name, { back: true }) + `<main>
    <section><h2 style="font-size:1.15rem">${esc(d.title)}</h2>
      <p class="small muted">${d.pages ? d.pages + " páginas" : "PDF no disponible"}${d.indexed && d.indexed < d.pages ? ` · ${d.indexed} con texto (OCR en curso)` : ""} · ${d.questions} preguntas asociadas</p>
      <div class="row wrap">
        ${d.questions ? `<button class="btn grow" id="tt">Test de este tema</button>` : ""}
        ${d.pdf_available[0] && /\.pdf$/i.test(d.files[0] || "") ? `<a class="btn ghost grow" href="#/pdf/${id}/${page || 1}">Ver PDF</a>` : d.pdf_available[0] ? `<a class="btn ghost grow" href="/api/temario/${id}/pdf?file=0${token() ? "&" + tokq() : ""}" target="_blank">Abrir el archivo</a>` : ""}
        ${d.resumen_available ? `<a class="btn quiet grow" href="#/pdf/${id}/1/resumen">Resumen</a>` : ""}
      </div>
      ${d.kind === "tema" ? `<div class="row" style="margin-top:10px"><input type="number" id="gn" min="1" max="50" value="10" style="max-width:90px" aria-label="Número de preguntas"><button class="btn quiet grow" id="gen">${ICON.ai} Generar preguntas de este tema</button></div><p class="small" id="genst"></p>` : ""}
    </section>
    <section><form id="sf"><input type="search" id="sq" placeholder="Buscar en este tema"></form><div id="sr"></div></section>
    <section class="reader" id="rd">${d.indexed ? "" : `<p class="muted small">El texto de este tema aún no está disponible${d.status === "sin_pdf" ? ": falta copiar el PDF a la Raspberry." : "; se está procesando."}</p>`}</section>
    <section id="more"></section></main>`;
  const rd = $app.querySelector("#rd"), more = $app.querySelector("#more");
  const seen = {};                // líneas que se repiten en muchas páginas = cabeceras y pies
  let fetching = false, done = false, prevEnd = "";
  async function load() {
    if (fetching || done) return;
    fetching = true;
    const r = await api(`/temario/${id}/pages?from=${from}&to=${from + 9}`);
    for (const p of r.pages) for (const l of new Set(lineKeys(p.text))) seen[l] = (seen[l] || 0) + 1;
    const pagesSeen = Math.max(1, from + r.pages.length - 1);
    const rep = new Set(Object.keys(seen).filter((k) => seen[k] >= Math.max(2, Math.min(4, pagesSeen * 0.4))));
    rd.insertAdjacentHTML("beforeend", r.pages.map((p) => {
      const txt = cleanPage(p.text, rep, prevEnd);
      prevEnd = txt.slice(-1);
      const body = hlInfo && String(p.page) === String(page) && txt ? markPage(txt, hlInfo).html : esc(txt);
      return `<div class="pgno" id="pg${p.page}">${p.page}${p.ocr ? " · OCR" : ""}</div><div class="pg"><p>${body.replace(/\n\n+/g, "</p><p>") || '<span class="muted">(página sin texto)</span>'}</p></div>`;
    }).join(""));
    from += 10;
    done = !(from <= r.total && r.pages.length);
    more.innerHTML = done ? "" : `<div class="empty" id="lm"><span class="spinner"></span></div>`;
    fetching = false;
    const lm = more.querySelector("#lm");
    if (lm) new IntersectionObserver((es, ob) => { if (es.some((e) => e.isIntersecting)) { ob.disconnect(); load(); } }, { rootMargin: "1200px" }).observe(lm);
  }
  if (d.indexed) {
    await load();
    if (page) {
      const target = rd.querySelector("mark.jump") || rd.querySelector(`#pg${page} + .pg mark`) || document.getElementById("pg" + page);
      if (target) {
        target.scrollIntoView({ block: target.matches("mark") ? "center" : "start" });
        if (target.matches("mark.jump")) { target.classList.add("flash"); target.focus({ preventScroll: true }); }
      }
    }
  }
  const tt = $app.querySelector("#tt");
  tt && (tt.onclick = async () => { const t = await api("/tests", { body: { n: 20, filters: { temario: d.temario, temas: [id], priorizar_no_vistas: true }, title: name } }); location.hash = "#/t/" + t.id; });
  const gen = $app.querySelector("#gen");
  gen && (gen.onclick = async () => {
    gen.disabled = true;
    try { const j = await api("/generate", { body: { n: +$app.querySelector("#gn").value || 10, filters: { temario: d.temario, temas: [id] } } }); watchJob(j.id, $app.querySelector("#genst"), gen); }
    catch (e) { toast(e.message); gen.disabled = false; }
  });
  $app.querySelector("#sf").onsubmit = async (e) => {
    e.preventDefault(); const q = $app.querySelector("#sq").value.trim(); const sr = $app.querySelector("#sr");
    if (!q) { sr.innerHTML = ""; return; }
    const r = await api(`/temario/search?doc=${id}&q=${encodeURIComponent(q)}`);
    sr.innerHTML = `<div class="sheet" style="margin-top:10px">${r.hits.length ? r.hits.map((h) => `<div class="hit"><div class="where"><a href="${jumpHref(id, h.page, h.snip)}">Página ${h.page}</a></div><div class="snip">${hl(h.snip)}</div></div>`).join("") : `<p class="muted small">Sin resultados.</p>`}</div>`;
  };
}, "temario");

/* limpieza del texto extraído del PDF: fuera cabeceras/pies repetidos y números de página, y las líneas
   partidas por la maquetación se unen en párrafos (así se lee como un texto continuo) */
const lineKey = (l) => l.trim().replace(/\d+/g, "#").replace(/\s+/g, " ").toLowerCase();
// solo se miran las primeras 3 y las últimas 6 líneas con texto de cada página (zona de cabecera y pie)
const edgeIdx = (lines) => { const nz = lines.map((l, i) => (l.trim() ? i : -1)).filter((i) => i >= 0); return new Set([...nz.slice(0, 3), ...nz.slice(-6)]); };
const lineKeys = (t) => { const ls = (t || "").split("\n"); const e = edgeIdx(ls); return ls.filter((_, i) => e.has(i)).map(lineKey).filter((k) => k.length > 2 && k.length < 260); };
function cleanPage(text, rep, prevEnd) {
  const lines = (text || "").split("\n").map((l) => l.replace(/\s+/g, " ").trim());
  const edge = edgeIdx(lines);
  const kept = lines.filter((l, i) => !(edge.has(i) && (rep.has(lineKey(l)) || /^(p[aá]g(ina)?\.?\s*)?\d{1,3}(\s*(de|\/)\s*\d{1,3})?$/i.test(l))));
  let out = "", prev = prevEnd === "." ? "." : "";
  for (const l of kept) {
    if (!l) { if (out && !out.endsWith("\n\n")) out += "\n\n"; prev = "."; continue; }
    const newPara = /^(\d+(\.\d+)*\.?|[a-zA-Z]\)|[-•·▪◦o»–])\s/.test(l) || (l.length >= 8 && l.length < 90 && !/^\(/.test(l) && l === l.toUpperCase() && /[A-ZÁÉÍÓÚÑ]{4}/.test(l));
    if (!out) out = l;
    else if (out.endsWith("\n\n")) out += l;
    else if (newPara || /[.:;?!»”)]$/.test(prev) && /^[A-ZÁÉÍÓÚÑ¿¡"«(]/.test(l)) out += "\n\n" + l;
    else if (/[a-záéíóúñ]-$/.test(out) && /^[a-záéíóúñ]/.test(l)) out = out.slice(0, -1) + l;
    else out += " " + l;
    prev = l.slice(-1);
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

/* visor PDF con pdf.js: todas las páginas seguidas (como un pergamino) y zoom con dos dedos o con − / + */
let pdfjs = null;
route(/^\/pdf\/([^/]+)\/(\d+)(?:\/(resumen))?$/, async (id, page, res) => {
  const url = `/api/temario/${id}/pdf?file=${res ? "resumen" : "0"}${token() ? "&" + tokq() : ""}`;
  $app.innerHTML = topbar(res ? "Resumen" : "PDF", { back: true, right: `<a class="btn small quiet" href="${url}" target="_blank" id="ext">Abrir fuera</a>` }) +
    `<main class="pdfmain"><div class="pdfscroll" id="ps"><div class="pdfwrap" id="pw"><div class="empty"><span class="spinner"></span><p class="small" id="pi">Cargando…</p></div></div></div>
     <div class="pdfbar"><button class="btn quiet small" id="zo" aria-label="Alejar">−</button><span class="small" id="pn">–</span><button class="btn quiet small" id="zi" aria-label="Acercar">+</button></div></main>`;
  if (isAndroid) $app.querySelector("#ext").onclick = (e) => { e.preventDefault(); window.Android.openExternal(location.origin + url); };
  const ps = $app.querySelector("#ps"), pw = $app.querySelector("#pw"), pn = $app.querySelector("#pn");
  try {
    if (!pdfjs) {
      const CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/";
      try {
        pdfjs = await import("/static/vendor/pdf.min.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = "/static/vendor/pdf.worker.min.mjs";
      } catch (e) {
        pdfjs = await import(CDN + "pdf.min.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = CDN + "pdf.worker.min.mjs";
      }
    }
    const task = pdfjs.getDocument({ url, disableAutoFetch: true, rangeChunkSize: 1 << 20 });
    task.onProgress = (ev) => { const pi = $app.querySelector("#pi"); if (pi) pi.textContent = `Cargando… ${(ev.loaded / 1e6).toFixed(1)} MB`; };
    const doc = await task.promise;
    const N = doc.numPages;
    const first = await doc.getPage(1);
    const v1 = first.getViewport({ scale: 1 });
    const ratio = v1.height / v1.width;
    let zoom = 1;
    const baseW = () => (ps.clientWidth || 360) - 16;
    pw.innerHTML = Array.from({ length: N }, (_, k) => `<div class="pp" data-p="${k + 1}"><span class="ppn">${k + 1}</span></div>`).join("");
    const boxes = [...pw.querySelectorAll(".pp")];
    const layout = () => {
      const w = Math.round(baseW() * zoom);
      pw.style.width = w + "px";
      boxes.forEach((b) => { b.style.width = w + "px"; b.style.height = Math.round(w * (+b.dataset.r || ratio)) + "px"; });
    };
    const rendered = new Map();              // página → zoom con el que se pintó
    const render = async (b) => {
      const p = +b.dataset.p;
      if (rendered.get(p) === zoom) return;
      rendered.set(p, zoom);
      const pg = p === 1 ? first : await doc.getPage(p);
      const v = pg.getViewport({ scale: 1 });
      if (Math.abs(v.height / v.width - ratio) > 0.01) { b.dataset.r = v.height / v.width; layout(); }
      const cssW = b.clientWidth;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      let scale = (cssW / v.width) * dpr;
      const maxPx = 6e6;                                  // límite de memoria por página
      if (v.width * v.height * scale * scale > maxPx) scale = Math.sqrt(maxPx / (v.width * v.height));
      const vp = pg.getViewport({ scale });
      const c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
      try { await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise; } catch (e) { rendered.delete(p); return; }
      if (rendered.get(p) !== zoom) return;               // cambió el zoom mientras pintaba
      b.querySelector("canvas")?.remove(); b.appendChild(c);
    };
    const drop = (b) => { const p = +b.dataset.p; if (rendered.has(p)) { rendered.delete(p); b.querySelector("canvas")?.remove(); } };
    layout();
    const io = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? render(e.target) : drop(e.target))), { rootMargin: "1500px 0px" });
    boxes.forEach((b) => io.observe(b));
    // página actual
    const cur = () => { const mid = window.innerHeight / 2; let best = 1; for (const b of boxes) { const r = b.getBoundingClientRect(); if (r.top <= mid) best = +b.dataset.p; else break; } return best; };
    const showN = () => { pn.textContent = `${cur()} / ${N}`; };
    window.addEventListener("scroll", showN, { passive: true });
    const unhook = () => { window.removeEventListener("scroll", showN); window.removeEventListener("hashchange", unhook); io.disconnect(); };
    window.addEventListener("hashchange", unhook);
    if (+page > 1 && boxes[+page - 1]) boxes[+page - 1].scrollIntoView({ block: "start" });
    showN();
    // zoom manteniendo el punto (cx, cy de la pantalla) en su sitio
    const setZoom = (z, cx = window.innerWidth / 2, cy = window.innerHeight / 2) => {
      z = Math.max(1, Math.min(4, z));
      if (Math.abs(z - zoom) < 0.01) return;
      const r = pw.getBoundingClientRect();
      const fx = (cx - r.left) / r.width, fy = (cy - r.top) / r.height;
      zoom = z; layout();
      const r2 = pw.getBoundingClientRect();
      ps.scrollLeft += r2.left + fx * r2.width - cx;
      window.scrollBy(0, r2.top + fy * r2.height - cy);
      boxes.forEach((b) => { const rb = b.getBoundingClientRect(); if (rb.bottom > -1500 && rb.top < window.innerHeight + 1500) render(b); else drop(b); });
      $app.querySelector("#zo").disabled = zoom <= 1;
    };
    $app.querySelector("#zi").onclick = () => setZoom(zoom * 1.5);
    $app.querySelector("#zo").onclick = () => setZoom(zoom / 1.5);
    $app.querySelector("#zo").disabled = true;
    // pellizco con dos dedos: escala en vivo con CSS y al soltar se repinta nítido
    let pinch = null;
    const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    ps.addEventListener("touchstart", (e) => {
      if (e.touches.length === 2) {
        const cx = (e.touches[0].clientX + e.touches[1].clientX) / 2, cy = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        const r = pw.getBoundingClientRect();
        pinch = { d: dist(e.touches), cx, cy, s: 1 };
        pw.style.transformOrigin = `${cx - r.left}px ${cy - r.top}px`;
      }
    }, { passive: true });
    ps.addEventListener("touchmove", (e) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      pinch.s = Math.max(1 / zoom, Math.min(4 / zoom, dist(e.touches) / pinch.d));
      pw.style.transform = `scale(${pinch.s})`;
    }, { passive: false });
    ps.addEventListener("touchend", () => {
      if (!pinch) return;
      const p0 = pinch; pinch = null;
      pw.style.transform = ""; pw.style.transformOrigin = "";
      setZoom(zoom * p0.s, p0.cx, p0.cy);
    });
    // doble toque: acercar / volver a encajar
    let lastTap = 0;
    ps.addEventListener("click", (e) => { const t = Date.now(); if (t - lastTap < 300) setZoom(zoom > 1 ? 1 : 2.2, e.clientX, e.clientY); lastTap = t; });
  } catch (e) {
    pw.innerHTML = `<div class="empty err small">No se pudo abrir el PDF aquí (${esc(e.message)}). Prueba con «Abrir fuera».</div>`;
  }
}, "temario");

/* ------------------------------------------------------------------ estadísticas */
function barChart(rows, { goal = 0, labels = (r) => r.label } = {}) {
  const W = 340, H = 140, pad = 18, n = rows.length || 1;
  const max = Math.max(goal, ...rows.map((r) => r.n), 1);
  const bw = (W - pad) / n;
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H + 18}" role="img" aria-label="Preguntas respondidas">`;
  rows.forEach((r, i) => {
    const x = pad + i * bw + 1, hOk = ((r.ok || 0) / max) * H, hKo = ((r.ko || 0) / max) * H;
    s += `<rect x="${x}" y="${H - hOk}" width="${Math.max(bw - 2, 1)}" height="${hOk}" fill="var(--ok)" rx="1"><title>${esc(labels(r))}: ${r.ok || 0} bien, ${r.ko || 0} mal</title></rect>`;
    s += `<rect x="${x}" y="${H - hOk - hKo}" width="${Math.max(bw - 2, 1)}" height="${hKo}" fill="var(--ko)" rx="1"></rect>`;
  });
  if (goal) { const y = H - (goal / max) * H; s += `<line x1="${pad}" x2="${W}" y1="${y}" y2="${y}" stroke="var(--guide)" stroke-dasharray="4 3"/><text x="0" y="${y + 3}">${goal}</text>`; }
  s += `<text x="${pad}" y="${H + 14}">${esc(labels(rows[0] || { label: "" }))}</text><text x="${W}" y="${H + 14}" text-anchor="end">${esc(labels(rows[rows.length - 1] || { label: "" }))}</text></svg>`;
  return s;
}
function pctBars(rows, label) {
  return `<div class="bars">${rows.map((r) => { const p = r.pct ?? (r.n ? Math.round(100 * (r.ok || 0) / r.n) : 0);
    const col = p >= 70 ? "var(--ok)" : p >= 50 ? "#c98a14" : "var(--ko)";
    return `<div class="b"><span class="lab">${label(r)}</span><span class="val">${p}%</span><span class="track"><i style="width:${p}%;background:${col}"></i></span></div>`; }).join("")}</div>`;
}
function resetStats() {
  const ck = (id, t, sub, on) => `<label class="ckrow"><input type="checkbox" id="${id}" ${on ? "checked" : ""}><span><b>${t}</b><br><span class="tiny">${sub}</span></span></label>`;
  modal(`<h2>Reiniciar estadísticas</h2>
    <p class="small">Siempre se borra: respuestas, tests, simulacros, nota estimada y gráficas. El calendario de constancia de Hoy y su racha se conservan siempre.</p>
    ${ck("rs_rev", "Repaso de falladas", "Las falladas dejan de estar en seguimiento", true)}
    ${ck("rs_new", "Preguntas de IA como nuevas", "Las de IA que ya viste vuelven a «Nuevas»", true)}
    ${ck("rs_fic", "Progreso de las fichas", "Las fichas se quedan, pero vuelven a empezar el repaso", false)}
    <p class="tiny">No se toca: calendario de constancia, preguntas, correcciones, definiciones, fichas, supuestos ni ajustes. Antes se hace una copia de seguridad que puedes restaurar desde Ajustes → Copias.</p>
    <label class="field"><span>Escribe REINICIAR para confirmar</span><input id="rs_conf" autocomplete="off" autocapitalize="characters"></label>
    <p class="small err" id="rs_err" hidden></p>
    <button class="btn ko block" id="rs_go">Reiniciar</button>`, (box, close) => {
    const err = box.querySelector("#rs_err");
    box.querySelector("#rs_conf").oninput = () => { err.hidden = true; };
    box.querySelector("#rs_go").onclick = async (e) => {
      if (box.querySelector("#rs_conf").value.trim().toUpperCase() !== "REINICIAR") { err.textContent = "Escribe REINICIAR para confirmar"; err.hidden = false; return; }
      e.target.disabled = true; e.target.innerHTML = `<span class="spinner"></span> Copia y reinicio…`;
      try {
        const r = await api("/stats/reset", { body: { confirm: "REINICIAR", review: box.querySelector("#rs_rev").checked, nuevas: box.querySelector("#rs_new").checked, fichas: box.querySelector("#rs_fic").checked }, timeout: 300000 });
        close(); toast(`Hecho: ${(r.attempts || 0).toLocaleString("es-ES")} respuestas borradas. Copia: ${r.backup || "hecha"}`, 4500);
        location.hash = "#/";
      } catch (x) { err.textContent = x.message; err.hidden = false; e.target.disabled = false; e.target.textContent = "Reiniciar"; }
    };
  });
}
function notaCard(nt) {
  if (!nt) return "";
  const n = nt.now || {};
  const f2 = (x) => String(x.toFixed(2)).replace(".", ",");
  const ws = nt.weeks || [];
  const max = 10;
  const bars = ws.map((w) => `<div class="nb"><i style="height:${w.nota == null ? 0 : Math.max(3, (100 * w.nota) / max)}%" class="${w.nota == null ? "" : w.nota >= 5 ? "ok" : "ko"}"></i><span>${w.label === "esta" ? "ahora" : w.label.replace("-", "−") + "s"}</span></div>`).join("");
  return `<section class="sheet nota"><p class="small muted" style="margin:0">Nota estimada · ${esc(nt.escala)}</p>
      <div class="big">${n.nota == null ? "–" : f2(n.nota)}<small> /10</small></div>
      <p class="tiny" style="margin:2px 0 0">${n.nota == null ? `Necesito al menos 10 preguntas nuevas en ${nt.days} días para calcularla (llevas ${n.n || 0}).` : `${n.acierto}% de acierto · ${n.ok} aciertos y ${n.ko} fallos en ${n.n} preguntas nuevas, últimos ${nt.days} días`}</p>
    <div class="nbars">${bars}</div>
    <p class="tiny" style="margin-top:8px">Como en el examen: acierto +1, fallo −1/3. Solo cuenta la primera vez que ves cada pregunta y no cuentan los repasos de falladas. Contestar al azar entre 4 da 0 de media; si puedes descartar una opción, ya compensa responder.</p>
    ${(nt.sims || []).length ? `<p class="small" style="margin:6px 0 0">Simulacros: ${nt.sims.map((x) => `<b>${f2(x.nota)}</b>`).join(" · ")}</p>` : ""}</section>`;
}
route(/^\/stats$/, async () => {
  $app.innerHTML = topbar("Progreso") + loading();
  const [s, nt] = await Promise.all([api("/stats"), api("/nota").catch(() => null)]);
  const T = s.totals;
  let period = LS.get("period", "dias");
  const pct = T.answered ? Math.round(100 * T.correct / T.answered) : 0;
  const weakA = [...s.temas_a1, ...s.temas_a2].filter((r) => r.n >= 5).sort((a, b) => a.pct - b.pct);
  const best = [...weakA].reverse().slice(0, 5);
  const dayNames = { dias: "Últimos 30 días", semanas: "Por semanas", meses: "Por meses" };
  const draw = () => {
    const rows = period === "dias" ? s.daily : period === "semanas" ? s.weekly : s.monthly;
    const lab = period === "dias" ? (r) => new Date(r.label).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : period === "semanas" ? (r) => "sem " + r.label.slice(5) : (r) => r.label;
    $app.innerHTML = topbar("Progreso") + `<main>
      <section class="row wrap"><a class="btn ghost grow" href="#/mapa">Mapa de temas</a><a class="btn ghost grow" href="#/simulacro">Simulacros</a></section>
      ${notaCard(nt)}
      <section class="kpis">
        <div class="sheet"><b>${T.answered.toLocaleString("es-ES")}</b><span>preguntas respondidas</span></div>
        <div class="sheet"><b>${pct}%</b><span>de acierto global</span></div>
        <div class="sheet"><b>${T.streak}</b><span>días seguidos cumpliendo el mínimo</span></div>
        <div class="sheet"><b>${T.week_answered}</b><span>esta semana · ${T.week_goal_days}/7 días con mínimo</span></div>
        <div class="sheet"><b>${T.tests}</b><span>tests terminados${T.avg_score10 != null ? ` · nota media ${T.avg_score10}` : ""}</span></div>
        <div class="sheet"><b>${T.unique.toLocaleString("es-ES")}</b><span>preguntas distintas vistas</span></div>
      </section>
      <section class="sheet"><div class="seg" id="per">${Object.entries(dayNames).map(([k, v]) => `<button data-v="${k}" aria-pressed="${period === k}">${v.replace("Últimos 30 días", "Días")}</button>`).join("")}</div>
        <div style="margin-top:12px">${rows.length ? barChart(rows, { goal: period === "dias" ? T.goal : 0, labels: lab }) : `<p class="muted small">Sin datos todavía.</p>`}</div>
        <div class="legend"><span><i style="background:var(--ok)"></i>Aciertos</span><span><i style="background:var(--ko)"></i>Fallos</span>${period === "dias" ? `<span><i style="background:var(--guide)"></i>Mínimo diario</span>` : ""}</div></section>
      ${weakA.length ? `<section><h2>Temas que más fallas</h2><div class="sheet">${pctBars(weakA.slice(0, 8), (r) => `<a href="#/tema/${r.id}">${temaLabel(r.id)} · ${esc(r.title)}</a>`)}</div></section>
      <section><h2>Temas que mejor llevas</h2><div class="sheet">${pctBars(best, (r) => `<a href="#/tema/${r.id}">${temaLabel(r.id)} · ${esc(r.title)}</a>`)}</div></section>` : `<section class="sheet small muted">Cuando respondas al menos 5 preguntas de un tema verás aquí cuáles fallas más.</section>`}
      ${s.bloques_a2.length ? `<section><h2>Por bloque del A2</h2><div class="sheet">${pctBars(s.bloques_a2, (r) => "Bloque " + r.k)}</div></section>` : ""}
      ${s.bloques.length ? `<section><h2>Por bloque del A1</h2><div class="sheet">${pctBars(s.bloques, (r) => r.k)}</div></section>` : ""}
      ${s.escalas.length ? `<section><h2>Por escala y origen</h2><div class="sheet">${pctBars([...s.escalas.map((r) => ({ ...r, k: "Escala " + r.k })), ...s.origen.map((r) => ({ ...r, k: r.k === "ia" ? "Generadas por IA" : "Banco PreparaTIC" }))], (r) => r.k + ` <span class="tiny">(${r.n})</span>`)}</div></section>` : ""}
      ${s.worst_questions.length ? `<section><h2>Preguntas que más fallas</h2><div class="sheet">${s.worst_questions.map((q) => `<a class="list-item" href="#/q/${q.id}"><div class="small">${esc(q.text)}</div><div class="tiny">${q.ko} fallos de ${q.n}</div></a>`).join("")}</div></section>` : ""}
      ${s.hours.length ? `<section><h2>A qué hora rindes mejor</h2><div class="sheet">${pctBars(s.hours.filter((h) => h.n >= 5), (r) => `${String(r.h).padStart(2, "0")}:00 <span class="tiny">(${r.n})</span>`)}</div></section>` : ""}
      <section class="sheet"><h3>Empezar de cero</h3><p class="small muted">Borra tu historial y estadísticas para arrancar limpio cuando empieces a estudiar en serio. Antes se hace una copia de seguridad.</p>
        <button class="btn quiet small" onclick="resetStats()">Reiniciar estadísticas</button></section>
    </main>`;
    $app.querySelector("#per").onclick = (e) => { const b = e.target.closest("button"); if (b) { period = b.dataset.v; LS.set("period", period); draw(); } };
  };
  draw();
}, "stats");

/* ------------------------------------------------------------------ simulacro */
route(/^\/simulacro$/, async () => {
  $app.innerHTML = topbar("Simulacro GSI", { back: true }) + loading();
  const [r, h] = await Promise.all([api("/simulacro"), api("/home")]);
  const open = r.items.find((x) => !x.finished_at);
  const done = r.items.filter((x) => x.finished_at);
  const nq = Object.values(r.per_block).reduce((a, b) => a + b, 0);
  $app.innerHTML = topbar("Simulacro GSI", { back: true }) + `<main>
    <section class="sheet"><h2>Como el examen real</h2>
      <p class="small muted">Primer ejercicio del GSI (ingreso libre): cuestionario de 4 opciones con una sola correcta, <b>acierto +1, fallo −1/3 y en blanco 0</b>. Con cuenta atrás y corrección al final; si se acaba el tiempo se corrige solo.</p>
      <div class="kpis" style="margin:12px 0">${Object.entries(r.per_block).map(([b, n]) => `<div class="sheet"><b>${n}</b><span>Bloque ${b} · ${esc(BLOQUES_GSI[b] || "")}</span></div>`).join("")}</div>
      <p class="tiny">${nq} preguntas, reparto proporcional al temario. Primero preguntas de exámenes oficiales y de escala A2, sin repetir las de tus simulacros del último mes. Ajusta preguntas y minutos en Ajustes.</p>
      ${open ? `<a class="btn block" href="#/t/${open.id}">Seguir con el simulacro abierto</a>` : `<button class="btn block" id="go">Empezar simulacro</button>`}
    </section>
    ${done.length ? `<section><h2>Simulacros anteriores</h2><div class="sheet">${done.map((x) => `<a class="list-item" href="#/t/${x.id}"><div class="row"><b class="grow">${fmtDate(x.finished_at)}</b><b class="${pctClass(x.nota10 * 10)}">${x.nota10.toFixed(2)}</b></div>
      <div class="tiny">${x.ok} aciertos · ${x.ko} fallos · ${x.blank} en blanco · ${x.score} puntos</div></a>`).join("")}</div></section>` : ""}
  </main>`;
  const go = $app.querySelector("#go");
  go && (go.onclick = async () => {
    if (h.open_test && h.open_test.kind !== "simulacro") { /* otro test abierto: no pasa nada, se puede volver luego */ }
    go.disabled = true;
    try { const t = await api("/simulacro", { body: {} }); location.hash = "#/t/" + t.id; }
    catch (e) { toast(e.message); go.disabled = false; }
  });
}, "test");

/* ------------------------------------------------------------------ mapa de temas */
const LVL = { dominado: "Dominado", bien: "Bien", flojo: "Flojo", mal: "Mal", nuevo: "Sin datos" };
route(/^\/mapa(?:\/(A1|A2))?$/, async (tem) => {
  tem = tem || LS.get("mapa", "A2");
  LS.set("mapa", tem);
  $app.innerHTML = topbar("Mapa de temas", { back: true }) + loading();
  const m = await api("/mapa?temario=" + tem);
  const groups = {};
  m.topics.forEach((x) => (groups[x.bloque] = groups[x.bloque] || []).push(x));
  const S = m.summary;
  $app.innerHTML = topbar("Mapa de temas", { back: true }) + `<main>
    <section><div class="seg"><a class="segl" href="#/mapa/A2" aria-pressed="${tem === "A2"}">A2 · GSI</a><a class="segl" href="#/mapa/A1" aria-pressed="${tem === "A1"}">A1 · CSSTIC</a></div></section>
    <section class="sheet"><div class="legend lv">${Object.keys(LVL).map((k) => `<span><i class="lv-${k}"></i>${LVL[k]} <b>${S[k] || 0}</b></span>`).join("")}<span><i class="lv-stale"></i>Olvidándose (+14 días)</span></div>
      <p class="tiny" style="margin-top:6px">El test rápido, el modo 5 minutos y las preguntas nuevas de cada día salen sobre todo de los temas flojos y de los que llevas tiempo sin tocar. Toca un tema para practicarlo.</p></section>
    ${Object.entries(groups).map(([b, xs]) => `<section><h2>${tem === "A2" ? "Bloque " + b + " · " + esc(BLOQUES_GSI[b] || "") : esc(b)}</h2>
      <div class="tmap">${xs.map((x) => `<button class="tile lv-${x.level} ${x.stale ? "stale" : ""}" data-id="${esc(x.id)}" title="${esc(x.title)}"><b>${x.num}</b><span>${x.accuracy != null ? x.accuracy + "%" : "·"}</span>${x.due ? `<i class="dot" aria-label="falladas por repasar"></i>` : ""}</button>`).join("")}</div></section>`).join("")}
  </main>`;
  $app.querySelectorAll(".tile").forEach((b) => b.addEventListener("click", () => {
    const x = m.topics.find((t) => t.id === b.dataset.id);
    modal(`<p class="tiny">${temaLabel(x.id)} · <b>${LVL[x.level]}</b>${x.stale ? " · olvidándose" : ""}</p><h2>${esc(x.title)}</h2>
      <p class="small muted">${x.answered ? `${x.answered} respuestas, ${x.accuracy}% de acierto · última vez hace ${x.days} día${x.days === 1 ? "" : "s"}` : "Aún no has respondido preguntas de este tema"}${x.due ? ` · ${x.due} falladas por repasar` : ""} · ${x.available} preguntas disponibles.</p>
      <div class="stack" style="margin-top:12px"><button class="btn block" id="t20">Test de 20 de este tema</button>
      <a class="btn ghost block" href="#/fichas/${encodeURIComponent(x.id)}">Fichas de este tema</a>
      <a class="btn quiet block" href="#/tema/${encodeURIComponent(x.id)}">Abrir el temario</a></div>`, (box, close) => {
      box.querySelectorAll("a").forEach((a) => a.addEventListener("click", close));
      box.querySelector("#t20").onclick = async () => {
        try { const t = await api("/tests", { body: { kind: "normal", n: 20, filters: { temario: tem, temas: [x.id], priorizar_no_vistas: true }, title: temaLabel(x.id) } }); close(); location.hash = "#/t/" + t.id; }
        catch (e) { toast(e.message); }
      };
    });
  }));
}, "stats");

/* ------------------------------------------------------------------ fichas */
route(/^\/fichas(?:\/([^/]+))?$/, async (doc) => {
  $app.innerHTML = topbar("Fichas", { back: true }) + loading();
  const ses = doc === "sesion";
  if (ses) doc = null;
  let r = await api("/fichas?limit=60" + (doc ? "&doc=" + encodeURIComponent(doc) + "&all=1" : ""));
  if (ses) r.items = (await api("/sesion/fichas")).items;
  let i = 0, flipped = false, okN = 0, koN = 0;
  const intro = () => `<section class="sheet"><p class="small muted">La IA convierte cada pregunta que fallas en una ficha con el dato exacto que hay que recordar. Se crean solas en segundo plano (${r.requests_today}/${r.cap} lotes hoy) y se repasan con el mismo sistema inteligente que las falladas.</p>
    <p class="small">${r.total} fichas · ${r.due} por repasar hoy · ${r.pending} falladas aún sin ficha</p>
    ${r.pending ? `<button class="btn ghost small" id="gen">Crear 10 fichas ahora</button> <span class="small" id="genst"></span>` : ""}</section>`;
  const draw = () => {
    const f = r.items[i];
    if (!f) {
      if (ses) {
        $app.innerHTML = topbar("Sesión de hoy", { back: true }) + `<main>${okN + koN ? `<section class="sheet goal done"><div class="count">${okN} <small>de ${okN + koN} sabidas</small></div><p class="small muted" style="margin:6px 0 0">Las que no sabías volverán pronto.</p></section>` : `<div class="empty">Fichas de la sesión hechas.</div>`}
          <section><button class="btn guide block" onclick="sesionNext(this)">Continuar la sesión</button></section></main>`;
        return;
      }
      $app.innerHTML = topbar("Fichas", { back: true }) + `<main>${okN + koN ? `<section class="sheet goal done"><div class="count">${okN} <small>de ${okN + koN} sabidas</small></div><p class="small muted" style="margin:6px 0 0">Las que no sabías volverán pronto.</p></section>` : ""}
        ${!r.items.length && !(okN + koN) ? `<div class="empty">${r.total ? "No tienes fichas por repasar hoy." : "Todavía no hay fichas."}</div>` : ""}
        ${intro()}
        ${r.by_doc && r.by_doc.length ? `<section><h2>Por tema</h2><div class="sheet">${r.by_doc.map((d) => `<a class="list-item" href="#/fichas/${encodeURIComponent(d.doc_id || "")}"><div class="small">${d.doc_id ? temaLabel(d.doc_id) + " · " + esc(d.title || "") : "Sin tema"}</div><div class="tiny">${d.n} fichas${d.due ? ` · <b style="color:var(--guide)">${d.due} hoy</b>` : ""}</div></a>`).join("")}</div></section>` : ""}
      </main>`;
      wireGen();
      return;
    }
    $app.innerHTML = topbar(ses ? "Sesión de hoy" : doc ? temaLabel(doc) : "Fichas", { back: true, right: `<span class="small muted">${i + 1}/${r.items.length}</span>` }) + `<main>
      <div class="progress" aria-hidden="true"><i style="width:${(100 * i) / r.items.length}%"></i></div>
      <button class="flash ${flipped ? "on" : ""}" id="card" aria-live="polite">
        <span class="tiny">${f.doc_id ? temaLabel(f.doc_id) : ""}</span>
        <b class="concept">${esc(f.concepto)}</b>
        ${flipped ? `<span class="back">${esc(f.texto)}</span>` : `<span class="tiny">Piensa la respuesta y toca para darle la vuelta</span>`}
      </button>
      ${flipped ? `<div class="row" style="margin-top:14px"><button class="btn grow ko" id="no">No lo sabía</button><button class="btn grow okb" id="si">Lo sabía</button></div>
        ${f.question_id ? `<p class="tiny" style="text-align:center;margin-top:10px"><a href="#/q/${f.question_id}">Ver la pregunta original</a></p>` : ""}` : ""}
    </main>`;
    $app.querySelector("#card").onclick = () => { flipped = !flipped; draw(); };
    const ans = async (ok) => { try { await api(`/fichas/${f.id}/review`, { body: { ok } }); ok ? okN++ : koN++; i++; flipped = false; draw(); } catch (e) { toast(e.message); } };
    const no = $app.querySelector("#no"), si = $app.querySelector("#si");
    no && (no.onclick = () => ans(false)); si && (si.onclick = () => ans(true));
  };
  function wireGen() {
    const g = $app.querySelector("#gen"); if (!g) return;
    g.onclick = async () => {
      g.disabled = true; $app.querySelector("#genst").innerHTML = `<span class="spinner"></span>`;
      try { const x = await api("/fichas/generate", { body: {}, timeout: 120000 }); toast(`${x.created} fichas nuevas`); r = await api("/fichas?limit=60"); i = 0; draw(); }
      catch (e) { $app.querySelector("#genst").innerHTML = `<span class="err">${esc(e.message)}</span>`; g.disabled = false; }
    };
  }
  draw();
}, "repaso");

/* ------------------------------------------------------------------ supuesto práctico */
const SP_ORIGIN = { real: "Examen real", academia: "Academia", ia: "Nuevo · IA" };
const nota50 = (x) => (x == null ? "–" : String(Math.round(x * 100) / 100).replace(".", ","));
route(/^\/supuesto$/, async () => {
  $app.innerHTML = topbar("Supuesto práctico", { back: true }) + loading();
  let bloque = LS.get("spb", null);
  let r = await api("/sp" + (bloque ? "?bloque=" + bloque : ""));
  bloque = r.bloque;
  const draw = () => {
    const cases = r.cases.filter((c) => c.bloque === bloque);
    const open = r.attempts.find((a) => a.status === "abierto");
    const done = r.attempts.filter((a) => a.status !== "abierto");
    $app.innerHTML = topbar("Supuesto práctico", { back: true }) + `<main>
      <section><div class="seg" id="bq">${Object.entries(r.bloques).map(([k, v]) => `<button data-v="${k}" aria-pressed="${bloque === k}">${esc(v.split(" · ")[0])}</button>`).join("")}</div></section>
      ${open ? `<a class="btn block" href="#/sp/${open.id}">Seguir con «${esc(open.title)}»</a>` : ""}
      <section class="sheet"><h2>Segundo ejercicio del GSI</h2>
        <p class="small muted">5 preguntas, ${r.minutes} minutos. Escribe tus respuestas y añade fotos de lo que hagas a mano (diagramas). Se corrige con los criterios oficiales del INAP: <b>técnica 30, análisis 10, sistemática 5 y expresión 5</b>; se aprueba con 25.</p>
        <div class="row wrap" style="margin-top:10px"><button class="btn grow" id="real" ${cases.some((c) => c.origin !== "ia") ? "" : "disabled"}>Uno real al azar</button><button class="btn ghost grow" id="gen">${ICON.ai} Crear uno nuevo con IA</button></div>
        <p class="small" id="st"></p></section>
      <section class="sheet small muted">Tus documentos de supuestos: ${r.docs_ok} de ${r.docs_total} leídos en la Raspberry${r.pending_extract ? ` · la IA aún tiene ${r.pending_extract} por revisar para sacar enunciados (lo hace sola poco a poco) <button class="btn quiet small" id="ext">Revisar 2 ahora</button>` : ""}.</section>
      ${done.length ? `<section><h2>Tus supuestos</h2><div class="sheet">${done.map((a) => `<a class="list-item" href="#/sp/${a.id}"><div class="row"><b class="grow small">${esc(a.title)}</b><b class="${a.score == null ? "" : a.score >= 25 ? "okt" : "kot"}">${a.status === "corregido" ? nota50(a.score) + "/50" : a.status === "error" ? "error" : "corrigiendo…"}</b></div><div class="tiny">${fmtDate(a.finished_at || a.started_at)} · bloque ${a.bloque}</div></a>`).join("")}</div></section>` : ""}
      <section><h2>Catálogo · ${esc(r.bloques[bloque])}</h2><div class="sheet">${cases.length ? cases.map((c) => `<button class="list-item spc" data-id="${c.id}"><div class="row"><span class="tag ${c.origin === "ia" ? "ia" : c.origin === "real" ? "exam" : ""}">${SP_ORIGIN[c.origin]}</span><b class="grow small" style="text-align:left">${esc(c.title)}</b>${c.best != null ? `<b class="small">${nota50(c.best)}</b>` : ""}</div>
        <div class="tiny" style="text-align:left">${esc(c.year || "")}${c.has_solution ? " · con solución de academia" : ""}${c.tries ? ` · hecho ${c.tries} vez${c.tries > 1 ? "es" : ""}` : ""}</div></button>`).join("") : `<p class="muted small">Todavía no hay supuestos de este bloque en el catálogo. La IA los saca de tus PDF en segundo plano; mientras, puedes crear uno nuevo.</p>`}</div></section>
    </main>`;
    $app.querySelector("#bq").onclick = (e) => { const b = e.target.closest("button"); if (b) { bloque = b.dataset.v; LS.set("spb", bloque); draw(); } };
    const st = $app.querySelector("#st");
    const startCase = async (cid) => { try { const a = await api("/sp/start", { body: { case_id: cid } }); location.hash = "#/sp/" + a.id; } catch (e) { toast(e.message); } };
    $app.querySelectorAll(".spc").forEach((b) => b.onclick = async () => {
      const c = await api("/sp/case/" + b.dataset.id);
      modal(`<p class="tiny">${SP_ORIGIN[c.origin]} · bloque ${c.bloque} ${esc(c.year || "")}</p><h2>${esc(c.title)}</h2>
        <div class="small muted" style="max-height:30vh;overflow:auto;white-space:pre-wrap">${esc(c.enunciado.slice(0, 1200))}${c.enunciado.length > 1200 ? "…" : ""}</div>
        <ol class="small" style="margin:10px 0 0 18px">${c.preguntas.map((p) => `<li>${esc(p)}</li>`).join("")}</ol>
        <div class="stack" style="margin-top:12px"><button class="btn block" id="go">Empezar (cuenta atrás)</button></div>`, (box, close) => {
        box.querySelector("#go").onclick = () => { close(); startCase(c.id); };
      });
    });
    $app.querySelector("#real").onclick = () => { const pool = cases.filter((c) => c.origin !== "ia"); const fresh = pool.filter((c) => !c.tries); const pick = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length || pool.length))]; pick && startCase(pick.id); };
    $app.querySelector("#gen").onclick = async (e) => {
      e.target.disabled = true; st.innerHTML = `<span class="spinner"></span> Redactando un supuesto nuevo…`;
      try { const c = await api("/sp/generate", { body: { bloque }, timeout: 150000 }); st.textContent = ""; startCase(c.id); }
      catch (err) { st.innerHTML = `<span class="err">${esc(err.message)}</span>`; e.target.disabled = false; }
    };
    const ext = $app.querySelector("#ext");
    ext && (ext.onclick = async () => { ext.disabled = true; ext.innerHTML = `<span class="spinner"></span>`; try { r = await api("/sp/extract", { body: { k: 2 }, timeout: 300000 }); toast("Catálogo actualizado"); draw(); } catch (e) { toast(e.message); ext.disabled = false; ext.textContent = "Revisar 2 ahora"; } });
  };
  draw();
}, "test");

function shrinkImage(file, max = 1600) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      res(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => rej(new Error("No se pudo leer la foto"));
    img.src = url;
  });
}

route(/^\/sp\/(\d+)$/, async (aid) => {
  $app.innerHTML = topbar("Supuesto", { back: true }) + loading();
  let a = await api("/sp/a/" + aid);
  if (a.status !== "abierto") return spResult(a);
  const c = a.case;
  const n = c.preguntas.length;
  let cur = +(sessionStorage.getItem("spq-" + aid) || 1);
  const imgUrl = (name) => `/api/sp/a/${aid}/img/${encodeURIComponent(name)}${token() ? "?" + tokq() : ""}`;
  const deadline = Date.now() + a.time_left * 1000;
  let dirty = false, saveT = null;
  guard = { hash: "#/sp/" + aid, sp: true, onFinish: () => deliver(true) };
  document.body.classList.add("testing");
  const clock = () => {
    const el = document.getElementById("clock"); const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
    if (el) { el.textContent = `${Math.floor(left / 3600)}:${String(Math.floor(left / 60) % 60).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`; el.classList.toggle("low", left < 900); }
    if (left <= 0 && guard) { clearInterval(tickTimer); tickTimer = null; toast("Se acabó el tiempo: se entrega", 3500); deliver(true); }
  };
  tickTimer = setInterval(clock, 1000);
  async function save() {
    if (!dirty) return; dirty = false;
    const ta = $app.querySelector("#ans"); if (ta) a.answers[cur] = ta.value;
    try { await api(`/sp/a/${aid}/save`, { body: { answers: a.answers } }); const s = $app.querySelector("#sv"); s && (s.textContent = "Guardado"); }
    catch (e) { dirty = true; const s = $app.querySelector("#sv"); s && (s.textContent = "Sin guardar: " + e.message); }
  }
  const draw = () => {
    sessionStorage.setItem("spq-" + aid, cur);
    const imgs = a.images[cur] || [];
    $app.innerHTML = topbar(c.title, { back: true, right: `<span class="clock" id="clock"></span>` }) + `<main>
      <details class="sheet spenun" ${cur === 1 && !(a.answers[1] || "").length ? "open" : ""}><summary><b>Enunciado</b> <span class="tiny">bloque ${c.bloque}</span></summary><div class="small" style="white-space:pre-wrap;margin-top:8px">${esc(c.enunciado)}</div></details>
      <div class="qtabs">${c.preguntas.map((_, i) => `<button data-i="${i + 1}" aria-pressed="${cur === i + 1}" class="${(a.answers[i + 1] || "").trim() || (a.images[i + 1] || []).length ? "has" : ""}">${i + 1}</button>`).join("")}</div>
      <div class="qtext" style="font-size:1rem">${cur}. ${esc(c.preguntas[cur - 1])}</div>
      <textarea id="ans" class="spans" placeholder="Escribe tu respuesta. Para los diagramas puedes describirlos (actores y casos de uso, entidades y relaciones con cardinalidad, mensajes numerados…) o añadir fotos de lo que hagas en papel.">${esc(a.answers[cur] || "")}</textarea>
      <div class="row" style="margin-top:6px"><span class="tiny grow" id="sv">${(a.answers[cur] || "").length ? "Guardado" : ""}</span><span class="tiny" id="cc">${(a.answers[cur] || "").length} caracteres</span></div>
      <div class="thumbs">${imgs.map((nm) => `<div class="th"><img src="${imgUrl(nm)}" alt="Foto de la respuesta"><button data-n="${esc(nm)}" aria-label="Quitar foto">×</button></div>`).join("")}
        <label class="th add"><input type="file" accept="image/*" multiple hidden id="pic"><span>+ Foto</span></label></div>
    </main>
    <div class="testbar"><div class="in">
      <button class="btn quiet" id="prev" ${cur === 1 ? "disabled" : ""} aria-label="Anterior">‹</button>
      ${cur < n ? `<button class="btn grow" id="next">Siguiente pregunta</button>` : `<button class="btn grow guide" id="fin">Entregar y corregir</button>`}
    </div></div>`;
    const ta = $app.querySelector("#ans");
    ta.oninput = () => { a.answers[cur] = ta.value; dirty = true; $app.querySelector("#sv").textContent = "…"; $app.querySelector("#cc").textContent = ta.value.length + " caracteres"; clearTimeout(saveT); saveT = setTimeout(save, 1500); };
    $app.querySelector(".qtabs").onclick = async (e) => { const b = e.target.closest("button"); if (!b) return; await save(); cur = +b.dataset.i; draw(); };
    $app.querySelector("#prev").onclick = async () => { await save(); cur--; draw(); };
    const nx = $app.querySelector("#next"); nx && (nx.onclick = async () => { await save(); cur++; draw(); window.scrollTo(0, 0); });
    const fn = $app.querySelector("#fin"); fn && (fn.onclick = () => deliver(false));
    $app.querySelector("#pic").onchange = async (e) => {
      for (const f of e.target.files) {
        try { const data = await shrinkImage(f); const r = await api(`/sp/a/${aid}/image`, { body: { n: cur, data } }); a.images = r.images; }
        catch (err) { toast(err.message); }
      }
      draw();
    };
    $app.querySelectorAll(".th button").forEach((b) => b.onclick = async () => { const r = await api(`/sp/a/${aid}/image/del`, { body: { n: cur, name: b.dataset.n } }); a.images = r.images; draw(); });
    clock();
  };
  async function deliver(force) {
    await save();
    const empty = c.preguntas.filter((_, i) => !(a.answers[i + 1] || "").trim() && !(a.images[i + 1] || []).length).length;
    if (!force && !confirm(empty ? `Tienes ${empty} pregunta${empty > 1 ? "s" : ""} sin responder. ¿Entregar igualmente?` : "¿Entregar el supuesto para corregirlo?")) return;
    guard = null; if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    try { a = await api(`/sp/a/${aid}/finish`, { body: {} }); } catch (e) { return toast(e.message); }
    spResult(a);
  }
  draw();
}, "test");

function spResult(a) {
  document.body.classList.remove("testing");
  const c = a.case;
  const imgUrl = (name) => `/api/sp/a/${a.id}/img/${encodeURIComponent(name)}${token() ? "?" + tokq() : ""}`;
  if (a.status === "corrigiendo") {
    $app.innerHTML = topbar(c.title, { back: true }) + `<main><div class="empty"><span class="spinner"></span><p>Corrigiendo con los criterios del tribunal… suele tardar uno o dos minutos. Te llegará un aviso al terminar.</p></div></main>`;
    const t = setInterval(async () => {
      if (!location.hash.startsWith("#/sp/" + a.id)) return clearInterval(t);
      try { const n = await api("/sp/a/" + a.id); if (n.status !== "corrigiendo") { clearInterval(t); spResult(n); } } catch (e) {}
    }, 5000);
    return;
  }
  if (a.status === "error") {
    $app.innerHTML = topbar(c.title, { back: true }) + `<main><div class="empty err">No se pudo corregir: ${esc(a.error || "")}</div><button class="btn block" id="re">Volver a intentarlo</button></main>`;
    $app.querySelector("#re").onclick = async () => spResult(await api(`/sp/a/${a.id}/finish`, { body: {} }));
    return;
  }
  const r = a.result || {}, p = r.puntuacion || {};
  const crit = [["tecnica", "Conocimientos técnicos aplicados", 30], ["analisis", "Capacidad de análisis", 10], ["sistematica", "Sistemática", 5], ["expresion", "Expresión escrita", 5]];
  const pq = {}; (r.por_pregunta || []).forEach((x) => (pq[x.n] = x));
  $app.innerHTML = topbar(c.title, { back: true }) + `<main>
    <section class="sheet"><div class="goalrow"><div class="spscore ${r.total >= 25 ? "ok" : "ko"}"><b>${nota50(r.total)}</b><span>de 50</span></div>
      <div class="goalinfo"><b>${r.total >= 25 ? "Aprobado" : "Por debajo de 25"}</b><span>${esc(r.resumen || "")}</span></div></div>
      <div style="margin-top:12px">${crit.map(([k, t, m]) => `<div class="row small" style="margin-top:6px"><span class="grow">${t}</span><b>${nota50(p[k])} / ${m}</b></div><div class="pct ${pctClass(100 * (p[k] || 0) / m)}"><i style="width:${100 * (p[k] || 0) / m}%"></i></div>`).join("")}</div>
      <p class="tiny" style="margin-top:10px">Corrección orientativa de la IA con los criterios del INAP${c.solutions && c.solutions.length ? ", apoyada en la solución de la academia" : ""}. Los conceptos flojos se han añadido a tus fichas.</p></section>
    ${(r.consejos || []).length ? `<section class="sheet"><h3>Consejos para el examen</h3><ul class="small" style="margin:6px 0 0 18px">${r.consejos.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>` : ""}
    <section>${c.preguntas.map((q, i) => { const x = pq[i + 1] || {}; const imgs = a.images[i + 1] || [];
      return `<details class="sheet spq"><summary><span class="spn ${x.nota >= 5 ? "ok" : "ko"}">${x.nota != null ? String(x.nota).replace(".", ",") : "–"}</span><span class="small grow">${i + 1}. ${esc(q)}</span></summary>
        ${x.valoracion ? `<p class="small" style="margin-top:8px"><b>${esc(x.valoracion)}</b></p>` : ""}
        ${(x.bien || []).length ? `<p class="tiny" style="margin-top:6px">Bien</p><ul class="small okl">${x.bien.map((y) => `<li>${esc(y)}</li>`).join("")}</ul>` : ""}
        ${(x.falta || []).length ? `<p class="tiny" style="margin-top:6px">Te faltó</p><ul class="small kol">${x.falta.map((y) => `<li>${esc(y)}</li>`).join("")}</ul>` : ""}
        ${(x.errores || []).length ? `<p class="tiny" style="margin-top:6px">Errores</p><ul class="small kol">${x.errores.map((y) => `<li>${esc(y)}</li>`).join("")}</ul>` : ""}
        <details style="margin-top:8px"><summary class="small"><b>Tu respuesta</b></summary><div class="small" style="white-space:pre-wrap;margin-top:6px">${esc(a.answers[i + 1] || "(en blanco)")}</div>${imgs.length ? `<div class="thumbs">${imgs.map((nm) => `<a class="th" href="${imgUrl(nm)}" target="_blank"><img src="${imgUrl(nm)}" alt=""></a>`).join("")}</div>` : ""}</details>
        ${x.solucion_modelo ? `<details style="margin-top:8px" class="modelo"><summary class="small"><b>Respuesta modelo</b></summary><div class="small note expl" style="white-space:pre-wrap;margin-top:6px">${esc(x.solucion_modelo)}</div>${x.diagrama ? esquemaHtml({ tipo: "flujo", titulo: "Diagrama de la respuesta modelo", mermaid: x.diagrama }) : ""}</details>` : ""}
        ${(x.refs || []).length ? `<p class="tiny" style="margin-top:8px">En tus apuntes: ${x.refs.map((rf) => `<a href="${jumpHref(rf.doc_id, rf.page, rf.snip)}">${esc(rf.title.slice(0, 50))} · pág. ${rf.page}</a>`).join(" · ")}</p>` : ""}
      </details>`; }).join("")}</section>
    ${c.solutions && c.solutions.length ? `<section class="sheet"><h3>Solución de la academia</h3>${c.solutions.map((s) => `<a class="list-item small" href="#/tema/${s.id}">${esc(s.title || s.id)}</a>`).join("")}</section>` : ""}
    <section class="sheet"><details><summary><b>Enunciado</b></summary><div class="small" style="white-space:pre-wrap;margin-top:8px">${esc(c.enunciado)}</div></details></section>
    <section class="row wrap"><a class="btn grow" href="#/supuesto">Otro supuesto</a><a class="btn ghost grow" href="#/fichas">Repasar fichas</a></section>
  </main>`;
  $app.querySelectorAll("details.modelo").forEach((d) => d.addEventListener("toggle", () => d.open && drawDiagrams(d)));
}

/* ------------------------------------------------------------------ leyes por artículos */
route(/^\/leyes(?:\/(A1|A2))?$/, async (tem) => {
  tem = tem || LS.get("leyesT", "A2"); LS.set("leyesT", tem);
  $app.innerHTML = topbar("Leyes por artículos", { back: true }) + loading();
  const r = await api("/leyes?temario=" + tem);
  $app.innerHTML = topbar("Leyes por artículos", { back: true }) + `<main>
    <section><div class="seg"><a class="segl" href="#/leyes/A2" aria-pressed="${tem === "A2"}">A2 · GSI</a><a class="segl" href="#/leyes/A1" aria-pressed="${tem === "A1"}">A1 · CSSTIC</a></div></section>
    <section class="sheet small muted">Texto consolidado y vigente del BOE, descargado por la Raspberry. La IA crea preguntas literales de plazos, órganos, cifras y excepciones citando el artículo (${r.requests_today}/${r.cap} tandas hoy). También salen en los tests normales.</section>
    <section class="sheet">${r.laws.map((l) => `<div class="list-item lawrow"><a href="#/ley/${encodeURIComponent(l.id)}" class="grow" style="text-decoration:none;color:inherit"><b class="small">${esc(l.short)}</b> <span class="small muted">${esc(l.title)}</span>
        <div class="tiny">${l.status === "ok" ? `${l.n_articles} artículos · ${l.nq} preguntas${l.accuracy != null ? ` · ${l.accuracy}% de acierto en ${l.answered}` : ""}` : l.status === "error" ? `<span class="err">no se pudo descargar: ${esc(l.error || "")}</span>` : "descargando del BOE…"}</div></a>
        ${l.nq ? `<button class="btn small" data-t="${esc(l.id)}">Test</button>` : l.status === "ok" ? `<button class="btn small quiet" data-g="${esc(l.id)}">${ICON.ai}</button>` : ""}</div>`).join("")}</section>
  </main>`;
  $app.querySelectorAll("[data-t]").forEach((b) => b.onclick = async () => {
    const l = r.laws.find((x) => x.id === b.dataset.t);
    try { const t = await api("/tests", { body: { kind: "normal", n: 20, filters: { ley: l.id, priorizar_no_vistas: true }, title: l.short } }); location.hash = "#/t/" + t.id; } catch (e) { toast(e.message); }
  });
  $app.querySelectorAll("[data-g]").forEach((b) => b.onclick = async () => {
    b.disabled = true; b.innerHTML = `<span class="spinner"></span>`;
    try { const x = await api(`/leyes/${encodeURIComponent(b.dataset.g)}/generate`, { body: { n: 8 }, timeout: 150000 }); toast(`${x.created} preguntas nuevas`); render(); } catch (e) { toast(e.message); b.disabled = false; b.innerHTML = ICON.ai; }
  });
}, "temario");

route(/^\/ley\/([^/]+)(?:\/(.+))?$/, async (lid, art) => {
  $app.innerHTML = topbar("Ley", { back: true }) + loading();
  const r = await api("/leyes/" + encodeURIComponent(lid));
  const L = r.law;
  let q = "";
  const draw = () => {
    const ql = q.toLowerCase();
    const list = q ? r.articles.filter((a) => a.texto.toLowerCase().includes(ql) || (a.titulo || "").toLowerCase().includes(ql) || a.num.toLowerCase().includes(ql)) : r.articles;
    $app.querySelector("#arts").innerHTML = list.slice(0, 400).map((a) => `<details class="sheet art" id="art-${a.idx}" ${art && a.num === art ? "open" : ""}><summary><b>${esc(a.num)}</b> <span class="small muted">${esc(a.titulo || "")}</span>${a.nq ? ` <span class="tiny">· ${a.nq} preg.</span>` : ""}</summary><div class="small" style="white-space:pre-wrap;margin-top:8px">${esc(a.texto)}</div></details>`).join("") || `<p class="muted small">Sin resultados.</p>`;
  };
  $app.innerHTML = topbar(L.short, { back: true }) + `<main>
    <section><h2 style="font-size:1.1rem">${esc(L.title)}</h2><p class="tiny">${L.n_articles} preceptos · texto consolidado del BOE${L.fetched_at ? " · actualizado " + fmtDate(L.fetched_at) : ""}</p>
      <div class="row wrap"><button class="btn grow" id="tt">Test de esta ley</button><button class="btn ghost grow" id="gen">${ICON.ai} 8 preguntas nuevas</button></div></section>
    <section><input type="search" id="sq" placeholder="Buscar: «plazo», «tres meses», «artículo 21»…" aria-label="Buscar en la ley"></section>
    <section id="arts"></section></main>`;
  draw();
  if (art) { const el = $app.querySelector("details[open]"); el && el.scrollIntoView({ block: "start" }); }
  $app.querySelector("#sq").oninput = (e) => { q = e.target.value.trim(); draw(); };
  $app.querySelector("#tt").onclick = async () => { try { const t = await api("/tests", { body: { kind: "normal", n: 20, filters: { ley: L.id, priorizar_no_vistas: true }, title: L.short } }); location.hash = "#/t/" + t.id; } catch (e) { toast(e.message.includes("No hay") ? "Aún no hay preguntas de esta ley: genera unas cuantas" : e.message); } };
  $app.querySelector("#gen").onclick = async (e) => { e.target.disabled = true; try { const x = await api(`/leyes/${encodeURIComponent(L.id)}/generate`, { body: { n: 8 }, timeout: 150000 }); toast(`${x.created} preguntas nuevas`); } catch (err) { toast(err.message); } e.target.disabled = false; };
}, "temario");

/* ------------------------------------------------------------------ estado de la IA */
route(/^\/estado-ia$/, async () => {
  $app.innerHTML = topbar("Estado de la IA", { back: true }) + loading();
  const fmtN = (n) => Number(n || 0).toLocaleString("es-ES");
  const fmtH = (h) => h == null ? "" : h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${String(Math.round(h * 10) / 10).replace(".", ",")} h` : `${Math.round(h / 24)} días`;
  const topHtml = (d) => {
    const pc = d.pc || {}, ac = d.active || { gemini: {}, local: {} }, g = ac.gemini || {};
    const lstate = !pc.configured ? ["", "Sin configurar", "Pon la dirección de tu PC en Ajustes → IA local."]
      : d.paused ? ["pause", "Apagada", "El portátil queda libre (gráfica y memoria)."]
      : pc.ok ? ["on", "Encendida", d.job ? `Trabajando: ${d.job}` : "Conectada, sin trabajo pendiente."]
      : ["off", "Sin conexión", pc.why || "Portátil apagado o dormido."];
    const gstate = !g.key ? ["", "Sin clave", "Pon tu API key en Ajustes → IA."]
      : !g.on ? ["pause", "Apagada", "No se gasta nada de cuota."]
      : g.on && g.ok === false ? ["off", "Sin cuota", `${g.today || 0} peticiones hoy · vuelve a las 9:01${ac.covering ? ". Mientras, el portátil lo hace todo (menos corregir supuestos)" : ""}`]
      : (g.blocked || []).length ? ["on", "Encendida", `${g.today || 0} peticiones hoy · sin cuota: ${g.blocked.join(", ")}`]
      : ["on", "Encendida", `${g.today || 0} peticiones hoy`];
    const using = ac.covering ? "Gemini sin cuota: el portátil cubre todo hasta que vuelva (la corrección de supuestos espera a Gemini)" : ac.engine === "local" ? "Ahora se usa el portátil" : ac.engine === "gemini" ? (pc.ok && !d.paused ? "Ahora se usa Gemini para las explicaciones (el portátil hace lo que elegiste)" : "Ahora se usa Gemini") : ac.engine === "local-parcial" ? "El portátil solo hace lo que elegiste en Ajustes; lo demás no funcionará" : "Ninguna IA encendida: las explicaciones y definiciones no funcionarán";
    return `<div class="engines">
      <div class="engine"><div><span class="pcdot ${lstate[0]}"></span><b>Portátil</b></div>
        <p class="small"><b>${lstate[1]}</b></p><p class="tiny">${esc(pc.model || "qwen2.5:14b")} · ${esc(lstate[2])}</p>
        ${pc.configured ? `<button class="btn small block ${d.paused ? "" : "quiet"}" id="pz">${d.paused ? "Encender" : "Apagar"}</button>` : `<a class="btn small block" href="#/ajustes">Configurar</a>`}</div>
      <div class="engine"><div><span class="pcdot ${gstate[0]}"></span><b>Gemini</b></div>
        <p class="small"><b>${gstate[1]}</b></p><p class="tiny">En la nube · ${esc(gstate[2])}</p>
        ${g.key ? `<button class="btn small block ${g.on ? "quiet" : ""}" id="gz">${g.on ? "Apagar" : "Encender"}</button>` : `<a class="btn small block" href="#/ajustes">Configurar</a>`}</div>
    </div>
    <p class="small ${ac.engine === "none" ? "err" : "muted"}" style="margin-top:10px">${esc(using)}.${d.errors ? ` <span class="err">${d.errors} errores seguidos en el portátil: ${esc(d.last_error)}</span>` : ""}</p>
    ${pc.configured ? `<p class="tiny">Precarga del portátil: ${(d.uses || []).map((u) => ({ glosario: "definiciones", explicaciones: "explicaciones y esquemas", fichas: "fichas", preguntas: "preguntas nuevas", supuestos: "supuestos" })[u] || u).join(", ") || "nada (elige en Ajustes)"}.${pc.ok ? ` ${pc.today} peticiones hoy.` : ""}</p>` : ""}`;
  };
  const barHtml = (key, label, pct, sub) => `<div class="iabar ${pct >= 100 ? "done" : ""}" data-bar="${key}"><div class="row"><span class="grow small"><b>${esc(label)}</b></span><b class="pv">${label.includes("hoy") ? sub.head : String(pct).replace(".", ",") + " %"}</b></div>
      <div class="meter"><i style="width:${Math.min(100, pct)}%"></i></div><p class="tiny sv">${sub.text}</p></div>`;
  const bars = (d) => {
    const out = d.bars.map((b) => [b.key, b.label, b.pct, { text: `${fmtN(b.done)} de ${fmtN(b.total)} ${b.unit}${b.pct < 100 && b.per_hour ? ` · ${fmtN(b.per_hour)}/h · faltan unas ${fmtH(b.eta_h)}` : b.pct < 100 && b.key !== "internet" && d.pc && d.pc.ok && !d.paused ? " · midiendo el ritmo…" : b.key === "internet" ? " · usa tus búsquedas de Tavily, no la IA" : ""}` }]);
    const nq = d.new_questions || {}, today = nq.today ?? 0, goal = nq.goal || 0;
    out.push(["nuevas", "Preguntas nuevas con IA hoy", goal ? Math.min(100, Math.round(100 * today / goal)) : 0, { head: `${today} / ${goal}`, text: `${fmtN(nq.total_ia)} generadas en total${nq.pending ? ` · ${nq.pending} pendientes de hoy` : ""}` }]);
    return out;
  };
  const foot = (d) => `${fmtN(d.glossary_terms)} términos con definición (los verás subrayados en rosa) · ${fmtN(d.fichas.total)} fichas${d.fichas.pending ? `, ${d.fichas.pending} falladas sin ficha` : ""}${d.blocked.length ? ` · sin contar ${d.blocked.join(" y ")} (bloqueada${d.blocked.length > 1 ? "s" : ""})` : ""}.`;
  const wire = (d) => {
    const pz = $app.querySelector("#pz");
    pz && (pz.onclick = async () => { pz.disabled = true; try { const n = await api("/ia/pausa", { body: { paused: !d.paused } }); toast(n.paused ? "IA del portátil apagada" : "IA del portátil encendida"); IA_ACT.t = 0; update(n); } catch (e) { toast(e.message); pz.disabled = false; } });
    const gz = $app.querySelector("#gz");
    gz && (gz.onclick = async () => { gz.disabled = true; const on = !(d.active && d.active.gemini.on); try { const n = await api("/ia/gemini", { body: { on } }); toast(on ? "Gemini encendida" : "Gemini apagada"); IA_ACT.t = 0; update(n); } catch (e) { toast(e.message); gz.disabled = false; } });
  };
  // se actualiza en su sitio: nada se vacía ni parpadea
  const update = (d) => {
    const top = $app.querySelector("#iatop"); if (!top) return;
    top.innerHTML = topHtml(d); wire(d);
    for (const [key, label, pct, sub] of bars(d)) {
      const el = $app.querySelector(`[data-bar="${key}"]`);
      if (!el) { $app.querySelector("#iabars").insertAdjacentHTML("beforeend", barHtml(key, label, pct, sub)); continue; }
      el.classList.toggle("done", pct >= 100);
      el.querySelector(".pv").textContent = label.includes("hoy") ? sub.head : String(pct).replace(".", ",") + " %";
      el.querySelector(".meter i").style.width = Math.min(100, pct) + "%";
      el.querySelector(".sv").textContent = sub.text;
    }
    $app.querySelector("#iafoot").textContent = foot(d);
  };
  const d0 = await api("/ia/estado");
  $app.innerHTML = topbar("Estado de la IA", { back: true }) + `<main>
    <section class="sheet" id="iatop">${topHtml(d0)}</section>
    <section class="sheet"><h2>Progreso</h2><div id="iabars">${bars(d0).map((b) => barHtml(...b)).join("")}</div>
      <p class="tiny" style="margin-top:12px" id="iafoot">${foot(d0)}</p></section>
    <section class="sheet"><h2>Escalas</h2><div id="escs"><span class="spinner"></span></div>
      <p class="tiny">Una escala bloqueada no sale en tests, repasos ni contadores, y la precarga se la salta. Tus respuestas y estadísticas no se borran.</p></section>
  </main>`;
  wire(d0);
  drawEscalas($app.querySelector("#escs"));
  const t = setInterval(async () => {
    if (location.hash !== "#/estado-ia") return clearInterval(t);
    try { const d = await api("/ia/estado"); if (location.hash === "#/estado-ia") update(d); } catch (e) {}
  }, 8000);
}, "home");

async function drawEscalas(el) {
  const r = await api("/escalas");
  const names = { A1: "A1 · CSSTIC", A2: "A2 · GSI", C1: "C1 · TAI" };
  el.innerHTML = ["A1", "A2", "C1"].map((e) => { const c = (r.counts || {})[e] || {}; const off = r.blocked.includes(e);
    return `<div class="esc-row ${off ? "off" : ""}"><span class="grow"><b>${names[e]}</b><span class="tiny"> · ${Number((c.activas || 0) + (c.bloqueadas || 0)).toLocaleString("es-ES")} preguntas</span></span>
      <button class="btn small ${off ? "" : "quiet"}" data-e="${e}" data-b="${off ? 0 : 1}">${off ? "Desbloquear" : "Bloquear"}</button></div>`; }).join("");
  el.querySelectorAll("[data-e]").forEach((b) => b.onclick = async () => {
    b.disabled = true;
    try { await api("/escalas", { body: { escala: b.dataset.e, blocked: b.dataset.b === "1" } }); toast(b.dataset.b === "1" ? `${b.dataset.e} bloqueada` : `${b.dataset.e} desbloqueada`); drawEscalas(el); }
    catch (e) { toast(e.message); b.disabled = false; }
  });
}

/* ------------------------------------------------------------------ ajustes */
route(/^\/ajustes$/, async () => {
  $app.innerHTML = topbar("Ajustes", { back: true }) + loading();
  const s = await api("/settings");
  const theme = LS.get("theme", "auto");
  const num = (k, label, min, max) => `<label class="field"><span>${label}</span><input type="number" data-k="${k}" min="${min}" max="${max}" value="${s[k]}"></label>`;
  $app.innerHTML = topbar("Ajustes", { back: true }) + `<main>
    <section class="sheet"><h2>Estudio diario</h2>
      ${num("daily_goal", "Mínimo diario de preguntas", 1, 1000)}
      <p><a class="small" href="#/calidad">Preguntas reportadas y duplicadas</a></p>
      <p><button class="btn quiet small" onclick="resetStats()">Reiniciar estadísticas</button></p>
      <label class="field"><span>Duración de la sesión del día</span><select data-k="sesion_minutos">${[15, 25, 45].map((v) => `<option value="${v}" ${+s.sesion_minutos === v ? "selected" : ""}>${v} minutos</option>`).join("")}</select></label>
      ${num("daily_new_questions", "Preguntas nuevas generadas cada día (0 = no generar)", 0, 100)}
      <label class="field"><span>Dificultad de las preguntas de IA ${s.gen_level_auto ? `(automática, ahora nivel ${s.gen_level})` : ""}</span>
        <select data-k="gen_level">${[["auto", "Automática según tus resultados"], ["1", "1 · Como la media del examen"], ["2", "2 · Alta"], ["3", "3 · Muy alta"]]
          .map(([v, t]) => `<option value="${v}" ${(s.gen_level_auto ? "auto" : String(s.gen_level)) === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <div class="field"><span>Bloquear escalas (no salen al elegir preguntas)</span><div id="escsA"></div></div>
      <label class="field"><span>Escala que preparas (para las preguntas diarias)</span><select data-k="default_escala">${["A1", "A2", "C1"].map((v) => `<option ${s.default_escala === v ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      ${num("ai_prefetch_daily", "Explicaciones de IA preparadas por adelantado al día (0 = ninguna)", 0, 200)}
      ${num("net_prefetch_daily", "Búsquedas de Internet preparadas por adelantado al día (necesita clave de Tavily; 0 = ninguna)", 0, 500)}
      <label class="field"><span>Lote nocturno (recorre todo el banco de ${String(s.batch_start_hour ?? 1).padStart(2, "0")}:00 a ${String(s.batch_end_hour ?? 8).padStart(2, "0")}:00 con la cuota sobrante)</span>
        <select data-k="batch_enabled"><option value="1" ${s.batch_enabled !== false ? "selected" : ""}>Activado</option><option value="0" ${s.batch_enabled === false ? "selected" : ""}>Desactivado</option></select></label>
      <div class="row">${num("batch_max_requests", "Peticiones por noche (10 preguntas cada una)", 0, 1000)}${num("batch_net_nightly", "Búsquedas extra por noche", 0, 1000)}</div>
      <label class="field"><span>Modelo del lote (vacío = el «lite» de reserva)</span><input type="text" data-k="batch_model" value="${esc(s.batch_model || "")}"></label>
      <label class="field"><span>Repaso inteligente: cuánto quieres recordar</span><select data-k="target_retention">${[["0.85", "85 % · menos repasos"], ["0.9", "90 % · equilibrado"], ["0.95", "95 % · más repasos, más seguro"]].map(([v, t]) => `<option value="${v}" ${Math.abs((s.target_retention ?? 0.9) - +v) < 0.001 ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      ${num("fichas_daily_requests", "Lotes de fichas al día (10 fichas cada uno; 0 = no crear)", 0, 50)}
      <div class="row">${num("sim_questions", "Preguntas del simulacro", 10, 105)}${num("sim_minutes", "Minutos del simulacro", 5, 240)}</div>
      <div class="row"><label class="field grow"><span>Bloque del supuesto práctico</span><select data-k="sp_bloque">${[["III", "III · Desarrollo"], ["IV", "IV · Sistemas"]].map(([v, t]) => `<option value="${v}" ${s.sp_bloque === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>${num("sp_minutes", "Minutos del supuesto", 30, 300)}</div>
      <div class="row">${num("sp_extract_daily", "Documentos de supuestos leídos por la IA al día", 0, 100)}${num("leyes_daily_requests", "Tandas de preguntas de leyes al día (8 cada una)", 0, 50)}</div>
      <div class="row">${num("daily_gen_hour", "Hora de generación", 0, 23)}${num("review_reminder_hour", "Aviso de repaso", 0, 23)}${num("goal_reminder_hour", "Aviso de mínimo", 0, 23)}</div>
    </section>
    <section class="sheet"><h2>Inteligencia artificial</h2>
      <a class="btn block" href="#/estado-ia" style="margin-bottom:8px">Estado de la IA y precarga</a>
      <div class="row">${s.local_llm_url ? `<button class="btn small quiet grow" id="lpz">${s.local_paused ? "Encender portátil" : "Apagar portátil"}</button>` : ""}<button class="btn small quiet grow" id="gpz">${s.gemini_off ? "Encender Gemini" : "Apagar Gemini"}</button></div>
      <p class="tiny" style="margin-top:8px">${s.gemini_api_key_set ? "Gemini: clave guardada" : "Gemini: <b>sin clave</b>"} · ${s.local_llm_url ? "Portátil: " + esc(s.local_llm_model || "qwen2.5:14b") : "Portátil: sin configurar"}</p>
      <details class="adv" ${s.gemini_api_key_set ? "" : "open"}><summary>Gemini: clave y modelos</summary>
        <p class="small muted">Consigue una API key gratuita en aistudio.google.com → Get API key.</p>
        <label class="field"><span>API key ${s.gemini_api_key_set ? `(guardada, acaba en ${esc(s.gemini_api_key_hint)})` : "(sin configurar)"}</span><input type="password" id="key" placeholder="${s.gemini_api_key_set ? "Déjala vacía para mantenerla" : "AIza…"}" autocomplete="off"></label>
        <div class="row"><button class="btn quiet grow" id="tai">Probar la IA</button></div><p class="small" id="taist"></p>
        <p class="tiny">«Probar la IA» elige solo los mejores modelos disponibles. Solo cámbialos si sabes lo que haces.</p>
        <label class="field"><span>Modelo</span><input type="text" data-k="gemini_model" value="${esc(s.gemini_model)}"></label>
        <label class="field"><span>Modelos de reserva (separados por comas)</span><input type="text" data-k="gemini_fallback_models" value="${esc((s.gemini_fallback_models || []).join(", "))}"></label>
      </details>
      <details class="adv" ${s.local_llm_url ? "" : "open"}><summary>Portátil: dirección, modelo y qué hace</summary>
        <p class="small muted">Con Ollama en tu portátil, la Raspberry le manda por Tailscale lo que elijas aquí. Si el PC está apagado o falla, se usa Gemini. Prepáralo con <b>pc\\ia_local.ps1</b>.</p>
        <label class="field"><span>Dirección del PC (IP de Tailscale)</span><input type="text" data-k="local_llm_url" value="${esc(s.local_llm_url || "")}" placeholder="http://100.x.y.z:11434"></label>
        <div class="row"><label class="field grow"><span>Modelo</span><input type="text" data-k="local_llm_model" value="${esc(s.local_llm_model || "qwen2.5:14b")}"></label>
          <label class="field"><span>Contexto</span><select data-k="local_llm_ctx">${[4096, 6144, 8192, 12288].map((v) => `<option value="${v}" ${(+s.local_llm_ctx || 8192) === v ? "selected" : ""}>${v}</option>`).join("")}</select></label></div>
        <p class="tiny">Si en el PC «ollama ps» no dice «100% GPU», baja el contexto.</p>
        <div class="field"><span>Usar el portátil para</span><div class="chips" id="luses">${[["glosario", "«¿Qué es?»"], ["explicaciones", "Explicaciones, esquemas y precarga"], ["fichas", "Fichas"], ["preguntas", "Preguntas nuevas y de leyes"], ["supuestos", "Catálogo y supuestos nuevos"]].map(([k, t]) => `<label class="chip"><input type="checkbox" value="${k}" ${(s.local_llm_uses || []).includes(k) ? "checked" : ""}> ${t}</label>`).join("")}</div></div>
        <input type="hidden" data-k="local_llm_uses" id="lusesv" value="${esc((s.local_llm_uses || []).join(","))}">
        <p class="tiny">Lo no marcado también lo hace el portátil cuando Gemini está apagada o sin cuota. La corrección de supuestos (con tus fotos) siempre espera a Gemini.</p>
        <div class="row"><button class="btn quiet grow" id="tloc">Probar el PC</button></div><p class="small" id="tlocst"></p>
      </details>
    </section>
    <section class="sheet"><h2>Búsqueda en Internet (Tavily)</h2>
      <p class="small muted">Sin clave, la app busca en DuckDuckGo y Wikipedia, pero DuckDuckGo bloquea a ratos las búsquedas automáticas. Con una clave gratuita de Tavily (app.tavily.com, 1.000 búsquedas al mes y sin tarjeta) las búsquedas son estables y se pueden precargar.</p>
      <label class="field"><span>Clave de Tavily ${s.tavily_key_set ? `(guardada, acaba en ${esc(s.tavily_key_hint)} · ${s.tavily_used} usadas este mes)` : "(sin configurar)"}</span><input type="password" id="tkey" placeholder="${s.tavily_key_set ? "Déjala vacía para mantenerla; «-» para borrarla" : "tvly-…"}" autocomplete="off"></label>
    </section>
    <section class="sheet"><h2>Actualizaciones</h2><div id="upd"><span class="spinner"></span></div><div id="apkupd"></div></section>
    <section class="sheet"><h2>Copias de seguridad</h2><div id="bk"><span class="spinner"></span></div>
      <details class="adv"><summary>Copiar también a otro equipo</summary>
        <p class="small muted">Para no perder nada si se estropea la tarjeta SD, la copia puede enviarse cada noche a otro equipo por SSH, por ejemplo tu otra Raspberry. Escribe <b>usuario@equipo:carpeta</b> y autoriza esta clave en ese equipo (una línea en <code>~/.ssh/authorized_keys</code>):</p>
        <label class="field"><span>Destino</span><input type="text" data-k="backup_remote" value="${esc(s.backup_remote || "")}" placeholder="sergio@homelab1:opotest-backups"></label>
        <div class="row"><button class="btn quiet small grow" id="bkkey">Ver clave de esta Raspberry</button><button class="btn quiet small grow" id="bkrt">Probar envío</button></div>
        <pre class="tiny" id="bkkeyv" style="white-space:pre-wrap;word-break:break-all;margin-top:8px"></pre>
        <div class="row">${num("backup_keep", "Copias que se guardan", 2, 30)}${num("backup_hour", "Hora de la copia", 0, 23)}</div>
      </details></section>
    <section class="sheet"><h2>Avisos y aplicación</h2>
      <div class="row wrap"><button class="btn quiet grow" id="dg">Diagnóstico</button></div><div id="dgo" class="small" style="margin:8px 0 12px"></div>
      <div class="row wrap"><button class="btn quiet grow" id="tn">Probar notificación</button>${isAndroid ? `<button class="btn quiet grow" id="srv">Cambiar servidor</button>` : ""}</div>
      <label class="ckrow"><input type="checkbox" id="glsw" ${glOn() ? "checked" : ""}><span><b>Subrayar términos con definición</b><br><span class="tiny">El subrayado rosa en enunciados y opciones, y su definición al tocarlo. «¿Qué es?» al seleccionar texto sigue funcionando.</span></span></label>
      <label class="field"><span>Tema de color</span><select id="theme">${[["auto", "Como el sistema"], ["light", "Claro"], ["dark", "Oscuro"]].map(([v, t]) => `<option value="${v}" ${theme === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <p class="tiny">Servidor: ${esc(location.host)} · temario en ${esc(s.temario_dir)}</p>
    </section>
    <button class="btn block" id="save">Guardar cambios</button><p></p></main>`;
  drawEscalas($app.querySelector("#escsA"));
  drawBackup(); drawUpdate(); drawApk();
  $app.querySelector("#save").onclick = async () => {
    const body = {};
    $app.querySelectorAll("[data-k]").forEach((el) => (body[el.dataset.k] = el.value));
    const key = $app.querySelector("#key").value.trim(); if (key) body.gemini_api_key = key;
    const tkey = $app.querySelector("#tkey").value.trim(); if (tkey) body.tavily_api_key = tkey;
    try { await api("/settings", { body }); toast("Cambios guardados"); render(); } catch (e) { toast(e.message); }
  };
  const lpz = $app.querySelector("#lpz");
  lpz && (lpz.onclick = async () => { lpz.disabled = true; try { const n = await api("/ia/pausa", { body: { paused: !s.local_paused } }); s.local_paused = n.paused; lpz.textContent = n.paused ? "Encender portátil" : "Apagar portátil"; toast(n.paused ? "IA del portátil apagada" : "IA del portátil encendida"); IA_ACT.t = 0; } catch (e) { toast(e.message); } lpz.disabled = false; });
  const gpz = $app.querySelector("#gpz");
  gpz.onclick = async () => { gpz.disabled = true; try { await api("/ia/gemini", { body: { on: s.gemini_off } }); s.gemini_off = !s.gemini_off; gpz.textContent = s.gemini_off ? "Encender Gemini" : "Apagar Gemini"; toast(s.gemini_off ? "Gemini apagada" : "Gemini encendida"); IA_ACT.t = 0; } catch (e) { toast(e.message); } gpz.disabled = false; };
  const lu = $app.querySelector("#luses");
  lu.onchange = () => { $app.querySelector("#lusesv").value = [...lu.querySelectorAll("input:checked")].map((i) => i.value).join(","); };
  $app.querySelector("#tloc").onclick = async () => {
    const st = $app.querySelector("#tlocst"); st.innerHTML = `<span class="spinner"></span> Probando (la primera vez carga el modelo y tarda más)…`;
    try {
      const body = {}; $app.querySelectorAll('[data-k^="local_llm"]').forEach((el) => (body[el.dataset.k] = el.value));
      await api("/settings", { body });
      const r = await api("/local/test", { body: {}, timeout: 150000 });
      st.innerHTML = `Funciona con <b>${esc(r.model)}</b> en ${String(r.secs).replace(".", ",")} s: «${esc(r.answer)}»`;
    } catch (e) { st.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  $app.querySelector("#tai").onclick = async () => {
    const st = $app.querySelector("#taist"); st.innerHTML = `<span class="spinner"></span>`;
    const key = $app.querySelector("#key").value.trim();
    try {
      if (key) await api("/settings", { body: { gemini_api_key: key } });
      const r = await api("/settings/test_ai", { body: {}, timeout: 75000 });
      st.innerHTML = `Funciona con <b>${esc(r.model)}</b>.${(r.notes || []).map((n) => " " + esc(n)).join("")}`;
      const mi = $app.querySelector('[data-k="gemini_model"]'), fi = $app.querySelector('[data-k="gemini_fallback_models"]');
      if (mi) mi.value = r.model; if (fi) fi.value = (r.fallbacks || []).join(", ");
    }
    catch (e) { st.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  $app.querySelector("#dg").onclick = async () => {
    const o = $app.querySelector("#dgo"); o.innerHTML = `<span class="spinner"></span>`;
    try {
      const d = await api("/diag");
      const busy = d.load && d.cpus && d.load[0] > d.cpus * 0.9;
      o.innerHTML = `<p>Carga de la Pi: <b>${(d.load || []).join(" · ")}</b> (${d.cpus} núcleos)${busy ? ' <span class="err">— saturada</span>' : ""} · temperatura ${d.temp ?? "?"} °C · RAM libre ${d.mem_free_mb ?? "?"} MB · consulta al temario ${d.db_ms} ms</p>
        <p>OCR: ${d.ocr.ok} de ${d.ocr.n} documentos listos${d.ocr.working ? ", procesando ahora" : ""}. Modelo: ${esc(d.model)}</p>
        ${d.prefetch ? `<p style="margin-top:6px"><b>Preparadas por adelantado:</b> IA ${d.prefetch.ia_today}/${d.prefetch.ia_cap} hoy (${d.prefetch.ia_ready} guardadas, ${d.prefetch.ia_pending} en cola) · Internet ${d.prefetch.net_today}/${d.prefetch.net_cap} hoy (${d.prefetch.net_ready} guardadas, ${d.prefetch.net_pending} en cola)</p>` : ""}
        ${d.night ? `<p style="margin-top:6px"><b>Banco precargado:</b> IA ${d.night.ia_ready.toLocaleString("es-ES")} de ${d.night.ia_total.toLocaleString("es-ES")} (${Math.round(100 * d.night.ia_ready / d.night.ia_total)}%) · Internet ${d.night.net_ready.toLocaleString("es-ES")} de ${d.night.net_total.toLocaleString("es-ES")} (${Math.round(100 * d.night.net_ready / d.night.net_total)}%)</p>
          <p class="tiny">Lote nocturno ${d.night.enabled ? `activado (${d.night.hours}, modelo ${esc(d.night.model)})` : "desactivado"}${d.night.avg_per_night ? ` · media ${d.night.avg_per_night} por noche · faltan unos ${d.night.days_left} días` : " · aún sin noches completadas"}</p>` : ""}
        ${d.search ? `<p style="margin-top:6px"><b>Búsqueda en Internet:</b> Tavily ${d.search.tavily_key ? `${d.search.tavily_month} consultas este mes` : "sin clave"}${["tavily", "duckduckgo", "wikipedia"].filter((e) => d.search[e].paused_until).map((e) => ` · <span class="err">${e} en pausa hasta las ${d.search[e].paused_until} (${esc(d.search[e].why)})</span>`).join("")}</p>` : ""}
        ${d.local && d.local.configured ? `<p style="margin-top:6px"><b>IA local (${esc(d.local.model || "")}):</b> ${d.local.ok ? `PC conectado · ${d.local.today} peticiones hoy${d.local.failed ? `, ${d.local.failed} fallidas` : ""}` : `<span class="err">${esc(d.local.why)}</span> · se usa Gemini`}</p>` : ""}
        <p style="margin-top:6px"><b>Peticiones a Gemini hoy:</b> ${Object.entries(d.usage || {}).filter(([k]) => !k.startsWith("_")).map(([k, v]) => `${esc(k)}: ${v}`).join(" · ") || "ninguna"}
          ${Object.entries(d.usage || {}).filter(([k]) => k.startsWith("_")).map(([k, v]) => `<span class="tiny">(${esc(k.slice(1))}: ${v})</span>`).join(" ")}</p>
        ${Object.keys(d.blocked || {}).length ? Object.entries(d.blocked).map(([m, b]) => `<p class="err tiny">${esc(m)}: ${esc(b.why)} — vuelve a las ${b.until}</p>`).join("") : ""}
        ${d.gen_retry ? `<p class="tiny">La generación diaria se reintentará a las ${d.gen_retry}.</p>` : ""}
        ${d.calls.length ? `<p style="margin-top:6px"><b>Últimas llamadas a la IA</b></p>` + d.calls.map((c) => `<div class="tiny">${c.when} · ${esc(c.kind)} · ${esc(c.model)} · <b>${c.secs} s</b> · ${c.ok ? "ok" : '<span class="err">' + esc(c.note) + "</span>"}</div>`).join("") : `<p class="tiny">Aún no hay llamadas registradas desde el último reinicio.</p>`}`;
    } catch (e) { o.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  $app.querySelector("#tn").onclick = async () => { await api("/notifications/test", { body: {} }); if (isAndroid) window.Android.checkNow(); toast(isAndroid ? "Enviada: debería llegar en unos segundos" : "Creada (las notificaciones llegan en la app del móvil)"); };
  const srv = $app.querySelector("#srv"); srv && (srv.onclick = () => window.Android.openSettings());
  $app.querySelector("#theme").onchange = (e) => { LS.set("theme", e.target.value); applyTheme(); };
  $app.querySelector("#glsw").onchange = (e) => setGloss(e.target.checked, true);
});

function applyTheme() {
  const t = LS.get("theme", "auto");
  if (t === "auto") document.documentElement.removeAttribute("data-theme"); else document.documentElement.dataset.theme = t;
  // la APK pinta sus barras (estado y navegación) del mismo color que el fondo
  if (isAndroid && window.Android.setBars) {
    const bg = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim() || "#eef1f6";
    const dark = t === "dark" || (t === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
    try { window.Android.setBars(bg, dark); } catch (e) {}
  }
}
try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme); } catch (e) {}
applyTheme();
render();

/* ---- «¿Qué es?»: subraya un término y sale una explicación corta (se guarda: repetirlo no gasta) */
(function glossary() {
  let btn = null, pop = null, timer = null;
  const ZONES = ".qtext, .opt, .expl, .ai, .note, .flash, .art, .spenun, .sheet .small";
  const clear = () => { btn && btn.remove(); btn = null; };
  const closePop = () => { pop && pop.remove(); pop = null; };
  function place(el, rect) {
    const w = Math.min(340, window.innerWidth - 16);
    el.style.width = w + "px";
    let left = Math.max(8, Math.min(rect.left + rect.width / 2 - w / 2, window.innerWidth - w - 8));
    let top = rect.bottom + 8;
    el.style.left = left + "px"; el.style.top = top + "px";
    requestAnimationFrame(() => { if (top + el.offsetHeight > window.innerHeight - 70) el.style.top = Math.max(8, rect.top - el.offsetHeight - 8) + "px"; });
  }
  async function show(term, context, rect) {
    clear(); closePop();
    pop = document.createElement("div"); pop.className = "glpop"; pop.setAttribute("role", "dialog");
    pop.innerHTML = `<div class="row"><b class="grow">${esc(term)}</b><button class="x" aria-label="Cerrar">×</button></div><div class="glb"><span class="spinner"></span></div>`;
    document.body.appendChild(pop); place(pop, rect);
    pop.querySelector(".x").onclick = closePop;
    const me = pop;
    try {
      const r = await api("/glosario", { body: { term, context }, timeout: 30000 });
      if (pop !== me) return;
      me.querySelector(".glb").innerHTML = `${r.siglas ? `<p class="tiny">${esc(r.siglas)}</p>` : ""}<p class="small">${esc(r.definicion)}</p>${r.ejemplo ? `<p class="small muted"><b>Ejemplo:</b> ${esc(r.ejemplo)}</p>` : ""}<p class="tiny">${r.cached ? "Guardado · no gasta cuota" : "Explicación de la IA"}</p>`;
      place(me, rect);
    } catch (e) { if (pop === me) me.querySelector(".glb").innerHTML = `<p class="small err">${esc(e.message)}</p>`; }
  }
  function check() {
    const sel = window.getSelection();
    const term = sel && sel.toString().trim();
    if (!term || term.length < 2 || term.length > 80 || sel.rangeCount === 0) return clear();
    if (window.Android && Android.hasNativeWhat) return clear();   // la APK ya lo pone en el menú de Android
    const node = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
    const zone = node && node.closest(ZONES);
    if (!zone || node.closest("textarea, input, .glpop")) return clear();
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    if (!rect.width) return clear();
    const qt = document.querySelector(".qtext");
    const context = (zone.textContent || "").slice(0, 400) + (qt && !zone.contains(qt) ? " | " + qt.textContent.slice(0, 300) : "");
    if (!btn) { btn = document.createElement("button"); btn.className = "glbtn"; btn.textContent = "¿Qué es?"; document.body.appendChild(btn); }
    btn.onpointerdown = (e) => { e.preventDefault(); show(term, context, rect); };
    btn.style.left = Math.max(8, Math.min(rect.left + rect.width / 2 - 45, window.innerWidth - 100)) + "px";
    // debajo de la selección (encima la tapa el menú de Android «Copiar · Compartir»), dejando sitio a los tiradores
    const below = rect.bottom + 34;
    btn.style.top = (below + 44 < window.innerHeight - 80 ? below : Math.max(8, rect.top - 96)) + "px";
  }
  document.addEventListener("selectionchange", () => { clearTimeout(timer); timer = setTimeout(check, 350); });
  // la APK añade «¿Qué es?» al menú de Android al seleccionar texto y llama a esto
  window.opoWhat = () => {
    const sel = window.getSelection();
    const term = sel && sel.toString().trim();
    if (!term || term.length < 2 || sel.rangeCount === 0) return;
    const node = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
    const zone = (node && node.closest(ZONES)) || document.querySelector("main");
    const qt = document.querySelector(".qtext");
    const context = ((zone && zone.textContent) || "").slice(0, 400) + (qt && zone && !zone.contains(qt) ? " | " + qt.textContent.slice(0, 300) : "");
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    show(term.slice(0, 80), context, rect);
    try { sel.removeAllRanges(); } catch (e) { }
  };
  document.addEventListener("pointerdown", (e) => { if (pop && !pop.contains(e.target) && e.target !== btn) closePop(); }, true);
  window.addEventListener("hashchange", () => { clear(); closePop(); });
  window.addEventListener("scroll", clear, { passive: true });
})();

/* ------------------------------------------------------------------ copias y actualizaciones */
const fmtMB = (b) => b > 1048576 ? `${String(Math.round(b / 104857.6) / 10).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
function openDownload(path) {
  const url = location.origin + path + (token() ? (path.includes("?") ? "&" : "?") + tokq() : "");
  if (isAndroid && window.Android.openExternal) window.Android.openExternal(url); else location.href = url;
}
async function drawBackup() {
  const el = document.getElementById("bk"); if (!el) return;
  let b; try { b = await api("/backup"); } catch (e) { el.innerHTML = `<p class="err small">${esc(e.message)}</p>`; return; }
  const last = b.last || {}, rl = b.remote_last || {};
  el.innerHTML = `<p class="small">${last.at ? (last.ok === false ? `<span class="err">La última copia falló (${esc(last.at)}): ${esc(last.error || "")}</span>` : `Última copia: <b>${esc(last.at)}</b>`) : "Aún no hay copias."} Se hace sola cada noche a las ${b.hour}:00 y se guardan las últimas ${b.keep}.</p>
    ${b.remote ? `<p class="tiny">Otro equipo (${esc(b.remote)}): ${rl.at ? (rl.ok ? `copiada ${esc(rl.at)}` : `<span class="err">falló ${esc(rl.at)}: ${esc(rl.error || "")}</span>`) : "aún sin enviar"}</p>` : `<p class="tiny">Solo en esta Raspberry. Para protegerte de que se estropee la tarjeta, descarga una de vez en cuando o configura «Copiar también a otro equipo».</p>`}
    ${b.restored && b.restored.at ? `<p class="tiny">Restaurada «${esc(b.restored.name)}» el ${esc(b.restored.at)}.</p>` : ""}
    <div class="row" style="margin:8px 0"><button class="btn small grow" id="bknow">Hacer copia ahora</button></div>
    ${b.files.length ? `<div>${b.files.map((f) => `<div class="esc-row"><span class="grow small">${esc(f.at)}${f.name.includes("antes-de") ? ` <span class="tiny">(${f.name.includes("restaurar") ? "antes de restaurar" : "antes de actualizar"})</span>` : ""}<span class="tiny"> · ${fmtMB(f.size)}</span></span>
      <button class="btn small quiet" data-dl="${esc(f.name)}">Descargar</button><button class="btn small quiet" data-rs="${esc(f.name)}">Restaurar</button></div>`).join("")}</div>` : ""}
    <p class="tiny">Espacio libre en la Raspberry: ${Number(b.free_mb).toLocaleString("es-ES")} MB.</p>`;
  el.querySelector("#bknow").onclick = async (e) => { e.target.disabled = true; e.target.innerHTML = `<span class="spinner"></span> Haciendo copia…`; try { await api("/backup/now", { body: {}, timeout: 300000 }); toast("Copia hecha"); } catch (err) { toast(err.message); } drawBackup(); };
  el.querySelectorAll("[data-dl]").forEach((x) => x.onclick = () => openDownload("/api/backup/file/" + encodeURIComponent(x.dataset.dl)));
  el.querySelectorAll("[data-rs]").forEach((x) => x.onclick = () => modal(`<h2>¿Restaurar esta copia?</h2>
      <p class="small muted">Tu progreso volverá a como estaba el <b>${esc(x.parentElement.querySelector(".small").firstChild.textContent)}</b>. Antes se guarda una copia de lo actual, por si te arrepientes. El servidor se reinicia y tarda unos segundos.</p>
      <div class="stack" style="margin-top:12px"><button class="btn block" id="ok">Restaurar</button><button class="btn quiet block" id="no">Cancelar</button></div>`, (box, close) => {
      box.querySelector("#no").onclick = close;
      box.querySelector("#ok").onclick = async () => { box.querySelector("#ok").disabled = true; try { await api("/backup/restore", { body: { name: x.dataset.rs } }); close(); waitRestart("Restaurando la copia…"); } catch (e) { toast(e.message); close(); } };
    }));
  const kb = document.getElementById("bkkey");
  kb && (kb.onclick = async () => { try { const r = await api("/backup/pubkey"); document.getElementById("bkkeyv").textContent = r.key; } catch (e) { toast(e.message); } });
  const rt = document.getElementById("bkrt");
  rt && (rt.onclick = async () => {
    rt.disabled = true; rt.innerHTML = `<span class="spinner"></span>`;
    try { const inp = document.querySelector('[data-k="backup_remote"]'); await api("/settings", { body: { backup_remote: inp.value.trim() } }); await api("/backup/remote_test", { body: {}, timeout: 1800000 }); } catch (e) { toast(e.message); }
    rt.disabled = false; rt.textContent = "Probar envío"; drawBackup();
  });
}
async function drawUpdate(check = false) {
  const el = document.getElementById("upd"); if (!el) return;
  let st;
  let prev = null;
  try { const bk = await api("/backup"); prev = bk.previous; st = check ? await api("/update/check", { timeout: 600000 }) : bk.update; } catch (e) { el.innerHTML = `<p class="small err">${esc(e.message)}</p><button class="btn small quiet" id="updc">Buscar actualizaciones</button>`; el.querySelector("#updc").onclick = () => drawUpdate(true); return; }
  st = st || {};
  el.innerHTML = `<p class="small">Versión instalada: <b>${esc(st.current || "desconocida")}</b>${st.checked ? ` · comprobado ${esc(st.checked)}` : ""}</p>
    ${st.available ? `<p class="small"><b>Hay una versión nueva (${esc(st.latest)}).</b>${st.ci === "ok" ? ` <span class="tag ok">Probada</span>` : st.ci === "pendiente" ? ` <span class="tag">Probándose en GitHub…</span>` : st.ci === "fallo" ? ` <span class="tag ia">Prueba fallida: no se instalará</span>` : ""}</p>${(st.changes || []).length ? `<ul class="small" style="margin:6px 0 0 18px">${st.changes.slice(0, 12).map((c) => `<li>${esc(c.text)} <span class="tiny">${esc(c.date || "")}</span></li>`).join("")}</ul>` : ""}` : st.checked ? `<p class="small muted">Tienes la última versión.</p>` : ""}
    <div class="row" style="margin-top:10px"><button class="btn small quiet grow" id="updc">Buscar actualizaciones</button>${st.available ? `<button class="btn small grow" id="upda">Actualizar ahora</button>` : ""}</div>
    <p class="tiny">Descarga el código de tu GitHub en la Raspberry y la reinicia. Tus datos no se tocan y antes se hace una copia de seguridad.</p>
    ${prev ? `<p class="small" style="margin-top:10px">¿Algo va mal desde la última actualización?</p><button class="btn small quiet block" id="updr">Volver a la versión anterior (${esc(prev.id)}${prev.date ? " · " + esc(prev.date) : ""})</button>` : ""}`;
  const ur = el.querySelector("#updr");
  ur && (ur.onclick = async () => {
    if (!confirm("Se instala la versión anterior del servidor y se reinicia. Tus datos no se tocan. ¿Seguir?")) return;
    ur.disabled = true; ur.innerHTML = `<span class="spinner"></span> Volviendo…`;
    try { await api("/update/rollback", { body: {}, timeout: 900000 }); waitRestart("Volviendo a la versión anterior…"); }
    catch (e) { toast(e.message); ur.disabled = false; ur.textContent = "Volver a la versión anterior"; }
  });
  el.querySelector("#updc").onclick = async (e) => { e.target.disabled = true; e.target.innerHTML = `<span class="spinner"></span> Buscando…`; drawUpdate(true); };
  const ua = el.querySelector("#upda");
  ua && (ua.onclick = async () => { ua.disabled = true; ua.innerHTML = `<span class="spinner"></span> Actualizando…`; try { await api("/update/apply", { body: {}, timeout: 900000 }); waitRestart("Reiniciando con la versión nueva…"); } catch (e) { toast(e.message); ua.disabled = false; ua.textContent = "Actualizar ahora"; } });
}
/* ---- APK: versión instalada vs última publicada en GitHub ---- */
function appCode() {
  if (!window.Android) return 0;                       // navegador normal: no hay APK que actualizar
  try { return Android.versionCode ? Number(Android.versionCode()) : 4; } catch (e) { return 4; }   // APK antigua sin el puente = 4
}
async function drawApk(fresh = false) {
  const el = document.getElementById("apkupd"); if (!el) return;
  const mine = appCode();
  if (!mine) { el.innerHTML = ""; return; }
  let a = {};
  try { a = await api("/apk" + (fresh ? "?fresh=1" : ""), { timeout: 30000 }); } catch (e) { a = { error: e.message }; }
  const can = !!(window.Android && Android.installUpdate);
  const newer = a.code > mine;
  el.innerHTML = `<hr style="border:0;border-top:1px solid var(--line);margin:14px 0 10px"><p class="small">App del móvil: <b>versión ${mine}</b>${a.code ? ` · última publicada: <b>${a.code}</b>${a.date ? ` (${esc(a.date)})` : ""}` : ""}</p>
    ${a.error && !a.code ? `<p class="small err">No se pudo consultar GitHub: ${esc(a.error)}</p>` : newer ? `<p class="small"><b>Hay una app nueva.</b></p>` : a.code ? `<p class="small muted">La app está al día.</p>` : ""}
    <div class="row" style="margin-top:10px"><button class="btn small quiet grow" id="apkc">Buscar</button>${newer ? `<button class="btn small grow" id="apki">Actualizar la app</button>` : ""}</div>
    <p class="tiny" id="apkmsg">${can ? "Se descarga sola y Android te pide confirmar la instalación con un toque. Tus datos no se pierden." : "Esta versión de la app aún no sabe actualizarse sola: se abrirá la descarga en el navegador. Instálala una vez y a partir de ahí será automático."}</p>`;
  el.querySelector("#apkc").onclick = (e) => { e.target.disabled = true; e.target.innerHTML = `<span class="spinner"></span>`; drawApk(true); };
  const bi = el.querySelector("#apki");
  bi && (bi.onclick = () => {
    if (!can) { Android.openExternal(a.url || a.page); return; }
    const r = Android.installUpdate(a.url);
    const msg = el.querySelector("#apkmsg");
    if (r === "permiso") { msg.innerHTML = "<b>Activa «Permitir de esta fuente» para OpoTest</b> en la pantalla que se ha abierto, vuelve y pulsa otra vez «Actualizar la app»."; return; }
    bi.disabled = true;
    const poll = () => {
      let st = {}; try { st = JSON.parse(Android.updateStatus()); } catch (e) { }
      if (st.state === "descargando") { bi.innerHTML = `<span class="spinner"></span> ${st.pct || 0}%`; setTimeout(poll, 700); }
      else if (st.state === "instalando") { bi.textContent = "Confirma en la ventana de Android"; setTimeout(() => { bi.disabled = false; bi.textContent = "Actualizar la app"; }, 8000); }
      else if (st.state === "error") { bi.disabled = false; bi.textContent = "Reintentar"; msg.innerHTML = `<span class="err">${esc(st.msg || "Falló la descarga")}</span>`; }
      else setTimeout(poll, 700);
    };
    poll();
  });
}
function waitRestart(msg) {
  $app.innerHTML = topbar("Un momento", {}) + `<main><div class="empty"><span class="spinner"></span><p>${esc(msg)}</p></div></main>`;
  const t0 = Date.now();
  const tick = async () => {
    await new Promise((r) => setTimeout(r, 3000));
    try { await api("/health", { timeout: 4000 }); toast("Listo"); location.replace(location.pathname + "?r=" + Date.now() + "#/ajustes"); }
    catch (e) { if (Date.now() - t0 < 180000) tick(); else $app.querySelector("main").innerHTML = `<div class="empty err">El servidor tarda en volver. Espera un poco y recarga la app.</div>`; }
  };
  tick();
}
