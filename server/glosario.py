"""«¿Qué es esto?»: explicación corta de un término que subrayas en una pregunta.
Cada término se guarda la primera vez, así que repetirlo no gasta cuota. Usa el modelo «lite»."""
import json
import re
import time
import unicodedata

import db
import gemini

SCHEMA_SQL = """CREATE TABLE IF NOT EXISTS glossary (
  term_key TEXT PRIMARY KEY, term TEXT, definicion TEXT, ejemplo TEXT, siglas TEXT,
  created_at TEXT DEFAULT (datetime('now','localtime')), hits INTEGER DEFAULT 0)"""

SCHEMA = {"type": "OBJECT", "properties": {
    "siglas": {"type": "STRING"}, "definicion": {"type": "STRING"}, "ejemplo": {"type": "STRING"}},
    "required": ["definicion"]}


# respuestas inútiles de la IA (sobre todo del modelo local): no se guardan
BAD_DEF = re.compile(r"no se (proporciona|define|especifica|menciona|indica|da|ofrece|encuentra)|el texto no|en el texto no|"
                     r"no (hay|tengo) (suficiente )?(información|contexto)|sin (más )?contexto|no es posible (definir|determinar)", re.I)


def bad_def(d):
    d = (d or "").strip()
    return len(d) < 12 or bool(BAD_DEF.search(d))


KNOW = """Define el término con tu propio conocimiento como experto (Métrica v3, ENS, ITIL, ISO, normativa española y
europea, redes, bases de datos, desarrollo, gestión de proyectos…). La frase solo sirve para saber en qué sentido se usa:
NUNCA digas que el texto no lo define ni que falta contexto."""


def init():
    c = db.conn()
    c.execute(SCHEMA_SQL)
    c.execute("CREATE TABLE IF NOT EXISTS gloss_scan (question_id INTEGER PRIMARY KEY, n INTEGER, at TEXT DEFAULT (datetime('now','localtime')))")
    cols = {r[1] for r in c.execute("PRAGMA table_info(glossary)")}
    if "source" not in cols:
        c.execute("ALTER TABLE glossary ADD COLUMN source TEXT DEFAULT 'manual'")
    c.commit()
    # limpia definiciones vacías de contenido que se guardaron antes del filtro
    bad = [r[0] for r in c.execute("SELECT term_key, definicion FROM glossary") if bad_def(r[1])]
    if bad:
        c.executemany("DELETE FROM glossary WHERE term_key=?", [(k,) for k in bad])
        c.commit()


