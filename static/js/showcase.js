(() => {
  const track = document.querySelector(".collection-track");
  if (!track || track.children.length < 2) return;

  const items = [...track.children];
  const controls = document.querySelector(".collection-controls");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let index = Math.floor(items.length / 2);
  let stride, origin, buffer, timer;
  const wrap = i => (i % items.length + items.length) % items.length;

  // RTL scrollLeft is negative. Keep keyboard navigation on the original links.
  function copy(i) {
    const card = items[wrap(i)].cloneNode(true);
    card.tabIndex = -1;
    card.setAttribute("aria-hidden", "true");
    return card;
  }

  function layout() {
    const width = parseFloat(getComputedStyle(items[0]).width);
    stride = width + parseFloat(getComputedStyle(track).columnGap);
    if (!stride) return;
    const count = Math.ceil(track.clientWidth / stride) + 2;
    if (count !== buffer) {
      buffer = count;
      track.querySelectorAll('[aria-hidden="true"].collection-item').forEach(card => card.remove());
      track.prepend(...Array.from({ length: count }, (_, i) => copy(i - count)));
      track.append(...Array.from({ length: count }, (_, i) => copy(i)));
    }
    origin = buffer * stride - (track.clientWidth - width) / 2;
    centerOriginal();
  }

  function highlight(at) {
    const center = buffer + at;
    Array.from(track.children).forEach((card, i) => {
      const side = i === center ? "center" : i < center ? "right" : "left";
      if (card.dataset.side !== side) card.dataset.side = side;
    });
  }

  function centerOriginal() {
    // Swap identical copies without animating their previous offscreen tilt.
    track.classList.add("recentering");
    highlight(index);
    track.scrollLeft = -(origin + index * stride);
    void track.offsetWidth;
    track.classList.remove("recentering");
  }

  function position() {
    return Math.round((-track.scrollLeft - origin) / stride);
  }

  // Once scrolling settles, exchange a repeated card for its identical original.
  function settle() {
    const at = position();
    index = wrap(at);
    if (at !== index) centerOriginal();
  }

  track.classList.add("is-looping");
  controls.hidden = false;
  layout();
  new ResizeObserver(layout).observe(track);
  track.addEventListener("scroll", () => {
    highlight(position());
    clearTimeout(timer);
    timer = setTimeout(settle, 140);
  });
  controls.addEventListener("click", event => {
    const button = event.target.closest("[data-step]");
    if (!button) return;
    settle();
    const next = index + Number(button.dataset.step);
    track.scrollTo({ left: -(origin + next * stride), behavior: reduced.matches ? "instant" : "smooth" });
  });
})();
