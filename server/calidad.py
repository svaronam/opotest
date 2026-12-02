"""Calidad de las preguntas.

- «Esta pregunta está mal»: la pregunta se retira al momento (disabled=3) y la IA la revisa en segundo plano. Puede
  concluir que estaba bien (vuelve, y te explica por qué), corregirla (vuelve arreglada) o descartarla.
- Limpieza de duplicados: preguntas de IA casi idénticas entre sí o a una del banco se retiran (disabled=4).
"""
import json
import re
import time
import traceback
import unicodedata

import db
import gemini

REPORTED, DUPLICATE = 3, 4

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS question_reports (
  id INTEGER PRIMARY KEY,
  question_id INTEGER,
  motivo TEXT,
  created_at TEXT DEFAULT (datetime('now','localtime')),
  status TEXT DEFAULT 'pendiente',          -- pendiente | bien | corregida | descartada | restaurada
  resultado TEXT,
  reviewed_at TEXT,
  tries INTEGER DEFAULT 0
);
"""

MOTIVOS = ["Ambigua", "Hay más de una correcta", "Ninguna es correcta", "La solución está mal", "Dato desactualizado",
           "Repetida", "Mal redactada"]

REVIEW_SCHEMA = {"type": "OBJECT", "properties": {
    "veredicto": {"type": "STRING", "enum": ["bien", "corregir", "descartar"]},
    "motivo": {"type": "STRING"},
    "enunciado": {"type": "STRING"}, "a": {"type": "STRING"}, "b": {"type": "STRING"},
    "c": {"type": "STRING"}, "d": {"type": "STRING"},
    "correcta": {"type": "STRING", "enum": ["a", "b", "c", "d"]},
    "explicacion": {"type": "STRING"}},
    "required": ["veredicto", "motivo", "correcta"]}


def init():
    c = db.conn()
    c.executescript(SCHEMA_SQL)
    c.commit()


# ------------------------------------------------------------------ reportar

def report(qid, motivo=""):
    q = db.q1("SELECT id, disabled FROM questions WHERE id=?", (qid,))
    if not q:
        raise KeyError("pregunta")
    motivo = (motivo or "").strip()[:500] or "Sin motivo"
    db.run("INSERT INTO question_reports(question_id, motivo) VALUES(?,?)", (qid, motivo))
    if q["disabled"] in (0, 2):
        db.run("UPDATE questions SET disabled=? WHERE id=?", (REPORTED, qid))
    return {"ok": True}


def undo(rid):
    r = db.q1("SELECT * FROM question_reports WHERE id=?", (rid,))
    if not r:
        raise KeyError("reporte")
    db.run("UPDATE questions SET disabled=0 WHERE id=? AND disabled=?", (r["question_id"], REPORTED))
    db.run("UPDATE question_reports SET status='restaurada', reviewed_at=datetime('now','localtime') WHERE id=?", (rid,))
    return {"ok": True}


def listing(limit=50):
    rows = db.q("""SELECT r.*, q.text, q.origin FROM question_reports r LEFT JOIN questions q ON q.id=r.question_id
                   ORDER BY r.id DESC LIMIT ?""", (limit,))
    return {"items": rows, "pending": db.scalar("SELECT COUNT(*) FROM question_reports WHERE status='pendiente'") or 0,
            "duplicates": db.scalar("SELECT COUNT(*) FROM questions WHERE disabled=?", (DUPLICATE,)) or 0,
            "motivos": MOTIVOS}


# ------------------------------------------------------------------ revisión por la IA

def _eff(q):
    return q.get("correct_override") or q["correct"]


def review_one():
    """Revisa la pregunta reportada más antigua. Devuelve True si revisó alguna."""
    r = db.q1("SELECT * FROM question_reports WHERE status='pendiente' AND tries<3 ORDER BY id LIMIT 1")
    if not r:
        return False
    q = db.q1("SELECT * FROM questions WHERE id=?", (r["question_id"],))
    if not q:
        db.run("UPDATE question_reports SET status='descartada', resultado='La pregunta ya no existe' WHERE id=?", (r["id"],))
        return True
    db.run("UPDATE question_reports SET tries=tries+1 WHERE id=?", (r["id"],))
    opts = "\n".join(f"{k}) {q[k]}" for k in "abcd" if q.get(k))
    editable = q["origin"] == "ia"
    prompt = f"""Eres miembro del tribunal de las oposiciones TIC de la AGE (A1/A2). Un opositor ha marcado esta pregunta
tipo test como errónea. Revísala con rigor según la normativa y la técnica vigentes en España.

Pregunta: {q['text']}
{opts}
Solución que da la app: {_eff(q)}
{('Explicación guardada: ' + (q.get('explanation') or '')[:600]) if q.get('explanation') else ''}
Motivo del opositor: {r['motivo']}

