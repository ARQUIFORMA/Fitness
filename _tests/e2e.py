"""Prueba de extremo a extremo en Chromium móvil. Desde la raíz: python3 _tests/e2e.py"""
import datetime, json, os, pathlib, subprocess, tempfile, time
from playwright.sync_api import sync_playwright, expect

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIR = tempfile.mkdtemp(prefix="fitness-e2e-")
URL = "http://localhost:8765/"
SHOTS = pathlib.Path(os.environ.get("SHOTS", DIR))
TODAY = datetime.date.today()
GIS = """window.google={accounts:{id:{initialize(c){window.__gis=c},renderButton(el){
const b=document.createElement('button');b.id='gbtn';b.textContent='Google (prueba)';
b.onclick=async()=>{const r=await fetch('/__test/token?email='+window.__email+'&nonce='+window.__gis.nonce);
window.__gis.callback({credential:(await r.json()).token})};el.append(b)}}}};"""


def serve():
    p = subprocess.Popen(["php", "-S", "localhost:8765", "_tests/router.php"], cwd=ROOT,
                         env={**os.environ, "ENTRENO_TEST_DIR": DIR}, stdout=subprocess.DEVNULL,
                         stderr=open(f"{DIR}/server.log", "a"))
    time.sleep(0.8)
    return p


def rows(tab):
    """Filas vivas de una pestaña, como diccionarios."""
    data = json.loads(pathlib.Path(f"{DIR}/sheet.json").read_text())
    table = data["tabs"].get(tab, {"rows": []})["rows"]
    out = [dict(zip(table[0], r)) for r in table[1:]] if table else []
    return [r for r in out if not r.get("deleted")]


def open_app(browser, email, scheme="light"):
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, color_scheme=scheme, accept_downloads=True,
                              permissions=["geolocation"], geolocation={"latitude": 40.0, "longitude": -3.7})
    ctx.route("https://accounts.google.com/gsi/client", lambda r: r.fulfill(body=GIS, content_type="text/javascript"))
    ctx.route("https://world.openfoodfacts.org/**", lambda r: r.fulfill(json={"product": {"product_name": "Yogur de prueba", "nutriments": {
        "energy-kcal_100g": 60, "proteins_100g": 10, "carbohydrates_100g": 4, "fat_100g": 0.2}}}, headers={"Access-Control-Allow-Origin": "*"}))
    ctx.add_init_script(f"window.__email='{email}'")
    page = ctx.new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and page.errors.append(m.text))
    page.on("dialog", lambda d: d.accept("Pierna de prueba") if d.type == "prompt" else d.accept())
    page.goto(URL)
    page.click("#gbtn")
    return ctx, page


def consent(page):
    page.check("#consent")
    page.click("#accept")
    expect(page.locator("#start-today")).to_be_visible()


def synced(page):
    expect(page.locator("#sync")).to_have_text("Sincronizado", timeout=40000)


def nav(page, name):
    page.click(f"nav button[data-view={name}]")
    page.wait_for_timeout(150)
    clean(page)


def tab(page, name):
    page.click(f".segmented [data-tab={name}]")
    page.wait_for_timeout(150)
    clean(page)


def mark_set(page, exercise, weight, reps):
    """Rellena la primera serie sin marcar del ejercicio y la marca."""
    block = page.locator(f"section[data-exercise='{exercise}']")
    if not block.locator(".set:not(.done):not(.titles)").count():
        block.get_by_text("Añadir serie").click()
    line = block.locator(".set:not(.done):not(.titles)").first
    done = block.locator(".set.done").count()
    line.locator("input.kg").fill(weight)
    line.locator("input.reps").fill(reps)
    line.locator("button").click()
    expect(block.locator(".set.done")).to_have_count(done + 1)


def add_exercise(page, name):
    page.click("#add-exercise")
    page.fill("#search", name)
    page.locator("#sheet .row-hit", has_text=name).first.click()
    expect(page.locator(f"section[data-exercise='{name}']")).to_be_visible()


def clean(page):
    """Ningún nodo de texto suelto con false, null, undefined o NaN."""
    stray = page.evaluate("""() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), out = [];
        while (w.nextNode()) if (/(^(false|null|undefined)$)|NaN|\\[object/.test(w.currentNode.textContent.trim())) out.push(w.currentNode.parentElement.outerHTML.slice(0, 200));
        return out }""")
    assert not stray, stray


def shot(page, name, full=False):
    page.wait_for_timeout(250)
    clean(page)
    page.screenshot(path=str(SHOTS / f"{name}.png"), full_page=full)


