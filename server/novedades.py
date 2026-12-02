"""«Novedades»: al actualizar desde la app se guardan los cambios nuevos (mensajes de los commits) y Hoy los enseña
una vez hasta que pulsas «Entendido»."""
import json
import time

import db


def mark_updated(prev, commit):
    items = []
    try:
        import updater
        rng = f"{prev}..{commit}" if prev else f"-8 {commit}"
        out = updater._git("log", "--format=%ad|%s", "--date=format:%d/%m", *rng.split())
        for line in out.splitlines():
            if "|" in line:
                d, t = line.split("|", 1)
                if not t.lower().startswith(("merge", "revert")):
                    items.append({"date": d, "text": t})
    except Exception:
        pass
    if not items:
        return
    db.kv_set("novedades", json.dumps({"at": time.strftime("%Y-%m-%d %H:%M"), "items": items[:15], "seen": False},
                                       ensure_ascii=False))


def get():
    try:
        return json.loads(db.kv_get("novedades", "{}") or "{}")
    except Exception:
        return {}


def seen():
    n = get()
    if n:
        n["seen"] = True
        db.kv_set("novedades", json.dumps(n, ensure_ascii=False))
    return {"ok": True}
