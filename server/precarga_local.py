"""Precarga continua en tu PC (Ollama por Tailscale) mientras esté encendido. Nunca gasta cuota de Gemini.

Va rotando entre los trabajos de los grupos que hayas marcado en Ajustes → IA local:
  explicaciones → explicación con esquema de cada pregunta del banco y esquemas que faltan
  glosario      → siglas repetidas del banco y términos con dudas de cada pregunta (subrayado rosa)
  fichas        → fichas de conceptos de tus falladas
Orden: tus falladas → tu escala → preguntas de examen → resto. Las escalas bloqueadas se saltan.
Se puede pausar y reanudar desde «Estado de la IA».
"""
import json
import threading
import time
import traceback

import db
import fichas
import glosario
import local_ai
import prefetch
import sources

_st = {"running": False, "job": "", "since": 0.0, "errors": 0, "last_error": "", "done": []}
_skip = {"ia": set(), "esquemas": set(), "terminos": set()}      # preguntas que fallan: no se reintentan en bucle


def _not_in(name, col):
    ids = list(_skip[name])[-500:]
    return (f" AND {col} NOT IN ({','.join(str(int(i)) for i in ids)})") if ids else ""
WINDOW = 1800           # ritmo medido en la última media hora


def paused():
    return db.kv_get("local_pausa", "0") == "1"


def set_paused(p):
    db.kv_set("local_pausa", "1" if p else "0")
    if p:
        _st["job"] = ""
        local_ai.unload()             # libera la gráfica y la memoria del portátil en el momento
    else:
        local_ai._state["checked"] = 0
    return status()


def _next_ia():
    ids = [i for i in prefetch._bank_order("ia", 1 + len(_skip["ia"])) if i not in _skip["ia"]]
    return ids[0] if ids else None


def _next_esquema():
    r = db.q1("""SELECT s.question_id FROM sources_cache s JOIN questions q ON q.id=s.question_id
                 WHERE s.source='ia' AND q.disabled=0 AND s.content NOT LIKE '%"esquema"%'""" + _not_in("esquemas", "s.question_id") + " LIMIT 1")
    return r["question_id"] if r else None


def _next_scan():
    cfg = db.load_config()
    esc = cfg.get("default_escala", "A2")
    r = db.q1("""SELECT q.id FROM questions q LEFT JOIN review r ON r.question_id=q.id AND r.mastered=0
                 WHERE q.disabled=0 AND NOT EXISTS (SELECT 1 FROM gloss_scan g WHERE g.question_id=q.id)""" + _not_in("terminos", "q.id") + """
                 ORDER BY (r.question_id IS NOT NULL) DESC, (q.escala=?) DESC, q.is_exam DESC, q.id LIMIT 1""", (esc,))
    return r["id"] if r else None


def _jobs(uses):
    """Lista de (nombre, función) con trabajo pendiente, en el orden de la rotación."""
    out = []
    if "glosario" in uses:
        s = glosario.next_sigla()
        if s:
            f = lambda s=s: glosario.define_sigla(s, local_only=True)
            f.term = s["term"]
            out.append(("siglas", f, f"definiendo «{s['term']}»"))
    if "explicaciones" in uses:
        q = _next_ia()
        if q:
            def ia(q=q):
                qrow = db.q1("SELECT * FROM questions WHERE id=?", (q,))
                out_ = sources.ia_for_question(qrow, background=True, local_only=True)
                db.run("INSERT OR REPLACE INTO sources_cache(question_id,source,content) VALUES(?,?,?)",
                       (q, "ia", json.dumps(out_, ensure_ascii=False)))
            ia.qid = q
            _skip.setdefault("explicaciones", _skip["ia"])
            out.append(("explicaciones", ia, f"explicando la pregunta {q}"))
        e = _next_esquema()
        if e:
            def esq(e=e):
                qrow = db.q1("SELECT * FROM questions WHERE id=?", (e,))
                c = json.loads(db.scalar("SELECT content FROM sources_cache WHERE question_id=? AND source='ia'", (e,)))
                c["esquema"] = sources.esquema_for_question(qrow, background=True, local_only=True)
                db.run("INSERT OR REPLACE INTO sources_cache(question_id,source,content) VALUES(?,?,?)",
                       (e, "ia", json.dumps(c, ensure_ascii=False)))
            esq.qid = e
            out.append(("esquemas", esq, f"dibujando el esquema de la pregunta {e}"))
    if "glosario" in uses:
        q = _next_scan()
        if q:
            f = lambda q=q: glosario.scan_question(db.q1("SELECT * FROM questions WHERE id=?", (q,)), local_only=True)
            f.qid = q
            out.append(("terminos", f, f"buscando términos en la pregunta {q}"))
    if "fichas" in uses and fichas.pending(1):
        out.append(("fichas", lambda: fichas.generate_batch(background=True, local_only=True), "creando fichas"))
    return out


