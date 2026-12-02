"""Copias de seguridad de tu progreso.

Cada noche (y cuando pulses «Hacer copia ahora») se guarda en ~/opotest/backups un .tar.gz con:
  opotest.db   respuestas, falladas, repasos, fichas, supuestos, todo lo generado por la IA…
  config.json  ajustes y claves
  sp_img/      fotos de tus supuestos
Se guardan las últimas N (7 por defecto). Opcionalmente se copian también a otro equipo por SSH
(p. ej. la otra Raspberry), para no perderlo si se estropea la tarjeta SD.

Restaurar: se deja apuntada la copia elegida y el servidor se reinicia; al arrancar, antes de abrir la base de
datos, se sustituye (guardando primero una copia «antes-de-restaurar» de lo que había).
"""
import datetime as dt
import json
import os
import re
import shutil
import sqlite3
import subprocess
import tarfile
import tempfile
import threading
import time
import traceback

import db

APP_DIR = os.path.dirname(db.BASE) if hasattr(db, "BASE") else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.environ.get("OPOTEST_BACKUPS", os.path.join(APP_DIR, "backups"))
NAME_RE = re.compile(r"^opotest-\d{8}-\d{4}(-[a-z-]+)?\.tar\.gz$")
_lock = threading.Lock()
_state = {"last_try": 0.0}


def _dir():
    os.makedirs(DIR, exist_ok=True)
    return DIR


def make(tag=""):
    """Hace una copia ahora. Devuelve su nombre."""
    with _lock:
        d = _dir()
        stamp = dt.datetime.now().strftime("%Y%m%d-%H%M")
        name = f"opotest-{stamp}{('-' + tag) if tag else ''}.tar.gz"
        tmpd = tempfile.mkdtemp(prefix="opobk-", dir=d)
        try:
            dbcopy = os.path.join(tmpd, "opotest.db")
            src = sqlite3.connect(db.DB_PATH, timeout=30)
            dst = sqlite3.connect(dbcopy)
            with dst:
                src.backup(dst)                      # copia coherente aunque el servidor esté escribiendo
            dst.close()
            src.close()
            tmp_out = os.path.join(d, name + ".part")
            with tarfile.open(tmp_out, "w:gz", compresslevel=6) as tar:
                tar.add(dbcopy, arcname="opotest.db")
                if os.path.exists(db.CONFIG_PATH):
                    tar.add(db.CONFIG_PATH, arcname="config.json")
                img = os.path.join(db.DATA_DIR, "sp_img")
                if os.path.isdir(img):
                    tar.add(img, arcname="sp_img")
            os.replace(tmp_out, os.path.join(d, name))
        finally:
            shutil.rmtree(tmpd, ignore_errors=True)
        prune()
        db.kv_set("backup_last", json.dumps({"name": name, "at": time.strftime("%Y-%m-%d %H:%M"), "ok": True}))
    threading.Thread(target=copy_remote, args=(name,), daemon=True).start()
    return name


def prune():
    keep = max(2, int(db.load_config().get("backup_keep", 7)))
    files = [f for f in list_files() if not f["name"].endswith("-antes-de-restaurar.tar.gz")]
    for f in files[keep:]:
        try:
            os.remove(os.path.join(DIR, f["name"]))
        except OSError:
            pass


def list_files():
    if not os.path.isdir(DIR):
        return []
    out = []
    for n in os.listdir(DIR):
        if NAME_RE.match(n):
            p = os.path.join(DIR, n)
            out.append({"name": n, "size": os.path.getsize(p), "at": time.strftime("%Y-%m-%d %H:%M", time.localtime(os.path.getmtime(p)))})
    return sorted(out, key=lambda x: x["name"], reverse=True)


def path_of(name):
    if not NAME_RE.match(name or ""):
        raise KeyError("copia")
    p = os.path.join(DIR, name)
    if not os.path.exists(p):
        raise KeyError("copia")
    return p


# ------------------------------------------------------------------ copia en otro equipo (SSH)

def copy_remote(name):
    target = (db.load_config().get("backup_remote") or "").strip()
    if not target:
        return
    res = {"at": time.strftime("%Y-%m-%d %H:%M"), "target": target, "name": name}
    try:
        host, _, folder = target.partition(":")
        folder = folder or "opotest-backups"
        opts = ["-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new"]
        subprocess.run(["ssh", *opts, host, f"mkdir -p '{folder}'"], check=True, capture_output=True, timeout=60)
        subprocess.run(["scp", "-q", *opts, os.path.join(DIR, name), f"{host}:{folder}/"], check=True, capture_output=True, timeout=1800)
        keep = max(2, int(db.load_config().get("backup_keep", 7)))
        subprocess.run(["ssh", *opts, host, f"cd '{folder}' && ls -1t opotest-*.tar.gz 2>/dev/null | tail -n +{keep + 1} | xargs -r rm -f"],
                       capture_output=True, timeout=60)
        res["ok"] = True
    except subprocess.CalledProcessError as e:
        res.update(ok=False, error=(e.stderr or b"").decode("utf-8", "ignore").strip()[-300:] or str(e))
    except Exception as e:
        res.update(ok=False, error=str(e)[:300])
    db.kv_set("backup_remote_last", json.dumps(res, ensure_ascii=False))


