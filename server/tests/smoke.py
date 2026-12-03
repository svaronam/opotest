"""Prueba de humo: arranca el servidor con un banco de preguntas inventado y recorre las pantallas principales.
La ejecuta GitHub Actions antes de dar por buena una versión (así una actualización rota no llega a la Raspberry).
Uso: python tests/smoke.py   (desde server/)"""
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
tmp = tempfile.mkdtemp()
os.environ.update(OPOTEST_DATA=tmp, OPOTEST_TEMARIO=os.path.join(tmp, "temario"), OPOTEST_NO_SCHEDULER="1")
os.makedirs(os.environ["OPOTEST_TEMARIO"], exist_ok=True)

import db  # noqa: E402

db.init()
c = db.conn()
for i in range(60):
    c.execute("""INSERT INTO questions(origin,text,a,b,c,d,correct,escala,is_new,hash)
                 VALUES(?,?,?,?,?,?,?,?,?,?)""",
              ("ia" if i % 3 == 0 else "banco", f"Pregunta de prueba número {i} sobre el ENS y la Ley 39/2015",
               "uno", "dos", "tres", "cuatro", "abcd"[i % 4], "A2" if i % 2 else "A1", 1 if i % 3 == 0 else 0, f"h{i}"))
c.commit()

# las preguntas de leyes no deben crecer cada vez que arranca el servidor (pasó con «de la Constitución Española»)
import leyes  # noqa: E402

ce = next(l[0] for l in leyes.LAWS if l[1] == "CE")
c.execute("INSERT INTO questions(origin,text,a,b,c,d,correct,escala,law_id,law_art,hash) VALUES('ia',?,?,?,?,?,?,?,?,?,?)",
          ("Según el artículo 4.1, la bandera de España está formada por…", "uno", "dos", "tres", "cuatro", "a", "A2", ce, "Artículo 4", "ley1"))
c.commit()
for _ in range(3):
    db.init()
txt = db.scalar("SELECT text FROM questions WHERE hash='ley1'")
if txt.count("Constitución") != 1:
    print("MAL: el nombre de la ley se repite:", txt[:200])
    sys.exit(1)
print("ok  nombre de la ley sin repetir:", txt[:70])

from starlette.testclient import TestClient  # noqa: E402

import app  # noqa: E402

fails = []


def check(method, path, ok=(200,), **kw):
    r = getattr(cli, method)(path, **kw)
    status = "ok " if r.status_code in ok else "MAL"
    print(f"{status} {method.upper():6} {path} -> {r.status_code}")
    if r.status_code not in ok:
        fails.append(f"{path}: {r.status_code} {r.text[:300]}")
    try:
        return r.json()
    except Exception:
        return None


with TestClient(app.app) as cli:
    check("get", "/")
    check("get", "/static/app.js")
    check("get", "/static/styles.css")
    check("get", "/api/health")
    check("get", "/api/home")
    check("get", "/api/settings")
    check("get", "/api/catalog")
    check("get", "/api/stats")
    check("get", "/api/fichas")
    check("get", "/api/leyes")
    check("get", "/api/ia/estado")
    check("get", "/api/backup")
    check("get", "/api/novedades")
    check("get", "/api/nota")
    t = check("post", "/api/tests", json={"kind": "normal", "n": 5})
    if t:
        for it in t["items"]:
            check("post", f"/api/tests/{t['id']}/answer", json={"pos": it["pos"], "chosen": "a"})
        check("post", f"/api/tests/{t['id']}/finish", json={})
        qid = t["items"][0]["id"]
        check("post", f"/api/questions/{qid}/report", json={"motivo": "prueba"})
    check("get", "/api/sesion")
    nx = check("post", "/api/sesion/next", json={})
    inf = check("post", "/api/infinito", json={})
    if inf:
        more = check("post", f"/api/tests/{inf['id']}/more", json={})
        if more and more["n"] <= inf["n"]:
            fails.append("modo infinito: no añade preguntas")
        check("post", f"/api/tests/{inf['id']}/answer", json={"pos": 0, "chosen": "b"})
        check("post", f"/api/tests/{inf['id']}/finish", json={})
    check("get", "/api/salud")
    check("get", "/api/constancia")
    b = check("get", "/api/buscar?q=ley%2039")
    if b and not b["groups"]["preguntas"]["total"]:
        fails.append("el buscador no encuentra preguntas")
    vf = check("get", "/api/vf")
    if vf and vf["items"]:
        x = vf["items"][0]
        check("post", "/api/vf/answer", json={"id": x["id"], "shown": x["shown"], "value": True})
    check("post", "/api/stats/reset", ok=(400, 422, 500), json={"confirm": "no"})
    r = check("post", "/api/stats/reset", json={"confirm": "REINICIAR"})
    if r and check("get", "/api/stats")["totals"]["answered"] != 0:
        fails.append("reiniciar estadísticas no ha borrado las respuestas")
    if r and not any(x["n"] for x in check("get", "/api/constancia")["days"]):
        fails.append("reiniciar estadísticas ha borrado el calendario de constancia")

if fails:
    print("\nFALLOS:\n" + "\n".join(fails))
    sys.exit(1)
print("\nTodo bien")
