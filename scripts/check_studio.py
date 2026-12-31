"""Three.js studio checks. Run against a local Django server."""
import argparse
import re
from playwright.sync_api import sync_playwright, expect


def verify(browser, url, width):
    page = browser.new_page(viewport={"width": width, "height": 820},
                            has_touch=width < 700, reduced_motion="reduce")
    page.set_default_timeout(30000)
    page.add_init_script("""Object.defineProperty(navigator,'clipboard',{value:{
        writeText: async value=>{window.sharedLink=value}
    }});""")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.goto(url + "#home-03")
    assert not page.evaluate("performance.getEntriesByType('resource').some(r=>r.name.endsWith('wc.glb') || r.name.includes('viewer.js'))")
    page.locator(".studio-open").click()
    dialog = page.locator("dialog.studio")
    canvas = dialog.locator("canvas")
    canvas.wait_for()
    expect(dialog.locator(".st-load")).to_be_hidden(timeout=30000)
    assert dialog.evaluate("el=>el.scrollWidth <= el.clientWidth")
    assert canvas.bounding_box()["width"] >= min(width-1, 620)
    expect(dialog.locator('[data-space="kitchen"]')).to_have_attribute("aria-pressed","true")
    rect=canvas.bounding_box()
    x,y=rect["x"]+rect["width"]*.53, rect["y"]+rect["height"]*.3
    if width>780:
        page.mouse.move(x,y)
        expect(dialog.locator(".st-hover")).to_be_visible()
        page.mouse.click(x,y)
        expect(dialog.locator('[data-fixture="cabinet"]')).to_have_attribute("aria-pressed","true")
        page.mouse.move(5,5)
        expect(dialog.locator(".st-hover")).to_be_hidden()
    else:
        page.touchscreen.tap(x,y)
        expect(dialog.locator('[data-fixture="hob"]')).to_have_attribute("aria-pressed","true")
    dialog.locator('[data-fixture="mixer"]').click()
    dialog.locator('[data-color="satin"]').click()
    expect(dialog.locator(".st-item")).to_have_attribute("href",re.compile(".*finish=matte-chrome"))
    expect(dialog.locator(".st-stage")).to_have_attribute("data-view","full")
    dialog.locator('[data-distance="-1"]').click()
    expect(dialog.locator(".st-stage")).to_have_attribute("data-view","mixer")
    dialog.locator('[data-space="bath"]').click()
    canvas.press("ArrowRight")
    canvas.press("+")
    dialog.locator("[data-home]").click()
    assert not page.evaluate("performance.getEntriesByType('resource').some(r=>r.name.endsWith('wc.glb'))")
    dialog.locator('[data-choice="2"]').click()
    expect(dialog.locator(".st-demo")).to_be_visible()
    expect(dialog.locator(".st-item")).not_to_be_visible()
    for fixture in ["shower", "tap", "vanity", "mirror", "plate", "toilet"]:
        if fixture == "plate":
            dialog.locator('[data-space="wc"]').click()
        dialog.locator(f'[data-fixture="{fixture}"]').click()
        dialog.locator('[data-choice="1"]').click()
        expect(dialog.locator('[data-choice="1"]')).to_have_attribute("aria-pressed","true")
    dialog.locator('[data-style="1"]').click()
    expect(dialog.locator('[data-style="1"]')).to_have_attribute("aria-pressed","true")
    dialog.locator('[data-style="2"]').click()
    dialog.locator('[data-day]').click()
    dialog.locator("summary").click()
    expect(dialog.locator("li")).to_have_count(5)
    dialog.locator(".st-copy").click()
    if dialog.locator(".st-url").is_visible():
        link = dialog.locator(".st-url").input_value()
    else:
        link = page.evaluate("window.sharedLink")
    assert "vanity=vita3088" in link and "studio=wc" in link and "style=2" in link
    page.keyboard.press("Escape")
    expect(dialog).not_to_be_visible()
    page.locator('[data-room="rasht-bath"]').click()
    expect(page.locator('[data-model="1"]')).to_have_attribute("aria-pressed", "true", timeout=15000)
    page.goto(link)
    canvas.wait_for()
    expect(dialog.locator('[data-space="wc"]')).to_have_attribute("aria-pressed","true")
    expect(dialog.locator("[data-day]")).to_have_attribute("aria-pressed","true")
    dialog.locator(".st-close").click()
    assert not errors, errors
    page.close()
    print(f"Studio passed at {width}px", flush=True)


def fallback(browser, url):
    page = browser.new_page()
    page.add_init_script("""const context=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args) {
        return type==='webgl2'?null:context.call(this,type,...args);
      }""")
    page.goto(url+"#home-03")
    page.locator(".studio-open").click()
    page.locator(".st-load button").click()
    expect(page.locator('[data-room="rasht-bath"]')).to_have_attribute("aria-pressed","true")
    expect(page.locator(".k-base")).to_be_visible()
    page.close()
    print("Fallback passed", flush=True)


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--url", default="http://127.0.0.1:8128/")
    args = cli.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader"])
        fallback(browser, args.url)
        for width in (390, 1280):
            verify(browser, args.url, width)
        browser.close()
