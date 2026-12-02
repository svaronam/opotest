"""Actualizar OpoTest desde la app, sin zips ni PowerShell.

La Raspberry tiene una copia del repositorio de GitHub en ~/opotest/src. «Buscar actualizaciones» hace
git fetch y enseña los cambios nuevos; «Actualizar» trae el código, lo copia a ~/opotest/server (sin tocar tus
datos: var/, banco de preguntas, pdf.js, mermaid…), instala dependencias si cambiaron y reinicia el servidor.
"""
import json
import os
import shutil
import subprocess
import threading
import time

import db

APP_DIR = os.path.dirname(db.BASE)
SRC = os.path.join(APP_DIR, "src")
DEFAULT_REPO = "https://github.com/svaronam/opotest"
KEEP = {"var", "__pycache__", "vendor"}          # nunca se sobrescriben ni se borran


def _git(*args, timeout=120):
    r = subprocess.run(["git", "-C", SRC, *args], capture_output=True, text=True, timeout=timeout)
    if r.returncode != 0:
        raise RuntimeError((r.stderr or r.stdout).strip()[-400:] or f"git {' '.join(args)} falló")
    return r.stdout.strip()


def _ensure_repo():
    if not shutil.which("git"):
        raise RuntimeError("Falta git en la Raspberry. Ejecuta una vez «instalar.ps1 -SoloServidor» desde el PC "
                           "(o en la Pi: sudo apt install git).")
    repo = (db.load_config().get("update_repo") or DEFAULT_REPO).strip()
    if not os.path.isdir(os.path.join(SRC, ".git")):
        shutil.rmtree(SRC, ignore_errors=True)
        r = subprocess.run(["git", "clone", "--depth", "50", "--branch", "main", repo, SRC],
                           capture_output=True, text=True, timeout=600)
        if r.returncode != 0:
            raise RuntimeError("No se pudo descargar el repositorio: " + (r.stderr or "").strip()[-300:])


def deployed():
    return db.kv_get("deployed_commit", "") or ""


def check():
    _ensure_repo()
    _git("fetch", "--depth", "50", "origin", "main", timeout=300)
    remote = _git("rev-parse", "origin/main")
    cur = deployed()
    changes = []
    if cur and cur != remote:
        try:
            changes = _git("log", "--format=%h|%ad|%s", "--date=format:%d/%m %H:%M", f"{cur}..origin/main").splitlines()
        except RuntimeError:
            changes = []
    if not changes and cur != remote:
        changes = _git("log", "--format=%h|%ad|%s", "--date=format:%d/%m %H:%M", "-8", "origin/main").splitlines()
    items = [dict(zip(("id", "date", "text"), c.split("|", 2))) for c in changes if c.count("|") >= 2]
    out = {"current": cur[:7] or "desconocida", "latest": remote[:7], "available": cur != remote,
           "changes": items[:30], "checked": time.strftime("%Y-%m-%d %H:%M")}
    db.kv_set("update_check", json.dumps(out, ensure_ascii=False))
    return out


def _copy_tree(src, dst):
    """Copia sin borrar nada de destino (tus datos y lo descargado por el instalador se quedan)."""
    for root, dirs, files in os.walk(src):
        dirs[:] = [d for d in dirs if d not in KEEP and not d.startswith(".")]
        rel = os.path.relpath(root, src)
        tgt = os.path.join(dst, rel) if rel != "." else dst
        os.makedirs(tgt, exist_ok=True)
        for f in files:
            if f.endswith((".pyc",)):
                continue
            s, d = os.path.join(root, f), os.path.join(tgt, f)
            tmp = d + ".upd"
            shutil.copy2(s, tmp)
            os.replace(tmp, d)


def apply():
    _ensure_repo()
    _git("fetch", "--depth", "50", "origin", "main", timeout=300)
    _git("reset", "--hard", "origin/main")
    commit = _git("rev-parse", "HEAD")
    import backup
    try:
        backup.make("antes-de-actualizar")
    except Exception:
        pass
    _copy_tree(os.path.join(SRC, "server"), db.BASE)
    if os.path.isdir(os.path.join(SRC, "pi")):
        _copy_tree(os.path.join(SRC, "pi"), os.path.join(APP_DIR, "pi"))
    req = os.path.join(SRC, "server", "requirements.txt")
    pip = os.path.join(APP_DIR, "venv", "bin", "pip")
    if os.path.exists(req) and os.path.exists(pip):
        subprocess.run([pip, "install", "-q", "-r", req], capture_output=True, timeout=900)
    db.kv_set("deployed_commit", commit)
    db.kv_set("update_check", json.dumps({"current": commit[:7], "latest": commit[:7], "available": False,
                                          "changes": [], "checked": time.strftime("%Y-%m-%d %H:%M")}))
    # el OCR usa el mismo código: se reinicia si sudo lo permite sin contraseña; si no, al reiniciar la Pi
    subprocess.run(["sudo", "-n", "systemctl", "restart", "opotest-ocr"], capture_output=True, timeout=30)
    threading.Timer(1.5, lambda: os._exit(0)).start()      # systemd vuelve a arrancar el servidor con el código nuevo
    return {"updated_to": commit[:7], "restarting": True}


def _repo_path():
    repo = (db.load_config().get("update_repo") or DEFAULT_REPO).strip().rstrip("/")
    if repo.endswith(".git"):
        repo = repo[:-4]
    return "/".join(repo.split("/")[-2:])


def apk_check():
    """Última APK publicada por GitHub Actions (release apk-N → versionCode N)."""
    import urllib.request
    req = urllib.request.Request(f"https://api.github.com/repos/{_repo_path()}/releases/latest",
                                 headers={"Accept": "application/vnd.github+json", "User-Agent": "OpoTest"})
    with urllib.request.urlopen(req, timeout=20) as r:
        rel = json.loads(r.read().decode())
    tag = rel.get("tag_name") or ""
    url = next((a.get("browser_download_url") for a in rel.get("assets", []) if a.get("name", "").endswith(".apk")), "")
    try:
        code = int(tag.split("-")[-1])
    except ValueError:
        code = 0
    out = {"code": code, "tag": tag, "url": url, "date": (rel.get("published_at") or "")[:10],
           "page": rel.get("html_url") or "", "checked": time.strftime("%Y-%m-%d %H:%M")}
    db.kv_set("apk_check", json.dumps(out))
    return out


def apk_cached():
    try:
        return json.loads(db.kv_get("apk_check", "{}") or "{}")
    except Exception:
        return {}


def cached():
    try:
        return json.loads(db.kv_get("update_check", "{}") or "{}")
    except Exception:
        return {}


_last = {"t": 0.0}


def tick():
    """Mira si hay versión nueva cada 6 horas (solo avisa; actualizar es cosa tuya)."""
    if time.time() - _last["t"] < 6 * 3600:
        return
    _last["t"] = time.time()
    try:
        check()
    except Exception:
        pass
    try:
        apk_check()
    except Exception:
        pass
