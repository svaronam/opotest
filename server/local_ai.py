"""IA local (Ollama en tu PC, por Tailscale). Si el PC está apagado o falla, se sigue con Gemini.

Qué usa la IA local lo eliges en Ajustes por grupos:
  glosario       «¿Qué es?»
  explicaciones  botón IA, esquemas y la precarga (de día y de noche)
  fichas         fichas de conceptos
  preguntas      preguntas nuevas del temario y de leyes, y su revisión
  supuestos      catálogo y supuestos nuevos (la corrección con fotos sigue en Gemini)
"""
import json
import time
import urllib.error
import urllib.request

import db

GROUPS = {
    "glosario": "glosario",
    "explicación": "explicaciones", "precarga": "explicaciones", "esquema": "explicaciones", "lote": "explicaciones",
    "fichas": "fichas",
    "generación": "preguntas", "revisión": "preguntas", "leyes": "preguntas",
    "supuesto-catalogo": "supuestos", "supuesto-nuevo": "supuestos", "supuesto-correccion": "supuestos",
}
_state = {"checked": 0, "ok": False, "why": "", "models": []}
CALLS = {"day": "", "n": 0, "fail": 0}


def _url(cfg):
    u = (cfg.get("local_llm_url") or "").strip().rstrip("/")
    if u and not u.startswith("http"):
        u = "http://" + u
    if u and u.count(":") == 1:          # sin puerto → el de Ollama
        u += ":11434"
    return u


def available(cfg=None, force=False):
    cfg = cfg or db.load_config()
    url = _url(cfg)
    if not url:
        return False
    if not force and time.time() - _state["checked"] < (60 if _state["ok"] else 120):
        return _state["ok"]
    _state["checked"] = time.time()
    try:
        with urllib.request.urlopen(url + "/api/tags", timeout=3) as r:
            data = json.loads(r.read().decode())
        _state["models"] = [m.get("name") for m in data.get("models", [])]
        want = (cfg.get("local_llm_model") or "").strip()
        if want and not any(m == want or m.split(":")[0] == want for m in _state["models"]):
            _state.update(ok=False, why=f"el PC responde pero no tiene el modelo {want} (ollama pull {want})")
        else:
            _state.update(ok=True, why="")
    except Exception as e:
        _state.update(ok=False, why=f"el PC no responde ({getattr(e, 'reason', e)})")
    return _state["ok"]


def paused():
    return db.kv_get("local_pausa", "0") == "1"


def unload(cfg=None):
    """Saca el modelo de la gráfica al momento (libera VRAM y RAM del PC). El servidor de Ollama queda en reposo."""
    cfg = cfg or db.load_config()
    url = _url(cfg)
    if not url:
        return False
    body = {"model": (cfg.get("local_llm_model") or "qwen2.5:14b").strip(), "keep_alive": 0}
    try:
        req = urllib.request.Request(url + "/api/generate", data=json.dumps(body).encode(),
                                     headers={"Content-Type": "application/json"})
        urllib.request.urlopen(req, timeout=15).read()
        return True
    except Exception:
        return False


def wants(kind, cfg=None, images=None):
    cfg = cfg or db.load_config()
    if paused():
        return False                      # IA del portátil apagada desde la app: todo va a Gemini
    grp = GROUPS.get(kind)
    if not grp or images or not _url(cfg):
        return False
    if grp == "supuestos" and kind == "supuesto-correccion":
        return False                      # corregir pide mucho razonamiento y a veces fotos: Gemini
    if grp in (cfg.get("local_llm_uses") or []):
        return available(cfg)
    # Lo no marcado también va al portátil mientras Gemini no pueda (sin cuota, apagada o sin clave)
    import gemini
    return gemini.unavailable(cfg) and available(cfg)


def _to_json_schema(s):
    """El esquema de Gemini usa tipos en mayúsculas; Ollama quiere JSON Schema estándar."""
    if isinstance(s, dict):
        out = {}
        for k, v in s.items():
            if k == "type" and isinstance(v, str):
                out[k] = v.lower()
            else:
                out[k] = _to_json_schema(v)
        return out
    if isinstance(s, list):
        return [_to_json_schema(x) for x in s]
    return s


def generate(prompt, schema=None, temperature=0.7, max_tokens=4096, timeout=180, system=None):
    cfg = db.load_config()
    url = _url(cfg)
    model = (cfg.get("local_llm_model") or "qwen2.5:14b").strip()
    msgs = ([{"role": "system", "content": system}] if system else []) + [{"role": "user", "content": prompt}]
    body = {"model": model, "messages": msgs, "stream": False, "keep_alive": "30m",
            "options": {"temperature": temperature, "num_predict": max(512, min(max_tokens, 6000)),
                        "num_ctx": int(cfg.get("local_llm_ctx") or 8192)}}
    if schema:
        body["format"] = _to_json_schema(schema)
    req = urllib.request.Request(url + "/api/chat", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    day = time.strftime("%Y-%m-%d")
    if CALLS["day"] != day:
        CALLS.update(day=day, n=0, fail=0)
    CALLS["n"] += 1
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            data = json.loads(r.read().decode())
    except Exception:
        CALLS["fail"] += 1
        _state["checked"] = 0                 # que la próxima vez se compruebe otra vez
        raise
    text = (data.get("message") or {}).get("content", "").strip()
    if not schema:
        return text
    if text.startswith("```"):
        text = text.strip("`")
        text = text[text.find("\n") + 1:]
    return json.loads(text[text.find("{"):])


def status():
    cfg = db.load_config()
    if not _url(cfg):
        return {"configured": False}
    ok = available(cfg, force=True)
    return {"configured": True, "ok": ok, "why": _state["why"], "models": _state["models"], "url": _url(cfg),
            "model": cfg.get("local_llm_model"), "uses": cfg.get("local_llm_uses") or [],
            "today": CALLS["n"] if CALLS["day"] == time.strftime("%Y-%m-%d") else 0,
            "failed": CALLS["fail"] if CALLS["day"] == time.strftime("%Y-%m-%d") else 0}


def test():
    cfg = db.load_config()
    if not _url(cfg):
        raise ValueError("Pon primero la dirección de tu PC")
    if not available(cfg, force=True):
        raise ValueError("No funciona: " + _state["why"])
    t0 = time.time()
    r = generate("Define «IVR» en una frase para un opositor TIC.", schema={"type": "OBJECT", "properties": {
        "definicion": {"type": "STRING"}}, "required": ["definicion"]}, temperature=0.2, max_tokens=300, timeout=120)
    return {"secs": round(time.time() - t0, 1), "answer": r.get("definicion", ""), "model": cfg.get("local_llm_model")}
