"""Sesión del día y modo infinito.

Sesión del día: un único botón que encadena falladas pendientes → fichas → preguntas nuevas de los temas flojos,
con un tamaño calculado para durar los minutos configurados (sesion_minutos, 25 por defecto). El estado se guarda
en kv («sesion») para poder salir y seguir donde se quedó.

Modo infinito: un test que nunca se acaba. Empieza con 10 preguntas y, al acercarse al final, se le añaden 10 más
elegidas igual que en la sesión (falladas que tocan, temas flojos, nuevas y alguna de leyes).
"""
import json
import random

import db
import extras
import logic

SEG_PREGUNTA, SEG_FICHA, SEG_NUEVA = 40, 15, 45
MAX_FICHAS = 12


def _minutes():
    try:
        return max(5, min(120, int(db.load_config().get("sesion_minutos", 25))))
    except (TypeError, ValueError):
        return 25


# ------------------------------------------------------------------ selección adaptativa

def _due_review(exclude, k):
    if k <= 0:
        return []
    ex = ",".join("?" * len(exclude)) or "0"
    return [r["question_id"] for r in db.q(
        f"""SELECT question_id FROM review WHERE mastered=0 AND due<=? AND question_id NOT IN ({ex})
            AND question_id IN (SELECT id FROM questions WHERE disabled=0) ORDER BY due, stability LIMIT ?""",
        (logic.today(), *exclude, k))]


def _weak(exclude, k, prefer_new=True):
    """Preguntas de los temas más flojos u olvidados; primero las nuevas de IA y las menos vistas."""
    out = []
    if k <= 0:
        return out
    temario = extras._temario_for()
    topics = extras.weak_topics(8, temario)
    order = "q.is_new DESC, " if prefer_new else ""
    i = 0
    while len(out) < k and topics and i < k * 3:
        t = topics[i % len(topics)]
        cond = "q.a1_doc=?" if temario == "A1" else "(q.a2_doc=? OR q.a2_doc2=?)"
        args = (t["id"],) if temario == "A1" else (t["id"], t["id"])
        skip = list(exclude) + out
        r = db.q1(f"""SELECT q.id FROM questions q WHERE {cond} AND q.disabled=0 AND q.id NOT IN ({",".join("?" * len(skip)) or "0"})
                      ORDER BY {order}(SELECT COUNT(*) FROM attempts a WHERE a.question_id=q.id), random() LIMIT 1""",
                  args + tuple(skip))
        if r:
            out.append(r["id"])
        i += 1
    if len(out) < k:
        skip = list(exclude) + out
        out += [r["id"] for r in db.q(
            f"""SELECT id FROM questions WHERE disabled=0 AND id NOT IN ({",".join("?" * len(skip)) or "0"})
                ORDER BY is_new DESC, random() LIMIT ?""", tuple(skip) + (k - len(out),))]
    return out


def _law(exclude, k):
    if k <= 0:
        return []
    ex = ",".join("?" * len(exclude)) or "0"
    return [r["id"] for r in db.q(
        f"""SELECT q.id FROM questions q WHERE q.law_id IS NOT NULL AND q.disabled=0 AND q.id NOT IN ({ex})
            ORDER BY (SELECT COUNT(*) FROM attempts a WHERE a.question_id=q.id), random() LIMIT ?""", (*exclude, k))]


