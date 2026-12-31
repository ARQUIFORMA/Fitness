"""Prueba de extremo a extremo en Chromium móvil. Desde la raíz: python3 _tests/e2e.py"""
import json, os, pathlib, subprocess, tempfile, time, datetime
from playwright.sync_api import sync_playwright, expect

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIR = tempfile.mkdtemp(prefix="fitness-e2e-")
URL = "http://localhost:8765/"
SHOTS = pathlib.Path(os.environ.get("SHOTS", DIR))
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
    data = json.loads(pathlib.Path(f"{DIR}/sheet.json").read_text())
    return data["tabs"].get(tab, {"rows": []})["rows"][1:]


def open_app(browser, email, scheme="light"):
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, color_scheme=scheme, accept_downloads=True)
    ctx.route("https://accounts.google.com/gsi/client", lambda r: r.fulfill(body=GIS, content_type="text/javascript"))
    ctx.add_init_script(f"window.__email='{email}'")
    page = ctx.new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and page.errors.append(m.text))
    page.on("dialog", lambda d: d.accept())
    page.goto(URL)
    page.click("#gbtn")
    return ctx, page


def consent(page):
    page.check("#consent")
    page.click("#accept")
    expect(page.locator("#exercise")).to_be_visible()


def add_set(page, weight, reps):
    before = page.locator("#today li").count()
    page.fill("#weight", weight)
    page.fill("#reps", reps)
    page.click("#save-set")
    expect(page.locator("#today li")).to_have_count(before + 1)


def step(msg):
    print("ok   ", msg, flush=True)


server = serve()
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx, page = open_app(browser, "javi@example.com")
        consent(page)
        step("login con ID token firmado, consentimiento y CSP de producción")

        add_set(page, "80", "8")
        expect(page.locator("#sync")).to_have_text("✓ Sincronizado")
        assert len(rows("Strength_Sets")) == 1
        step("serie guardada y escrita en la hoja")
        page.screenshot(path=str(SHOTS / "1-gym.png"))

        page.evaluate("navigator.serviceWorker.ready.then(() => 1)")
        time.sleep(1)
        server.terminate(); server.wait()
        add_set(page, "82,5", "6")
        add_set(page, "82,5", "5")
        expect(page.locator("#sync")).to_contain_text("2 pendientes")
        page.reload()
        expect(page.locator("#today li")).to_have_count(3)
        step("servidor caído: se registra, sobrevive a recargar (service worker + IndexedDB cifrada)")
        raw = page.evaluate("""async () => { const dbs = await indexedDB.databases();
            const db = await new Promise(r => { const o = indexedDB.open(dbs[0].name); o.onsuccess = () => r(o.result) });
            const all = await new Promise(r => { const g = db.transaction('records').objectStore('records').getAll(); g.onsuccess = () => r(g.result) });
            return all.map(x => new TextDecoder().decode(x.blob)).join('') }""")
        assert "Sentadilla" not in raw and "weight_kg" not in raw
        step("los registros locales están cifrados en disco")

        server = serve()
        expect(page.locator("#sync")).to_have_text("✓ Sincronizado", timeout=40000)
        assert len(rows("Strength_Sets")) == 3, rows("Strength_Sets")
        step("vuelve el servidor: sincroniza solo, 3 series, sin duplicados")

        page.click("nav >> text=HYROX")
        page.select_option("#to", "2")
        page.click("#start")
        for i in range(4):
            expect(page.locator("#next")).to_be_visible()
            time.sleep(0.3)
            if i == 2:
                page.reload(); page.click("nav >> text=HYROX")
                page.screenshot(path=str(SHOTS / "2-hyrox.png"))
            text = page.locator("p.muted").first.inner_text()
            page.click("#next")
            if i < 3:
                expect(page.locator("p.muted").first).not_to_have_text(text)
        expect(page.locator("text=Parcial 1–2")).to_be_visible()
        expect(page.locator("#sync")).to_have_text("✓ Sincronizado")
        assert len(rows("Hyrox_Splits")) == 4
        step("simulacro parcial (sobrevive a recargar) con 4 parciales guardados")

        page.click("nav >> text=Peso")
        page.fill("#bw", "870")
        page.click("#save-body")
        expect(page.locator("#toast")).to_contain_text("fuera de rango")
        yesterday = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
        page.fill("#date", yesterday); page.fill("#bw", "87"); page.click("#save-body")
        expect(page.locator("main li[data-id]")).to_have_count(1)
        page.fill("#bw", "87,4"); page.click("#save-body")
        expect(page.locator("main svg")).to_be_visible()
        page.fill("#bw", "87,2"); page.click("#save-body")
        expect(page.locator("#sync")).to_have_text("✓ Sincronizado")
        assert len(rows("Body_Metrics")) == 2
        step("errata de 870 kg bloqueada; un pesaje por día; gráfica de tendencia")

        page.click("nav >> text=Perfil")
        page.select_option("#goal", "hyrox")
        page.click("#save-profile")
        expect(page.locator("#toast")).to_contain_text("Perfil guardado")
        with page.expect_download() as d:
            page.click("#export-json")
        export = json.loads(pathlib.Path(d.value.path()).read_text())
        assert len(export["sets"]) == 3 and export["profile"]["goal"] == "hyrox"
        step("perfil guardado y exportación JSON completa")
        page.select_option("#theme", "dark")
        page.click("nav >> text=Peso")
        expect(page.locator("main svg")).to_be_visible()
        page.screenshot(path=str(SHOTS / "3-peso-oscuro.png"))

        other_ctx, other = open_app(browser, "amigo@example.com", "dark")
        consent(other)
        other.wait_for_timeout(1000)
        expect(other.locator("#today")).to_have_count(0)
        step("otro usuario no ve nada del primero")

        bad_ctx, bad = open_app(browser, "intruso@example.com")
        expect(bad.locator("#toast")).to_contain_text("no está invitada")
        step("cuenta no invitada rechazada")

        page.click("nav >> text=Perfil")
        page.click("text=Borrar mi cuenta")
        page.fill("#confirm-delete", "BORRAR")
        page.click("text=Borrar definitivamente")
        expect(page.locator("#gbtn")).to_be_visible()
        assert not rows("Strength_Sets") and not rows("Body_Metrics") and len(rows("Users_Meta")) == 1
        step("borrado de cuenta elimina sus filas y conserva las del otro")

        for p in (page, other):
            assert not p.errors, p.errors
        step("sin errores de consola ni violaciones de CSP")
        browser.close()
finally:
    server.terminate()
print("capturas en", SHOTS)