Responde con "veredicto":
- "bien": la pregunta y su solución son correctas; en "motivo" explica al opositor por qué (2-3 frases).
- "corregir": tiene arreglo. {'Devuelve la versión corregida completa (enunciado, a, b, c, d, correcta, explicacion).' if editable else 'Es una pregunta oficial: solo puedes cambiar "correcta" si la solución está mal; el texto no se toca.'}
- "descartar": no tiene arreglo razonable (ambigua sin remedio, desfasada, duplicada…).
En "correcta" pon siempre la letra correcta según tu revisión. Español con tildes."""
    try:
        res = gemini.generate(prompt, schema=REVIEW_SCHEMA, temperature=0, thinking="low", max_tokens=2500,
                              kind="revisión", background=True)
    except Exception as e:
        db.run("UPDATE question_reports SET resultado=? WHERE id=?", (f"No se pudo revisar todavía: {e}"[:300], r["id"]))
        return True
    v = res.get("veredicto")
    motivo = (res.get("motivo") or "").strip()
    letter = (res.get("correcta") or "").lower()
    if v == "bien":
        db.run("UPDATE questions SET disabled=0 WHERE id=? AND disabled=?", (q["id"], REPORTED))
        status = "bien"
    elif v == "corregir":
        if editable and all((res.get(k) or "").strip() for k in ("enunciado", "a", "b", "c", "d")) and letter in "abcd":
            db.run("""UPDATE questions SET text=?, a=?, b=?, c=?, d=?, correct=?, correct_override=NULL,
                      explanation=COALESCE(NULLIF(?,''), explanation), disabled=0 WHERE id=?""",
                   (res["enunciado"].strip(), res["a"].strip(), res["b"].strip(), res["c"].strip(), res["d"].strip(),
                    letter, (res.get("explicacion") or "").strip(), q["id"]))
            db.run("DELETE FROM sources_cache WHERE question_id=? AND source='ia'", (q["id"],))
            status = "corregida"
        elif letter in "abcd" and letter != _eff(q):
            import logic
            logic.set_correct(q["id"], letter)
            db.run("UPDATE questions SET disabled=0 WHERE id=?", (q["id"],))
            status = "corregida"
            motivo = (motivo + f" (solución cambiada a la {letter.upper()})").strip()
        else:
            db.run("UPDATE questions SET disabled=0 WHERE id=? AND disabled=?", (q["id"], REPORTED))
            status = "bien"
    else:
        status = "descartada"
    db.run("UPDATE question_reports SET status=?, resultado=?, reviewed_at=datetime('now','localtime') WHERE id=?",
           (status, motivo[:1000], r["id"]))
    try:
        import logic
        txt = {"bien": "La IA cree que estaba bien y la ha devuelto", "corregida": "Corregida y devuelta a tus tests",
               "descartada": "Descartada"}[status]
        logic.notify("calidad", "Pregunta revisada", f"{txt}: {q['text'][:80]}", "#/estado-ia")
    except Exception:
        pass
    return True


# ------------------------------------------------------------------ duplicados

_STOP = set("el la los las un una unos unas de del al a en y o que se por para con su sus es son lo le les como más "
            "cual cuál cuales cuáles qué este esta estos estas según".split())


def _norm(s):
    s = unicodedata.normalize("NFD", (s or "").lower())
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = re.sub(r"seg[uú]n (el|la|lo) (articulo|art\.?)\s*[\w.]+( (del?|de la) [\w /.-]+?,)?", " ", s)
    return [w for w in re.findall(r"[a-z0-9]+", s) if w not in _STOP]


def _sig(q):
    return set(_norm(q["text"])) | {"§" + w for k in "abcd" for w in _norm(q.get(k))}


def _jac(a, b):
    return len(a & b) / max(1, len(a | b))


def dedupe(threshold=0.86):
    """Retira preguntas de IA casi iguales a otra (del banco o de IA más antigua). Devuelve cuántas."""
    groups = {}
    for q in db.q("""SELECT id, text, a, b, c, d, origin, COALESCE(a2_doc, a1_doc, law_id, '') g FROM questions
                     WHERE disabled IN (0, 2) ORDER BY (origin='ia'), id"""):
        groups.setdefault(q["g"], []).append(q)
    removed = 0
    c = db.conn()
    for g, qs in groups.items():
        if not g or len(qs) < 2:
            continue
        kept = []
        for q in qs:
            s = _sig(q)
            if q["origin"] == "ia" and any(_jac(s, k) >= threshold for k in kept):
                answered = db.scalar("SELECT COUNT(*) FROM attempts WHERE question_id=?", (q["id"],))
                if not answered:                      # las que ya has respondido se quedan (tu historial)
                    c.execute("UPDATE questions SET disabled=? WHERE id=?", (DUPLICATE, q["id"]))
                    removed += 1
                    continue
            kept.append(s)
    c.commit()
    db.kv_set("dedupe_last", json.dumps({"at": time.strftime("%Y-%m-%d %H:%M"), "removed": removed}))
    return removed


_last = {"dedupe": 0.0, "review": 0.0}


def tick():
    now = time.time()
    if now - _last["dedupe"] > 12 * 3600:
        _last["dedupe"] = now
        try:
            n = dedupe()
            if n:
                print("duplicados retirados:", n, flush=True)
        except Exception:
            traceback.print_exc()
    if now - _last["review"] > 120:
        _last["review"] = now
        try:
            review_one()
        except Exception:
            traceback.print_exc()