def batch(exclude, k=10):
    """Lote variado para el modo infinito: ~30 % falladas que tocan, 1 de leyes, el resto de temas flojos."""
    exclude = list(exclude)
    ids = _due_review(exclude, max(1, k * 3 // 10))
    try:
        ids += _law(exclude + ids, 1)
    except Exception:
        pass
    ids += _weak(exclude + ids, k - len(ids))
    random.shuffle(ids)
    return ids[:k]


# ------------------------------------------------------------------ modo infinito

def infinito():
    ids = batch([], 10)
    if not ids:
        raise ValueError("No hay preguntas disponibles")
    return logic.create_test("infinito", len(ids), "practica", {}, "Modo infinito", ids)


def more(tid, k=10):
    t = db.q1("SELECT * FROM tests WHERE id=?", (tid,))
    if not t or t["kind"] != "infinito" or t["finished_at"]:
        raise ValueError("Este test no es infinito")
    have = [r["question_id"] for r in db.q("SELECT question_id FROM test_items WHERE test_id=?", (tid,))]
    ids = batch(have, k)
    start = db.scalar("SELECT COALESCE(MAX(pos),-1)+1 FROM test_items WHERE test_id=?", (tid,))
    c = db.conn()
    c.executemany("INSERT INTO test_items(test_id,pos,question_id) VALUES(?,?,?)",
                  [(tid, start + i, q) for i, q in enumerate(ids)])
    c.commit()
    db.run("UPDATE tests SET n=? WHERE id=?", (start + len(ids), tid))
    return logic.get_test(tid)


def finish_infinito(tid):
    """Al terminar, las que no llegaste a ver no cuentan como en blanco."""
    t = db.q1("SELECT * FROM tests WHERE id=?", (tid,))
    if t and t["kind"] == "infinito" and not t["finished_at"]:
        db.run("DELETE FROM test_items WHERE test_id=? AND chosen IS NULL", (tid,))
        rows = db.q("SELECT pos FROM test_items WHERE test_id=? ORDER BY pos", (tid,))
        for i, r in enumerate(rows):
            if r["pos"] != i:
                db.run("UPDATE test_items SET pos=? WHERE test_id=? AND pos=?", (i, tid, r["pos"]))
        db.run("UPDATE tests SET n=? WHERE id=?", (len(rows), tid))
        if not rows:
            db.run("DELETE FROM tests WHERE id=?", (tid,))
            return None
    return logic.finish(tid)


# ------------------------------------------------------------------ sesión del día

def _load():
    try:
        s = json.loads(db.kv_get("sesion", "{}") or "{}")
    except Exception:
        s = {}
    return s if s.get("date") == logic.today() else None


def _save(s):
    db.kv_set("sesion", json.dumps(s, ensure_ascii=False))


def _plan():
    mins = _minutes()
    rep = db.scalar("""SELECT COUNT(*) FROM review WHERE mastered=0 AND due<=?
                       AND question_id IN (SELECT id FROM questions WHERE disabled=0)""", (logic.today(),)) or 0
    rep = min(rep, 40)
    fich_ids = [f["id"] for f in db.q("SELECT id FROM fichas WHERE due<=? ORDER BY due, stability LIMIT ?",
                                      (logic.today(), MAX_FICHAS))]
    left = mins * 60 - rep * SEG_PREGUNTA - len(fich_ids) * SEG_FICHA
    nuevas = max(5, min(30, left // SEG_NUEVA))
    return {"minutes": mins, "repaso": rep, "fichas": len(fich_ids), "fichas_ids": fich_ids, "nuevas": int(nuevas)}


def _steps(p):
    return [{"k": "repaso", "n": p["repaso"]}, {"k": "fichas", "n": p["fichas"], "ids": p["fichas_ids"]},
            {"k": "nuevas", "n": p["nuevas"]}]


def _test_progress(tid):
    if not tid:
        return 0, None
    r = db.q1("SELECT COUNT(chosen) a, (SELECT finished_at FROM tests WHERE id=?) f FROM test_items WHERE test_id=?", (tid, tid))
    return (r["a"] or 0), r["f"]


def _fichas_done(ids):
    if not ids:
        return 0
    return db.scalar(f"SELECT COUNT(*) FROM fichas WHERE id IN ({','.join('?' * len(ids))}) AND (due>? OR last_review LIKE ?)",
                     (*ids, logic.today(), logic.today() + "%")) or 0


def _refresh(s):
    """Recalcula cuánto llevas y qué pasos están terminados."""
    done_total = total = 0
    for st in s["steps"]:
        if st["k"] == "fichas":
            st["done_n"] = _fichas_done(st.get("ids") or [])
            st["done"] = st["done_n"] >= len(st.get("ids") or [])
        else:
            a, fin = _test_progress(st.get("test_id"))
            st["done_n"] = a
            if st.get("test_id"):
                n = db.scalar("SELECT n FROM tests WHERE id=?", (st["test_id"],)) or st["n"]
                st["n"] = n
            st["done"] = bool(fin) or (st["n"] == 0)
        if st["n"]:
            total += st["n"]
            done_total += min(st["done_n"], st["n"])
    s["total"], s["done_total"] = total, done_total
    s["finished"] = all(st["done"] or not st["n"] for st in s["steps"])
    return s


def get():
    s = _load()
    if not s or not s.get("started"):
        p = _plan()
        s = {"date": logic.today(), "started": False, "minutes": p["minutes"], "steps": _steps(p)}
        _save(s)
    s = _refresh(s)
    cur = next((st for st in s["steps"] if st["n"] and not st["done"]), None)
    s["current"] = cur["k"] if cur else None
    return s


def next_step():
    """Devuelve a dónde ir ahora: un test, las fichas de la sesión o el final."""
    s = get()
    s["started"] = True
    for st in s["steps"]:
        if not st["n"] or st["done"]:
            continue
        if st["k"] == "fichas":
            _save(s)
            return {"go": "fichas", "session": _refresh(s)}
        if not st.get("test_id"):
            if st["k"] == "repaso":
                t = logic.create_test("repaso", st["n"], "practica", {}, "Sesión · falladas")
            else:
                ids = _weak([], st["n"], prefer_new=True)
                t = logic.create_test("sesion", len(ids), "practica", {}, "Sesión · nuevas", ids) if ids else None
            if not t:
                st["n"] = 0
                continue
            st["test_id"] = t["id"]
            st["n"] = t["n"]
        _save(s)
        return {"go": "test", "test_id": st["test_id"], "session": _refresh(s)}
    s["finished"] = True
    _save(s)
    return {"go": "fin", "session": _refresh(s)}


def fichas_items():
    s = _load() or get()
    st = next((x for x in s["steps"] if x["k"] == "fichas"), None)
    ids = (st or {}).get("ids") or []
    if not ids:
        return []
    rows = db.q(f"""SELECT f.*, d.title doc_title FROM fichas f LEFT JOIN docs d ON d.id=f.doc_id
                    WHERE f.id IN ({','.join('?' * len(ids))}) AND f.due<=? AND (f.last_review IS NULL OR f.last_review NOT LIKE ?)
                    ORDER BY f.due, f.stability""", (*ids, logic.today(), logic.today() + "%"))
    return rows


def session_for_test(tid):
    s = _load()
    if not s:
        return None
    if any(st.get("test_id") == tid for st in s["steps"]):
        return _refresh(s)
    return None


def summary():
    s = _load()
    if not s:
        return None
    tids = [st["test_id"] for st in s["steps"] if st.get("test_id")]
    ok = ko = 0
    for tid in tids:
        r = db.q1("SELECT SUM(is_correct=1) ok, SUM(is_correct=0) ko FROM test_items WHERE test_id=?", (tid,))
        ok += r["ok"] or 0
        ko += r["ko"] or 0
    return {"ok": ok, "ko": ko}
