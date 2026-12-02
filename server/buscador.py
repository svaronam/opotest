"""Buscador global: preguntas, fichas, definiciones, artículos de leyes y temario a la vez.

Sin tildes ni mayúsculas («regimen juridico» encuentra «Régimen Jurídico») y con todas las palabras en cualquier
orden. Para ir rápido en la Raspberry, el texto de cada fuente se guarda «plegado» en memoria y se rehace cuando
cambia algo (o cada 10 minutos).
"""
import re
import time
import unicodedata

import db

_cache = {}


def fold(s):
    """Minúsculas y sin tildes, conservando la longitud (para poder marcar el texto original)."""
    return "".join(unicodedata.normalize("NFD", ch)[0] if ch else ch for ch in (s or "")).lower()


SOURCES = {
    "preguntas": ("SELECT COUNT(*), MAX(id), SUM(length(text)) FROM questions WHERE disabled=0",
                  "SELECT id, text, a, b, c, d, escala, origin, COALESCE(a2_doc, a1_doc) tema, law_id, law_art FROM questions WHERE disabled=0"),
    "fichas": ("SELECT COUNT(*), MAX(id), 0 FROM fichas",
               "SELECT id, question_id, doc_id, concepto, texto FROM fichas"),
    "definiciones": ("SELECT COUNT(*), 0, SUM(length(definicion)) FROM glossary",
                     "SELECT term_key, term, siglas, definicion, ejemplo FROM glossary"),
    "leyes": ("SELECT COUNT(*), 0, 0 FROM law_articles",
              "SELECT a.law_id, a.num, a.titulo, a.texto, l.short FROM law_articles a JOIN laws l ON l.id=a.law_id"),
}
FIELDS = {"preguntas": ("text", "a", "b", "c", "d"), "fichas": ("concepto", "texto"),
          "definiciones": ("term", "siglas", "definicion", "ejemplo"), "leyes": ("num", "titulo", "texto")}


def _rows(src):
    key_sql, sql = SOURCES[src]
    try:
        key = tuple(db.conn().execute(key_sql).fetchone())
    except Exception:
        return []
    c = _cache.get(src)
    if c and c["key"] == key and time.time() - c["t"] < 600:
        return c["rows"]
    try:
        raw = db.q(sql)
    except Exception:
        raw = []
    rows = []
    for r in raw:
        parts = [(f, r.get(f) or "") for f in FIELDS[src]]
        rows.append((r, parts, fold(" \n ".join(p for _, p in parts))))
    _cache[src] = {"key": key, "t": time.time(), "rows": rows}
    return rows


STOP = set("de del la las el los lo un una unos unas y e o u a al en con por para que se su sus es son".split())


def _words(q):
    ws = [w for w in re.findall(r"[\w./-]+", fold(q)) if len(w) >= 2 or w.isdigit()]
    keep = [w for w in ws if w not in STOP]
    return (keep or ws)[:8]


def _rx(w):
    """Las palabras cortas (siglas como «ens», «ley») solo cuentan como palabra entera."""
    return re.compile(r"(?<![a-z0-9])" + re.escape(w) + r"(?![a-z0-9])") if len(w) <= 3 else re.compile(re.escape(w))


def _snip(text, words, width=170):
    """Trozo alrededor de la primera coincidencia, con [[marcas]] en las palabras buscadas."""
    t = text or ""
    f = fold(t)
    pos = [m.start() for m in (_rx(w).search(f) for w in words) if m]
    start = max(0, min(pos) - 50) if pos else 0
    end = min(len(t), start + width)
    if start:
        sp = t.find(" ", start)
        start = sp + 1 if 0 <= sp < start + 15 else start
    seg, fseg = t[start:end], f[start:end]
    marks = []
    for w in sorted(set(words), key=len, reverse=True):
        for m in _rx(w).finditer(fseg):
            if not any(a < m.end() and m.start() < b for a, b in marks):
                marks.append((m.start(), m.end()))
    out, i = "", 0
    for a, b in sorted(marks):
        out += seg[i:a] + "[[" + seg[a:b] + "]]"
        i = b
    out += seg[i:]
    return ("…" if start else "") + out + ("…" if end < len(t) else "")


def _score(parts, words, phrase):
    """Lo que está en el enunciado (o el título) pesa mucho más que lo que sale en una opción."""
    head = fold(parts[0][1])
    s = (12 if phrase and phrase in head else 0) + sum(3 for w in words if _rx(w).search(head))
    rest = max((sum(1 for w in words if _rx(w).search(fold(p))) + (3 if phrase and phrase in fold(p) else 0)
                for _, p in parts[1:]), default=0)
    return s + rest


def search(q, only=None, limit=25):
    words = _words(q)
    if not words:
        return {"q": q, "groups": {}, "total": 0}
    phrase = fold(" ".join(re.findall(r"[\w./-]+", q))) if len(words) > 1 else None
    rxs = [_rx(w) for w in words]
    groups = {}
    for src in ("preguntas", "fichas", "definiciones", "leyes"):
        if only and only != src:
            continue
        hits = []
        for r, parts, folded in _rows(src):
            if all((w in folded) if len(w) > 3 else rx.search(folded) for w, rx in zip(words, rxs)):
                hits.append((_score(parts, words, phrase), r, parts))
        hits.sort(key=lambda h: -h[0])
        items = []
        for _, r, parts in hits[:limit]:
            if src == "preguntas":
                best = next((p for f, p in parts if any(_rx(w).search(fold(p)) for w in words)), parts[0][1])
                items.append({"id": r["id"], "title": _snip(r["text"], words, 200), "snip": _snip(best, words) if best != r["text"] else "",
                              "escala": r["escala"], "tema": r["tema"], "ia": r["origin"] == "ia", "law": r["law_id"]})
            elif src == "fichas":
                items.append({"id": r["id"], "qid": r["question_id"], "tema": r["doc_id"], "title": _snip(r["concepto"], words, 160),
                              "snip": _snip(r["texto"], words, 260), "full": r["texto"]})
            elif src == "definiciones":
                items.append({"k": r["term_key"], "title": r["term"] + (f" · {r['siglas']}" if r.get("siglas") else ""),
                              "snip": _snip(r["definicion"], words, 260), "ejemplo": r.get("ejemplo")})
            else:
                items.append({"law_id": r["law_id"], "num": r["num"], "title": f"{r['short']} · {r['num']}" + (f" · {r['titulo']}" if r.get("titulo") else ""),
                              "snip": _snip(r["texto"], words, 220)})
        groups[src] = {"total": len(hits), "items": items}
    if not only or only == "temario":
        try:
            import sources
            hits = sources.search_temario(q, None, limit)
        except Exception:
            hits = []
        groups["temario"] = {"total": len(hits), "items": [
            {"doc": h["doc_id"], "page": h["page"], "title": f"{h.get('temario') or ''} · tema {h.get('num') or ''} · pág. {h['page']} — {h.get('title') or ''}",
             "snip": h["snip"]} for h in hits]}
    return {"q": q, "groups": groups, "total": sum(g["total"] for g in groups.values())}