def _loop():
    turn = 0
    while True:
        try:
            cfg = db.load_config()
            uses = cfg.get("local_llm_uses") or []
            if not cfg.get("local_precarga", True) or paused() or not uses or not local_ai.available(cfg):
                _st["job"] = ""
                _st.pop("active_since", None)
                _st["done"] = []
                time.sleep(30)
                continue
            _st.setdefault("active_since", time.time())
            jobs = _jobs(uses)
            if not jobs:
                _st["job"] = "todo precargado"
                time.sleep(300)
                continue
            name, fn, desc = jobs[turn % len(jobs)]
            turn += 1
            _st.update(job=desc, since=time.time())
            try:
                fn()
            except Exception:
                if not local_ai.available(db.load_config(), force=True):
                    raise                                   # el PC se ha ido: no es culpa de la pregunta
                qid = getattr(fn, "qid", None)
                if name == "siglas":
                    glosario.mark_bad(getattr(fn, "term", ""))
                elif qid is not None and name in _skip:
                    _skip[name].add(qid)
                raise
            _st["done"].append((time.time(), name))
            _st["done"] = [d for d in _st["done"] if time.time() - d[0] < WINDOW]
            _st["errors"] = 0
            time.sleep(0.5)
        except Exception as e:
            _st["errors"] += 1
            _st["last_error"] = str(e)[:200]
            traceback.print_exc()
            time.sleep(min(300, 15 * _st["errors"]))


def start():
    if _st["running"]:
        return
    _st["running"] = True
    _st["started"] = time.time()
    threading.Thread(target=_loop, daemon=True, name="precarga-local").start()


# ------------------------------------------------------------------ «Estado de la IA»

def _rate(name):
    """Por hora, medido sobre el tiempo que de verdad lleva trabajando (máx. la última media hora)."""
    now = time.time()
    ev = [t for t, k in _st["done"] if now - t < WINDOW]
    n = sum(1 for t, k in _st["done"] if k == name and now - t < WINDOW)
    if not ev or n == 0:
        return 0
    span = max(120, min(WINDOW, now - max(_st.get("active_since", now), now - WINDOW)))
    return n * 3600 / span