def ssh_pubkey():
    """Clave pública de la Raspberry (para autorizarla en el otro equipo). La crea si no existe."""
    home = os.path.expanduser("~")
    key = os.path.join(home, ".ssh", "id_ed25519")
    if not os.path.exists(key + ".pub"):
        os.makedirs(os.path.dirname(key), exist_ok=True)
        subprocess.run(["ssh-keygen", "-t", "ed25519", "-N", "", "-f", key, "-C", "opotest-backup"], capture_output=True, check=True)
    return open(key + ".pub").read().strip()


# ------------------------------------------------------------------ restaurar

MARK = lambda: os.path.join(db.DATA_DIR, "restore_pending.json")


def request_restore(name):
    path_of(name)
    make("antes-de-restaurar")
    json.dump({"name": name}, open(MARK(), "w"))
    threading.Timer(1.5, lambda: os._exit(0)).start()       # systemd lo vuelve a arrancar (Restart=always)
    return {"restarting": True}


def apply_pending_restore():
    """Se llama al arrancar, antes de abrir la base de datos."""
    mk = MARK()
    if not os.path.exists(mk):
        return None
    try:
        name = json.load(open(mk))["name"]
        p = path_of(name)
        tmpd = tempfile.mkdtemp(prefix="oporest-", dir=db.DATA_DIR)
        with tarfile.open(p, "r:gz") as tar:
            for m in tar.getmembers():
                if m.name.startswith("/") or ".." in m.name.split("/"):
                    continue
                tar.extract(m, tmpd)
        for f in ("opotest.db-wal", "opotest.db-shm"):
            try:
                os.remove(os.path.join(db.DATA_DIR, f))
            except OSError:
                pass
        os.replace(os.path.join(tmpd, "opotest.db"), db.DB_PATH)
        if os.path.exists(os.path.join(tmpd, "config.json")):
            os.replace(os.path.join(tmpd, "config.json"), db.CONFIG_PATH)
        if os.path.isdir(os.path.join(tmpd, "sp_img")):
            shutil.rmtree(os.path.join(db.DATA_DIR, "sp_img"), ignore_errors=True)
            shutil.move(os.path.join(tmpd, "sp_img"), os.path.join(db.DATA_DIR, "sp_img"))
        shutil.rmtree(tmpd, ignore_errors=True)
        db.kv_set("backup_restored", json.dumps({"name": name, "at": time.strftime("%Y-%m-%d %H:%M")}))
        return name
    except Exception:
        traceback.print_exc()
        return None
    finally:
        try:
            os.remove(mk)
        except OSError:
            pass


# ------------------------------------------------------------------ cada noche

def tick():
    cfg = db.load_config()
    if not cfg.get("backup_enabled", True):
        return
    now = dt.datetime.now()
    if now.hour != int(cfg.get("backup_hour", 4)) or time.time() - _state["last_try"] < 3000:
        return
    last = json.loads(db.kv_get("backup_last", "{}") or "{}")
    if (last.get("at") or "").startswith(now.strftime("%Y-%m-%d")):
        return
    _state["last_try"] = time.time()
    try:
        make()
    except Exception as e:
        traceback.print_exc()
        db.kv_set("backup_last", json.dumps({"at": time.strftime("%Y-%m-%d %H:%M"), "ok": False, "error": str(e)[:300]}))


def status():
    cfg = db.load_config()
    files = list_files()
    usage = shutil.disk_usage(_dir())
    return {"files": files, "dir": DIR, "last": json.loads(db.kv_get("backup_last", "{}") or "{}"),
            "remote": cfg.get("backup_remote") or "", "remote_last": json.loads(db.kv_get("backup_remote_last", "{}") or "{}"),
            "keep": int(cfg.get("backup_keep", 7)), "hour": int(cfg.get("backup_hour", 4)),
            "enabled": bool(cfg.get("backup_enabled", True)), "free_mb": usage.free // (1024 * 1024),
            "restored": json.loads(db.kv_get("backup_restored", "{}") or "{}")}
