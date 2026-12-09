/**
 * For Fun — an infinite, pannable canvas.
 * One "tile" of artwork (from the <template>) is repeated in a grid. Panning
 * moves the whole layer, and the offset wraps around the tile size, so you can
 * drag forever in any direction. Drag has momentum; wheel/trackpad also pans.
 * Clicking a piece (without dragging) opens it in a lightbox.
 */
(function () {
  const TILE_W = 1400;
  const TILE_H = 1500;

  const board = document.getElementById("board");
  const layer = document.getElementById("layer");
  const tpl = document.getElementById("tile");
  const hint = document.getElementById("hint");
  const lightbox = document.getElementById("lightbox");
  const lbInner = lightbox.querySelector(".lightbox__inner");

  let cols = 0, rows = 0;
  function build() {
    const c = Math.ceil(window.innerWidth / TILE_W) + 1;
    const r = Math.ceil(window.innerHeight / TILE_H) + 1;
    if (c === cols && r === rows) return;
    cols = c; rows = r;
    layer.innerHTML = "";
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const tile = document.createElement("div");
        tile.style.cssText = `position:absolute;left:${i * TILE_W}px;top:${j * TILE_H}px;width:${TILE_W}px;height:${TILE_H}px`;
        tile.appendChild(tpl.content.cloneNode(true));
        layer.appendChild(tile);
      }
    }
  }

  // Start a little off-centre so the first view looks composed
  const START_X = -180, START_Y = -40;
  const nav = document.querySelector(".nav");
  let x = START_X, y = START_Y, vx = 0, vy = 0;
  let dragging = false, moved = 0, lastX = 0, lastY = 0, lastT = 0;

  // The canvas pans instead of scrolling, so the nav fogs whenever artwork slides under it
  let navCheck = 0;
  function updateNav() {
    if (!nav || navCheck) return;
    navCheck = requestAnimationFrame(() => {
      navCheck = 0;
      const h = nav.offsetHeight;
      const vw = window.innerWidth;
      const under = [...layer.querySelectorAll(".art")].some((a) => {
        const r = a.getBoundingClientRect();
        return r.top < h && r.bottom > 0 && r.right > 0 && r.left < vw;
      });
      nav.classList.toggle("is-scrolled", under);
    });
  }

  const mod = (n, m) => ((n % m) + m) % m;
  function render() {
    layer.style.transform = `translate3d(${mod(x, TILE_W) - TILE_W}px, ${mod(y, TILE_H) - TILE_H}px, 0)`;
    board.style.backgroundPosition = `${x}px ${y}px`;
    updateNav();
  }

  function loop() {
    if (!dragging && (Math.abs(vx) > 0.05 || Math.abs(vy) > 0.05)) {
      x += vx; y += vy;
      vx *= 0.94; vy *= 0.94;
      render();
    }
    requestAnimationFrame(loop);
  }

  function dismissHint() { hint.style.opacity = 0; }

  board.addEventListener("pointerdown", (e) => {
    dragging = true; moved = 0;
    lastX = e.clientX; lastY = e.clientY; lastT = performance.now();
    vx = vy = 0;
    board.setPointerCapture(e.pointerId);
    board.classList.add("is-dragging");
  });
  board.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    const now = performance.now(), dt = Math.max(now - lastT, 1);
    x += dx; y += dy;
    vx = (dx / dt) * 16; vy = (dy / dt) * 16;
    moved += Math.abs(dx) + Math.abs(dy);
    lastX = e.clientX; lastY = e.clientY; lastT = now;
    if (moved > 6) dismissHint();
    render();
  });
  board.addEventListener("pointerup", (e) => {
    dragging = false;
    board.classList.remove("is-dragging");
    if (moved < 6) {
      // Treat as a click: find the artwork under the pointer
      board.releasePointerCapture(e.pointerId);
      const art = document.elementFromPoint(e.clientX, e.clientY)?.closest(".art");
      if (art) open(art);
    }
  });

  board.addEventListener("wheel", (e) => {
    e.preventDefault();
    x -= e.deltaX; y -= e.deltaY;
    vx = vy = 0;
    dismissHint();
    render();
  }, { passive: false });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return close();
    const step = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key];
    if (step) { vx = step[0] / 8; vy = step[1] / 8; dismissHint(); }
  });

  function open(art) {
    const media = art.dataset.video
      ? `<video src="${art.dataset.video}" muted loop autoplay playsinline></video>`
      : `<img src="${art.querySelector("img").src}" alt="${art.querySelector("img").alt}">`;
    lbInner.innerHTML = `${media}<p>${art.dataset.title}</p>${art.dataset.meta ? `<span class="mono">${art.dataset.meta}</span>` : ""}`;
    lightbox.classList.add("is-open");
  }
  function close() { lightbox.classList.remove("is-open"); }
  lightbox.addEventListener("click", close);

  window.addEventListener("resize", () => { build(); render(); });
  build();
  render();
  loop();
})();