def key(term):
    t = unicodedata.normalize("NFD", term.lower())
    t = "".join(ch for ch in t if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9ñ/@.+#-]+", " ", t).strip()


def explain(term, context="", local_only=False):
    term = re.sub(r"\s+", " ", (term or "")).strip(" .,;:¿?¡!()«»\"'")[:80]
    if len(term) < 2:
        raise ValueError("Selecciona una palabra o expresión")
    k = key(term)
    row = db.q1("SELECT * FROM glossary WHERE term_key=?", (k,))
    if row:
        db.run("UPDATE glossary SET hits=hits+1 WHERE term_key=?", (k,))
        return {**row, "cached": True}
    prompt = f"""Eres preparador de oposiciones TIC de la Administración española (A1/A2). Explica el término «{term}»
a un opositor, en el sentido en que se usa en esta frase (solo como contexto):
«{(context or '')[:500]}»

{KNOW}

- "siglas": si es una sigla, su desarrollo (y el original en inglés si procede); si no, vacío.
- "definicion": 1-3 frases claras y exactas, sin rodeos.
- "ejemplo": un ejemplo o dato concreto que ayude a recordarlo (una frase), o vacío.
No digas cuál es la respuesta correcta de ninguna pregunta. Español con tildes."""
    cfg = db.load_config()
    lite = [m for m in gemini._all_models(cfg) if "lite" in m]
    models = lite + [m for m in gemini._all_models(cfg) if m not in lite]
    res = gemini.generate(prompt, schema=SCHEMA, temperature=0.2, thinking="minimal", max_tokens=900,
                          budget=40, call_timeout=25, kind="glosario", models=models,
                          local_only=local_only)
    if bad_def(res.get("definicion")) and not local_only and not gemini.unavailable() and not gemini.gemini_off():
        # el portátil a veces se escaquea: segundo intento con Gemini
        try:
            res = gemini.generate(prompt, schema=SCHEMA, temperature=0.2, thinking="minimal", max_tokens=900,
                                  budget=40, call_timeout=25, kind="glosario", models=models, no_local=True)
        except Exception:
            pass
    if bad_def(res.get("definicion")):
        raise ValueError("La IA no ha sabido definirlo. Prueba a seleccionar una expresión más concreta.")
    out = {"term_key": k, "term": term, "definicion": (res.get("definicion") or "").strip(),
           "ejemplo": (res.get("ejemplo") or "").strip(), "siglas": (res.get("siglas") or "").strip()}
    if out["definicion"]:
        db.run("INSERT OR REPLACE INTO glossary(term_key,term,definicion,ejemplo,siglas) VALUES(?,?,?,?,?)",
               (k, term, out["definicion"], out["ejemplo"], out["siglas"]))
    return {**out, "cached": False}


def get(k):
    row = db.q1("SELECT * FROM glossary WHERE term_key=?", (k,))
    if not row:
        raise KeyError("término")
    db.run("UPDATE glossary SET hits=hits+1 WHERE term_key=?", (k,))
    return {**row, "cached": True}


# ------------------------------------------------------------------ términos para precargar

COMMON = set("""PC CPU RAM ROM USB TV UE CE AGE AAPP BOE DNI IVA SA SL OK EEUU EE UU NO SI II III IV VI VII VIII IX XI XII
XIII XIV XV XVI XX XXI A1 A2 C1 C2 TB GB MB KB HTML WWW IP TCP Y O DE LA EL EN LOS LAS UN UNA AL DEL
INCORRECTA INCORRECTAS CORRECTA CORRECTAS FALSA FALSAS VERDADERA VERDADERAS NINGUNA NINGUNO TODAS TODOS EXCEPTO SALVO
NUNCA SIEMPRE SOLO NO SÍ NOT AND OR ES SON LO QUE CUAL CUÁL MAYOR MENOR""".split())
SIGLA = re.compile(r"(?<![\w@])([A-ZÁÉÍÓÚÑ][A-Za-z0-9ÁÉÍÓÚÑ@./+&-]*[A-Z0-9ÁÉÍÓÚÑ]|[A-Z]{2,})(?![\w@])")


def sigla_candidates(limit=8000):
    """Siglas y nombres técnicos en mayúsculas que se repiten en el banco (más frecuentes primero)."""
    cached = db.kv_get("gloss_siglas", "")
    if cached:
        try:
            d = json.loads(cached)
            if d.get("day") == time.strftime("%Y-%m-%d"):
                return d["items"]
        except Exception:
            pass
    freq, sample = {}, {}
    for r in db.q("SELECT id, text, a, b, c, d FROM questions WHERE disabled=0"):
        seen = set()
        for f in ("text", "a", "b", "c", "d"):
            for m in SIGLA.finditer(r[f] or ""):
                t = m.group(1).strip(".-/")
                if len(t) < 2 or len(t) > 14 or t.upper() in COMMON or t.isdigit():
                    continue
                if sum(ch.isupper() for ch in t) < 2:       # al menos dos mayúsculas: IVR, IPv6, ITIL, SOAP…
                    continue
                k = key(t)
                if k in seen:
                    continue
                seen.add(k)
                freq[k] = freq.get(k, 0) + 1
                sample.setdefault(k, (t, r["id"]))
    items = [{"term": sample[k][0], "qid": sample[k][1], "n": n} for k, n in sorted(freq.items(), key=lambda x: -x[1]) if n >= 2][:limit]
    db.kv_set("gloss_siglas", json.dumps({"day": time.strftime("%Y-%m-%d"), "items": items}, ensure_ascii=False))
    return items


def next_sigla():
    have = {r["term_key"] for r in db.q("SELECT term_key FROM glossary")}
    bad = set(json.loads(db.kv_get("gloss_bad", "[]") or "[]"))
    for it in sigla_candidates():
        k = key(it["term"])
        if k not in have and k not in bad:
            return it
    return None


def mark_bad(term):
    bad = json.loads(db.kv_get("gloss_bad", "[]") or "[]")
    bad.append(key(term))
    db.kv_set("gloss_bad", json.dumps(bad[-5000:]))


def define_sigla(it, local_only=True):
    q = db.q1("SELECT text, a, b, c, d FROM questions WHERE id=?", (it["qid"],)) or {}
    ctx = " ".join(q.get(f) or "" for f in ("text", "a", "b", "c", "d"))
    try:
        out = explain(it["term"], ctx, local_only=local_only)
    except Exception:
        raise
    if out.get("definicion"):
        db.run("UPDATE glossary SET source='siglas' WHERE term_key=? AND source='manual'", (out["term_key"],))
    else:
        mark_bad(it["term"])
    _index["n"] = -1
    return out


SCAN_SCHEMA = {"type": "OBJECT", "properties": {"terminos": {"type": "ARRAY", "items": {"type": "OBJECT", "properties": {
    "termino": {"type": "STRING"}, "siglas": {"type": "STRING"}, "definicion": {"type": "STRING"}, "ejemplo": {"type": "STRING"}},
    "required": ["termino", "definicion"]}}}, "required": ["terminos"]}


def scan_question(qrow, local_only=True):
    """La IA elige los términos de la pregunta que pueden dar dudas y los define."""
    full = " ".join(qrow.get(f) or "" for f in ("text", "a", "b", "c", "d"))
    have = [r["term"] for r in db.q("SELECT term FROM glossary") if re.search(r"(?<!\w)" + re.escape(r["term"]) + r"(?!\w)", full, re.I)]
    opts = "\n".join(f"{k}) {qrow.get(k)}" for k in "abcd" if qrow.get(k))
    prompt = f"""Eres preparador de oposiciones TIC de la Administración española. Lee esta pregunta tipo test:

{qrow['text']}
{opts}

Elige de 0 a 4 términos que un opositor de nivel medio podría NO conocer: siglas, tecnicismos, nombres de normas,
productos, protocolos o conceptos (p. ej. "IVR", "dimensiones conformadas", "silencio administrativo").
Cópialos EXACTAMENTE como aparecen escritos en el texto. No elijas palabras comunes ni frases largas (máx. 5 palabras).
{('Ya están definidos (no los repitas): ' + ', '.join(have[:20])) if have else ''}
Para cada uno: "siglas" (desarrollo si es una sigla), "definicion" (1-3 frases exactas), "ejemplo" (una frase o vacío).
{KNOW}
Si no sabes definir un término con seguridad, no lo incluyas. No digas cuál es la respuesta correcta. Español con tildes."""
    res = gemini.generate(prompt, schema=SCAN_SCHEMA, temperature=0.2, thinking="minimal", max_tokens=1800,
                          budget=90, call_timeout=60, kind="glosario", local_only=local_only)
    n = 0
    c = db.conn()
    for t in (res.get("terminos") or [])[:4]:
        term = (t.get("termino") or "").strip(" .,;:¿?¡!()«»\"'")
        if len(term) < 2 or len(term) > 60 or bad_def(t.get("definicion")):
            continue
        if not re.search(r"(?<!\w)" + re.escape(term) + r"(?!\w)", full, re.I):
            continue                               # tiene que aparecer tal cual para poder subrayarlo
        cur = c.execute("INSERT OR IGNORE INTO glossary(term_key,term,definicion,ejemplo,siglas,source) VALUES(?,?,?,?,?,'ia')",
                        (key(term), term, t["definicion"].strip(), (t.get("ejemplo") or "").strip(), (t.get("siglas") or "").strip()))
        n += cur.rowcount
    c.execute("INSERT OR REPLACE INTO gloss_scan(question_id,n) VALUES(?,?)", (qrow["id"], n))
    c.commit()
    _index["n"] = -1
    return n


# ------------------------------------------------------------------ subrayado: qué términos aparecen en cada texto

_index = {"n": -1, "rx": None, "keys": {}, "checked": 0}


def _regex():
    now = time.time()
    if _index["rx"] is not None and _index["n"] >= 0 and now - _index["checked"] < 30:
        return _index["rx"]
    _index["checked"] = now
    n = db.scalar("SELECT COUNT(*) FROM glossary") or 0
    if n == _index["n"]:
        return _index["rx"]
    terms = sorted({r["term"] for r in db.q("SELECT term FROM glossary") if len(r["term"]) >= 2}, key=len, reverse=True)
    _index["keys"] = {t.lower(): key(t) for t in terms}
    # las siglas (IVR, SAS, NO…) solo en mayúsculas, para no subrayar palabras normales; el resto sin distinguir
    alts = [re.escape(t) if (t.upper() == t and any(ch.isalpha() for ch in t)) else "(?i:" + re.escape(t) + ")" for t in terms]
    _index["rx"] = re.compile(r"(?<!\w)(" + "|".join(alts) + r")(?!\w)") if terms else None
    _index["n"] = n
    return _index["rx"]


def annotate(qd):
    """{campo: [[inicio, fin, clave], …]} con la primera aparición de cada término en el enunciado y las opciones."""
    rx = _regex()
    if not rx:
        return {}
    out = {}
    for f in ("text", "a", "b", "c", "d"):
        s = qd.get(f) or ""
        spans, seen = [], set()
        for m in rx.finditer(s):
            k = _index["keys"].get(m.group(1).lower()) or key(m.group(1))
            if k in seen:
                continue
            seen.add(k)
            spans.append([m.start(1), m.end(1), k])
            if len(spans) >= 6:
                break
        if spans:
            out[f] = spans
    return out
