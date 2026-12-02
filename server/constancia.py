"""Calendario de constancia (estilo GitHub) y modo «cara o cruz» (verdadero o falso).

- heatmap(): preguntas respondidas por día (tests + verdadero/falso) de las últimas semanas y la racha de días
  seguidos estudiando.
- Verdadero o falso: se toma una pregunta del banco que se pueda leer como afirmación («enunciado → opción») y se
  enseña con su opción correcta o con un distractor, mitad y mitad. Si fallas, la pregunta entra en tu repaso.
"""
import datetime as dt
import random
import re

import db
import logic
import srs

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS vf_answers (
  id INTEGER PRIMARY KEY, question_id INTEGER, shown TEXT, truth INTEGER, ok INTEGER,
  answered_at TEXT DEFAULT (datetime('now','localtime')), day TEXT DEFAULT (date('now','localtime'))
);
CREATE INDEX IF NOT EXISTS vf_day ON vf_answers(day);
"""


def init():
    c = db.conn()
    c.executescript(SCHEMA_SQL)
    c.commit()


# ------------------------------------------------------------------ calendario

def _per_day(since):
    days = {}
    for r in db.q("SELECT day, COUNT(*) n, SUM(is_correct=1) ok FROM attempts WHERE day>=? GROUP BY day", (since,)):
        days[r["day"]] = {"n": r["n"], "ok": r["ok"] or 0, "vf": 0}
    for r in db.q("SELECT day, COUNT(*) n, SUM(ok) ok FROM vf_answers WHERE day>=? GROUP BY day", (since,)):
        d = days.setdefault(r["day"], {"n": 0, "ok": 0, "vf": 0})
        d["vf"] = r["n"]
        d["vf_ok"] = r["ok"] or 0
    return days


def heatmap(weeks=26):
    today = dt.date.today()
    start = today - dt.timedelta(days=today.weekday() + 7 * (weeks - 1))      # lunes de hace N semanas
    days = _per_day(start.isoformat())
    out = []
    d = start
    while d <= today:
        x = days.get(d.isoformat(), {})
        out.append({"day": d.isoformat(), "n": x.get("n", 0), "ok": x.get("ok", 0), "vf": x.get("vf", 0),
                    "vf_ok": x.get("vf_ok", 0)})
        d += dt.timedelta(days=1)
    # racha: días seguidos con algo hecho (si hoy aún no has empezado, cuenta hasta ayer)
    allx = _per_day((today - dt.timedelta(days=3650)).isoformat())
    act = {k for k, v in allx.items() if v["n"] + v["vf"] > 0}
    s, d = 0, today
    if d.isoformat() not in act:
        d -= dt.timedelta(days=1)
    while d.isoformat() in act:
        s += 1
        d -= dt.timedelta(days=1)
    best, cur, prev = 0, 0, None
    for k in sorted(act):
        kd = dt.date.fromisoformat(k)
        cur = cur + 1 if prev and (kd - prev).days == 1 else 1
        best = max(best, cur)
        prev = kd
    goal = int(db.load_config().get("daily_goal", 50))
    return {"days": out, "streak": s, "best": best, "goal": goal, "active_days": len(act)}


# ------------------------------------------------------------------ verdadero o falso

NEG = re.compile(r"\b(no|incorrect[ao]s?|fals[ao]s?|excepto|salvo|ningun[ao]|err[oó]ne[ao]s?|nunca)\b", re.I)
BAD_OPT = re.compile(r"(anteriores|todas las|ninguna de|son correctas|son ciertas|ambas|a y b|b y c|a y c)", re.I)


def _usable(q):
    t = (q["text"] or "").strip()
    if len(t) > 260 or NEG.search(t):
        return False
    opts = [q.get(k) for k in "abcd" if q.get(k)]
    if len(opts) < 3 or any(BAD_OPT.search(o or "") for o in opts):
        return False
    return all(len(o) < 220 for o in opts)


def batch(n=20):
    cands = db.q("""SELECT * FROM questions WHERE disabled=0 AND length(text) < 260
                    ORDER BY random() LIMIT ?""", (n * 6,))
    out = []
    for q in cands:
        if not _usable(q):
            continue
        right = logic.eff(q)
        truth = random.random() < 0.5
        letter = right if truth else random.choice([k for k in "abcd" if q.get(k) and k != right])
        out.append({"id": q["id"], "text": q["text"].strip(), "shown": letter, "option": q[letter].strip(),
                    "escala": q.get("escala"), "tema": q.get("a2_doc") or q.get("a1_doc")})
        if len(out) >= n:
            break
    return {"items": out}


def answer(qid, shown, said_true):
    q = db.q1("SELECT * FROM questions WHERE id=?", (qid,))
    if not q or shown not in "abcd":
        raise KeyError("pregunta")
    right = logic.eff(q)
    truth = shown == right
    ok = int(bool(said_true) == truth)
    db.run("INSERT INTO vf_answers(question_id, shown, truth, ok) VALUES(?,?,?,?)", (qid, shown, int(truth), ok))
    if not ok:
        srs.review_update(qid, False)          # lo que fallas aquí también vuelve en el repaso
    return {"ok": bool(ok), "truth": truth, "correct": right, "correct_text": q[right],
            "explanation": q.get("explanation"), "today": db.scalar("SELECT COUNT(*) FROM vf_answers WHERE day=date('now','localtime')")}
