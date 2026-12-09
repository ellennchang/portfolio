/**
 * Case study pages: the draggable photo carousel (Disney).
 * Cards drift slowly to the left, loop forever, follow a soft wave,
 * and can be dragged with momentum.
 */
(function () {
  document.querySelectorAll(".fx-carousel").forEach((el) => {
    const cards = [...el.querySelectorAll("img")];
    if (!cards.length) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let offset = 0, vel = 0, dragging = false, lastX = 0, lastT = 0;
    const DRIFT = -0.27; // px per frame (~16px/s)

    function layout() {
      const W = el.clientWidth, Hh = el.clientHeight;
      const cw = cards[0].offsetWidth, ch = cards[0].offsetHeight;
      const step = cw + W * 0.033; // card + gap
      const total = step * cards.length;
      const baseY = (Hh - ch) / 2;
      cards.forEach((c, i) => {
        let x = ((i * step + offset) % total + total) % total;
        if (x > W + step * 0.2) x -= total; // wrap
        x -= step * 0.6;
        const centre = (x + cw / 2) / W; // 0..1 across the viewport
        const y = baseY + Math.sin(centre * Math.PI * 2 + Math.PI / 2) * -10;
        c.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      });
    }

    function tick() {
      if (!dragging) {
        offset += vel + (reduce ? 0 : DRIFT);
        vel *= 0.94;
      }
      layout();
      requestAnimationFrame(tick);
    }

    el.addEventListener("pointerdown", (e) => {
      dragging = true; vel = 0; lastX = e.clientX; lastT = performance.now();
      el.setPointerCapture(e.pointerId);
      el.classList.add("is-dragging");
    });
    el.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX, now = performance.now();
      offset += dx;
      vel = (dx / Math.max(1, now - lastT)) * 16;
      lastX = e.clientX; lastT = now;
    });
    const end = () => { dragging = false; el.classList.remove("is-dragging"); };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);

    requestAnimationFrame(tick);
  });
})();
