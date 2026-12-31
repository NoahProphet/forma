(() => {
  "use strict";
  const root = document.getElementById("home-03");
  if (!root) return;
  const data = JSON.parse(root.querySelector("#kitchen-data").textContent);
  const rooms = data.rooms;
  const query = new URLSearchParams(location.search);
  let scene, entries, views, storageKey, desired, active;
  const find = (selector) => root.querySelector(selector);
  const viewport = find(".k-viewport");
  const plane = find(".k-plane");
  const status = find(".k-status");
  const retry = find(".k-retry");
  const picker = find(".k-options");
  const cache = new Map();
  const layers = document.createElement("div");
  const hitLayer = document.createElement("div");
  layers.className = "k-layer-stack";
  hitLayer.className = "k-hit-layer";
  plane.append(layers, hitLayer);

  function selection(saved = {}) {
    const slots = {};
    for (const [key, slot] of entries) {
      const model = slot.models.find(m => m.id === saved?.[key]?.model) || slot.models[0];
      const variant = model.variants.find(v => v.id === saved?.[key]?.finish) || model.variants[0];
      slots[key] = {model:model.id, finish:variant.id};
    }
    return slots;
  }
  function loadSelection() {
    try { return selection(JSON.parse(sessionStorage.getItem(storageKey))); }
    catch { return selection(); }
  }

  let displayed = null;

  let revision = 0;
  let zoom = 1;
  let reframe = false;
  let offset = {x:0,y:0};
  let drag = null;
  let started = false;
  let suppressClick = false;
  const hits = new Map();

  function parts(state, key) {
    const choice = state.slots[key];
    const model = scene.slots[key].models.find(m => m.id === choice.model);
    return {model, variant:model.variants.find(v => v.id === choice.finish)};
  }
  function element(tag, cls, label) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (label) node.textContent = label;
    return node;
  }
  function button(label, group, value, selected) {
    const b = element("button", "", label);
    b.type = "button";
    b.dataset[group] = value;
    b.setAttribute("aria-pressed", String(selected));
    return b;
  }
  const cameraRig = rooms && window.createRoomCamera?.(plane,find(".k-motion"));
  let finish, finishes;
  function setFinish(index) {
    finish = finishes[index] ? index : 0;
    root.querySelectorAll("[data-surface]").forEach(b =>
      b.setAttribute("aria-pressed",String(Number(b.dataset.surface) === finish)));
    cameraRig?.finish(finishes[finish][1]);
    try { sessionStorage.setItem(storageKey+".surface",finish); } catch {}
  }
  function initSurfaces(shared) {
    if (!cameraRig) return;
    cameraRig.clear();
    const wood = scene.slots.hob;
    finishes = wood ? [["گردویی",""],["بلوط دودی","#514941"],["سبز زیتونی","#677352"]] :
      [["تراورتن",""],["سنگ خاکستری","#696966"],["سنگ سبز","#5e756b"]];
    const group = find(".k-surfaces");
    group.replaceChildren(element("span","",wood ? "کابینت" : "کف‌پوش"));
    finishes.forEach(([name,color],i) => {
      const b = button(name,"surface",i,false);
      b.style.setProperty("--tone",color || (wood ? "#965b35" : "#dfcbb1"));
      group.append(b);
    });
    let saved;
    try { saved = sessionStorage.getItem(storageKey+".surface"); } catch {}
    setFinish(Number(shared ? query.get("tone") : saved));
  }

  // Adapt the curated single-finish products to the existing layer renderer.
  function prepareRoom(room) {
    const hits = {}, groups = {};
    room.groups = {};
    for (const [key, slot] of Object.entries(room.slots)) {
      hits[key] = {};
      if (slot.patch.length) {
        groups[key] = slot.patch;
        room.groups[key] = [key];
      }
      slot.models.forEach((model,index) => {
        model.id = String(index);
        hits[key][index+".default"] = slot.hit;
        model.variants = [{id:"default", index, name:model.label,
          thumb:room.assetRoot+key+index+".webp", url:model.url}];
      });
    }
    for (const [key,[name,scale,x,y]] of Object.entries(room.views)) {
      room.views[key] = {name,scale,x,y,size:[1536,1024],hits,groups};
    }
  }

  function enterRoom(room, shared = "") {
    revision++;
    scene = room;
    entries = Object.entries(scene.slots).filter(([,slot]) => slot.models.length);
    views = Object.keys(scene.views);
    storageKey = "forma.kitchen." + scene.id;
    active = entries[0][0];
    const slots = loadSelection();
    if (shared.length === entries.length) {
      entries.forEach(([key,slot],i) => {
        if (slot.models.some(model => model.id === shared[i])) slots[key].model = shared[i];
      });
    }
    desired = {camera:views[0], slots};
    if (!rooms) return;
    zoom = 1;
    displayed = null;
    initSurfaces(shared);
    hits.clear();
    hitLayer.replaceChildren();
    layers.replaceChildren();
    cache.clear();
    picker.replaceChildren();
    status.textContent = "";
    root.querySelectorAll("[data-room]").forEach(b =>
      b.setAttribute("aria-pressed",String(b.dataset.room === room.id)));
    find(".k-categories").replaceChildren(...entries.map(([key,slot]) =>
      button(slot.name,"category",key,key === active)));
    find(".k-cameras").replaceChildren(...views.map(key =>
      button(room.views[key].name,"camera",key,key === views[0])));
    for (const selector of [".k-motion",".k-tools",".k-actions",".k-reset",".k-categories"]) find(selector).hidden = true;
  }
  if (rooms) {
    rooms.forEach(prepareRoom);
    const shared = rooms.find(room => room.id === query.get("room"));
    enterRoom(shared || rooms[0],shared ? query.get("choices") || "" : "");
  } else enterRoom(data);

  function showList() {
    const dialog = find(".k-dialog");
    dialog.querySelector("ul").replaceChildren(...entries.map(([key]) => {
      const {model,variant} = parts(displayed,key);
      const li = element("li");
      const photo = element("img");
      photo.src = variant.thumb;
      photo.alt = "";
      const title = element(model.url ? "a" : "span","",model.name+(key==="plate" ? " · "+model.label : ""));
      if (model.url) title.href = model.url;
      li.append(photo,title);
      return li;
    }));
    const url = new URL(location.pathname,location.origin);
    url.searchParams.set("room",scene.id);
    url.searchParams.set("choices",entries.map(([key]) => displayed.slots[key].model).join(""));
    if (cameraRig) {
      url.searchParams.set("tone",finish);
      dialog.querySelector("ul").append(element("li","",find(".k-surfaces span").textContent+" · "+finishes[finish][0]));
    }
    url.hash = root.id;
    dialog.querySelector("input").value = url.href;
    dialog.querySelector("input").hidden = true;
    dialog.querySelector("p").textContent = "";
    dialog.showModal();
  }
  async function copyList() {
    const input = find(".k-dialog input");
    try {
      await navigator.clipboard.writeText(input.value);
      find(".k-dialog p").textContent = "پیوند چیدمان کپی شد.";
    } catch {
      input.hidden = false;
      input.select();
      find(".k-dialog p").textContent = "پیوند را کپی کنید.";
    }
  }
  function paintOptions() {
    if (!displayed) return;
    const focus = picker.contains(document.activeElement) ? document.activeElement.dataset : null;
    const {model, variant} = parts(displayed, active);
    const slot = scene.slots[active];
    const models = element("div", "k-models");
    models.setAttribute("role","group");
    models.setAttribute("aria-label","مدل‌های "+slot.name);
    for (const option of slot.models) {
      const choice = button("", "model", option.id, model.id === option.id);
      const photo = element("img");
      photo.alt = "";
      photo.src = (option.id === model.id ? variant : option.variants[0]).thumb;
      choice.className = "k-model";
      choice.append(photo, element("span","",option.label || option.name));
      choice.setAttribute("aria-label",option.name+(option.label ? " "+option.label : ""));
      models.append(choice);
    }
    const link = element("a","button","مشاهده محصول");
    if (variant.url) link.href = variant.url;
    if (rooms) {
      picker.replaceChildren(models,element("h3","",model.name),element("p","k-description",model.description));
      if (model.url) picker.append(link);
    } else {
      const fieldset = element("fieldset");
      fieldset.append(element("legend","","رنگ و پرداخت"));
      const finishes = element("div","k-finishes");
      for (const v of model.variants) {
        const choice = button("", "finish",v.id,v.id === variant.id);
        const chip = element("span","k-swatch");
        chip.style.setProperty("--color",v.color || "transparent");
        choice.append(chip,document.createTextNode(v.name));
        finishes.append(choice);
      }
      fieldset.append(finishes);
      const footer = element("div","k-selection");
      footer.append(element("span","k-stock",(scene.demo ? "موجودی نمایشی: " : "")+variant.availability),link);
      picker.replaceChildren(element("h3","",slot.name),models,fieldset,footer);
    }
    if (focus?.model || focus?.finish) {
      Array.from(picker.querySelectorAll("button")).find(b =>
        (focus.model && b.dataset.model === focus.model) || (focus.finish && b.dataset.finish === focus.finish)
      )?.focus({preventScroll:true});
    }
    root.querySelectorAll("[data-category]").forEach(b => b.setAttribute("aria-pressed",String(b.dataset.category === active)));
    for (const [key,hit] of hits) hit.setAttribute("aria-pressed",String(key === active));
  }
  function rect(node, box, size) {
    const [w,h] = size;
    node.style.left = 100*box[0]/w+"%";
    node.style.top = 100*box[1]/h+"%";
    node.style.width = 100*(box[2]-box[0])/w+"%";
    node.style.height = 100*(box[3]-box[1])/h+"%";
  }
  function image(url) {
    if (!cache.has(url)) {
      const img = new Image();
      img.src = scene.assetRoot + url;
      const decoded = img.decode().then(() => img).catch(error => {cache.delete(url); throw error;});
      cache.set(url, decoded);
      if (cache.size > 18) cache.delete(cache.keys().next().value);
    }
    return cache.get(url);
  }
  function applyTransform() {
    offset.x = Math.max(viewport.clientWidth*(1-zoom),Math.min(0,offset.x));
    offset.y = Math.max(viewport.clientHeight*(1-zoom),Math.min(0,offset.y));
    plane.style.transform = "translate("+offset.x+"px,"+offset.y+"px) scale("+zoom+")";
    plane.style.setProperty("--pin-scale",1/zoom);
    viewport.toggleAttribute("data-zoomed",zoom>1);
    find("[data-minus]").disabled = zoom <= 1;
    find("[data-plus]").disabled = zoom >= 3;
    find(".k-zoom output").textContent = new Intl.NumberFormat("fa-IR").format(zoom)+"×";
  }
  function centerOnSelection() {
    if (!displayed) return;
    const view = scene.views[displayed.camera];
    const pick = displayed.slots[active];
    const box = view.hits[active][pick.model+"."+pick.finish];
    offset.x = viewport.clientWidth*(.5-zoom*(box[0]+box[2])/(2*view.size[0]));
    offset.y = viewport.clientHeight*(.5-zoom*(box[1]+box[3])/(2*view.size[1]));
    applyTransform();
  }
  function frameCamera() {
    const view = scene.views[displayed.camera];
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches && reframe) {
      plane.animate([{transform:plane.style.transform || "none"},{transform:
        "translate("+viewport.clientWidth*(.5-view.scale*view.x)+"px,"+
        viewport.clientHeight*(.5-view.scale*view.y)+"px) scale("+view.scale+")"}],
        {duration:320,easing:"ease-out"});
    }
    zoom = view.scale;
    offset.x = viewport.clientWidth*(.5-zoom*view.x);
    offset.y = viewport.clientHeight*(.5-zoom*view.y);
    applyTransform();
  }
  async function draw(announce = true, reset = false) {
    const ticket = ++revision;
    const state = desired;
    const view = scene.views[state.camera];
    const large = viewport.clientWidth * Math.min(devicePixelRatio,2)*Math.max(zoom, reframe ? view.scale : 1) > 896;
    const camera = rooms ? "A" : state.camera;
    const sources = [{url:camera+"-"+(large ? "large" : "small")+".webp"}];
    for (const [group, keys] of Object.entries(scene.groups)) {
      const indices = keys.map(key => state.slots[key] ? parts(state,key).variant.index : 0);
      if (indices.some(Boolean)) sources.push({url:rooms ? group+".webp" : camera+"-"+group+"-"+indices.join("-")+".webp",box:view.groups[group]});
    }
    root.setAttribute("aria-busy","true");
    retry.hidden = true;
    const timer = setTimeout(() => { if (ticket === revision) status.textContent = "در حال آماده‌سازی تصویر…"; },160);
    try {
      const decoded = await Promise.all(sources.map(source => image(source.url)));
      if (ticket !== revision) return;
      const fragment = document.createDocumentFragment();
      for (const [i,img] of decoded.entries()) {
        img.alt = i ? "" : scene.title+"، "+view.name;
        img.draggable = false;
        if (i) rect(img,sources[i].box,view.size);
        else img.className = "k-base";
        fragment.append(img);
      }
      layers.replaceChildren(fragment);
      const cameraChanged = displayed?.camera !== state.camera;
      displayed = state;
      for (const [key,slot] of entries) {
        let hit = hits.get(key);
        if (!hit) {
          hit = button("", "slot",key,key===active);
          hit.className = "k-hit";
          hit.setAttribute("aria-label","انتخاب "+slot.name);
          const pin = element("span","k-pin");
          pin.append(element("span","k-label",slot.name));
          hit.append(pin);
          hitLayer.append(hit);
          hits.set(key,hit);
        }
        const pick = state.slots[key];
        rect(hit,view.hits[key][pick.model+"."+pick.finish],view.size);
      }
      root.querySelectorAll("[data-camera]").forEach(b => b.setAttribute("aria-pressed",String(b.dataset.camera===state.camera)));
      if (rooms && (cameraChanged || reset || reframe)) {
        frameCamera();
        reframe = false;
      } else if (cameraChanged || reset) centerOnSelection();
      else applyTransform();
      find(".k-tools").hidden = false;
      if (cameraRig) {
        find(".k-motion").hidden = false;
        cameraRig.set(scene,decoded,sources,finishes[finish][1]);
      }
      if (rooms) find(".k-actions").hidden = false;
      else find(".k-touch-hint").hidden = false;
      find(".k-categories").hidden = false;
      find(".k-reset").hidden = false;
      paintOptions();
      const {model,variant} = parts(state,active);
      status.textContent = reset ? "چیدمان اولیه بازیابی شد." : announce ? view.name+" · "+model.name+(rooms ? "" : " · "+variant.name) : "";
      try {
        if (reset) sessionStorage.removeItem(storageKey);
        else sessionStorage.setItem(storageKey,JSON.stringify(state.slots));
      } catch { /* Storage can be disabled in private browsing. */ }
    } catch {
      if (ticket !== revision) return;
      status.textContent = "تصویر بارگذاری نشد. اتصال را بررسی کنید و دوباره تلاش کنید.";
      retry.hidden = false;
    } finally {
      clearTimeout(timer);
      if (ticket === revision) root.removeAttribute("aria-busy");
    }
  }
  root.addEventListener("studio-selection", ({detail}) => {
    const bath = rooms.find(room => room.id === "rasht-bath");
    let loadBath = {};
    try { loadBath = JSON.parse(sessionStorage.getItem("forma.kitchen."+bath.id)) || {}; } catch {}
    const slots = Object.fromEntries(Object.keys(bath.slots).map(key =>
      [key,{model:String(detail[key] ?? (scene === bath ? desired.slots[key].model : loadBath[key]?.model ?? 0)),finish:"default"}]));
    try { sessionStorage.setItem("forma.kitchen."+bath.id, JSON.stringify(slots)); } catch {}
    if (scene === bath) {
      desired = {...desired,slots};
      draw(false);
    }
  });
  function start() {
    if (!started) {started = true; draw(false);}
  }
  // Track the actual pointer so a touchscreen laptop can switch between touch and mouse.
  let touchInput = false;
  function hideHotspots() {
    delete viewport.dataset.hotspots;
  }
  function showOnHover(event) {
    if (event.pointerType === "mouse" && viewport.dataset.hotspots !== "hover") {
      viewport.dataset.hotspots = "hover";
    }
  }
  viewport.addEventListener("pointerenter", showOnHover);
  viewport.addEventListener("pointermove", showOnHover);
  viewport.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse" && viewport.dataset.hotspots === "hover") hideHotspots();
  });
  viewport.addEventListener("focusin", ({target}) => {
    if (target.matches(".k-hit:focus-visible")) {
      viewport.dataset.hotspots = "keyboard";
      if (rooms && zoom > 1) {
        active = target.dataset.slot;
        centerOnSelection();
        paintOptions();
      }
    }
  });
  viewport.addEventListener("focusout", ({relatedTarget}) => {
    if (viewport.dataset.hotspots === "keyboard" && !viewport.contains(relatedTarget)) hideHotspots();
  });
  root.addEventListener("focusin", ({target}) => {
    if (!viewport.contains(target)) hideHotspots();
  });
  window.addEventListener("blur", hideHotspots);
  document.addEventListener("pointerdown", (event) => {
    touchInput = event.pointerType === "touch" || event.pointerType === "pen";
    if (!viewport.contains(event.target)) hideHotspots();
  });
  viewport.addEventListener("click", (event) => {
    if (!touchInput || !event.detail || suppressClick || event.target.closest(".k-hit")) return;
    if (viewport.dataset.hotspots === "tap") hideHotspots();
    else viewport.dataset.hotspots = "tap";
  });
  root.addEventListener("click", event => {
    const b = event.target.closest("button");
    if (!b || suppressClick || b.closest(".studio-launch dialog")) return;
    if (!viewport.contains(b)) hideHotspots();
    if (b.dataset.surface !== undefined) return setFinish(Number(b.dataset.surface));
    if (b.hasAttribute("data-front")) {
      find("#k-angle").value = 0;
      find("#k-angle").dispatchEvent(new Event("input"));
      return;
    }
    if (b.dataset.room) {
      if (scene.id !== b.dataset.room) {
        enterRoom(rooms.find(room => room.id === b.dataset.room));
        started = true;
        draw(false);
      }
      return;
    }
    if (b.hasAttribute("data-list")) return showList();
    if (b.hasAttribute("data-copy")) return copyList();
    if (b===retry) {draw(); return;}
    const key = b.dataset.category || b.dataset.slot;
    if (key) {
      active = key;
      start();
      paintOptions();
      if (zoom>1) centerOnSelection();
      if (b.dataset.slot && event.detail===0) picker.querySelector('[data-model][aria-pressed="true"]')?.focus();
    } else if (b.dataset.camera) {
      if (rooms) {
        if (cameraRig) find("#k-angle").value = 0;
        reframe = true;
        active = (scene.id === "rasht-bath" ? {B:"shower",C:"plate"} : {B:"hob",C:"tap"})[b.dataset.camera] || active;
      }
      desired = {...desired, camera:b.dataset.camera};
      draw();
    } else if (b.dataset.model || b.dataset.finish) {
      const current = desired.slots[active];
      const model = scene.slots[active].models.find(m => m.id === (b.dataset.model || current.model));
      const variant = model.variants.find(v => v.id === (b.dataset.finish || current.finish)) || model.variants[0];
      desired = {...desired,slots:{...desired.slots,[active]:{model:model.id,finish:variant.id}}};
      draw();
    } else if (b.matches("[data-plus],[data-minus]")) {
      zoom = b.hasAttribute("data-plus") ? Math.min(3,Math.floor(zoom)+1) : Math.max(1,Math.ceil(zoom)-1);
      centerOnSelection();
      draw(false);
    } else if (b.matches(".k-reset")) {
      if (cameraRig) {
        find("#k-angle").value = 0;
        setFinish(0);
      }
      desired = {camera:views[0],slots:selection()};
      active = entries[0][0]; zoom = 1;
      draw(true,true);
    }
  });
  viewport.addEventListener("pointerdown",event => {
    if (!displayed || (!cameraRig && zoom===1) || event.button!==0 || !event.isPrimary) return;
    drag = {id:event.pointerId,x:event.clientX,y:event.clientY,origin:{...offset},angle:Number(find("#k-angle")?.value)};
  });
  viewport.addEventListener("pointermove",event => {
    if (!drag || event.pointerId!==drag.id) return;
    const dx = event.clientX-drag.x,dy = event.clientY-drag.y;
    if (!suppressClick && Math.hypot(dx,dy)<5) return;
    if (zoom===1 && !suppressClick && Math.abs(dx)<Math.abs(dy)) return;
    suppressClick = true;
    viewport.setPointerCapture(event.pointerId);
    viewport.setAttribute("data-dragging","");
    if (zoom===1) {
      const slider = find("#k-angle");
      slider.value = drag.angle-dx*240/viewport.clientWidth;
      slider.dispatchEvent(new Event("input"));
      return;
    }
    offset = {x:drag.origin.x+dx,y:drag.origin.y+dy};
    applyTransform();
  });
  function endDrag() {
    drag = null;
    viewport.removeAttribute("data-dragging");
    setTimeout(() => {suppressClick=false;},0);
  }
  window.addEventListener("pointerup",endDrag);
  window.addEventListener("pointercancel",endDrag);
  viewport.addEventListener("keydown",event => {
    if (zoom<=1) return;
    if (event.key==="Escape") {zoom=1; centerOnSelection(); return;}
    const amount = {ArrowRight:[-45,0],ArrowLeft:[45,0],ArrowDown:[0,-45],ArrowUp:[0,45]}[event.key];
    if (amount) {event.preventDefault(); offset.x+=amount[0]; offset.y+=amount[1]; applyTransform();}
  });
  let resizeTimer;
  window.addEventListener("resize",() => {
    clearTimeout(resizeTimer);
    resizeTimer=setTimeout(() => {if (displayed) {applyTransform(); draw(false);}},150);
  });
  if (location.hash === "#" + root.id) {
    start();
  } else if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {observer.disconnect();start();}
    },{rootMargin:"96px"});
    observer.observe(root);
  } else start();
})();