def status():
    cfg = db.load_config()
    loc = local_ai.status()
    total_q = db.scalar("SELECT COUNT(*) FROM questions WHERE disabled=0") or 0
    bank_q = db.scalar("SELECT COUNT(*) FROM questions WHERE disabled=0 AND origin<>'ia'") or 0
    ia_ready = db.scalar("""SELECT COUNT(*) FROM sources_cache s JOIN questions q ON q.id=s.question_id
                            WHERE s.source='ia' AND q.disabled=0 AND q.origin<>'ia'""") or 0
    ia_all = db.scalar("""SELECT COUNT(*) FROM sources_cache s JOIN questions q ON q.id=s.question_id
                          WHERE s.source='ia' AND q.disabled=0""") or 0
    esq = db.scalar("""SELECT COUNT(*) FROM sources_cache s JOIN questions q ON q.id=s.question_id
                       WHERE s.source='ia' AND q.disabled=0 AND s.content LIKE '%"esquema"%'""") or 0
    net = db.scalar("""SELECT COUNT(*) FROM sources_cache s JOIN questions q ON q.id=s.question_id
                       WHERE s.source='internet' AND q.disabled=0""") or 0
    scanned = db.scalar("SELECT COUNT(*) FROM gloss_scan g JOIN questions q ON q.id=g.question_id WHERE q.disabled=0") or 0
    terms = db.scalar("SELECT COUNT(*) FROM glossary") or 0
    sig = glosario.sigla_candidates()
    have = {r["term_key"] for r in db.q("SELECT term_key FROM glossary")}
    bad = set(json.loads(db.kv_get("gloss_bad", "[]") or "[]"))
    sig_done = sum(1 for s in sig if glosario.key(s["term"]) in have or glosario.key(s["term"]) in bad)
    import logic
    today = logic.today()
    gen_today = db.scalar("SELECT COUNT(*) FROM questions WHERE origin='ia' AND date(created_at)=?", (today,)) if _has_created() else None
    ia_q = db.scalar("SELECT COUNT(*) FROM questions WHERE origin='ia' AND disabled=0") or 0
    fp = len(fichas.pending(10000)) if hasattr(fichas, "pending") else 0
    fichas_n = db.scalar("SELECT COUNT(*) FROM fichas") or 0

    def bar(key, label, done, total, rate_keys=(), unit="preguntas"):
        left = max(0, total - done)
        r = sum(_rate(k) for k in rate_keys)
        return {"key": key, "label": label, "done": done, "total": total, "pct": round(100 * done / total, 1) if total else 100,
                "left": left, "per_hour": round(r), "eta_h": round(left / r, 1) if r else None, "unit": unit}

    bars = [
        bar("explicaciones", "Explicaciones de la IA precargadas", ia_ready, bank_q, ("explicaciones",)),
        bar("esquemas", "Explicaciones con esquema", esq, ia_all, ("esquemas", "explicaciones")),
        bar("siglas", "Siglas del banco definidas", sig_done, len(sig), ("siglas",), "siglas"),
        bar("terminos", "Preguntas revisadas buscando términos", scanned, total_q, ("terminos",)),
        bar("internet", "Búsquedas de Internet precargadas", net, bank_q, (), "preguntas"),
    ]
    goal = int(cfg.get("daily_new_questions", 20))
    return {
        "active": active(),
        "pc": loc, "paused": paused(), "enabled": bool(cfg.get("local_precarga", True)),
        "uses": cfg.get("local_llm_uses") or [], "job": _st["job"], "job_secs": round(time.time() - _st["since"]) if _st["job"] else 0,
        "errors": _st["errors"], "last_error": _st["last_error"],
        "bars": bars,
        "glossary_terms": terms,
        "new_questions": {"today": gen_today, "goal": goal, "total_ia": ia_q,
                          "pending": int(db.kv_get("gen_pending", 0) or 0)},
        "fichas": {"total": fichas_n, "pending": fp},
        "blocked": cfg.get("blocked_escalas") or [],
    }


_HAS = {}


def _has_created():
    if "c" not in _HAS:
        _HAS["c"] = "created_at" in {r[1] for r in db.conn().execute("PRAGMA table_info(questions)")}
    return _HAS["c"]


def active():
    """Qué IA se usa ahora para las explicaciones (lo que se ve en pequeño en los tests)."""
    import gemini
    cfg = db.load_config()
    loc_conf = bool(local_ai._url(cfg))
    loc_on = loc_conf and not paused()
    loc_ok = loc_on and local_ai.available(cfg)
    gem_key = bool(cfg.get("gemini_api_key"))
    gem_on = gem_key and not gemini.gemini_off()
    gem_ok = not gemini.unavailable(cfg)
    uses = cfg.get("local_llm_uses") or []
    if loc_ok and ("explicaciones" in uses or not gem_ok):
        engine = "local"
    elif gem_on:
        engine = "gemini"
    elif loc_ok:
        engine = "local-parcial"
    else:
        engine = "none"
    return {"engine": engine, "model": cfg.get("local_llm_model"),
            "local": {"configured": loc_conf, "on": loc_on, "ok": loc_ok, "why": local_ai._state.get("why", "")},
            "covering": bool(loc_ok and gem_on and not gem_ok),
            "gemini": {"key": gem_key, "on": gem_on, "ok": gem_ok, "today": sum(v for k, v in gemini.usage_today().items() if not k.startswith("_")),
                       "blocked": list(gemini.blocked_models().keys())}}
