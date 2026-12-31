(() => {
  const dialog = document.querySelector("dialog.studio");
  const launch = document.querySelector(".studio-open");
  const message = dialog.querySelector(".st-load");
  let app, opening = false;
  const close = () => dialog.close();
  dialog.querySelector(".st-close").onclick = close;
  dialog.onclose = () => {
    app?.dispose();
    app = null;
    launch.focus({preventScroll:true});
  };
  async function open(shared) {
    if (opening || dialog.open) return;
    opening = true;
    message.hidden = false;
    message.textContent = "در حال آماده‌سازی فضای سه‌بعدی…";
    dialog.showModal();
    try {
      const module = await import(launch.dataset.module);
      if (!dialog.open) return;
      app = await module.start(dialog, shared);
      if (!dialog.open) { app.dispose(); app=null; }
      message.hidden = true;
    } catch (error) {
      console.warn("Studio unavailable",error);
      message.textContent = "نمای سه‌بعدی در دسترس نیست. اتصال یا پشتیبانی دستگاه از WebGL را بررسی کنید.";
      const fallback = document.createElement("button");
      fallback.className = "button";
      fallback.textContent = "ورود به نمای سبک";
      fallback.onclick = () => {
        close();
        document.querySelector('[data-room="rasht-bath"]').click();
        document.querySelector("#home-03").scrollIntoView();
      };
      message.append(fallback);
    } finally { opening = false; }
  }
  launch.onclick = () => open(new URLSearchParams({studio:
    document.querySelector('[data-room="rasht-kitchen"][aria-pressed="true"]')?"kitchen":"bath"}));
  const query = new URLSearchParams(location.search);
  if (["bath","wc","kitchen"].includes(query.get("studio"))) open(query);
})();
