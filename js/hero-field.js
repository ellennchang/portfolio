/**
 * Hero field — an interactive dot grid.
 *  - Dots breathe with a slow travelling wave.
 *  - Near the cursor they swell, push away and pick up a pastel tint.
 *  - Clicking sends out a ripple ring.
 *  - Soft colour blooms drift underneath.
 * Exposes window.heroField.setFade(0..1) so the page can fade it on scroll.
 */
(function () {
  const canvas = document.getElementById("field");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const css = getComputedStyle(document.documentElement);
  const tok = (n) => css.getPropertyValue(n).trim();
  const ACCENTS = [tok("--lavender"), tok("--pink"), tok("--orange"), tok("--blue"), tok("--tomato")].map(hexToRgb);
  const INK = hexToRgb(tok("--ink"));

  const SPACING = 26;
  const RADIUS = 170; // cursor influence radius

  let w, h, dpr, dots = [];
  let mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999, active: false };
  let ripples = [];
  let fade = 1;
  let running = true;

  const blobs = [
    { c: ACCENTS[0], x: 0.2, y: 0.3, r: 0.38, sx: 0.00011, sy: 0.00017 },
    { c: ACCENTS[1], x: 0.8, y: 0.25, r: 0.32, sx: 0.00015, sy: 0.00009 },
    { c: hexToRgb(tok("--butter")), x: 0.6, y: 0.8, r: 0.42, sx: 0.00008, sy: 0.00013 },
  ];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    dots = [];
    const cols = Math.ceil(w / SPACING) + 1;
    const rows = Math.ceil(h / SPACING) + 1;
    const ox = (w - (cols - 1) * SPACING) / 2;
    const oy = (h - (rows - 1) * SPACING) / 2;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = ox + i * SPACING;
        const y = oy + j * SPACING;
        dots.push({
          bx: x, by: y, x, y, vx: 0, vy: 0, heat: 0,
          tint: ACCENTS[(i * 7 + j * 13) % ACCENTS.length],
        });
      }
    }
  }

  function frame(t) {
    if (!running) return;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = fade;

    // Colour blooms
    for (const b of blobs) {
      const bx = (b.x + Math.sin(t * b.sx * 6.28) * 0.12) * w;
      const by = (b.y + Math.cos(t * b.sy * 6.28) * 0.12) * h;
      const r = b.r * Math.max(w, h);
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, r);
      g.addColorStop(0, `rgba(${b.c},0.38)`);
      g.addColorStop(1, `rgba(${b.c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // Ease the cursor so the field feels liquid
    mouse.x += (mouse.tx - mouse.x) * 0.14;
    mouse.y += (mouse.ty - mouse.y) * 0.14;

    ripples = ripples.filter((r) => (r.r += 9) < r.max);

    for (const d of dots) {
      const dx = d.bx - mouse.x;
      const dy = d.by - mouse.y;
      const dist = Math.hypot(dx, dy);
      let force = 0;

      if (dist < RADIUS) {
        force = (1 - dist / RADIUS) ** 2;
        d.vx += (dx / (dist || 1)) * force * 2.2;
        d.vy += (dy / (dist || 1)) * force * 2.2;
      }
      for (const r of ripples) {
        const rd = Math.hypot(d.bx - r.x, d.by - r.y);
        const band = 1 - Math.min(Math.abs(rd - r.r) / 40, 1);
        if (band > 0) {
          const k = band * (1 - r.r / r.max) * 3;
          d.vx += ((d.bx - r.x) / (rd || 1)) * k;
          d.vy += ((d.by - r.y) / (rd || 1)) * k;
          force = Math.max(force, band * 0.8);
        }
      }

      // Spring back home
      d.vx += (d.bx - d.x) * 0.06;
      d.vy += (d.by - d.y) * 0.06;
      d.vx *= 0.82;
      d.vy *= 0.82;
      d.x += d.vx;
      d.y += d.vy;
      d.heat += (force - d.heat) * 0.12;

      const wave = reduce ? 0.5 : (Math.sin(d.bx * 0.008 + d.by * 0.006 - t * 0.0012) + 1) / 2;
      const r = 0.9 + wave * 0.9 + d.heat * 4.2;
      const c = mix(INK, d.tint, Math.min(d.heat * 1.6, 1));
      const a = 0.16 + wave * 0.14 + d.heat * 0.7;

      ctx.beginPath();
      ctx.arc(d.x, d.y, r, 0, 6.2832);
      ctx.fillStyle = `rgba(${c},${a})`;
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.replace("#", ""), 16);
    return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  }
  function mix(a, b, t) {
    const A = a.split(",").map(Number), B = b.split(",").map(Number);
    return A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",");
  }

  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", (e) => {
    mouse.tx = e.clientX;
    mouse.ty = e.clientY;
    if (!mouse.active) { mouse.x = mouse.tx; mouse.y = mouse.ty; mouse.active = true; }
  });
  document.documentElement.addEventListener("pointerleave", () => { mouse.tx = mouse.ty = -9999; mouse.active = false; });
  window.addEventListener("pointerdown", (e) => {
    if (fade < 0.2 || e.target.closest("a, button")) return;
    ripples.push({ x: e.clientX, y: e.clientY, r: 0, max: Math.max(w, h) * 0.7 });
  });

  window.heroField = {
    setFade(v) {
      fade = v;
      const shouldRun = v > 0.01;
      if (shouldRun && !running) { running = true; requestAnimationFrame(frame); }
      else if (!shouldRun) { running = false; ctx.clearRect(0, 0, w, h); }
    },
  };

  resize();
  requestAnimationFrame(frame);
})();
