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


def row_when(page, tab_name, match):
    """Espera a que la fila llegue a la hoja (el guardado va en segundo plano)."""
    for _ in range(100):
        found = next((r for r in rows(tab_name) if match(r)), None)
        if found:
            return found
        page.wait_for_timeout(200)
    raise AssertionError(f"no llegó la fila a {tab_name}: {rows(tab_name)}")


def until(page, expression):
    """Como wait_for_function, que usa eval en la página y la CSP de la app lo bloquea."""
    for _ in range(200):
        if page.evaluate(expression):
            return
        page.wait_for_timeout(100)
    raise AssertionError(f"no se cumplió: {expression}")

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
    if not block.locator(".set:not(.done):not(.titles):not(.skipped)").count():
        block.get_by_text("Añadir serie").click()
    line = block.locator(".set:not(.done):not(.titles):not(.skipped)").first
    done = block.locator(".set.done").count()
    line.locator("input.kg").fill(weight)
    line.locator("input.reps").fill(reps)
    line.locator("button.tick").click()
    expect(block.locator(".set.done")).to_have_count(done + 1)


def add_exercise(page, name):
    page.click("#add-exercise")
    page.fill("#search", name)
    page.locator("#sheet .row-hit", has_text=name).first.click()
    page.click("#pick-add")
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
    width = page.evaluate("[document.documentElement.scrollWidth, window.innerWidth]")
    assert width[0] <= width[1], f"{name}: la página se sale de ancho {width}"
    page.screenshot(path=str(SHOTS / f"{name}.png"), full_page=full)


