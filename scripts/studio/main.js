import {reflectionProbe} from "./surfaces.js";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { buildRoom } from "./room.js";

const asset = name => new URL(name,import.meta.url).href;
const clamp = T.MathUtils.clamp;
const storage = "forma.studio.v1";
function saved(key) {
  try { return JSON.parse(sessionStorage.getItem(key)) || {}; } catch { return {}; }
}
function disposeAsset(item) {
  if(item?.isTexture) item.dispose();
  if(item?.isObject3D) item.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
}
async function load() {
  const loader = new T.TextureLoader();
  const results = await Promise.allSettled([
    ...["garden","walnut","limestone"].map(name=>loader.loadAsync(asset(name+".webp"))),

  ]);
  if(results.some(r=>r.status==="rejected")) {
    results.forEach(r=>disposeAsset(r.value));
    throw new Error("Missing studio assets");
  }
  const [garden,wood,stone] = results.map(r=>r.value);
  for(const image of [garden,wood,stone]) image.colorSpace=T.SRGBColorSpace;
  for(const image of [wood,stone]) {
    image.anisotropy=4;
    image.wrapS=image.wrapT=T.RepeatWrapping;
  }
  garden.mapping=T.EquirectangularReflectionMapping;
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext("2d");
  const fade=ctx.createRadialGradient(64,64,0,64,64,64);
  fade.addColorStop(0,"#fff");
  fade.addColorStop(1,"#fff0");
  ctx.fillStyle=fade;
  ctx.fillRect(0,0,128,128);
  return {garden,wood,stone,probe:reflectionProbe(),fade:new T.CanvasTexture(canvas)};
}

