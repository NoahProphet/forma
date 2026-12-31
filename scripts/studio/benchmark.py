from playwright.sync_api import sync_playwright
import sys, time
from pathlib import Path
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width":390,"height":844},device_scale_factor=2,has_touch=True,reduced_motion="reduce")
    page.on("pageerror", lambda e:print(e,flush=True))
    page.add_init_script("""window.stats=[0,0];
        for(const method of ['drawElements','drawArrays','drawElementsInstanced']) {
          const fn=WebGL2RenderingContext.prototype[method];
          WebGL2RenderingContext.prototype[method]=function(...args){
            stats[0]++;stats[1]+=args[method==='drawArrays'?2:1];return fn.apply(this,args)
          }
        }""")
    page.goto(sys.argv[1]+"?studio=kitchen#home-03")
    stage=page.locator(".st-stage canvas")
    stage.wait_for()
    for space in ["kitchen","bath","wc"]:
        tab=page.locator(f'[data-space="{space}"]')
        if space!="kitchen": tab.click()
        page.wait_for_selector(f'[data-space="{space}"][aria-pressed="true"]')
        page.wait_for_timeout(450)
        stage.screenshot(path=Path(sys.argv[2])/f"{space}.jpg",quality=94)
        print(space,page.evaluate("""async()=>{
            const canvas=document.querySelector('.st-stage canvas'), ts=[];
            for(let i=0;i<21;i++){
              if(i===3)window.stats=[0,0];
              canvas.dispatchEvent(new KeyboardEvent('keydown',{key:i%2?'ArrowLeft':'ArrowRight'}));
              ts.push(await new Promise(requestAnimationFrame));
            }
            return {fps:Math.round(18000/(ts.at(-1)-ts[2])*10)/10,draws:Math.round(stats[0]/18),
             triangles:Math.round(stats[1]/54),width:canvas.width}
        }"""),flush=True)
    browser.close()
