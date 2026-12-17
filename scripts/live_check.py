import os, json
from playwright.sync_api import sync_playwright

BASE = "https://y631582.github.io/rattibha"
OUT = "/downloads/rattibha"
errors, notes = [], []

def step(name, fn):
    try:
        fn(); print("OK", name, flush=True)
    except Exception as e:
        print("FAIL", name, type(e).__name__, str(e)[:160], flush=True)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True,
        args=["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"])
    ctx = browser.new_context(viewport={"width": 1440, "height": 950}, locale="ar-EG")
    page = ctx.new_page(); page.set_default_timeout(20000)
    page.on("console", lambda m: errors.append(f"{m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))

    step("welcome", lambda: (page.goto(BASE + "/", wait_until="load"), page.wait_for_timeout(1500),
                             page.screenshot(path=f"{OUT}/21-live-welcome.png")))
    print("h1:", page.inner_text("h1")[:60], flush=True)

    def signup():
        page.goto(f"{BASE}/auth?mode=signup", wait_until="load")
        page.fill('input[autocomplete="name"]', "يوسف")
        page.fill('input[type="email"]', "live.test@example.com")
        page.fill('input[type="password"]', "rattibha123")
        page.click('button[type="submit"]')
        page.wait_for_url(f"{BASE}/app", timeout=25000)
        page.wait_for_timeout(1200)
        page.screenshot(path=f"{OUT}/22-live-dashboard.png")
    step("signup live", signup)

    def project():
        page.goto(f"{BASE}/app/new", wait_until="load")
        page.fill('input[placeholder="مثال: أوضة نومي"]', "أوضة نومي")
        page.get_by_role("button", name="التالي").click(); page.wait_for_timeout(250)
        page.get_by_role("button", name="التالي").click(); page.wait_for_timeout(250)
        page.get_by_role("button", name="التالي").click(); page.wait_for_timeout(250)
        page.get_by_role("button", name="ضيف باب").click()
        page.wait_for_timeout(200)
        page.get_by_role("button", name="ضيف شباك").click()
        page.wait_for_timeout(300)
        page.get_by_role("button", name="ابدأ التصميم").click()
        page.wait_for_url("**/app/p/**", timeout=25000)
        page.wait_for_timeout(3000)
        print("editor url:", page.url, flush=True)
        page.locator('[data-testid="cat-bed-double"]').click()
        page.wait_for_timeout(600)
        page.get_by_role("button", name="رجوع للأثاث").click()
        page.wait_for_timeout(400)
        page.locator('[data-testid="cat-wardrobe"]').click()
        page.wait_for_timeout(500)
        page.get_by_role("button", name="رجوع للأثاث").click()
        page.wait_for_timeout(1500)
        page.screenshot(path=f"{OUT}/23-live-editor.png")
    step("project + editor live", project)
    url = page.url

    def reload_deep_link():
        page.reload(wait_until="load")
        page.wait_for_timeout(3000)
        page.screenshot(path=f"{OUT}/24-live-editor-reload.png")
        print("after reload url:", page.url, "canvas:", page.locator("canvas").count(), flush=True)
    step("deep link reload", reload_deep_link)

    browser.close()

print("URL:", url)
print("ERRORS:", json.dumps(errors[:12], ensure_ascii=False))