export async function start(dialog,shared) {
  const find=s=>dialog.querySelector(s);
  const stage=find(".st-stage");
  const hover=document.createElement("button");
  hover.className="st-hover";
  hover.type="button";
  hover.tabIndex=-1;
  hover.hidden=true;
  hover.textContent="+";
  const desktop=matchMedia("(hover:hover) and (pointer:fine)");
  const canPick=()=>desktop.matches && innerWidth>780;
  function hideHover(){hover.hidden=true;}
  const data=JSON.parse(document.getElementById("kitchen-data").textContent);
  const bath=data.rooms.find(room=>room.id==="rasht-bath");
  const slots=data.studio;
  const prefs=saved(storage);
  const choices=saved("forma.kitchen."+bath.id);
  const space=shared?.get("studio")||prefs.space;
  const colors={ivory:["شیری","#f3e8d3"],matteGold:["طلای مات","#c7ad78"],satin:["کروم مات","#9ea4a6"],chrome:["کروم","#b2b7ba"],gold:["طلایی","#caa361"],black:["مشکی","#262422"],cream:["کرم","#e0d5bf"],
    white:["سفید","#faf9f7"],sage:["سبز زیتونی","#727966"],copper:["مسی","#aa6950"],walnut:["گردویی","#815337"]};
  const state={
    finishes:{},
    space:["wc","kitchen"].includes(space)?space:"bath",
    style:clamp(parseInt(shared?.get("style")??prefs.style,10)||0,0,2),
    night:shared?.has("night")?shared.get("night")==="1":!!prefs.night
  };
  // Stable ids survive reordering. Keep accepting the first four numeric legacy choices.
  const legacy=["vanity","shower","plate","tap"];
  for(const [key,slot] of Object.entries(slots)) {
    const color=shared?.get("color_"+key)??prefs.finishes?.[key];
    if(slot.finishes.includes(color)||slot.models.some(m=>m.variants?.[color])) state.finishes[key]=color;
    const savedId=shared?.get(key) ?? prefs.ids?.[key];
    const index=Number(shared?.has("set")?shared.get("set")?.[legacy.indexOf(key)]:choices[key]?.model??prefs[key]);
    const exact=slot.models.findIndex(m=>m.id===savedId);
    state[key]=exact>=0 ? exact : Number.isInteger(index)&&slot.models[index]?index:0;
  }
  const selected=key=>slots[key].models[state[key]];
  const palette=key=>selected(key).variants?Object.keys(selected(key).variants):slots[key].finishes;
  function finish(key) {
    const model=selected(key);
    const defaults={v5:"chrome",vita3088:"black",round:"gold",capsule:"black"};
    return (palette(key).includes(state.finishes[key])&&state.finishes[key])||defaults[model.id]||(model.metal==="champagne"?"gold":model.metal)||slots[key].finishes[0];
  }
  const ids=()=>Object.fromEntries(Object.keys(slots).map(key=>[key,selected(key).id]));
  const files=new Map();
  let revision=0;
  async function prepare() {
    const names=keys().map(key=>selected(key).asset).filter(Boolean);
    if(state.space==="kitchen") names.push(selected("oven").id+".webp");
    if(state.style===1) names.push("graphite.webp");
    await Promise.all(names.map(name=>{
      if(!files.has(name)) {
        const job=name.endsWith(".glb")
          ? new GLTFLoader().loadAsync(asset(name)).then(gltf=>gltf.scene)
          : new T.TextureLoader().loadAsync(asset(name)).then(map=>{
              map.colorSpace=T.SRGBColorSpace;
              map.wrapS=map.wrapT=T.RepeatWrapping;
              return map;
            });
        files.set(name,job.then(item=>{
          if(disposed) disposeAsset(item);
          else maps[name]=item;
        }).catch(error=>{files.delete(name); throw error;}));
      }
      return files.get(name);
    }));
  }
  const canvas=document.createElement("canvas");
  const gl=canvas.getContext("webgl2",{antialias:true,alpha:false});
  if(!gl) throw new Error("WebGL2 required");
  const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  const abort=new AbortController();
  const on=(item,event,fn,options={})=>item.addEventListener(event,fn,{...options,signal:abort.signal});
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(51,1,.04,24);
  let frame, maps, remove, observer, active, animation, disposed=false;
  let stillRatio=1, settling, focus="full";
  // Keep the full resolution for inspection, cap fill rate while dragging.
  // Track sustained frame time, ignoring isolated input pauses and startup.
  let previousMove=0, slowFrames=0, motionRatio=.88;
  function moving() {
    const now=performance.now(), elapsed=now-previousMove;
    previousMove=now;
    if(scene.userData.moving && elapsed>0 && elapsed<350) {
      if(elapsed>45) slowFrames++;
      else if(elapsed<30) slowFrames=Math.max(0,slowFrames-1);
      if(slowFrames>=3 && motionRatio>.66) {
        motionRatio=Math.max(.66,motionRatio-.11);
        slowFrames=0;
      }
    }
    scene.userData.moving=true;
    const ratio=Math.min(stillRatio,motionRatio);
    if(renderer.getPixelRatio()!==ratio) renderer.setPixelRatio(ratio);
    clearTimeout(settling);
    settling=setTimeout(()=>{
      scene.userData.moving=false;
      invalidate();
      if(renderer.getPixelRatio()!==stillRatio) {
        renderer.setPixelRatio(stillRatio);
        invalidate();
      }
    },340);
  }
  let yaw=0, pitch=0, distance=1, target=new T.Vector3(), radius=0;
  function dispose() {
    if(disposed) return;
    disposed=true;
    clearTimeout(settling);
    abort.abort();
    observer?.disconnect();
    cancelAnimationFrame(frame);
    cancelAnimationFrame(animation);
    remove?.();
    Object.values(maps||{}).forEach(disposeAsset);
    renderer.dispose();
    renderer.forceContextLoss();
    hover.remove();
    canvas.remove();
  }
  function draw() {
    const d=radius*distance;
    camera.position.set(target.x+Math.sin(yaw)*d,clamp(target.y+Math.sin(pitch)*d,.4,2.52),target.z+Math.cos(yaw)*d);
    camera.position.x=clamp(camera.position.x,-1.62,1.62);
    camera.lookAt(target);
    renderer.render(scene,camera);
  }
  function invalidate() {
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(draw);
  }
  function resize() {
    const w=stage.clientWidth,h=stage.clientHeight;
    if(!w||!h) return;
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    stillRatio=Math.min(devicePixelRatio,1.65,Math.sqrt(1550000/(w*h)));
    renderer.setPixelRatio(stillRatio);
    renderer.setSize(w,h,false);
    if(radius && focus==="full") radius=state.space==="kitchen"?Math.max(3.38,3.94/camera.aspect):Math.max(3.21,3.19/camera.aspect);
    invalidate();
  }
  function aim(slot,instant=false) {
    hideHover();
    focus=slot;
    stage.dataset.view=slot;
    const aspect=camera.aspect;
    const vx=state.space==="bath"?.58:-.58;
    const goal={
      full:state.space==="kitchen"?[0,1.31,.33,Math.max(3.38,3.94/aspect),.042,.22]:[0,1.25,.24,Math.max(3.21,3.19/aspect),-.21,.104],
      vanity:[vx,1.11,.16,Math.max(1.95,1.42/aspect),vx>0?-.27:.27,.15],
      tap:[vx,.951,.122,.435,-.72,.235],
      shower:[-.82,1.44,.21,2.03,.32,.045],
      cabinet:[.05,1.96,.26,1.81,.12,.04],
      mixer:[-1,1.096,.24,.64,.87,.09],
      hob:[.13,.91,.36,1.12,-.12,.87],
      sink:[-1,.89,.36,1.16,.18,.98],
      oven:[1.439,1.35,.632,.886,-.23,.055],
      plate:[.675,.987,.26,.426,-.32,.08],
      mirror:[vx,1.61,.12,Math.max(1.37,1.28/aspect),-.23,.035],
      toilet:[.675,.4,.48,1.34,-.43,.32]
    }[slot];
    const start=performance.now();
    const from=[...target.toArray(),radius*distance,yaw,pitch];
    distance=1;
    const duration=instant||matchMedia("(prefers-reduced-motion: reduce)").matches?0:450;
    cancelAnimationFrame(animation);
    function tick(now) {
      const t=duration?clamp((now-start)/duration,0,1):1;
      const values=goal.map((end,i)=>T.MathUtils.lerp(from[i],end,t*t*(3-2*t)));
      if(t<1) moving();
      target.fromArray(values);
      [radius,yaw,pitch]=values.slice(3);
      draw();
      if(t<1) animation=requestAnimationFrame(tick);
    }
    tick(start);
  }
  function refresh() {
    hideHover();
    remove?.();
    renderer.toneMappingExposure=.97;
    remove=buildRoom(scene,maps,state,Object.fromEntries(keys().map(k=>[k,{...selected(k),color:finish(k)}])));
    renderer.shadowMap.needsUpdate=true;
    invalidate();
  }
  function keys() { return state.space==="kitchen"?["cabinet","oven","hob","sink","mixer"]:state.space==="bath"?["vanity","tap","shower","mirror"]:["vanity","tap","plate","mirror","toilet"]; }
  function button(key,value,label,selected) {
    const btn=document.createElement("button");
    btn.type="button";
    btn.dataset[key]=value;
    btn.textContent=label;
    btn.setAttribute("aria-pressed",selected);
    return btn;
  }
  function paint() {
    const slot=slots[active], model=slot.models[state[active]];
    find(".st-stage").dataset.view=focus;
    dialog.querySelectorAll("[data-space]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.space===state.space));
    dialog.querySelectorAll("[data-style]").forEach(b=>b.setAttribute("aria-pressed",Number(b.dataset.style)===state.style));
    find("[data-day]").textContent=state.night?"نور روز":"نور شب";
    find("[data-day]").setAttribute("aria-pressed",state.night);
    find(".st-slots").replaceChildren(...keys().map(key=>button("fixture",key,slots[key].name,key===active)));
    find(".st-options").replaceChildren(...slot.models.map((m,i)=>{
      const b=button("choice",i,m.label,i===state[active]);
      const img=new Image();
      img.alt="";
      img.src=asset(m.thumbnail || "previews/"+m.id+".jpg");
      b.prepend(img);
      if(m.preview) b.setAttribute("aria-label",m.label+"، پیش‌نمایش");
      return b;
    }));
    find(".st-colors span").textContent="رنگ "+slot.name+" · "+colors[finish(active)][0];
    find(".st-colors div").replaceChildren(...palette(active).map(value=>{
      const [name,hex]=colors[value];
      const b=button("color",value,"",finish(active)===value);
      b.setAttribute("aria-label",name);
      b.title=name;
      b.style.setProperty("--finish",hex);
      return b;
    }));
    find("h3").textContent=model.name;

    find(".st-description").textContent=model.description;
    const link=find(".st-item");
    const url=model.url||model.storefront;
    const variant=model.variants?.[finish(active)];
    link.hidden=!url;
    if(url) link.href=url+(variant?"?finish="+encodeURIComponent(variant):"");
    find(".st-colors small").textContent=variant?"رنگ‌های ثبت‌شده در کاتالوگ · موجودی نیاز به استعلام دارد.":"رنگ‌ها برای پیش‌نمایش طرح هستند.";
    find(".st-demo").hidden=!!url;
    const photo=model.photos?.[finish(active)]||model.photos?.base;
    const photoButton=find(".st-photo");
    const figure=find(".st-photo-preview");
    photoButton.hidden=!photo;
    photoButton.setAttribute("aria-expanded","false");
    figure.hidden=true;
    photoButton.onclick=()=>{
      figure.hidden=!figure.hidden;
      photoButton.setAttribute("aria-expanded",String(!figure.hidden));
      if(figure.hidden) return;
      const image=figure.querySelector("img");
      const caption=figure.querySelector("figcaption");
      image.alt=model.name;
      image.hidden=false;
      caption.textContent=model.name+(variant?" · "+colors[finish(active)][0]:" · تصویر اصلی فروشگاه");
      image.onerror=()=>{image.hidden=true;caption.textContent="عکس بارگیری نشد. صفحهٔ محصول را ببینید.";};
      image.src=photo;
      figure.scrollIntoView({block:"nearest"});
    };
    find("ul").replaceChildren(...keys().map(k=>{
      const li=document.createElement("li"),m=slots[k].models[state[k]];
      li.textContent=m.name+" · "+colors[finish(k)][0]+(m.preview?" (پیش‌نمایش)":"");
      return li;
    }));
    find(".st-copy").textContent="کپی پیوند طراحی";
    find(".st-url").hidden=true;
  }
  function select(key) {
    active=key;
    paint();

    find(".st-panel").scrollTop=0;
  }
  function zoom(delta) {
    cancelAnimationFrame(animation);
    moving();
    distance=clamp(distance*Math.exp(delta),.57,Math.max(1,Math.min(1.24,4.52/radius)));
    invalidate();
  }
  async function share() {
    const url=new URL(location.pathname,location.origin);
    url.search=new URLSearchParams({studio:state.space,style:state.style,night:Number(state.night),
      ...ids(),...Object.fromEntries(Object.entries(state.finishes).map(([k,v])=>["color_"+k,v]))});
    url.hash="home-03";
    try {
      await navigator.clipboard.writeText(url.href);
      find(".st-copy").textContent="پیوند کپی شد";
    } catch {
      const input=find(".st-url");
      input.hidden=false; input.value=url.href; input.select();
    }
  }
  try {
    maps=await load();
    await prepare();
    if(!dialog.open) { dispose(); return {dispose}; }
    canvas.tabIndex=0;
    canvas.setAttribute("aria-label","نمای سه‌بعدی؛ حرکت با کلیدهای جهت و بزرگ‌نمایی با مثبت و منفی");
    stage.append(canvas,hover);
    find(".st-hint").textContent=canPick()?"برای انتخاب، نشانگر را روی محصول ببرید.":"محصول را از زبانه‌ها انتخاب کنید.";
    find(".st-hint").hidden=false;
    find(".st-notice").hidden=true;
    find(".st-panel").scrollTop=0;
    find("details").open=false;
    active=keys()[2];
    resize();
    refresh();
    aim("full",true);
    paint();
    observer=new ResizeObserver(resize);
    observer.observe(stage);
    on(dialog,"click",async event=>{
      const b=event.target.closest("button");
      if(dialog.hasAttribute("aria-busy")) return;
      if(!b) return;
      const d=b.dataset;
      if(d.fixture) {
        select(d.fixture);
        find('[data-fixture][aria-pressed="true"]').focus({preventScroll:true});
        return;
      }
      if(d.pick) {select(d.pick);hideHover();return;}
      if(d.home!==undefined) return aim("full");
      if(d.distance) {
        if(d.distance==="-1" && focus!==active) return aim(active);
        if(d.distance==="1" && distance>=.99) return aim("full");
        return zoom(Number(d.distance)*.2);
      }
      if(b.matches(".st-copy")) return share();
      const previous={...state};
      const previousActive=active;
      if(d.space===state.space) return;
      if(d.space) {
        state.space=d.space;
        active=keys()[2];

        find(".st-panel").scrollTop=0;
      } else if(d.style!==undefined) state.style=Number(d.style);
      else if(d.day!==undefined) state.night=!state.night;
      else if(d.color) {
        if(active==="plate" && selected(active).variants) state.plate=d.color==="black"?1:0;
        state.finishes={...state.finishes,[active]:d.color};
      }
      else if(d.choice!==undefined) {
        state[active]=Number(d.choice);
        state.finishes={...state.finishes};
        delete state.finishes[active];
      }
      else return;
      const ticket=++revision;
      const notice=find(".st-notice");
      dialog.setAttribute("aria-busy","true");
      notice.hidden=true;
      try {
        await prepare();
        if(disposed||ticket!==revision) return;
      } catch {
        if(disposed||ticket!==revision) return;
        Object.assign(state,previous);
        active=previousActive;
        notice.hidden=false;
        return;
      } finally {
        if(ticket===revision) dialog.removeAttribute("aria-busy");
      }
      refresh();
      if(d.space) aim("full",true);
      paint();
      if(d.color) find('[data-color][aria-pressed="true"]').focus({preventScroll:true});
      if(d.choice!==undefined) find('[data-choice][aria-pressed="true"]').focus({preventScroll:true});
    });
    let drag;
    const ray=new T.Raycaster();
    function pick(e) {
      if(!canPick()||e.pointerType!=="mouse"||dialog.hasAttribute("aria-busy")) return;
      const rect=canvas.getBoundingClientRect();
      ray.setFromCamera({x:(e.clientX-rect.left)*2/rect.width-1,y:1-(e.clientY-rect.top)*2/rect.height},camera);
      for(const {object} of ray.intersectObjects(scene.children,true)) {
        const key=object.userData.slot||object.parent?.userData.slot;
        if(key) return key;
        if(!object.material.transparent) break;
      }
    }

    on(stage,"pointerleave",hideHover);
    on(canvas,"pointerleave",e=>{ if(e.relatedTarget!==hover) hideHover(); });
    on(hover,"pointerleave",hideHover);
    on(canvas,"pointermove",e=>{
      if(drag||e.buttons) return hideHover();
      const key=pick(e);
      if(!key) {canvas.style.cursor="";return hideHover();}
      canvas.style.cursor="pointer";
      hover.dataset.pick=key;
      hover.setAttribute("aria-label","انتخاب "+slots[key].name);
      hover.style.left=e.offsetX+"px";
      hover.style.top=e.offsetY+"px";
      hover.hidden=false;
    });
    on(stage,"pointerdown",e=>{
      if(e.target!==canvas&&e.target!==hover) return;
      if(!e.isPrimary||e.button!==0) return;
      cancelAnimationFrame(animation);
      canvas.setPointerCapture(e.pointerId);
      hideHover();
      drag={x:e.clientX,y:e.clientY,yaw,pitch,id:e.pointerId};
    });
    on(canvas,"pointermove",e=>{
      if(drag?.id!==e.pointerId) return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(Math.hypot(dx,dy)<5) return;
      drag.moved=true;
      moving();
      find(".st-hint").hidden=true;
      yaw=clamp(drag.yaw-dx/stage.clientWidth*1.9,-.85,.85);
      pitch=clamp(drag.pitch+dy/stage.clientHeight,-.31,1);
      invalidate();
    });
    on(canvas,"pointercancel",()=>{drag=null;});
    on(canvas,"pointerup",e=>{
      if(drag?.id!==e.pointerId) return;
      const moved=drag.moved;
      drag=null;
      if(moved) return;
      const key=pick(e);
      if(key) select(key);
    });

    on(canvas,"keydown",e=>{
      if(e.key==="+"||e.key==="-") return find(e.key==="+"?'[data-distance="-1"]':'[data-distance="1"]').click();
      if(!e.key.startsWith("Arrow")) return;
      e.preventDefault();
      cancelAnimationFrame(animation);
      moving();
      yaw=clamp(yaw+({ArrowLeft:-.1,ArrowRight:.1}[e.key]||0),-.85,.85);
      pitch=clamp(pitch+({ArrowUp:.08,ArrowDown:-.08}[e.key]||0),-.31,1);
      invalidate();
    });
    on(canvas,"webglcontextlost",()=>dialog.close());
    return {dispose(){
      cancelAnimationFrame(animation);
      if(dialog.hasAttribute("aria-busy")) {
        dialog.removeAttribute("aria-busy");
        dispose();
        return;
      }
      try { sessionStorage.setItem(storage,JSON.stringify({...state,ids:ids()})); } catch {}
      document.getElementById("home-03").dispatchEvent(new CustomEvent("studio-selection",{detail:Object.fromEntries(Object.keys(bath.slots).map(k=>[k,selected(k).base]))}));
      dispose();
    }};
  } catch(error) {
    dispose();
    throw error;
  }
}
