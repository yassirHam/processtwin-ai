"""Desktop regression checks. Start Vite and pass its origin as the first argument."""
import sys
from playwright.sync_api import sync_playwright, expect

origin = sys.argv[1] if len(sys.argv)>1 else "http://localhost:5173"
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome",args=["--enable-unsafe-swiftshader"])
    p=browser.new_page(viewport=dict(width=1440,height=900))
    p.set_default_timeout(18000)
    errors=[]
    p.on("pageerror",lambda error:errors.append(str(error)))
    p.goto(origin)
    p.get_by_role("link",name="Open workspace").click()
    expect(p.locator(".shell")).to_be_visible()
    p.wait_for_selector(".overview")
    assert p.evaluate("scrollY===0")
    p.locator('.segmented__btn',has_text="Volume").click()
    expect(p.locator(".trend-description")).to_contain_text("Orders started")
    p.get_by_text("Late rate",exact=True).click()
    expect(p.locator(".trend-description")).to_contain_text("missed")
    p.get_by_text("Cycle time",exact=True).click()
    p.locator(".rail-toggle").click()
    expect(p.locator(".shell")).to_have_class("shell compact")
    p.locator(".rail-toggle").click()
    print("Hero and chart passed")
    p.locator(".rail-home").click()
    p.locator("nav button").nth(2).click()
    p.wait_for_function('!document.querySelector("video").paused')
    p.locator(".studio-open").click()
    p.wait_for_selector(".overview")
    assert p.evaluate("scrollY===0")
    print("Video entry passed")
    def fail(route):
        route.fulfill(status=503,body="Unavailable")
    for path,button in [("**/api/datasets","Retry connection"),("**/api/datasets/*/overview","Retry")]:
        p.route(path,fail)
        p.reload()
        p.wait_for_selector(".api-warning")
        p.unroute(path,fail)
        p.get_by_role("button",name=button,exact=True).click()
        p.wait_for_selector(".overview")
        print("Recovered",path)
    p.route("**/api/datasets",lambda route:route.fulfill(json=[]))
    p.reload()
    expect(p.get_by_role("button",name="Load sample log")).to_be_visible()
    p.unroute("**/api/datasets")
    p.reload()
    p.wait_for_selector(".overview")
    assert not errors,errors
    print("Empty log passed")
    browser.close()
