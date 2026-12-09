/**
 * Lily pond hero background: impressionist and pastel, but clean.
 *
 * Inspired by Monet-style water lily paintings: soft brush-dab water in sage,
 * sky blue and blush, sun dapples, painterly lily pads seen in slight
 * perspective, and cream/pink water lilies.
 *
 * The left side (where the intro sits) fades to the page's off-white, so most
 * of the page stays light and the text stays crisp.
 *
 * Layers (bottom → top):
 *  1. Paper, plus a painted water wash (pre-rendered, two layers that shimmer)
 *  2. Ripples (cursor, throttled; bigger on click; rare ambient ones)
 *  3. Sun dapples that twinkle and drift
 *  4. Loose floating petals
 *  5. Lily pads (pre-painted) and water lilies; they drift, bob and nudge away from the cursor
 *  6. Canvas grain (CSS overlay, drawn once)
 *
 * Exposes window.heroField.setFade(0..1) so home.js can fade it out on scroll.
 */
(function () {
  const canvas = document.getElementById("field");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Inside the easter-egg overlay there is no text to keep clear, so fill the screen
  const full = !!canvas.closest(".pond");

  // ---- Palette (from the reference paintings, softened) -------------------
  const PAPER = "#fffff7";
  const WASH = [
    // [rgb, weight]
    ["184,214,176", 4.5], // sage
    ["168,202,228", 5], // sky blue
    ["210,228,208", 4], // mint
    ["246,200,214", 3.2], // blush
    ["250,236,196", 1.6], // butter
    ["222,212,238", 1.6], // lilac
  ];
  const PAD = {
    base: "#bdd4a5",
    tones: ["214,228,184", "226,230,176", "160,192,146", "176,206,160", "200,222,206"],
    edge: "rgba(110,145,105,0.28)",
  };
  const LILIES = {
    pink: { base: "#fff1f2", tip: "#f0a3b9", cup: "#f7bfcd", heart: "#f4c556" },
    cream: { base: "#fffbf2", tip: "#f6d3c8", cup: "#fdeadd", heart: "#f2c14e" },
  };
  const PERSPECTIVE = 0.74; // vertical squash: we look across the pond, not straight down

  // Pads in normalised positions. Wide screens: right side. Narrow: lower half.
  const LAYOUT_WIDE = [
    { x: 0.6, y: 0.3, r: 44, flower: "pink", fs: 1 },
    { x: 0.69, y: 0.4, r: 26 },
    { x: 0.86, y: 0.2, r: 58 },
    { x: 0.94, y: 0.52, r: 40, flower: "cream", fs: 1.1 },
    { x: 0.78, y: 0.68, r: 64 },
    { x: 0.64, y: 0.84, r: 40, flower: "pink", fs: 0.8 },
    { x: 0.93, y: 0.9, r: 50 },
    { x: 0.5, y: 0.97, r: 28 },
    { x: 1.01, y: 0.04, r: 40 },
  ];
  // Extra pads for the full-screen easter egg (bottom-left stays clear for the note)
  const LAYOUT_FULL_EXTRA = [
    { x: 0.1, y: 0.16, r: 50 },
    { x: 0.29, y: 0.3, r: 34, flower: "cream", fs: 1 },
    { x: 0.2, y: 0.56, r: 56 },
    { x: 0.4, y: 0.1, r: 28 },
    { x: 0.42, y: 0.62, r: 32, flower: "pink", fs: 0.9 },
    { x: 0.03, y: 0.4, r: 30 },
  ];
  const LAYOUT_NARROW = [
    { x: 0.8, y: 0.64, r: 40, flower: "pink", fs: 1 },
    { x: 0.22, y: 0.86, r: 44 },
    { x: 0.6, y: 0.82, r: 30, flower: "cream", fs: 1 },
    { x: 0.96, y: 0.94, r: 50 },
    { x: 0.04, y: 0.68, r: 28 },
  ];

  let w = 0, h = 0, dpr = 1, unit = 1, t = 0, wide = true;
  let fade = 1, running = true;
  let washA = null, washB = null;
  let pads = [], petals = [], dapples = [], ripples = [];
  const mouse = { x: -9999, y: -9999, moved: false, last: 0 };

  // Seeded random so the painting looks the same on every visit
  function rng(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }
  const WASH_TOTAL = WASH.reduce((s, c) => s + c[1], 0);
  function pickWash(R) {
    let v = R() * WASH_TOTAL;
    for (const [c, wt] of WASH) if ((v -= wt) <= 0) return c;
    return WASH[0][0];
  }
  function offscreen(cw, ch) {
    const c = document.createElement("canvas");
    c.width = Math.ceil(cw * dpr);
    c.height = Math.ceil(ch * dpr);
    const g = c.getContext("2d");
    g.scale(dpr, dpr);
    return [c, g];
  }

  // ---- Pre-rendered layers ---------------------------------------------------
  function makeWash(seed) {
    const [c, g] = offscreen(w, h);
    const R = rng(seed);
    const x0 = full ? -0.05 : wide ? 0.3 : 0, xs = full ? 1.1 : wide ? 0.8 : 1.1;
    const y0 = full ? -0.05 : wide ? -0.05 : 0.35, ys = full ? 1.1 : wide ? 1.1 : 0.75;

    // big soft colour pools
    for (let i = 0; i < 14; i++) {
      const x = w * (x0 + R() * xs), y = h * (y0 + R() * ys);
      const r = Math.max(w, h) * (0.14 + R() * 0.2);
      const col = pickWash(R);
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, `rgba(${col},0.7)`);
      rg.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = rg;
      g.fillRect(0, 0, w, h);
    }
    // short horizontal brush dabs, like light on moving water
    const n = Math.round((w * h) / 1300);
    for (let i = 0; i < n; i++) {
      const x = w * (x0 - 0.05 + R() * (xs + 0.1)), y = h * (y0 + R() * ys);
      g.fillStyle = `rgba(${pickWash(R)},${0.22 + R() * 0.35})`;
      g.beginPath();
      g.ellipse(x, y, (7 + R() * 24) * unit, (1.6 + R() * 3.4) * unit, (R() - 0.5) * 0.22, 0, 6.283);
      g.fill();
    }
    // pale highlight dabs (reflected sky)
    for (let i = 0; i < n * 0.25; i++) {
      const x = w * (x0 + R() * xs), y = h * (y0 + R() * ys);
      g.fillStyle = `rgba(255,255,250,${0.25 + R() * 0.35})`;
      g.beginPath();
      g.ellipse(x, y, (5 + R() * 16) * unit, (1.2 + R() * 2.2) * unit, (R() - 0.5) * 0.2, 0, 6.283);
      g.fill();
    }
    if (full) return c;
    // fade to paper where the text sits
    g.globalCompositeOperation = "destination-in";
    const m = wide ? g.createLinearGradient(w * 0.26, 0, w * 0.78, 0) : g.createLinearGradient(0, h * 0.4, 0, h * 0.75);
    m.addColorStop(0, "rgba(0,0,0,0)");
    m.addColorStop(0.45, "rgba(0,0,0,0.45)");
    m.addColorStop(1, "rgba(0,0,0,1)");
    g.fillStyle = m;
    g.fillRect(0, 0, w, h);
    return c;
  }

  function padOutline(g, r, notch, seed) {
    g.beginPath();
    g.moveTo(0, 0);
    const steps = 40;
    for (let k = 0; k <= steps; k++) {
      const a = notch / 2 + (k / steps) * (6.283 - notch);
      const rr = r * (1 + Math.sin(a * 3 + seed) * 0.025 + Math.sin(a * 7 + seed * 2) * 0.012);
      g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.closePath();
  }

  function makePad(r, notch, seed) {
    const S = r * 2 + 8;
    const [c, g] = offscreen(S, S);
    const R = rng(seed * 997 + 3);
    g.translate(S / 2, S / 2);
    padOutline(g, r, notch, seed);
    g.save();
    g.clip();
    g.fillStyle = PAD.base;
    g.fillRect(-S, -S, S * 2, S * 2);
    // painterly dabs, laid roughly along the veins
    for (let i = 0; i < 70; i++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * r;
      g.fillStyle = `rgba(${PAD.tones[Math.floor(R() * PAD.tones.length)]},${0.35 + R() * 0.4})`;
      g.beginPath();
      g.ellipse(Math.cos(a) * d, Math.sin(a) * d, r * (0.1 + R() * 0.16), r * (0.03 + R() * 0.04), a + (R() - 0.5) * 1.4, 0, 6.283);
      g.fill();
    }
    // a soft light from the top left
    const lg = g.createRadialGradient(-r * 0.35, -r * 0.4, 0, -r * 0.2, -r * 0.2, r * 1.1);
    lg.addColorStop(0, "rgba(255,255,235,0.35)");
    lg.addColorStop(1, "rgba(255,255,235,0)");
    g.fillStyle = lg;
    g.fillRect(-S, -S, S * 2, S * 2);
    // faint veins
    g.strokeStyle = "rgba(240,246,220,0.45)";
    g.lineWidth = 0.8;
    for (let k = 0; k < 9; k++) {
      const a = notch / 2 + 0.3 + (k * (6.283 - notch - 0.6)) / 8;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
      g.stroke();
    }
    g.restore();
    g.strokeStyle = PAD.edge;
    g.lineWidth = 1;
    padOutline(g, r, notch, seed);
    g.stroke();
    return c;
  }

  function petal(g, len, wid, base, tip, alpha = 1) {
    const gr = g.createLinearGradient(0, 0, 0, -len);
    gr.addColorStop(0, base);
    gr.addColorStop(0.55, base);
    gr.addColorStop(1, tip);
    g.globalAlpha = alpha;
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(wid, -len * 0.25, wid * 0.7, -len * 0.75, 0, -len);
    g.bezierCurveTo(-wid * 0.7, -len * 0.75, -wid, -len * 0.25, 0, 0);
    g.fill();
    g.strokeStyle = "rgba(200,130,150,0.18)";
    g.lineWidth = 0.6;
    g.stroke();
    g.globalAlpha = 1;
  }

  // A water lily seen at an angle: flat outer petals + an upright cup
  function makeLily(L, kind) {
    const f = LILIES[kind];
    const W = L * 2.5, H = L * 2;
    const [c, g] = offscreen(W, H);
    g.translate(W / 2, H * 0.6);

    // soft shadow on the pad
    const sh = g.createRadialGradient(0, L * 0.12, 0, 0, L * 0.12, L);
    sh.addColorStop(0, "rgba(70,100,70,0.22)");
    sh.addColorStop(1, "rgba(70,100,70,0)");
    g.fillStyle = sh;
    g.save();
    g.scale(1, 0.4);
    g.beginPath();
    g.arc(0, L * 0.3, L, 0, 6.283);
    g.fill();
    g.restore();

    const outer = (front) => {
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * 6.283 + 0.2;
        if ((Math.cos(a) < 0) !== front) continue;
        g.save();
        g.scale(1, 0.42);
        g.rotate(a);
        petal(g, L, L * 0.34, f.base, f.tip);
        g.restore();
      }
    };
    const cup = (angles, len, wid, y, col) => {
      for (const a of angles) {
        g.save();
        g.translate(0, y);
        g.rotate(a);
        petal(g, len, wid, f.base, col);
        g.restore();
      }
    };

    outer(false); // back flat petals
    cup([-1.0, -0.5, 0, 0.5, 1.0], L * 0.82, L * 0.27, 0, f.tip);
    // golden heart
    g.fillStyle = f.heart;
    g.beginPath();
    g.ellipse(0, -L * 0.14, L * 0.24, L * 0.1, 0, 0, 6.283);
    g.fill();
    g.fillStyle = "rgba(255,240,180,0.9)";
    for (let k = 0; k < 9; k++) {
      g.beginPath();
      g.arc((k - 4) * L * 0.045, -L * 0.2 - Math.abs(k - 4) * -L * 0.01, L * 0.022, 0, 6.283);
      g.fill();
    }
    outer(true); // front flat petals
    cup([-0.72, -0.25, 0.25, 0.72], L * 0.66, L * 0.25, L * 0.06, f.cup);
    return c;
  }

  // ---- Setup -------------------------------------------------------------------
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    wide = w >= 900;
    unit = Math.max(0.6, Math.min(w, h * 1.4) / 1100);

    washA = makeWash(11);
    washB = makeWash(29);

    const layout = wide ? (full ? LAYOUT_WIDE.concat(LAYOUT_FULL_EXTRA) : LAYOUT_WIDE) : LAYOUT_NARROW;
    pads = layout.map((p, i) => {
      const r = p.r * unit * 1.25;
      const notch = 0.3 + (i % 3) * 0.06;
      return {
        ...p,
        r,
        ox: p.x * w, oy: p.y * h, x: p.x * w, y: p.y * h,
        vx: 0, vy: 0,
        a: i * 1.7 + 0.4,
        spin: (i % 2 ? 1 : -1) * (0.0002 + i * 0.00003),
        bob: 0,
        seed: i * 13.7,
        img: makePad(r, notch, i + 1),
        lily: p.flower ? makeLily(r * 0.85 * (p.fs || 1), p.flower) : null,
      };
    });

    const R = rng(7);
    const inPond = () => full
      ? [w * R(), h * R()]
      : wide
      ? [w * (0.45 + R() * 0.55), h * R()]
      : [w * R(), h * (0.5 + R() * 0.5)];

    petals = Array.from({ length: 5 }, (_, i) => {
      const [x, y] = inPond();
      return { x, y, a: R() * 6.28, s: 0.1 + R() * 0.1, c: i % 2 ? LILIES.pink : LILIES.cream, size: (6 + R() * 4) * unit };
    });

    dapples = Array.from({ length: wide ? 30 : 16 }, () => {
      const [x, y] = inPond();
      return { x, y, ph: R() * 6.28, sp: 0.008 + R() * 0.012, len: (4 + R() * 9) * unit, drift: 0.04 + R() * 0.06 };
    });
  }

  // ---- Drawing -----------------------------------------------------------------
  function drawWater() {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, w, h);
    // two painted layers, gently sliding and cross-fading = shimmering water
    const ox = Math.sin(t * 0.004) * 5;
    ctx.drawImage(washA, ox, 0, w, h);
    ctx.globalAlpha = 0.45 + Math.sin(t * 0.006) * 0.3;
    ctx.drawImage(washB, -ox, Math.cos(t * 0.005) * 2, w, h);
    ctx.globalAlpha = 1;
  }

  function drawRipples() {
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.r += r.speed;
      r.a *= 0.984;
      if (r.a < 0.01) { ripples.splice(i, 1); continue; }
      for (const k of [1, 0.66, 0.36]) {
        const rr = r.r * k;
        if (rr < 2) continue;
        // light crest and soft shadow, squashed for perspective
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = `rgba(255,255,255,${r.a * 0.85 * k})`;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, rr, rr * 0.5, 0, 0, 6.283);
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.strokeStyle = `rgba(100,135,140,${r.a * 0.32 * k})`;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y + 1.5, rr, rr * 0.5, 0, 0, 6.283);
        ctx.stroke();
      }
    }
  }

  function drawDapples() {
    for (const d of dapples) {
      d.x += d.drift;
      if (d.x > w + 20) d.x = wide && !full ? w * 0.45 : -20;
      const v = (Math.sin(t * d.sp + d.ph) + 1) / 2;
      const a = Math.pow(v, 6);
      if (a < 0.03) continue;
      ctx.fillStyle = `rgba(255,255,252,${a * 0.85})`;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.len * (0.6 + a * 0.4), 1.3 * unit + a, 0, 0, 6.283);
      ctx.fill();
    }
  }

  function drawPetals() {
    for (const pt of petals) {
      pt.x += Math.cos(t * 0.0015 + pt.a) * 0.06 + pt.s * 0.45;
      pt.y += Math.sin(t * 0.0012 + pt.a) * 0.05;
      pt.a += 0.0012;
      if (pt.x > w + 20) { pt.x = wide && !full ? w * 0.45 : -20; }
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.scale(1, PERSPECTIVE * 0.7);
      ctx.rotate(pt.a * 3);
      petal(ctx, pt.size * 1.8, pt.size * 0.75, pt.c.base, pt.c.tip, 0.9);
      ctx.restore();
    }
  }

  function drawPad(p) {
    const s = 1 + Math.sin(p.bob * Math.PI) * 0.035;
    const S = p.r * 2 + 8;
    // soft shadow on the water
    ctx.save();
    ctx.translate(p.x + 2, p.y + 5);
    ctx.scale(s, s * PERSPECTIVE);
    const sg = ctx.createRadialGradient(0, 0, p.r * 0.6, 0, 0, p.r * 1.15);
    sg.addColorStop(0, "rgba(80,110,115,0.14)");
    sg.addColorStop(1, "rgba(80,110,115,0)");
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(0, 0, p.r * 1.15, 0, 6.283);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s * PERSPECTIVE);
    ctx.rotate(p.a);
    ctx.drawImage(p.img, -S / 2, -S / 2, S, S);
    ctx.restore();

    if (p.lily) {
      const L = p.lily;
      const lw = L.width / dpr, lh = L.height / dpr;
      const bob = Math.sin(t * 0.01 + p.seed) * 1.2 - Math.sin(p.bob * Math.PI) * 3;
      ctx.drawImage(L, p.x - lw / 2 - p.r * 0.1, p.y - lh * 0.6 + bob - p.r * 0.05, lw, lh);
    }
  }

  // ---- Simulation --------------------------------------------------------------
  function step() {
    const now = performance.now();
    if (mouse.moved && now - mouse.last > 650) {
      ripples.push({ x: mouse.x, y: mouse.y, r: 3, a: 0.45, speed: 0.45 });
      mouse.last = now;
      mouse.moved = false;
    }
    if (t % 520 === 140) {
      const x = wide ? w * (0.5 + Math.random() * 0.45) : w * Math.random();
      const y = wide ? h * (0.15 + Math.random() * 0.75) : h * (0.55 + Math.random() * 0.4);
      ripples.push({ x, y, r: 3, a: 0.35, speed: 0.38 });
    }

    for (const p of pads) {
      const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
      const reach = p.r + 60;
      if (d < reach) {
        const f = (1 - d / reach) * 0.05;
        p.vx += (dx / (d || 1)) * f;
        p.vy += (dy / (d || 1)) * f;
      }
      for (const r of ripples) {
        if (r.a > 0.15 && Math.abs(Math.hypot(p.x - r.x, (p.y - r.y) * 2) - r.r) < 6) p.bob = Math.max(p.bob, 0.001);
      }
      if (p.bob > 0) p.bob = p.bob >= 1 ? 0 : p.bob + 0.018;

      p.vx += Math.sin(t * 0.0021 + p.seed) * 0.0035 + (p.ox - p.x) * 0.0009;
      p.vy += Math.cos(t * 0.0017 + p.seed) * 0.0035 + (p.oy - p.y) * 0.0009;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.x += p.vx;
      p.y += p.vy;
      p.a += p.spin;
    }
  }

  function frame() {
    if (!running) return;
    t++;
    if (!reduce) step();
    drawWater();
    drawRipples();
    drawDapples();
    drawPetals();
    for (const p of pads) drawPad(p);
    if (!reduce) requestAnimationFrame(frame);
  }

  // ---- Canvas grain overlay (drawn once, CSS-blended) --------------------------
  function addGrain() {
    const n = document.createElement("canvas");
    n.width = n.height = 160;
    const g = n.getContext("2d");
    const img = g.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 128 + (Math.random() - 0.5) * 90;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 10;
    }
    g.putImageData(img, 0, 0);
    const overlay = document.createElement("div");
    overlay.className = "pond-grain";
    overlay.setAttribute("aria-hidden", "true");
    overlay.style.cssText = `position:fixed;inset:0;z-index:0;pointer-events:none;
      background-image:url(${n.toDataURL()});mix-blend-mode:multiply;transition:opacity .3s`;
    canvas.after(overlay);
    return overlay;
  }
  const grain = addGrain();

  // ---- Events --------------------------------------------------------------------
  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { resize(); if (reduce) frame(); }, 120);
  });
  window.addEventListener("pointermove", (e) => {
    if (fade < 0.2) return;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.moved = true;
  });
  document.documentElement.addEventListener("pointerleave", () => { mouse.x = mouse.y = -9999; });
  window.addEventListener("pointerdown", (e) => {
    if (fade < 0.2 || e.target.closest("a, button")) return;
    ripples.push({ x: e.clientX, y: e.clientY, r: 4, a: 0.6, speed: 0.7 });
  });

  window.heroField = {
    setFade(v) {
      fade = v;
      canvas.style.opacity = v;
      grain.style.opacity = v;
      const shouldRun = v > 0.01;
      if (shouldRun && !running) { running = true; requestAnimationFrame(frame); }
      else if (!shouldRun) running = false;
    },
  };

  resize();
  frame();
})();
