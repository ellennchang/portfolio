/**
 * Soft painted lily pond along the top of the home page.
 *
 * Water: soft colour pools with light horizontal brushstrokes on top, each
 * stroke mostly taking the colour of the pool beneath it.
 *
 * Lily pads: clean, illustrated pads (notch, veins, soft shading, shadow), some
 * with a layered water-lily blossom, floating and bobbing on top.
 *
 * Movement: the water sways gently, two washes slowly cross-fade, pads drift,
 * raindrop ripples land on their own every second or two, and clicks send out
 * a larger pair of ripple rings. Ripples rock any pads they pass.
 *
 * The bottom fade is a CSS mask on .wash; the top-right weighting is baked in.
 * Rendering pauses when the wash is scrolled out of view.
 *
 * The same painter also draws the full-screen pond (the logo easter egg):
 * window.PondPainter(canvas, { full: true }) fills the whole screen evenly,
 * adds more pads, lets drops land anywhere, and pads drift aside from the cursor.
 * It returns { setFade(0 or 1) } to start and pause it.
 */
(function () {
  function createPond(canvas, opts = {}) {
  const full = !!opts.full;
  const ctx = canvas.getContext("2d");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Edit these to change the colours: [rgb, weight]
  const WASH = [
    ["184,214,176", 4.5], // sage
    ["168,202,228", 5], // sky blue
    ["210,228,208", 3.5], // mint
    ["246,200,214", 3.2], // blush
    ["250,236,196", 1.6], // butter
    ["222,212,238", 1.8], // lilac
  ];
  const PAD_LIGHT = "198,224,190";
  const PAD_MID = "164,202,164";
  const PAD_DARK = "126,170,138";
  const SHADOW = "92,128,146";

  const M = 12; // painted past the edges so the sway never shows a gap
  const ROW = 4; // sway slice height (css px)
  let w = 0, h = 0, dpr = 1, unit = 1, t = 0;
  let layerA = null, layerB = null, pads = [], ripples = [];
  let visible = true, raf = 0, paused = full; // the pond waits until it's opened
  const mouse = { x: 0, y: 0, moved: false, last: 0, cx: -9999, cy: -9999 };
  let nextDrop = 0;

  function rng(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }
  const TOTAL = WASH.reduce((s, c) => s + c[1], 0);
  const pick = (R) => {
    let v = R() * TOTAL;
    for (const [c, wt] of WASH) if ((v -= wt) <= 0) return c;
    return WASH[0][0];
  };
  const gauss = (R) => (R() + R() + R() - 1.5) / 1.5;

  // strongest in the top-right corner, fading toward the text on the left
  function weight(x, y) {
    if (full) return 1;
    const d = Math.hypot(x - w * 0.92, y) / Math.max(w * 0.95, h);
    if (d < 0.5) return 1 - d * 0.5;
    return Math.max(0.12, 0.75 - (d - 0.5) * 1.26);
  }

  // ---- watercolour washes ------------------------------------------------
  function deform(pts, depth, vari, R) {
    for (let d = 0; d < depth; d++) {
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        out.push(a, { x: (a.x + b.x) / 2 + gauss(R) * len * vari, y: (a.y + b.y) / 2 + gauss(R) * len * vari });
      }
      pts = out;
    }
    return pts;
  }
  function fillPoly(g, pts) {
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.closePath();
    g.fill();
  }
  function wash(g, R, x, y, r, col, alpha, flat, layers) {
    let base = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.283, k = 0.85 + R() * 0.3;
      base.push({ x: x + Math.cos(a) * r * k, y: y + Math.sin(a) * r * flat * k });
    }
    base = deform(base, 2, 0.45, R);
    g.fillStyle = `rgba(${col},${alpha})`;
    for (let i = 0; i < layers; i++) fillPoly(g, deform(base, 3, 0.32, R));
  }

  // One soft brushstroke: a few thin parallel hairs along a gentle curve,
  // shorter at the edges so the stroke tapers.
  function brush(g, R, x, y, len, wid, ang, bend, col, a) {
    const nb = Math.max(3, Math.round(wid / 1.3));
    const lw = (wid / nb) * 1.8;
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.lineCap = "round";
    g.lineWidth = lw;
    for (let b = 0; b < nb; b++) {
      const u = b / (nb - 1) - 0.5;
      const off = u * wid + (R() - 0.5) * lw;
      const L = len * (1 - Math.abs(u) * 0.6) * (0.7 + R() * 0.3);
      const s = (R() - 0.5) * len * 0.15;
      g.strokeStyle = `rgba(${col},${a * (0.6 + R() * 0.4)})`;
      g.beginPath();
      g.moveTo(s - L / 2, off);
      g.quadraticCurveTo(s, off + bend, s + L / 2, off + (R() - 0.5) * wid * 0.4);
      g.stroke();
    }
    g.restore();
  }

  function paintWater(seed) {
    const c = document.createElement("canvas");
    c.width = Math.ceil((w + 2 * M) * dpr);
    c.height = Math.ceil(h * dpr);
    const g = c.getContext("2d");
    g.scale(dpr, dpr);
    g.translate(M, 0);
    const R = rng(seed);
    const X = () => -M + R() * (w + 2 * M);
    const area = w * h;
    const span = full ? 1.02 : 0.85; // how far down the strokes go

    // 1. soft colour pools underneath; strokes mostly take their pool's colour
    const pools = [];
    for (let i = 0, n = full ? 16 : 11; i < n; i++) {
      const x = w * (full ? -0.05 + R() * 1.1 : 0.1 + R() * 1.0);
      const y = h * (full ? -0.1 + R() * 1.2 : -0.15 + R() * 0.7);
      const r = Math.max(w, h) * (0.14 + R() * 0.18);
      const col = pick(R);
      pools.push({ x, y, r, col });
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, `rgba(${col},0.55)`);
      rg.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = rg;
      g.fillRect(-M, 0, w + 2 * M, h);
    }
    const zone = (x, y) => {
      if (R() < 0.2) return pick(R); // occasional accent colour
      let best = pools[0], bs = -1;
      for (const p of pools) {
        const sc = p.r / (Math.hypot(x - p.x, (y - p.y) * 1.4) + 1) * (0.7 + R() * 0.6);
        if (sc > bs) { bs = sc; best = p; }
      }
      return best.col;
    };
    const B = (x, y, len, wid, ang, bend, a) => brush(g, R, x, y, len, wid, ang, bend, zone(x, y), a);

    // 2. broad horizontal sweeps of water
    for (let i = 0, n = area / 8000; i < n; i++) {
      B(X(), R() * h * span, (60 + R() * 120) * unit, (8 + R() * 12) * unit,
        (R() - 0.5) * 0.1, (R() - 0.5) * 8 * unit, 0.14 + R() * 0.14);
    }
    // 3. short dabs, gently angled (horizontal only; no vertical streaks)
    for (let i = 0, n = area / 2800; i < n; i++) {
      B(X(), R() * h * span, (12 + R() * 28) * unit, (3 + R() * 5) * unit,
        (R() - 0.5) * 0.35, (R() - 0.5) * 4 * unit, 0.2 + R() * 0.2);
    }
    // 4. pale sky caught on the surface
    for (let i = 0, n = area / 7000; i < n; i++) {
      brush(g, R, X(), R() * h * span, (8 + R() * 20) * unit, (2 + R() * 2.5) * unit,
        (R() - 0.5) * 0.2, (R() - 0.5) * 3 * unit, "255,255,250", 0.3 + R() * 0.3);
    }

    if (full) return c; // the pond is painted evenly edge to edge
    g.globalCompositeOperation = "destination-in";
    const m = g.createRadialGradient(w * 0.92, 0, 0, w * 0.92, 0, Math.max(w * 0.95, h));
    m.addColorStop(0, "rgba(0,0,0,1)");
    m.addColorStop(0.5, "rgba(0,0,0,0.75)");
    m.addColorStop(1, "rgba(0,0,0,0.12)");
    g.fillStyle = m;
    g.fillRect(-M, 0, w + 2 * M, h);
    return c;
  }

  // ---- lily pads ---------------------------------------------------------
  // Pad outline: a circle seen at an angle, with a notch and a hand-drawn wobble
  // (a few overlapping waves so no two pads share the same edge).
  function padPath(g, cx, cy, rx, ry, notch, wob, grow = 1, dx = 0, dy = 0) {
    const gap = 0.19 + Math.sin(wob) * 0.04;
    g.beginPath();
    g.moveTo(cx + dx + Math.cos(notch) * rx * 0.08, cy + dy + Math.sin(notch) * ry * 0.08);
    for (let i = 0; i <= 72; i++) {
      const a = notch + gap + (i / 72) * (6.283 - 2 * gap);
      const k = grow * (1 + Math.sin(a * 2 + wob) * 0.04 + Math.sin(a * 5 + wob * 2.3) * 0.022 + Math.sin(a * 11 + wob * 1.7) * 0.01);
      g.lineTo(cx + dx + Math.cos(a) * rx * k, cy + dy + Math.sin(a) * ry * k);
    }
    g.closePath();
  }

  function petal(g, R, x, y, ang, len, wid, inner, outer) {
    ang += (R() - 0.5) * 0.14;
    len *= 0.9 + R() * 0.2;
    wid *= 0.88 + R() * 0.24;
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    const gr = g.createLinearGradient(0, 0, 0, -len);
    gr.addColorStop(0, `rgb(${inner})`);
    gr.addColorStop(1, `rgb(${outer})`);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(wid, -len * 0.25, wid * 0.7, -len * 0.8, (R() - 0.5) * wid * 0.3, -len);
    g.bezierCurveTo(-wid * 0.7, -len * 0.8, -wid, -len * 0.25, 0, 0);
    g.globalAlpha = 0.92;
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = "rgba(214,140,168,0.2)";
    g.lineWidth = 0.6;
    g.stroke();
    // a couple of soft strokes along the petal
    brush(g, R, (R() - 0.5) * wid * 0.4, -len * 0.55, len * 0.55, wid * 0.45, -Math.PI / 2, (R() - 0.5) * 2, "255,250,250", 0.3);
    brush(g, R, (R() - 0.5) * wid * 0.5, -len * 0.3, len * 0.35, wid * 0.4, -Math.PI / 2, 0, inner, 0.25);
    g.restore();
  }

  function blossom(g, R, x, y, s) {
    // back row, wide and pale
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 2.5;
      petal(g, R, x, y, a, s * (1 - Math.abs(a) * 0.12), s * 0.3, "240,178,200", "255,242,246");
    }
    // centre
    brush(g, R, x, y - s * 0.22, s * 0.4, s * 0.16, 0, 0, "247,206,112", 0.95);
    // front row, pinker and shorter
    for (let i = 0; i < 5; i++) {
      const a = (i / 4 - 0.5) * 1.8;
      petal(g, R, x, y + s * 0.06, a, s * 0.78 * (1 - Math.abs(a) * 0.1), s * 0.28, "232,152,184", "253,226,234");
    }
    // two low side petals resting on the pad
    petal(g, R, x, y + s * 0.08, -1.75, s * 0.7, s * 0.24, "236,166,192", "255,236,242");
    petal(g, R, x, y + s * 0.08, 1.75, s * 0.7, s * 0.24, "236,166,192", "255,236,242");
  }

  function paintPad(R, rx, bloom) {
    const ry = rx * 0.42;
    const bs = rx * 0.5; // blossom size
    const pw = Math.ceil(rx * 2.3 + 8);
    const top = bloom ? bs * 1.05 : 4;
    const ph = Math.ceil(top + ry * 2.4 + 8);
    const c = document.createElement("canvas");
    c.width = Math.ceil(pw * dpr);
    c.height = Math.ceil(ph * dpr);
    const g = c.getContext("2d");
    g.scale(dpr, dpr);
    const cx = pw / 2, cy = top + ry * 1.1;
    const notch = Math.PI * (0.25 + R() * 0.5) + (R() < 0.5 ? 0 : Math.PI); // notch toward viewer or away
    const wob = R() * 6.28;
    const s = Math.max(0.6, rx / 30);
    const path = (grow, dx, dy) => padPath(g, cx, cy, rx, ry, notch, wob, grow, dx, dy);

    // soft shadow in the water
    const sh = g.createRadialGradient(cx, cy + ry * 0.25, 0, cx, cy + ry * 0.25, rx * 1.12);
    sh.addColorStop(0, `rgba(${SHADOW},0.16)`);
    sh.addColorStop(1, `rgba(${SHADOW},0)`);
    g.save();
    g.translate(0, cy + ry * 0.25);
    g.scale(1, 0.45);
    g.translate(0, -(cy + ry * 0.25));
    g.fillStyle = sh;
    g.fillRect(0, 0, pw, ph * 3);
    g.restore();

    // pad body: light at the back, deeper at the front. A couple of slightly
    // offset, faint passes underneath give the edge a soft, painted feel.
    const body = g.createLinearGradient(0, cy - ry, 0, cy + ry);
    body.addColorStop(0, `rgb(${PAD_LIGHT})`);
    body.addColorStop(0.55, `rgb(${PAD_MID})`);
    body.addColorStop(1, `rgb(${PAD_DARK})`);
    g.fillStyle = body;
    g.globalAlpha = 0.25;
    path(1.04, (R() - 0.5) * 2, (R() - 0.5) * 1.5); g.fill();
    path(1.02, (R() - 0.5) * 2, (R() - 0.5) * 1.5); g.fill();
    g.globalAlpha = 0.9;
    path(1, 0, 0); g.fill();
    g.globalAlpha = 1;

    g.save();
    path(1, 0, 0);
    g.clip();
    // mottling and loose brush dabs across the surface
    for (let i = 0; i < 4; i++) {
      wash(g, R, cx + (R() - 0.5) * rx * 1.2, cy + (R() - 0.5) * ry, rx * (0.2 + R() * 0.25),
        R() < 0.6 ? PAD_DARK : "220,236,210", 0.06, 0.5, 8);
    }
    const tones = [PAD_LIGHT, PAD_MID, PAD_DARK, "220,236,210"];
    for (let i = 0, n = rx * 1.4; i < n; i++) {
      const th = R() * 6.283, r = Math.sqrt(R());
      const px = cx + Math.cos(th) * rx * r, py = cy + Math.sin(th) * ry * r;
      const tone = py > cy + ry * 0.3 && R() < 0.6 ? PAD_DARK : tones[Math.floor(R() * tones.length)];
      brush(g, R, px, py, (5 + R() * 9) * s, (1.8 + R() * 2.5) * s, (R() - 0.5) * 0.6, (R() - 0.5) * 2, tone, 0.16 + R() * 0.18);
    }
    // veins: loose, broken lines radiating from the centre
    g.lineCap = "round";
    for (let i = 1; i < 11; i++) {
      const a = notch + (i / 11) * 6.283 + (R() - 0.5) * 0.12;
      const r0 = 0.1 + R() * 0.08, r1 = 0.6 + R() * 0.3;
      const bend = (R() - 0.5) * 0.2;
      const steps = 3;
      for (let k = 0; k < steps; k++) {
        if (R() < 0.18) continue; // leave little gaps
        const u0 = r0 + ((r1 - r0) * k) / steps, u1 = r0 + ((r1 - r0) * (k + 0.85)) / steps;
        g.strokeStyle = `rgba(232,244,226,${0.3 + R() * 0.3})`;
        g.lineWidth = Math.max(0.5, rx / 50) * (0.7 + R() * 0.6);
        g.beginPath();
        g.moveTo(cx + Math.cos(a + bend * u0) * rx * u0, cy + Math.sin(a + bend * u0) * ry * u0);
        g.lineTo(cx + Math.cos(a + bend * u1) * rx * u1, cy + Math.sin(a + bend * u1) * ry * u1);
        g.stroke();
      }
    }
    g.restore();

    // rim: broken darker edge, with light catching the back
    path(1, 0, 0);
    g.strokeStyle = `rgba(${PAD_DARK},0.35)`;
    g.lineWidth = 0.8;
    g.stroke();
    for (let i = 0; i < 16; i++) {
      const a0 = R() * 6.283, len = 0.25 + R() * 0.5;
      const da = Math.atan2(Math.sin(a0 - notch), Math.cos(a0 - notch));
      if (Math.abs(da) < 0.35) continue;
      const front = Math.sin(a0) > 0;
      g.strokeStyle = front ? `rgba(${PAD_DARK},${0.35 + R() * 0.35})` : `rgba(255,255,250,${0.3 + R() * 0.35})`;
      g.lineWidth = (0.8 + R() * 0.9) * Math.min(1.4, s);
      g.beginPath();
      g.ellipse(cx, cy, rx * (front ? 0.99 : 0.95), ry * (front ? 0.99 : 0.92), 0, a0, a0 + len);
      g.stroke();
    }

    if (bloom) blossom(g, R, cx + (R() - 0.5) * rx * 0.3, cy - ry * 0.05, bs);
    return { img: c, pw, ph, anchor: cy };
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return false;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    unit = Math.max(0.6, Math.min(w, h * 1.6) / 1100);
    layerA = paintWater(11);
    layerB = paintWater(29);

    const R = rng(7);
    pads = [];
    const want = full ? Math.min(18, Math.max(6, Math.round((w * h) / 80000))) : Math.max(3, Math.round(w / 300));
    const maxBlooms = full ? Math.ceil(want / 3) : 2;
    let blooms = 0;
    for (let tries = 0; pads.length < want && tries < 600; tries++) {
      const y = h * (full ? 0.08 + R() * 0.88 : 0.08 + R() * 0.36);
      const x = w * (full ? 0.03 + R() * 0.94 : 0.45 + R() * 0.55);
      if (full && (x < w * 0.42 || w < 700) && y > h * (w < 700 ? 0.64 : 0.6)) continue; // keep the note readable
      if (full && x > w * 0.78 && y < h * 0.12) continue; // and the close button clear
      const rx = (24 + R() * 22) * unit * (full ? 0.75 + (y / h) * 0.55 : 0.7 + (y / h) * 0.9); // nearer = bigger
      if (pads.some((p) => Math.hypot(p.x - x, (p.y - y) * 2.2) < (p.rx + rx) * 1.25)) continue;
      const bloom = blooms < maxBlooms && R() < 0.5;
      if (bloom) blooms++;
      pads.push({ x, y, hy: y, rx, vx: 0, vy: 0, ph: R() * 6.28, drift: 0.015 + R() * 0.025, kick: 0, ...paintPad(R, rx, bloom) });
    }
    return true;
  }

  // draw a wash sliced into thin rows, each swayed sideways like water
  function drawWater(img, alpha, phase) {
    ctx.globalAlpha = alpha;
    const sw = img.width;
    for (let y = 0; y < h; y += ROW) {
      const off = reduce ? 0
        : Math.sin(y * 0.04 + t * 0.022 + phase) * 1.6 + Math.sin(y * 0.011 - t * 0.011 + phase) * 2.6;
      const rh = Math.min(ROW, h - y);
      ctx.drawImage(img, 0, y * dpr, sw, rh * dpr, -M + off, y, w + 2 * M, rh);
    }
    ctx.globalAlpha = 1;
  }

  // ---- ripples -------------------------------------------------------------
  function addRipple(x, y, size) {
    if (size === "click") {
      ripples.push({ x, y, r: 2, a: 0.85, v: 1.35 * unit, lw: 1.8, fade: 0.988, delay: 0 });
      ripples.push({ x, y, r: 2, a: 0.6, v: 1.05 * unit, lw: 1.3, fade: 0.988, delay: 18 });
    } else if (size === "drop") {
      // a raindrop: three close rings, smaller and softer than a click
      [0, 12, 24].forEach((delay, i) => ripples.push({
        x, y, r: 1, a: 0.9 - i * 0.15, v: (0.95 - i * 0.09) * Math.max(unit, 0.85), lw: 1.4 - i * 0.15, sh: 0.6, fade: 0.989, delay,
      }));
    } else {
      ripples.push({ x, y, r: 2, a: 0.38, v: 0.55 * unit, lw: 1.1, fade: 0.984, delay: 0 });
    }
  }
  function ring(rp) {
    const ry = rp.r * 0.42;
    ctx.lineWidth = rp.lw * 1.2;
    ctx.strokeStyle = `rgba(${SHADOW},${rp.a * (rp.sh || 0.3)})`;
    ctx.beginPath();
    ctx.ellipse(rp.x, rp.y + rp.lw * 1.4, rp.r, ry, 0, 0, 6.283);
    ctx.stroke();
    ctx.lineWidth = rp.lw;
    ctx.strokeStyle = `rgba(255,255,253,${rp.a})`;
    ctx.beginPath();
    ctx.ellipse(rp.x, rp.y, rp.r, ry, 0, 0, 6.283);
    ctx.stroke();
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    drawWater(layerA, 1, 0);
    drawWater(layerB, reduce ? 0.4 : 0.45 + Math.sin(t * 0.006) * 0.35, 2.1);

    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      if (rp.delay > 0) { rp.delay--; continue; }
      rp.r += rp.v;
      rp.v *= 0.993;
      rp.a *= rp.fade;
      if (rp.a < 0.015) { ripples.splice(i, 1); continue; }
      ring(rp);
      for (const p of pads) {
        const d = Math.hypot(p.x - rp.x, (p.y - rp.y) / 0.42);
        if (Math.abs(d - rp.r) < p.rx * 0.6) p.kick = Math.max(p.kick, rp.a * 3);
      }
    }

    for (const p of pads) {
      if (!reduce) {
        if (full) {
          // drift gently aside when the cursor comes near, then settle
          const dx = p.x - mouse.cx, dy = (p.y - mouse.cy) * 2.2;
          const d = Math.hypot(dx, dy), reach = p.rx * 1.9;
          if (d < reach && d > 0.1) {
            const f = (1 - d / reach) * 0.3;
            p.vx += (dx / d) * f;
            p.vy += (dy / d) * f * 0.45;
            p.kick = Math.max(p.kick, 1.2);
          }
          p.vy += (p.hy - p.y) * 0.002;
          p.vx *= 0.92;
          p.vy *= 0.92;
          p.x += p.vx;
          p.y += p.vy;
        }
        p.x += p.drift;
        if (p.x - p.pw / 2 > w) p.x = -p.pw / 2;
        p.kick *= 0.965;
      }
      const bob = Math.sin(t * 0.012 + p.ph) * 1.2 + Math.sin(t * 0.15 + p.ph) * p.kick;
      ctx.globalAlpha = Math.min(1, Math.max(0.5, weight(p.x, p.y) * 1.15));
      ctx.drawImage(p.img, p.x - p.pw / 2, p.y - p.anchor + bob, p.pw, p.ph);
    }
    ctx.globalAlpha = 1;
  }

  function frame() {
    raf = 0;
    if (!visible || paused) return;
    t++;
    const now = performance.now();
    if (mouse.moved && now - mouse.last > 700) {
      addRipple(mouse.x, mouse.y, "hover");
      mouse.last = now;
      mouse.moved = false;
    }
    if (now > nextDrop) {
      // drops land on their own every 1.3 to 2.8s, mostly where the water is painted
      if (full) addRipple(w * (0.04 + Math.random() * 0.92), h * (0.05 + Math.random() * 0.9), "drop");
      else addRipple(w * (0.35 + Math.random() * 0.65), h * (0.05 + Math.random() * 0.5), "drop");
      nextDrop = now + (full ? 900 + Math.random() * 1100 : 1300 + Math.random() * 1500);
    }
    draw();
    raf = requestAnimationFrame(frame);
  }
  const start = () => { if (!raf && !reduce && !paused) raf = requestAnimationFrame(frame); };

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }).observe(canvas);

  // the hero ignores the pond overlay and the pond ignores everything outside it
  const mine = (e) => !!e.target.closest?.(".pond") === full;
  const local = (e) => {
    if (paused || !mine(e)) return null;
    const r = canvas.getBoundingClientRect();
    const y = e.clientY - r.top;
    if (y < 0 || y > h * (full ? 1 : 0.7)) return null; // only where the water is visible
    return { x: e.clientX - r.left, y };
  };
  window.addEventListener("pointermove", (e) => {
    const p = local(e);
    if (!p) return;
    mouse.x = mouse.cx = p.x;
    mouse.y = mouse.cy = p.y;
    mouse.moved = true;
  });
  document.documentElement.addEventListener("pointerleave", () => { mouse.cx = mouse.cy = -9999; });
  window.addEventListener("pointerdown", (e) => {
    if (reduce || e.target.closest("a, button, .card")) return;
    const p = local(e);
    if (p) addRipple(p.x, p.y, "click");
  });

  let timer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(timer);
    timer = setTimeout(() => { if (resize()) draw(); }, 120);
  });

  if (resize()) draw();
  start();

  return {
    // 1 = show and animate, 0 = pause (used by the pond overlay)
    setFade(v) {
      if (v > 0) {
        paused = false;
        if (canvas.clientWidth !== w || canvas.clientHeight !== h) resize();
        draw();
        start();
      } else {
        paused = true;
        mouse.cx = mouse.cy = -9999;
      }
    },
  };
  }

  window.PondPainter = createPond;
  const hero = document.getElementById("wash");
  if (hero) window.heroWash = createPond(hero);
})();
