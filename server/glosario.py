"""«¿Qué es esto?»: explicación corta de un término que subrayas en una pregunta.
Cada término se guarda la primera vez, así que repetirlo no gasta cuota. Usa el modelo «lite»."""
import json
import re
import unicodedata

import db
import gemini

SCHEMA_SQL = """CREATE TABLE IF NOT EXISTS glossary (
  term_key TEXT PRIMARY KEY, term TEXT, definicion TEXT, ejemplo TEXT, siglas TEXT,
  created_at TEXT DEFAULT (datetime('now','localtime')), hits INTEGER DEFAULT 0)"""

SCHEMA = {"type": "OBJECT", "properties": {
    "siglas": {"type": "STRING"}, "definicion": {"type": "STRING"}, "ejemplo": {"type": "STRING"}},
    "required": ["definicion"]}


def init():
    c = db.conn()
    c.execute(SCHEMA_SQL)
    c.commit()


def key(term):
    t = unicodedata.normalize("NFD", term.lower())
    t = "".join(ch for ch in t if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9ñ/@.+#-]+", " ", t).strip()


def explain(term, context=""):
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

- "siglas": si es una sigla, su desarrollo (y el original en inglés si procede); si no, vacío.
- "definicion": 1-3 frases claras y exactas, sin rodeos.
- "ejemplo": un ejemplo o dato concreto que ayude a recordarlo (una frase), o vacío.
No digas cuál es la respuesta correcta de ninguna pregunta. Español con tildes."""
    cfg = db.load_config()
    lite = [m for m in gemini._all_models(cfg) if "lite" in m]
    models = lite + [m for m in gemini._all_models(cfg) if m not in lite]
    res = gemini.generate(prompt, schema=SCHEMA, temperature=0.2, thinking="minimal", max_tokens=900,
                          budget=40, call_timeout=25, kind="glosario", models=models)
    out = {"term_key": k, "term": term, "definicion": (res.get("definicion") or "").strip(),
           "ejemplo": (res.get("ejemplo") or "").strip(), "siglas": (res.get("siglas") or "").strip()}
    if out["definicion"]:
        db.run("INSERT OR REPLACE INTO glossary(term_key,term,definicion,ejemplo,siglas) VALUES(?,?,?,?,?)",
               (k, term, out["definicion"], out["ejemplo"], out["siglas"]))
    return {**out, "cached": False}
