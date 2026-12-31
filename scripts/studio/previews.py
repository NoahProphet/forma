from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import json,sys
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
 p=b.new_page(viewport=dict(width=1000,height=700),reduced_motion="reduce")
 p.on("pageerror",lambda e:print(e))
 p.goto(sys.argv[1]+'#home-03')
 p.add_style_tag(content=".st-content{grid-template-columns:204px 360px!important;grid-template-rows:156px!important}.st-stage>*:not(canvas){display:none!important}")
 p.locator('.studio-open').click()
 p.wait_for_selector('.st-stage canvas')
 panel=p.locator('.studio')
 output=Path('static/studio/previews')
 output.mkdir(exist_ok=True)
 slots=json.loads(Path('store/kitchens/studio.json').read_text('utf8'))
 for key in ['shower','mirror','tap','vanity','plate','toilet']:
  if key=='plate':
   panel.locator('[data-space=wc]').click()
   p.wait_for_selector('[data-fixture=plate]')
  panel.locator(f'[data-fixture="{key}"]').click()
  for i,m in enumerate(slots[key]['models']):
   btn=panel.locator(f'[data-choice="{i}"]')
   btn.click()
   expect(btn).to_have_attribute('aria-pressed','true')
   p.wait_for_timeout(180)
   panel.locator('canvas').screenshot(path=output/(m['id']+'.jpg'),quality=88)
  panel.locator('[data-choice="0"]').click()
  print(key,flush=True)