def gpx():
    start = datetime.datetime(2026, 12, 30, 8, 0, 0)
    points = "".join(
        f'<trkpt lat="{40 + i * 0.0009:.6f}" lon="{-3.7 + (i % 5) * 0.0004:.6f}"><ele>{600 + i}</ele>'
        f'<time>{(start + datetime.timedelta(seconds=i * 33)).isoformat()}Z</time>'
        f'<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>{140 + i % 10}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>'
        for i in range(31))
    return ('<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" '
            'xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1" version="1.1" creator="prueba">'
            f'<trk><type>running</type><trkseg>{points}</trkseg></trk></gpx>')


def step(msg):
    print("ok   ", msg, flush=True)


server = serve()
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx, page = open_app(browser, "javi@example.com")
        consent(page)
        shot(page, "01-hoy-vacio")
        step("login con ID token firmado, consentimiento y CSP de producción")

        page.click("#free")
        add_exercise(page, "Sentadilla")
        mark_set(page, "Sentadilla", "80", "8")
        synced(page)
        assert len(rows("Strength_Sets")) == 1 and len(rows("Sessions")) == 1
        later = page.locator("section.ex .set:not(.done):not(.titles) input.kg")
        assert [later.nth(i).input_value() for i in range(later.count())] == ["80", "80"]
        shot(page, "02-entreno")
        step("entreno libre: serie marcada con un toque y escrita en la hoja")

        page.evaluate("navigator.serviceWorker.ready.then(() => 1)")
        time.sleep(1)
        server.terminate(); server.wait()
        mark_set(page, "Sentadilla", "82,5", "6")
        mark_set(page, "Sentadilla", "82,5", "5")
        expect(page.locator("#sync")).to_contain_text("2 pendientes")
        page.reload()
        page.click("text=Tienes un entreno a medias")
        expect(page.locator(".set.done")).to_have_count(3)
        step("servidor caído: se registra y el entreno sobrevive a recargar")
        raw = page.evaluate("""async () => { const dbs = await indexedDB.databases();
            const db = await new Promise(r => { const o = indexedDB.open(dbs[0].name); o.onsuccess = () => r(o.result) });
            const all = await new Promise(r => { const g = db.transaction('records').objectStore('records').getAll(); g.onsuccess = () => r(g.result) });
            return all.map(x => new TextDecoder().decode(x.blob)).join('') }""")
        assert "Sentadilla" not in raw and "weight_kg" not in raw
        step("los registros locales están cifrados en disco")

        server = serve()
        synced(page)
        assert len(rows("Strength_Sets")) == 3, rows("Strength_Sets")
        step("vuelve el servidor: sincroniza solo, 3 series, sin duplicados")

        page.click("#finish")
        expect(page.locator("#sheet")).to_contain_text("Entreno guardado")
        page.click("#sheet >> text=Guardar como rutina")
        expect(page.locator("#toast")).to_contain_text("Rutina guardada")
        page.click("#sheet [aria-label=Cerrar]")
        synced(page)
        assert rows("Routines")[0]["name"] == "Pierna de prueba" and rows("Sessions")[0]["duration_s"] >= 0
        step("resumen al terminar y guardado como rutina")

        nav(page, "train")
        tab(page, "routines")
        page.locator("#routines .row-hit").first.click()
        page.click("#sheet >> text=Empezar")
        block = page.locator("section[data-exercise='Sentadilla']")
        expect(block.locator(".set:not(.titles)")).to_have_count(3)
        expect(block.locator(".set:not(.titles) small").first).to_have_text("80 × 8")
        mark_set(page, "Sentadilla", "90", "5")
        page.click("#finish")
        expect(page.locator("#sheet")).to_contain_text("récord nuevo")
        shot(page, "03-resumen")
        page.click("#sheet [aria-label=Cerrar]")
        step("repetir rutina: se ve lo anterior y se detecta el récord")

        nav(page, "progress")
        expect(page.locator("#history li")).to_have_count(2)
        tab(page, "exercises")
        expect(page.locator("main")).to_contain_text("máximo (kg)")
        tab(page, "muscles")
        expect(page.locator("#muscles")).to_contain_text("Cuádriceps 4")
        tab(page, "history")
        step("historial, récords y series por músculo")

        nav(page, "train")
        page.click("text=Cuerpo completo")
        shot(page, "04-programa")
        page.click("#sheet [aria-label=Cerrar]")
        tab(page, "generate")
        page.click("#generate")
        expect(page.locator("#generated li")).to_have_count(5)
        page.click("#start-generated")
        expect(page.locator("section.ex")).to_have_count(5)
        page.click("text=Descartar")
        step("programas y generador según tiempo, material y descanso")

        tab(page, "home")
        shot(page, "05-casa")
        page.locator("#circuits .row-hit").first.click()
        page.click("#start-circuit")
        page.click("#play")
        page.click("#skip")
        expect(page.locator("#step")).not_to_have_text("Prepárate")
        shot(page, "06-guiado")
        page.click("#play"); expect(page.locator("#play")).to_have_text("Seguir")
        page.click("#stop")
        page.click("#save-session")
        expect(page.locator("#toast")).to_contain_text("Sesión guardada")
        synced(page)
        assert [r["kind"] for r in rows("Sessions")].count("home") == 1
        step("circuito en casa guiado, con pausa, salto y guardado")

        nav(page, "train")
        tab(page, "hyrox")
        page.fill("#race-date", (TODAY + datetime.timedelta(days=84)).isoformat())
        page.fill("#race-goal", "1:30:00")
        page.click("#make-plan")
        expect(page.locator("main table")).to_contain_text("Wall Balls")
        shot(page, "07-hyrox-plan", full=True)
        synced(page)
        assert rows("Users_Meta")[0]["hyrox_goal_s"] == 5400
        page.click("#open-sim")
        page.select_option("#to", "2")
        page.click("#start")
        for i in range(4):
            expect(page.locator("#next")).to_be_visible()
            time.sleep(0.3)
            if i == 2:
                page.reload(); page.click("text=Simulacro en marcha")
            text = page.locator("main p.muted").first.inner_text()
            page.click("#next")
            if i < 3:
                expect(page.locator("main p.muted").first).not_to_have_text(text)
        expect(page.locator("text=Parcial 1–2")).to_be_visible()
        synced(page)
        assert len(rows("Hyrox_Splits")) == 4
        step("plan HYROX y simulacro parcial que sobrevive a recargar")

        nav(page, "run")
        shot(page, "08-correr")
        page.click("#manual-run .row-hit")
        page.fill("#run-km", "5"); page.fill("#run-time", "27:30")
        page.click("#save-run")
        expect(page.locator("#runs li")).to_have_count(1)
        tab(page, "go")
        page.set_input_files("#import-file", files=[{"name": "salida.gpx", "mimeType": "application/gpx+xml", "buffer": gpx().encode()}])
        expect(page.locator("#sheet svg.route")).to_be_visible()
        shot(page, "09-actividad")
        page.click("#sheet [aria-label=Cerrar]")
        expect(page.locator("#runs li")).to_have_count(2)
        tab(page, "go")
        page.set_input_files("#import-file", files=[{"name": "salida.gpx", "mimeType": "application/gpx+xml", "buffer": gpx().encode()}])
        expect(page.locator("#toast")).to_contain_text("ya está importada")
        tab(page, "go")
        page.set_input_files("#import-file", files=[{"name": "malo.gpx", "mimeType": "application/gpx+xml", "buffer": b"<gpx><trk>"}])
        expect(page.locator("#toast")).to_contain_text("no es un GPX")
        synced(page)
        gpx_row = next(r for r in rows("Runs") if r["via"] == "gpx")
        assert gpx_row["distance_m"] > 2500 and gpx_row["hr_max"] == 149 and gpx_row["track"], gpx_row
        step("actividad a mano e importación GPX (con duplicado y archivo roto)")

        page.click("#record")
        for i in range(1, 5):
            page.wait_for_timeout(2600)
            ctx.set_geolocation({"latitude": 40.0 + i * 0.00018, "longitude": -3.7, "accuracy": 5})
        page.wait_for_timeout(1200)
        shot(page, "10-grabando")
        nav(page, "home"); nav(page, "run")
        page.click("#finish-run")
        expect(page.locator("#sheet")).to_contain_text("km")
        page.click("#sheet [aria-label=Cerrar]")
        synced(page)
        live = next(r for r in rows("Runs") if r["via"] == "gps")
        assert 50 < live["distance_m"] < 100 and live["duration_s"] >= 10, live
        step("grabación GPS que sigue al cambiar de pantalla")

        tab(page, "plan")
        page.fill("#goal-date", (TODAY + datetime.timedelta(days=70)).isoformat())
        page.fill("#ref-time", "25:00")
        page.click("#make-run-plan")
        expect(page.locator("main")).to_contain_text("Tirada larga")
        shot(page, "11-plan-carrera", full=True)
        page.locator("main .row-hit").first.click()
        page.click("#play"); page.click("#stop")
        page.fill("#done-km", "6,2")
        page.click("#save-session")
        expect(page.locator("#toast")).to_contain_text("Sesión guardada")
        synced(page)
        assert any(r["via"] == "guided" and r["distance_m"] == 6200 for r in rows("Runs"))
        step("plan de carrera con ritmos y sesión guiada guardada")

        nav(page, "progress")
        tab(page, "weight")
        page.fill("#bw", "870")
        page.click("#save-body")
        expect(page.locator("#toast")).to_contain_text("fuera de rango")
        page.fill("#date", (TODAY - datetime.timedelta(days=1)).isoformat()); page.fill("#bw", "87"); page.click("#save-body")
        expect(page.locator("#weights li")).to_have_count(1)
        page.fill("#bw", "87,4"); page.click("#save-body")
        expect(page.locator("main .chart svg")).to_be_visible()
        synced(page)
        assert len(rows("Body_Metrics")) == 2
        step("errata de 870 kg bloqueada; un pesaje por día; gráfica de tendencia")

        page.click("#me")
        page.select_option("#goal", "hyrox")
        page.select_option("#sex", "h")
        page.fill("#born", "2002")
        page.fill("#height", "178")
        page.click("#save-profile")
        expect(page.locator("#toast")).to_contain_text("Perfil guardado")

        nav(page, "food")
        expect(page.locator("main")).to_contain_text("te quedan")
        page.click("#add-food")
        tab(page, "foods")
        page.fill("#food-search", "arroz")
        page.locator("#sheet .row-hit", has_text="Arroz").first.click()
        page.fill("#grams", "150"); page.click("#add-grams")
        expect(page.locator("main li[data-id]")).to_have_count(1)
        page.click("#add-food"); tab(page, "quick")
        page.fill("#food-name", "Menú del día"); page.fill("#food-kcal", "750"); page.fill("#food-p", "40")
        page.click("#add-quick")
        expect(page.locator("main li[data-id]")).to_have_count(2)
        page.click("#add-food"); tab(page, "barcode")
        page.fill("#barcode", "8410000000000"); page.click("#sheet >> text=Buscar producto")
        page.fill("#grams", "125"); page.click("#add-grams")
        expect(page.locator("main li[data-id]")).to_have_count(3)
        page.click("#add-food"); tab(page, "recent")
        page.locator("#sheet .row-hit", has_text="Yogur").click()
        expect(page.locator("main li[data-id]")).to_have_count(4)
        page.locator("main li[data-id] [aria-label^=Borrar]").last.click()
        expect(page.locator("main li[data-id]")).to_have_count(3)
        synced(page)
        assert len(rows("Nutrition_Logs")) == 3
        shot(page, "12-comida")
        step("comida: lista, a mano, código de barras, recientes, borrar y objetivos")

        nav(page, "home")
        shot(page, "13-hoy", full=True)
        page.click("#me")
        with page.expect_download() as d:
            page.click("#export-json")
        export = json.loads(pathlib.Path(d.value.path()).read_text())
        assert len(export["sets"]) == 4 and len(export["runs"]) == 4 and len(export["foods"]) == 3 and export["profile"]["goal"] == "hyrox", {k: len(v) for k, v in export.items()}
        step("perfil guardado y exportación JSON completa")
        page.select_option("#theme", "dark")
        for name, view in (("14-hoy-oscuro", "home"), ("15-entrenar-oscuro", "train"), ("16-progreso-oscuro", "progress")):
            nav(page, view)
            if view == "progress":
                tab(page, "weight")
                expect(page.locator("main .chart svg")).to_be_visible()
            shot(page, name)

        other_ctx, other = open_app(browser, "amigo@example.com", "dark")
        consent(other)
        other.wait_for_timeout(1000)
        nav(other, "progress")
        expect(other.locator("#history")).to_have_count(0)
        step("otro usuario no ve nada del primero")

        bad_ctx, bad = open_app(browser, "intruso@example.com")
        expect(bad.locator("#toast")).to_contain_text("no está invitada")
        step("cuenta no invitada rechazada")

        page.click("#me")
        page.click("text=Borrar mi cuenta")
        page.fill("#confirm-delete", "BORRAR")
        page.click("text=Borrar definitivamente")
        expect(page.locator("#gbtn")).to_be_visible()
        assert not any(rows(t) for t in ("Strength_Sets", "Body_Metrics", "Runs", "Routines", "Nutrition_Logs"))
        assert len(rows("Users_Meta")) == 1
        step("borrado de cuenta elimina sus filas y conserva las del otro")

        for p in (page, other):
            assert not p.errors, p.errors
        step("sin errores de consola ni violaciones de CSP")
        browser.close()
finally:
    server.terminate()
print("capturas en", SHOTS)
