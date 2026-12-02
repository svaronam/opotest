"""Avisos cuando algo deja de funcionar sin que te des cuenta.

Comprueba cada media hora y manda una notificación al móvil (como mucho una al día por problema):
- el portátil lleva más de tres días sin responder estando la IA local encendida,
- Gemini lleva más de dos días sin contestar bien estando encendida,
- la copia de seguridad nocturna falló o lleva días sin hacerse,
- queda poco espacio en la tarjeta de la Raspberry.
"""
import json
import shutil
import time

import db

H = 3600


def _ago(ts):
    if not ts:
        return None
    return (time.time() - float(ts)) / H


def _fmt(h):
    return f"{round(h)} h" if h < 48 else f"{round(h / 24)} días"


def issues():
    cfg = db.load_config()
    out = []
    # IA local
    try:
        import local_ai
        if (cfg.get("local_llm_url") or "").strip() and not local_ai.paused():
            h = _ago(db.kv_get("local_last_ok", 0))
            since = _ago(db.kv_get("local_on_since", 0)) or 0
            if (h is None and since > 72) or (h is not None and h > 72):
                out.append({"key": "local", "title": "El portátil no responde",
                            "body": (f"Lleva {_fmt(h)} sin precargar nada." if h else "No ha respondido desde que lo configuraste.")
                            + " Enciéndelo o apaga la IA local en Estado de la IA.", "link": "#/estado-ia"})
    except Exception:
        pass
    # Gemini
    try:
        import gemini
        if (cfg.get("gemini_api_key") or "").strip() and not gemini.gemini_off():
            h = _ago(db.kv_get("gemini_last_ok", 0))
            if h is not None and h > 48 and (time.time() - float(db.kv_get("gemini_on_since", 0) or 0)) > 48 * H:
                out.append({"key": "gemini", "title": "Gemini no contesta",
                            "body": f"Lleva {_fmt(h)} sin una respuesta buena (¿cuota agotada o clave caducada?). Revísalo en Estado de la IA.",
                            "link": "#/estado-ia"})
    except Exception:
        pass
    # Copias
    if cfg.get("backup_enabled", True):
        last = json.loads(db.kv_get("backup_last", "{}") or "{}")
        if last and last.get("ok") is False:
            out.append({"key": "backup", "title": "Falló la copia de seguridad",
                        "body": (last.get("error") or "Error desconocido")[:160], "link": "#/ajustes"})
        elif last.get("at"):
            try:
                age = (time.time() - time.mktime(time.strptime(last["at"], "%Y-%m-%d %H:%M"))) / H
                if age > 50:
                    out.append({"key": "backup", "title": "Sin copias de seguridad",
                                "body": f"La última es de hace {_fmt(age)}.", "link": "#/ajustes"})
            except ValueError:
                pass
    # Espacio
    try:
        free = shutil.disk_usage(db.BASE).free // (1024 * 1024)
        if free < 600:
            out.append({"key": "disco", "title": "Queda poco espacio en la Raspberry",
                        "body": f"Solo {free} MB libres. Borra copias antiguas o archivos que no uses.", "link": "#/ajustes"})
    except Exception:
        pass
    return out


_last = {"t": 0.0}


def tick():
    if time.time() - _last["t"] < 1800:
        return
    _last["t"] = time.time()
    cfg = db.load_config()
    for k in ("local_on_since", "gemini_on_since"):
        if not db.kv_get(k):
            db.kv_set(k, int(time.time()))
    import logic
    sent = json.loads(db.kv_get("salud_sent", "{}") or "{}")
    for it in issues():
        if time.time() - sent.get(it["key"], 0) < 24 * H:
            continue
        logic.notify("salud", it["title"], it["body"], it["link"])
        sent[it["key"]] = time.time()
    db.kv_set("salud_sent", json.dumps(sent))


def status():
    return {"issues": issues()}