def clip(page):
    """Vídeo de medio segundo grabado en el propio navegador."""
    return bytes(page.evaluate("""async () => {
      const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
      const rec = new MediaRecorder(c.captureStream(20), { mimeType: 'video/webm' }), parts = [];
      rec.ondataavailable = (e) => parts.push(e.data);
      rec.start();
      for (let i = 0; i < 10; i++) { c.getContext('2d').fillRect(i, i, 8, 8); await new Promise((r) => setTimeout(r, 50)); }
      await new Promise((r) => { rec.onstop = r; rec.stop(); });
      return Array.from(new Uint8Array(await new Blob(parts).arrayBuffer()));
    }"""))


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
        browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])  # WebGL para el detector de postura
        ctx, page = open_app(browser, "javi@example.com")
        consent(page)
        shot(page, "01-hoy-vacio")
        step("login con ID token firmado, consentimiento y CSP de producción")

        page.click("#free")
        expect(page.locator("#warmup h3")).to_contain_text("calentamiento")
        page.click("#warmup summary")
        expect(page.locator("#warmup .warm-list li").first).to_be_visible()
        shot(page, "50-calentamiento-pesas")
        page.click("#warmup-go")
        page.click("#play"); page.click("#skip"); page.click("#stop")
        page.click("#warmup-next")
        expect(page.locator("#add-exercise")).to_be_visible()
        expect(page.locator("#warmup")).to_have_count(0)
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
        expect(page.locator("#sheet")).to_contain_text("Quedan 2 series sin hacer")
        page.click("#sheet >> text=Sin tiempo")
        expect(page.locator("#sheet")).to_contain_text("récord nuevo")
        expect(page.locator("#skipped")).to_have_text("Sin hacer: 2 (sin tiempo).")
        page.click("#sheet [aria-label='Esfuerzo de la sesión'] >> text=7")
        page.fill("#session-notes", "Rodilla cargada"); page.locator("#session-notes").blur()
        shot(page, "03-resumen")
        page.click("#sheet [aria-label=Cerrar]")
        synced(page)
        assert sorted(r.get("status") for r in rows("Strength_Sets")) == ["done"] * 4 + ["skipped"] * 2, rows("Strength_Sets")
        row_when(page, "Sessions", lambda r: r.get("rpe") == 7 and r.get("notes") == "Rodilla cargada")
        step("repetir rutina: lo anterior, récord, y lo no hecho queda apuntado con su motivo")

        nav(page, "progress")
        expect(page.locator("#history li")).to_have_count(2)
        tab(page, "marks")
        page.locator("#marks .row-hit", has_text="Sentadilla").click()
        expect(page.locator("main")).to_contain_text("1RM estimado")
        expect(page.locator("#prescription")).to_contain_text("3 × 5 con")
        nav(page, "progress")
        tab(page, "muscles")
        expect(page.locator("#muscles")).to_contain_text("Cuádriceps 4")
        tab(page, "history")
        expect(page.locator("#totals .chart svg")).to_be_visible()
        expect(page.locator("#analysis")).to_contain_text("Media:")
        page.locator("#totals").get_by_role("button", name="Año").click()
        expect(page.locator("#totals")).to_contain_text("Este año")
        page.locator("#by-exercise .row-hit", has_text="Sentadilla").click()
        expect(page.locator("#sheet")).to_contain_text("Siguiente hito")
        expect(page.locator("#sheet")).to_contain_text("Para batirlo")
        clean(page)
        page.click("#sheet [aria-label=Cerrar]")
        page.locator("#totals").get_by_role("button", name="Semana").click()
        shot(page, "17-totales", full=True)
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
        page.click("#step-how")
        expect(page.locator("#howto")).to_contain_text("Cómo se hace")
        page.click("#howto [aria-label='Cerrar ficha']")
        shot(page, "06b-guiado-ficha-cerrada")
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
        expect(page.locator("#run-impact")).to_contain_text("La próxima, hasta 5,5 km")  # primera carrera: 10 % más
        shot(page, "62-como-encaja")
        page.click("#sheet [aria-label=Cerrar]")
        tab(page, "go")
        expect(page.locator("#free-run")).to_contain_text("Hasta 5,5 km")
        shot(page, "63-correr-tope", full=True)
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

        # La misma sesión corriendo con GPS: distancia, recorrido y ritmo de la serie.
        nav(page, "run")
        page.locator("main .row-hit").first.click()
        expect(page.locator("#use-gps")).to_be_checked()
        ctx.set_geolocation({"latitude": 40.01, "longitude": -3.7, "accuracy": 5})
        page.click("#play"); page.click("#skip")  # fuera el calentamiento: tramo con ritmo objetivo
        for i in range(1, 14):
            page.wait_for_timeout(2600)
            ctx.set_geolocation({"latitude": 40.01 + i * 0.00018, "longitude": -3.7, "accuracy": 5})
        page.wait_for_timeout(1200)
        expect(page.locator("#live-gps")).to_contain_text("ahora")
        shot(page, "24-guiada-gps")
        page.click("#skip"); page.click("#stop")
        expect(page.locator("#done-splits li").first).to_contain_text("/km")
        assert page.input_value("#done-km").startswith("0,2"), page.input_value("#done-km")
        page.click("#save-session")
        expect(page.locator("#toast")).to_contain_text("Sesión guardada")
        gps = row_when(page, "Runs", lambda r: r["via"] == "guided" and r.get("track"))
        assert 150 < gps["distance_m"] < 300 and "/km" in gps["notes"], gps
        step("sesión guiada con GPS: distancia, recorrido y ritmo de la serie")

        nav(page, "train")
        tab(page, "home")
        page.locator("#timers .row-hit", has_text="AMRAP").click()
        page.fill("#timer-minutes", "1")
        page.fill("#timer-moves", "10 burpees\n15 sentadillas")
        page.click("#start-timer")
        page.click("#play"); page.click("#skip")
        expect(page.locator("#step-note")).to_contain_text("burpees, 15 sentadillas")
        page.click("#round"); page.click("#round")
        shot(page, "25-amrap")
        page.click("#stop")
        expect(page.locator("#done-rounds")).to_have_text("2 rondas")
        expect(page.locator("[data-record='Sentadilla al aire'] .rounds input")).to_have_count(2)
        expect(page.locator("[data-record='Burpees'] .rounds input").first).to_have_value("10")
        page.click("#save-session")
        expect(page.locator("#toast")).to_contain_text("Sesión guardada")
        row_when(page, "Sessions", lambda r: r["kind"] == "home" and "2 rondas" in r.get("notes", ""))
        synced(page)
        assert [str(r["reps"]) for r in rows("Strength_Sets") if r["exercise"] == "Burpees"] == ["10", "10"], rows("Strength_Sets")
        step("cronos: AMRAP con rondas contadas y guardado, con las repeticiones de cada ronda")

        nav(page, "train")
        tab(page, "home")
        page.locator("#timers .row-hit", has_text="EMOM").click()
        page.fill("#move-search", "burp")
        page.locator("#move-chips").get_by_role("button", name="Burpees", exact=True).click()
        page.fill("#move-search", "subir escaleras con mochila")
        page.locator("#move-chips button", has_text="Añadir «").click()
        page.fill("#move-search", "flexiones")
        page.locator("#move-chips").get_by_role("button", name="Flexiones", exact=True).click()
        page.fill("#move-search", "")
        expect(page.locator("#timer-moves")).to_have_value("Burpees\nSubir escaleras con mochila\nFlexiones")
        expect(page.locator("#move-chips button[aria-pressed=true]")).to_have_count(3)
        shot(page, "51-cronos-elegir")
        page.locator("#move-chips").get_by_role("button", name="Subir escaleras con mochila", exact=True).click()
        expect(page.locator("#timer-moves")).to_have_value("Burpees\nFlexiones")
        page.click("#sheet [aria-label=Cerrar]")
        step("cronos: se marcan varios ejercicios y se escriben los que no están")

        nav(page, "progress")
        tab(page, "weight")
        page.fill("#bw", "870")
        page.click("#save-body")
        expect(page.locator("#toast")).to_contain_text("fuera de rango")
        page.fill("#bw", "87")
        page.select_option("#body-sex", "h"); page.fill("#body-born", "2002"); page.fill("#body-height", "178")
        expect(page.locator("#auto-body")).to_contain_text("≈")
        page.get_by_text("dónde medir").click()
        page.focus("#thigh_cm")
        expect(page.locator(".figure .tape.on")).to_have_attribute("data-band", "thigh")
        page.locator("main form").screenshot(path=os.path.join(os.environ.get("SHOTS", "/tmp"), "peso.png"))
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
        page.click("#how-kcal")
        expect(page.locator("#kcal-steps")).to_contain_text("En reposo")
        page.screenshot(path=os.path.join(os.environ.get("SHOTS", "/tmp"), "kcal.png"))
        page.keyboard.press("Escape")
        expect(page.locator("#sheet")).to_be_hidden()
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

        page.click("#add-extra")
        page.locator("#sheet .row-hit", has_text="Bombón").click()
        page.click("#more")
        expect(page.locator("#units-total")).to_contain_text("130 kcal")
        page.click("#add-units")
        page.click("#add-extra")
        page.locator("#sheet .row-hit", has_text="Magnesio").click()
        page.fill("#dose", "300"); page.click("#add-units")
        expect(page.locator("main")).to_contain_text("Magnesio × 1 (300 mg)")
        page.click("#add-extra")
        shot(page, "12b-extras")
        page.keyboard.press("Escape")
        synced(page)
        # De noche, lo añadido con «Añadir comida» también cae en extras: aquí se miran los apuntados por unidades.
        extras = [r for r in rows("Nutrition_Logs") if r["meal"] == "extra" and "×" in r["name"]]
        assert sorted(r["name"] for r in extras) == ["Bombón × 2", "Magnesio × 1 (300 mg)"], extras
        step("extras: bombones por unidades y suplemento anotado sin calorías")

        nav(page, "home")
        shot(page, "13-hoy", full=True)
        page.click("#me")
        with page.expect_download() as d:
            page.click("#export-json")
        export = json.loads(pathlib.Path(d.value.path()).read_text())
        assert len(export["sets"]) == 10 and len(export["runs"]) == 5 and len(export["foods"]) == 5 and export["profile"]["goal"] == "hyrox", {k: len(v) for k, v in export.items()}
        step("perfil guardado y exportación JSON completa")

        nav(page, "home")
        page.click("#open-calendar")
        expect(page.locator(".cal-week li")).to_have_count(7)
        today = datetime.date.today()
        expect(page.locator(f".cal-week li[data-date='{today}'] .cal-act").first).to_be_visible()
        page.click(".segmented [data-tab=month]")
        days = (today.replace(day=28) + datetime.timedelta(days=4)).replace(day=1) - datetime.timedelta(days=1)
        expect(page.locator(".cal-cell")).to_have_count(days.day)
        shot(page, "14-mes", full=True)
        page.click(f".cal-cell[data-date='{today}']")
        expect(page.locator("#sheet .row").first).to_be_visible()
        page.click("#sheet [aria-label=Cerrar]")
        page.click(".chips.days [aria-label=domingo]")
        expect(page.locator(".chips.days [aria-label=domingo]")).to_have_attribute("aria-pressed", "true")
        row_when(page, "Users_Meta", lambda r: "6" in str(r.get("weekdays", "")))
        page.click(".chips.days [aria-label=domingo]")
        expect(page.locator(".chips.days [aria-label=domingo]")).to_have_attribute("aria-pressed", "false")
        page.click(".segmented [data-tab=week]")
        shot(page, "15-semana", full=True)
        page.click("[aria-label='Semana siguiente']")
        expect(page.locator("#cal-today")).to_be_visible()
        page.click("#cal-today")
        expect(page.locator("#cal-today")).to_have_count(0)
        page.click("#reminders")
        with page.expect_download() as d:
            page.click("#reminder-file")
        assert "RRULE:FREQ=WEEKLY;BYDAY=" in pathlib.Path(d.value.path()).read_text()
        page.click("#sheet [aria-label=Cerrar]")
        nav(page, "home")
        expect(page.locator("#streak")).to_contain_text("Racha:")
        step("calendario: semana, mes, detalle del día y días de entreno")

        nav(page, "home")
        page.click("#free")
        add_exercise(page, "Press banca")
        block = page.locator("section[data-exercise='Press banca']")
        mark_set(page, "Press banca", "60", "8")
        page.click("#rest-ask >> text=2")
        block.locator("button[aria-label='Opciones de la serie 2 de Press banca']").click()
        page.click("#sheet >> text=Molestia")
        expect(block.locator(".set.skipped")).to_contain_text("No hecha: molestia")
        block.locator("[aria-label='Opciones de Press banca']").click()
        shot(page, "17-opciones")
        page.click("#swap-exercise")
        page.click("#sheet >> text=Material ocupado")
        page.fill("#search", "Flexiones")
        page.locator("#sheet .row-hit", has_text="Flexiones").first.click()
        expect(block.locator(".set.skipped")).to_have_count(2)
        push = page.locator("section[data-exercise='Flexiones']")
        expect(push.locator(".set:not(.titles)")).to_have_count(1)
        mark_set(page, "Flexiones", "", "12")
        synced(page)
        bench = [r for r in rows("Strength_Sets") if r["exercise"] == "Press banca"]
        assert sorted((r["status"], r.get("reason", ""), r.get("rir", "")) for r in bench) == [("done", "", 2), ("skipped", "material", ""), ("skipped", "molestia", "")], bench
        push.get_by_text("Añadir serie").click()
        expect(push.locator(".set:not(.titles)")).to_have_count(2)
        push.locator("input.reps").last.fill("6")
        push.locator("button.tick").last.click()
        expect(push.locator(".set.done")).to_have_count(2)
        expect(page.locator("#rest-ask")).to_contain_text("repeticiones más podías")  # la añadida a mano no tiene objetivo
        shot(page, "18-en-directo")
        synced(page)
        assert sorted((r["set_index"], r["reps"]) for r in rows("Strength_Sets") if r["exercise"] == "Flexiones") == [(1, 12), (2, 6)]
        page.click("#finish")
        page.click("#sheet [aria-label=Cerrar]")
        step("en directo: esfuerzo, serie saltada con motivo, cambio de ejercicio y serie añadida")

        nav(page, "progress")
        tab(page, "marks")
        page.click("#new-mark")
        page.fill("#mark-exercise", "Press militar")
        page.fill("#mark-weight", "50"); page.fill("#mark-reps", "5")
        page.click("#save-mark")
        expect(page.locator("#prescription")).to_contain_text("3 × 5 con 47,5 kg")
        page.click("#prescription >> text=Músculo")
        expect(page.locator("#prescription")).to_contain_text("4 × 10")
        page.click("#prescription >> text=Ver estudios")
        expect(page.locator("#sheet a")).to_have_count(3)
        page.click("#sheet [aria-label=Cerrar]")
        page.click("#set-goal")
        page.fill("#mark-weight", "70"); page.fill("#mark-reps", "1")
        page.click("#save-mark")
        expect(page.locator("#plan-week li")).to_have_count(2)
        shot(page, "19-marca", full=True)
        page.click("#train-now")
        military = page.locator("section[data-exercise='Press militar']")
        expect(military.locator(".set:not(.titles)")).to_have_count(7)
        line = military.locator(".set:not(.titles)").nth(3)  # la primera serie tras los tres calentamientos
        line.locator("input.reps").fill("6")
        line.locator("button.tick").click()
        page.click("#rest-ask >> text=No llego")
        shot(page, "18b-incompleta")
        synced(page)
        partial = [r for r in rows("Strength_Sets") if r["status"] == "partial" and r["exercise"] == "Press militar"]
        assert len(partial) == 1 and (partial[0]["reason"], partial[0]["reps"], partial[0]["plan_reps"], partial[0]["plan_kg"]) == ("peso", 6, 10, 40), partial
        page.click("text=Descartar")
        step("marca a mano: cargas según lo que buscas, fuentes, objetivo, entrenar y serie incompleta con motivo")

        nav(page, "home")
        page.click("#home-goal")
        page.fill("#mark-exercise", "Nadar crol"); page.locator("#mark-exercise").blur()
        page.fill("#mark-meters", "100"); page.fill("#mark-time", "1:20")
        page.fill("#mark-date", (TODAY + datetime.timedelta(days=90)).isoformat())
        page.click("#save-mark")
        page.locator("#plan-week .row-hit", has_text="Test de nado").click()
        expect(page.locator("section[data-block='0']")).to_contain_text("300 m")
        page.locator("input.test").nth(0).fill("6:40")
        page.locator("input.test").nth(1).fill("3:06")
        for i in (0, 1, 2, 3, 4):
            page.locator(f"section[data-block='{i}'] [role=group] >> text=Hecho").first.click()
        page.locator("section[data-block='4'] >> text=A medias").click()
        page.fill("section[data-block='4'] input[inputmode=numeric]", "50")
        page.click("section[data-block='4'] >> text=Sin tiempo")
        page.fill("#total-time", "35")
        shot(page, "20-sesion-nado", full=True)
        page.click("#save-checklist")
        expect(page.locator("#toast")).to_contain_text("marcas guardadas")
        synced(page)
        swim = next(r for r in rows("Runs") if r["type"] == "swim")
        assert swim["distance_m"] == 1150 and swim["duration_s"] == 2100 and "sin tiempo" in swim["notes"], swim
        assert sorted(r["meters"] for r in rows("Marks") if r["role"] == "mark" and r["exercise"] == "Nadar crol") == [200, 400]
        page.locator("#home-goals .row-hit", has_text="Nadar").click()
        expect(page.locator("#plan-week")).to_contain_text("Ritmo crítico a crol")
        shot(page, "21-objetivo-nado", full=True)
        step("objetivo de natación: test en directo, marcas guardadas y plan con tus ritmos")
        nav(page, "home")
        page.click("#home-guides")
        expect(page.locator("#guides li")).to_have_count(10)
        page.locator("#guides .row-hit", has_text="Sentadilla").click()
        expect(page.locator("svg.figure")).to_be_visible()
        page.fill("#figure-pos", "100")
        page.click("#figure-wrong")
        expect(page.locator("main")).to_contain_text("Comprueba tu técnica")
        page.set_input_files("#video-file", {"name": "yo.webm", "mimeType": "video/webm", "buffer": clip(page)})
        expect(page.locator("#my-video")).to_be_visible()
        until(page, "document.querySelector('#my-video').readyState >= 1")
        page.click("#analyze")  # el detector se carga con la CSP de producción; en este vídeo no hay nadie
        expect(page.locator("#analysis-fail")).to_contain_text("No te veo bien", timeout=180000)
        shot(page, "22-tutorial", full=True)
        page.click("text=Todos los tutoriales")
        page.click("#go-bodyfat")
        page.fill("#fat-height", "178")
        page.fill("#fat-neck", "38")
        page.fill("#fat-waist", "54")
        expect(page.get_by_text("no cuadra con 178 cm")).to_be_visible()
        page.fill("#fat-waist", "85")
        expect(page.locator("#fat-result")).to_contain_text("16,5 %")
        shot(page, "23-grasa", full=True)
        page.click("#save-fat")
        expect(page.locator("#toast")).to_contain_text("Guardado")
        synced(page)
        assert any(r.get("fat_pct") == 16.5 and r.get("neck_cm") == 38 for r in rows("Body_Metrics")), rows("Body_Metrics")
        nav(page, "progress"); tab(page, "weight")
        expect(page.locator("#tape")).to_contain_text("38 cm")
        page.click("summary"); page.fill("#chest_cm", "101")
        nav(page, "home"); nav(page, "progress")
        expect(page.locator("#chest_cm")).to_have_value("101")  # escrito y sin guardar: no se pierde
        page.fill("#chest_cm", "")
        shot(page, "23b-medidas", full=True)
        nav(page, "home")
        page.click("#free")
        add_exercise(page, "Sentadilla")
        page.locator("[aria-label='Opciones de Sentadilla']").click()
        page.click("#how-to")
        expect(page.locator("#howto")).to_contain_text("Errores frecuentes")
        page.click("#howto-full")
        expect(page.locator("#howto")).to_have_count(0)
        expect(page.get_by_role("heading", name="Sentadilla")).to_be_visible()
        page.click("text=Tienes un entreno a medias. Continuar")
        page.click("text=Descartar")
        step("tutoriales con figura y vídeo propio, detector de postura cargado, grasa corporal y ayuda desde el entreno")

        page.click("#me")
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

        # Silencio y destellos: con música puesta no suena nada y el aviso se ve.
        ctx.add_init_script("""window.__sonidos = 0;
const Audio_ = window.AudioContext; window.AudioContext = class extends Audio_ { constructor() { super(); window.__sonidos++; } };
const decir = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = (u) => { window.__sonidos++; decir(u); };""")
        page.reload()
        expect(page.locator("#mute")).to_have_attribute("aria-label", "Silenciar la app")
        page.click("#mute")
        expect(page.locator("#mute")).to_have_attribute("aria-label", "Activar el sonido")
        expect(page.locator("#flash strong")).to_have_text("En silencio")
        assert page.evaluate("document.querySelector('#flash').getAnimations().length") == 1
        page.click("#flash")
        expect(page.locator("#flash")).to_be_hidden()
        page.reload()
        expect(page.locator("#mute")).to_have_attribute("aria-label", "Activar el sonido")
        page.evaluate("window.__sonidos = 0")
        nav(page, "train"); tab(page, "home")
        page.locator("#circuits .row-hit").first.click()
        page.click("#start-circuit")
        page.click("#play")
        expect(page.locator("#flash[data-kind=rest]")).to_contain_text("Prepárate")
        shot(page, "30-aviso-preparate")
        page.click("#flash")
        page.click("#skip")
        expect(page.locator("#flash[data-kind=go]")).to_be_visible()
        shot(page, "31-aviso-trabajo")
        page.click("#flash"); page.click("#stop")
        nav(page, "home"); page.click("#free")
        add_exercise(page, "Sentadilla")
        page.clock.install()  # para no esperar el descanso entero
        mark_set(page, "Sentadilla", "60", "8")
        expect(page.locator("#rest-mute")).to_have_attribute("aria-label", "Activar el sonido")
        shot(page, "32-descanso-silencio")
        for _ in range(600):
            page.clock.run_for(500)
            if page.locator("#flash").is_visible():
                break
        expect(page.locator("#flash[data-kind=go]")).to_contain_text("Descanso terminado")
        shot(page, "32b-descanso-terminado")
        assert page.evaluate("window.__sonidos") == 0, "ha sonado estando en silencio"
        page.clock.run_for(3000)
        expect(page.locator("#flash")).to_be_hidden()
        page.click("#mute")
        expect(page.locator("#mute")).to_have_attribute("aria-label", "Silenciar la app")
        assert page.evaluate("window.__sonidos") > 0
        page.click("text=Descartar")
        step("silencio: ni pitidos ni voz, destellos por color en la sesión guiada y al acabar el descanso")

        nav(page, "train"); tab(page, "home")
        page.locator("#circuits .row-hit", has_text="Calistenia básica").click()
        page.click("#start-circuit")
        page.click("#play")
        page.click("#skip")
        expect(page.locator("#step")).to_have_text("Flexiones inclinadas")
        page.clock.run_for(42000)
        expect(page.locator("#rec h3")).to_have_text("Flexiones inclinadas")
        page.fill("#rec-value", "14")
        shot(page, "34-apuntar-en-descanso")
        page.click("#rec-change")
        page.locator("#similar").get_by_role("button", name="Flexiones", exact=True).click()
        expect(page.locator("#rec h3")).to_have_text("Flexiones")
        expect(page.locator("#rec-value")).to_have_value("14")
        page.click("#stop")
        expect(page.locator("[data-record='Flexiones'] .rounds input").first).to_have_value("14")
        shot(page, "35-terminado-reps", full=True)
        page.click("#save-session")
        expect(page.locator("#toast")).to_contain_text("Sesión guardada")
        synced(page)
        row_when(page, "Strength_Sets", lambda r: r["exercise"] == "Flexiones" and str(r["reps"]) == "14")
        step("en casa: reps apuntadas en el descanso y cambio por un ejercicio parecido")

        nav(page, "home")
        expect(page.locator("#record-card")).to_be_visible()
        shot(page, "36-apunta-lo-hecho")
        page.click("#record-open")
        page.locator("[data-record='Burpees'] .rounds input").first.fill("12")
        page.locator("[data-record='Burpees'] button", has_text="Cambiar").click()
        page.locator("#similar").get_by_role("button", name="Burpees sin salto", exact=True).click()
        expect(page.locator("[data-record='Burpees sin salto'] .rounds input").first).to_have_value("12")
        shot(page, "37-apuntar-despues", full=True)
        page.click("#save-record")
        expect(page.locator("#toast")).to_contain_text("Apuntado")
        synced(page)
        row_when(page, "Strength_Sets", lambda r: r["exercise"] == "Burpees sin salto" and str(r["reps"]) == "12")
        page.locator("#history .row-hit", has_text="Quema total").first.click()
        expect(page.locator("#sheet")).to_contain_text("12 reps")
        page.click("#sheet [aria-label=Cerrar]")
        nav(page, "home")
        expect(page.locator("#record-card")).to_have_count(0)
        step("una sesión ya guardada se puede apuntar después y sale en el historial")

        # Modo demo, como en GitHub Pages: copia desde «Safari» y restaurada en la app instalada.
        web = "https://arquiforma.github.io/Fitness/"
        kinds = {".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".webmanifest": "application/manifest+json", ".png": "image/png"}

        def local(route):
            file = ROOT / (route.request.url.removeprefix(web).split("?")[0] or "index.html")
            if not file.is_file():
                return route.fulfill(status=404, body="")
            route.fulfill(body=file.read_bytes(), content_type=kinds.get(file.suffix, "application/octet-stream"))

        def demo(script="", **extra):
            c = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, service_workers="block", accept_downloads=True, **extra)
            c.route(web + "**", local)
            c.add_init_script(script)
            p = c.new_page()
            p.errors = []
            p.on("pageerror", lambda e: p.errors.append(str(e)))
            p.on("console", lambda m: m.type == "error" and p.errors.append(m.text))
            p.on("dialog", lambda d: d.accept())
            p.goto(web)
            return c, p

        safari_ctx, safari = demo(reduced_motion="reduce")
        safari.click("#install-how")
        expect(safari.locator("#sheet")).to_contain_text("Añadir a pantalla de inicio")
        shot(safari, "33-instalar")
        safari.click("#sheet [aria-label=Cerrar]")
        safari.click("#free")
        add_exercise(safari, "Sentadilla")
        mark_set(safari, "Sentadilla", "70", "8")
        safari.click("#rest-skip")
        safari.click("#me")
        safari.fill("#injuries", "Rodilla derecha")
        safari.click("#save-profile")
        safari.click("#test-alert")
        expect(safari.locator("#flash")).to_contain_text("Así te aviso")
        assert safari.evaluate("document.querySelector('#flash').getAnimations().length") == 0  # movimiento reducido: color fijo
        safari.click("#flash")
        shot(safari, "34-avisos", full=True)
        with safari.expect_download() as saved:
            safari.click("#export-json")
        copy = saved.value.path()
        nav(safari, "home")
        safari.click("#install-no")
        safari.reload()
        expect(safari.locator("#start-today")).to_be_visible()
        expect(safari.locator("#install-card")).to_have_count(0)

        app_ctx, app = demo("Object.defineProperty(navigator, 'standalone', { value: true });")
        expect(app.locator("#restore-card")).to_be_visible()
        expect(app.locator("#install-card")).to_have_count(0)
        shot(app, "35-app-vacia")
        app.set_input_files("#restore-file", files={"name": "otra.json", "mimeType": "application/json", "buffer": b"{}"})
        expect(app.locator("#toast")).to_contain_text("no es una copia")
        app.set_input_files("#restore-file", files={"name": "vacia.json", "mimeType": "application/json", "buffer": b'{"sets": []}'})
        expect(app.locator("#load-result")).to_contain_text("Cópiala desde el sitio")
        app.click("#sheet [aria-label=Cerrar]")
        app.set_input_files("#restore-file", copy)
        expect(app.locator("#load-result")).to_contain_text("1 serie")
        app.click("#sheet [aria-label=Cerrar]")
        expect(app.locator("#restore-card")).to_have_count(0)
        app.reload()
        nav(app, "progress")
        expect(app.locator("#history")).to_be_visible()
        app.click("#me")
        expect(app.locator("#injuries")).to_have_value("Rodilla derecha")
        app.set_input_files("#restore-file", copy)
        expect(app.locator("#sheet")).to_contain_text("Ya tenías todo")
        app.click("#sheet [aria-label=Cerrar]")
        expect(app.locator("#sync")).to_be_hidden()  # sin usuarios ni modo demo

        # Lo normal en el iPhone: copiar en Safari y pegar en el icono, sin archivos.
        for c in (safari_ctx, app_ctx):
            c.grant_permissions(["clipboard-read", "clipboard-write"], origin="https://arquiforma.github.io")
        safari.click("#me"); safari.click("#copy-data")
        expect(safari.locator("#copied")).to_contain_text("Pegar mis datos")
        other_ctx, fresh = demo("Object.defineProperty(navigator, 'standalone', { value: true });")
        other_ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin="https://arquiforma.github.io")
        expect(fresh.locator("#restore-card")).to_be_visible()
        shot(fresh, "35b-pegar")
        fresh.click("#restore-card #paste-data")
        expect(fresh.locator("#load-result")).to_contain_text("1 serie")
        fresh.click("#sheet [aria-label=Cerrar]")
        fresh.click("#me")
        expect(fresh.locator("#injuries")).to_have_value("Rodilla derecha")
        fresh.evaluate("navigator.clipboard.writeText('hola')")
        fresh.click("#paste-data")
        expect(fresh.locator("#paste-error")).to_contain_text("no vale")
        fresh.fill("#clip-in", pathlib.Path(copy).read_text())
        fresh.click("#clip-load")
        expect(fresh.locator("#sheet")).to_contain_text("Ya tenías todo")

        # Botón de actualizar: solo sale si lo publicado es más nuevo que lo abierto.
        expect(fresh.locator("#update")).to_be_hidden()
        other_ctx.route(web + "version.json*", lambda r: r.fulfill(body='{"version": "nueva"}', content_type="application/json"))
        fresh.reload()
        expect(fresh.locator("#update")).to_be_visible()
        shot(fresh, "35c-actualizar")
        with fresh.expect_navigation():
            fresh.click("#update")
        for p in (safari, app, fresh):
            assert not p.errors, p.errors
        step("sin demo: copiar y pegar entre Safari y el icono, copia en archivo y botón de actualizar")

        page.click("#me")
        page.click("text=Borrar mi cuenta")
        page.fill("#confirm-delete", "BORRAR")
        page.click("text=Borrar definitivamente")
        expect(page.locator("#gbtn")).to_be_visible()
        assert not any(rows(t) for t in ("Strength_Sets", "Body_Metrics", "Runs", "Routines", "Nutrition_Logs", "Marks"))
        assert len(rows("Users_Meta")) == 1
        step("borrado de cuenta elimina sus filas y conserva las del otro")

        # Test inicial con la rodilla operada: nivel, plan con saltos, en qué se basa y dolor.
        nav(other, "home")
        other.click("#start-test")
        other.click("text=Hombre"); other.fill("#born", "2001"); other.fill("#height", "178")
        other.select_option("#goal", "atleta"); other.check("input[value=gimnasio]")
        other.click("#next")
        other.click("text=Entreno ahora"); other.click("#next")
        other.select_option("#limit-rodilla_d", "op"); other.check("#balance")
        nav(other, "home"); other.click("text=Test a medias. Continuar")  # no se pierde al salir
        expect(other.locator("#limit-rodilla_d")).to_have_value("op")
        other.click("#next")
        expect(other.locator("[data-test=legR]")).to_be_visible()
        expect(other.locator("[data-test=squat]")).to_have_count(0)
        for key, value in (("push", "22"), ("plank", "75"), ("pull", "2"), ("legL", "14"), ("legR", "13"), ("run", "2100")):
            other.fill(f"#test-{key}", value)
        shot(other, "24-test", full=True)
        other.click("#next")
        expect(other.locator("#levels .block")).to_have_count(5)
        expect(other.locator("#jumps")).to_contain_text("nivel 1")
        clean(other); shot(other, "25-nivel", full=True)
        other.click("#see-plan")
        expect(other.locator("#start-test")).to_have_count(0)
        shot(other, "26-hoy", full=True)
        other.click("#start-today")
        hops = other.locator("section[data-exercise='Saltitos de tobillo']")
        expect(hops).to_be_visible()
        other.locator("main .why").first.click()
        expect(other.locator("#sheet")).to_contain_text("Davies")
        other.click("#sheet [aria-label=Cerrar]")
        clean(other); shot(other, "27-saltos")
        mark_set(other, "Saltitos de tobillo", "", "20")
        if other.locator("#rest").is_visible():
            other.click("#rest-skip")
        other.click("#finish"); other.click("#finish-anyway")
        other.locator("#sheet .pain .chips button").nth(7).click()
        expect(other.locator("#sheet .pain")).to_contain_text("Demasiado")
        shot(other, "28-dolor")
        synced(other)
        row_when(other, "Readiness_Logs", lambda r: r.get("pain") == 7 and r.get("area") == "rodilla_d")
        other.click("#sheet [aria-label=Cerrar]")
        expect(other.locator("main")).to_contain_text("Con dolor")
        nav(other, "train"); tab(other, "home")
        other.click("#plyo .row-hit")
        expect(other.locator("#plyo-why")).to_contain_text("con dolor o hinchazón no se salta")
        other.click("#sheet [aria-label=Cerrar]")
        step("test inicial: se retoma, puntúa, adapta el plan, saltos con base, dolor apuntado y saltos bloqueados")

        nav(other, "home"); other.click("#open-plan")
        tabs = other.locator("#plan-weeks [role=tab]")
        expect(tabs).to_have_count(5)  # tras el test, el bloque de 5 semanas
        expect(other.locator("[data-session]").first).to_contain_text("Por qué:")
        shot(other, "60-plan", full=True)
        tabs.last.click()
        expect(tabs.last).to_have_attribute("aria-selected", "true")
        expect(other.locator("#plan-summary")).to_contain_text("descarga")
        shot(other, "61-plan-descarga")
        other.locator("[data-session] button.exname").first.click()
        expect(other.locator("#howto")).to_contain_text("Cómo se hace")
        other.keyboard.press("Escape")
        expect(other.locator("#howto")).to_have_count(0)
        step("mi plan: las semanas en gráfico, cada día con su porqué y las fichas a un toque")

        nav(other, "home"); other.click("#free")
        add_exercise(other, "Press banca")
        mark_set(other, "Press banca", "40", "8")
        nav(other, "home"); other.click("#free")  # empezar otro sin terminar: lo apuntado se queda
        expect(other.locator("section.ex")).to_have_count(0)
        other.click("text=Descartar")
        synced(other)
        assert any(r.get("exercise") == "Press banca" for r in rows("Strength_Sets")), rows("Strength_Sets")
        step("empezar otro entreno no borra las series apuntadas")

        # Rutina según objetivo: lugares propios, ajustes de hoy, cambios a mano y correcciones.
        ana_ctx, ana = open_app(browser, "ana@example.com")
        consent(ana)
        ana.click("#me")
        ana.select_option("#goal", "atleta"); ana.fill("#days", "7")
        ana.fill("#place-name", "Parque"); ana.click("#add-place")
        park = ana.locator("[data-place=Parque]")
        park.get_by_role("button", name="Barra de dominadas o paralelas").click()
        expect(park.locator("summary")).to_contain_text("barra de dominadas")
        ana.locator("[data-place='Gimnasio completo'] input[type=checkbox]").check()
        shot(ana, "40-lugares", full=True)
        ana.click("#save-profile")
        expect(ana.locator("#toast")).to_contain_text("Perfil guardado")
        saved = json.loads(row_when(ana, "Users_Meta", lambda r: r.get("email") == "ana@example.com" and r.get("places"))["places"])
        assert saved[-1] == {"id": "", "n": "Parque", "on": True, "g": ["barrafija"]}, saved

        nav(ana, "home")
        card = ana.locator("#today-card")
        expect(card.locator("#today-list li").first).to_be_visible()
        expect(ana.locator("#goal-card h3")).to_contain_text("Atleta")
        shot(ana, "41-hoy-objetivo", full=True)
        plan = card.locator("#today-list").inner_text()
        ana.click("#adjust-today"); shot(ana, "42-ajustar")
        ana.locator("#short").get_by_role("button", name="15 min").click()
        expect(card.locator("h3")).to_contain_text("(15 min)")
        assert card.locator("#today-list").inner_text() != plan
        ana.click("#adjust-today"); ana.click("#variant-clear")
        expect(card.locator("h3")).not_to_contain_text("min)")
        ana.click("#adjust-today"); ana.click("#sick")
        ana.click("#sick-rest")
        expect(card.locator("h3")).to_have_text("Hoy descansa")
        row_when(ana, "Readiness_Logs", lambda r: r.get("note") == "enfermo")
        ana.click("#better")
        expect(card.locator("h3")).to_contain_text("(prueba suave)")
        ana.click("#adjust-today"); ana.click("#variant-clear")
        step("hoy: se ve lo que toca, versión de 15 minutos, enfermo y vuelta suave")

        ana.click("#adjust-today"); ana.click("text=Cambiar series, reps o minutos")
        first = ana.locator("#editor [data-item]").first
        name = first.get_attribute("data-item")
        first.locator("input.sets").fill("5")
        shot(ana, "43-editar", full=True)
        ana.click("#edit-keep")
        expect(card.locator("#today-list")).to_contain_text(f"{name} 5×")
        row_when(ana, "Users_Meta", lambda r: r.get("email") == "ana@example.com" and name in str(r.get("plan_edits")))

        nav(ana, "home"); ana.click("#open-calendar")
        ana.locator(".cal-week li.today button").click()
        expect(ana.locator("#day-list")).to_contain_text(f"{name} 5×")
        expect(ana.locator("#day-edit")).to_be_visible()
        shot(ana, "44-dia")
        ana.click("#sheet [aria-label=Cerrar]")
        step("editar series y reps: se guarda para siempre y se ve en el calendario")

        nav(ana, "home"); ana.click("#compare-goals")
        expect(ana.locator("#sheet [data-goal]")).to_have_count(6)
        shot(ana, "45-comparar")
        ana.locator("#sheet [data-goal=fuerza] button").click()
        expect(ana.locator("#goal-card h3")).to_have_text("Ganar fuerza")
        step("objetivos: se comparan y el plan cambia al elegir otro")

        ana.click("#start-today")
        block = ana.locator("section[data-exercise]").first
        exercise = block.get_attribute("data-exercise")
        mark_set(ana, exercise, "20", "8")
        ana.click("#finish")
        if ana.locator("#finish-anyway").is_visible():
            ana.click("#finish-anyway")
        expect(ana.locator("#sheet")).to_contain_text("Entreno guardado")
        ana.click("#sheet [aria-label=Cerrar]")
        synced(ana)
        nav(ana, "progress")
        ana.locator("#history .row-hit").first.click()
        ana.click("#fix-sets")
        ana.locator(f"[data-fix='{exercise}'] input.fix-reps").first.fill("11")
        shot(ana, "46-corregir")
        ana.click("#fix-save")
        expect(ana.locator("#toast")).to_contain_text("Corregido")
        synced(ana)
        row_when(ana, "Strength_Sets", lambda r: r.get("exercise") == exercise and r.get("reps") == 11)
        step("historial: las repeticiones apuntadas se pueden corregir")

        nav(ana, "home"); ana.click("#open-calendar")
        ana.click("[aria-label='Semana siguiente']")
        walk = ana.locator(".cal-week li button", has_text="Caminata").first
        walk.click()
        ana.click("#day-warmup")
        expect(ana.locator("#sheet .warm-list li").first).to_be_visible()
        expect(ana.locator("#sheet .warm-list")).not_to_contain_text("Trota")  # para andar no hace falta trotar
        shot(ana, "52-calentamiento-caminata")
        ana.click("#sheet [aria-label=Cerrar]")
        walk.click(); ana.click("#day-edit")
        ana.locator("#editor input.block-time").first.fill("50")
        shot(ana, "47-editar-tiempo")
        ana.click("#edit-day")
        expect(ana.locator("#toast")).to_contain_text("Guardado para ese día")
        walk.click()
        expect(ana.locator("#day-list")).to_contain_text("50:00")
        ana.click("#sheet [aria-label=Cerrar]")
        circuit = ana.locator(".cal-week li button", has_text="Circuito").first
        circuit.click(); ana.click("#day-edit")
        ana.fill("#edit-rounds", "2")
        shot(ana, "48-editar-circuito", full=True)
        ana.click("#edit-day")
        circuit.click()
        expect(ana.locator("#day-list")).to_contain_text("2 rondas")
        ana.click("#sheet [aria-label=Cerrar]")
        nav(ana, "home"); ana.click("#adjust-today"); ana.click("#sore")
        ana.select_option("#pain-area", "rodilla_d"); ana.click("#pain-some")
        expect(ana.locator("#toast")).to_contain_text("Hoy en suave")
        row_when(ana, "Readiness_Logs", lambda r: r.get("pain") == 4 and r.get("area") == "rodilla_d")
        step("tiempos y rondas editables por día; una molestia leve pone la sesión en suave")

        nav(ana, "home"); ana.click("#week-days")
        expect(ana.locator("#sheet [data-days]")).to_have_count(7)
        shot(ana, "49-dias-semana")
        ana.click("#sheet [data-days='4']")
        expect(ana.locator("#week-days")).to_contain_text("4 días")
        row_when(ana, "Users_Meta", lambda r: r.get("email") == "ana@example.com" and "4" in str(r.get("week_days")))
        step("una semana con más o menos días: el plan se rehace solo esa semana")

        live = lambda: len([r for r in rows("Strength_Sets") if r.get("exercise") == exercise])
        nav(ana, "progress"); ana.click("text=Marcas")
        ana.locator("#marks .row-hit", has_text=exercise).first.click()
        entries = ana.locator("#entries > li", has_text="de un entreno")
        expect(entries.first).to_be_visible()
        before, sent = entries.count(), live()
        entries.first.get_by_role("button", name="Borrar").click()
        expect(entries).to_have_count(before - 1)
        synced(ana)
        for _ in range(50):
            if live() == sent - 1:
                break
            ana.wait_for_timeout(200)
        assert live() == sent - 1, (sent, live())
        step("en una marca se puede borrar también la serie que viene de un entreno")

        nav(ana, "home"); ana.click("#free")
        ana.click("#add-exercise")
        ana.locator("#sheet .row-hit").filter(has=ana.get_by_text("Press militar", exact=True)).click()
        ana.fill("#search", "Curl del abuelo")
        ana.locator("#sheet .row-hit", has_text="Crear «Curl del abuelo»").click()
        expect(ana.locator("#pick-add")).to_have_text("Añadir 2 ejercicios")
        shot(ana, "53-elegir-varios")
        ana.fill("#search", "")
        ana.get_by_role("button", name="Cómo se hace: Press banca", exact=True).click()
        expect(ana.locator("#howto")).to_contain_text("Press banca")
        ana.keyboard.press("Escape")
        expect(ana.locator("#howto")).to_have_count(0)
        expect(ana.locator("#pick-add")).to_have_text("Añadir 2 ejercicios")  # mirar la ficha no elige nada
        ana.click("#pick-add")
        expect(ana.locator("section[data-exercise='Press militar']")).to_have_count(1)
        expect(ana.locator("section[data-exercise='Curl del abuelo']")).to_have_count(1)
        shot(ana, "54-calentamiento-entreno")
        step("al añadir se marcan varios ejercicios a la vez y se crean los que faltan")

        nav(ana, "home"); ana.click("#open-meta")
        expect(ana.locator("#title")).to_have_text("Tu meta")
        # Marine depende del sexo y la edad: si faltan, se piden en vez de inventarlos.
        expect(ana.locator("#main")).to_contain_text("hacen falta tu sexo")
        ana.click("text=Completar mi perfil")
        ana.select_option("#sex", "m"); ana.fill("#born", "1996"); ana.click("#save-profile")
        expect(ana.locator("#toast")).to_contain_text("Perfil guardado")
        nav(ana, "home"); ana.click("#open-meta")
        expect(ana.locator("#meta-hero .radar polygon.you")).to_have_count(1)
        ana.click(".segmented [data-tab=marine]")
        expect(ana.locator("[data-test=plank]")).to_contain_text("3:45")
        shot(ana, "55-meta-marine", full=True)
        ana.click(".segmented [data-tab=seal]")
        expect(ana.locator("[data-test=swim]")).to_contain_text("Sin marca")
        ana.locator("[data-test=sit2] button").click()
        expect(ana.locator("#mark-exercise")).to_have_value("Abdominales en 2 minutos")
        ana.fill("#mark-reps", "30"); ana.click("#save-mark")
        expect(ana.locator("[data-test=sit2]")).to_contain_text("Te faltan 20")
        expect(ana.locator("#title")).to_have_text("Tu meta")  # al guardar se sigue en la meta
        synced(ana)
        row_when(ana, "Marks", lambda r: r.get("exercise") == "Abdominales en 2 minutos" and r.get("reps") == 30)
        ana.click(".segmented [data-tab=swat]")
        ana.locator("[data-test=jump] button").click()
        ana.fill("#jump-cm", "45"); ana.click("#save-jump")
        expect(ana.locator("[data-test=jump]")).to_contain_text("45 cm")
        shot(ana, "56-meta-swat", full=True)
        ana.click(".segmented [data-tab=forma]")
        expect(ana.locator("#meta-hero")).to_contain_text("Excelente")
        shot(ana, "57-meta-forma", full=True)
        step("tu meta: marine, SWAT, SEAL y en forma con tus marcas, lo que falta y apuntar desde ahí")

        nav(ana, "home"); ana.click("#home-guides")
        ana.fill("#how-search", "goblet")
        ana.locator("#all-exercises [data-how='Sentadilla goblet'] button").click()
        expect(ana.locator("#howto")).to_contain_text("Errores frecuentes")
        expect(ana.locator("#howto .figure")).to_have_count(1)
        shot(ana, "58-ficha")
        ana.click("#howto [aria-label='Cerrar ficha']")
        expect(ana.locator("#howto")).to_have_count(0)
        nav(ana, "home")
        ana.click("text=Tienes un entreno a medias. Continuar")
        section = ana.locator("section[data-exercise]").first
        section.locator("h3 button.exname").click()
        expect(ana.locator("#howto")).to_contain_text("Cómo se hace")
        shot(ana, "59-ficha-entreno")
        ana.click("#howto [aria-label='Cerrar ficha']")
        expect(section).to_be_visible()
        step("tocar un ejercicio enseña su ficha con figura, sin salir del entreno")
        assert not ana.errors, ana.errors

        # Día de descanso: alguien nuevo que no ha elegido entrenar hoy.
        luis_ctx, luis = open_app(browser, "luis@example.com")
        consent(luis)
        week = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
        luis.click("#open-calendar")
        now = datetime.date.today().weekday()
        today_chip = luis.locator(f".chips.days [aria-label={week[now]}]")
        expect(today_chip).to_be_visible()
        if today_chip.get_attribute("aria-pressed") != "true":  # hoy fuera: se cambia el de mañana
            today_chip = luis.locator(f".chips.days [aria-label={week[(now + 1) % 7]}]")
        today_chip.click()
        row_when(luis, "Users_Meta", lambda r: r.get("email") == "luis@example.com" and str(r.get("weekdays")) != "")
        nav(luis, "home")
        card = luis.locator("#daily-card")
        expect(card).to_contain_text("Descanso activo")
        expect(card).to_contain_text("0 de 7000 pasos")
        luis.fill("#steps-input", "abc"); luis.click("#save-steps")
        expect(luis.locator("#toast")).to_contain_text("Escribe los pasos")
        luis.fill("#steps-input", "7.400"); luis.click("#save-steps")
        expect(card).to_contain_text("meta cumplida")
        expect(card).to_contain_text("en 1 de los últimos 7 días")
        luis.fill("#steps-input", "7600"); luis.click("#save-steps")  # se corrige el mismo apunte
        expect(card).to_contain_text("7600 pasos")
        luis.click("#daily-card summary")
        expect(card).to_contain_text("Actividad: 0 de 150 min")
        shot(luis, "64-descanso", full=True)
        luis.click("#mobility")
        expect(luis.locator("#step")).to_contain_text("Gato y camello")
        luis.click("#play")
        luis.evaluate("() => { const real = Date.now.bind(Date); Date.now = () => real() + 15 * 60e3; }")  # pasan los 10 minutos
        expect(luis.locator("main h2")).to_have_text("Movilidad hecha")
        luis.click("#mobility-back")
        expect(luis.locator("#mobility-done")).to_be_visible()
        synced(luis)
        days = [r for r in rows("Readiness_Logs") if r.get("steps")]
        assert len(days) == 1 and days[0]["steps"] == 7600 and days[0]["mobility_min"] >= 1, days
        assert not [r for r in rows("Sessions") if r.get("title") == "Movilidad"], "la movilidad no cuenta como entreno"
        assert not luis.errors, luis.errors
        step("día de descanso: pasos con su meta, movilidad guiada apuntada y sin contar como entreno")

        for p in (page, other):
            assert not p.errors, p.errors
        step("sin errores de consola ni violaciones de CSP")
        browser.close()
finally:
    server.terminate()
print("capturas en", SHOTS)
