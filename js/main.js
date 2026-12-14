/**
 * Shared behaviour for every page:
 * smooth scroll, custom cursor, split-text, scroll reveals, LA clock.
 */
window.site = (function () {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const scrollCallbacks = [];

  // ---- Smooth scroll (Lenis) -------------------------------------------
  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
    lenis.on("scroll", () => scrollCallbacks.forEach((fn) => fn(window.scrollY)));
  } else {
    window.addEventListener("scroll", () => scrollCallbacks.forEach((fn) => fn(window.scrollY)), { passive: true });
  }
  const onScroll = (fn) => { scrollCallbacks.push(fn); fn(window.scrollY); };

  // In-page anchor links go through Lenis so they glide
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute("href");
    const el = id === "#" || id === "#top" ? 0 : document.querySelector(id);
    if (el === null) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(el, { offset: -20, duration: 1.4 });
    else if (el === 0) window.scrollTo({ top: 0, behavior: "smooth" });
    else el.scrollIntoView({ behavior: "smooth" });
  });

  // ---- Custom cursor ----------------------------------------------------
  if (fine) {
    const cursor = document.createElement("div");
    cursor.className = "cursor";
    cursor.innerHTML = '<span class="cursor__label">View</span>';
    document.body.appendChild(cursor);
    document.body.classList.add("has-cursor");
    const label = cursor.firstChild;
    let x = -100, y = -100, cx = x, cy = y;

    window.addEventListener("pointermove", (e) => { x = e.clientX; y = e.clientY; });
    const loop = () => {
      cx += (x - cx) * 0.22;
      cy += (y - cy) * 0.22;
      cursor.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      requestAnimationFrame(loop);
    };
    loop();

    document.addEventListener("pointerover", (e) => {
      const view = e.target.closest("[data-cursor]");
      const link = e.target.closest("a, button");
      cursor.classList.toggle("is-view", !!view);
      cursor.classList.toggle("is-link", !view && !!link);
      cursor.classList.toggle("is-lower", !!view && view.hasAttribute("data-cursor-lower"));
      if (view && label.textContent !== view.dataset.cursor) {
        label.textContent = view.dataset.cursor;
        cursor.style.setProperty("--pw", `${label.offsetWidth + 18}px`); // 8px padding + border each side
      }
    });
  }

  // ---- Split text into animated characters ------------------------------
  document.querySelectorAll("[data-split]").forEach((el) => {
    let i = 0;
    const words = el.textContent.trim().split(/\s+/);
    el.setAttribute("aria-label", el.textContent.trim());
    el.innerHTML = words
      .map((w) => `<span class="word" aria-hidden="true">${[...w].map((c) => `<span class="char" style="--i:${i++}">${c}</span>`).join("")}</span>`)
      .join(" ");
    el.classList.add("split");
  });

  // ---- Scroll reveal ----------------------------------------------------
  const io = new IntersectionObserver(
    (entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } }),
    { rootMargin: "0px 0px -12% 0px" }
  );
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

  // ---- Lazy autoplay for videos: only play while visible ------------------
  const vio = new IntersectionObserver((entries) => {
    entries.forEach(({ target: v, isIntersecting }) => {
      if (isIntersecting) {
        if (!v.src && v.dataset.src) v.src = v.dataset.src;
        v.play().catch(() => {});
      } else v.pause();
    });
  }, { rootMargin: "200px 0px" });
  document.querySelectorAll("video[data-src]").forEach((v) => vio.observe(v));

  // ---- LA clock ---------------------------------------------------------
  const clock = document.querySelector("[data-clock]");
  if (clock) {
    const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit" });
    const hourFmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", hourCycle: "h23" });
    const sky = document.querySelector("[data-sky]");
    const tick = () => {
      const now = new Date();
      clock.textContent = fmt.format(now);
      if (sky) {
        const h = +hourFmt.format(now);
        sky.textContent = h >= 6 && h < 19 ? "☀︎" : "☾";
      }
    };
    tick();
    setInterval(tick, 15000);
  }

  // Kick off entrance animations once fonts are in
  (document.fonts?.ready || Promise.resolve()).then(() => requestAnimationFrame(() => document.documentElement.classList.add("is-ready")));

  // ---- "Let's chat" copies the email address -----------------------------
  const live = document.createElement("div");
  live.className = "sr-only";
  live.setAttribute("aria-live", "polite");
  document.body.appendChild(live);
  document.querySelectorAll("[data-copy-email]").forEach((a) => {
    const label = a.textContent;
    const hasIcon = a.children.length > 0; // icon buttons keep their svg
    let timer = 0;
    a.addEventListener("click", async (e) => {
      const email = a.dataset.copyEmail;
      e.preventDefault();
      let ok = false;
      try {
        await navigator.clipboard.writeText(email);
        ok = true;
      } catch {
        // older browsers / blocked clipboard API: copy via a hidden text field
        const ta = document.createElement("textarea");
        ta.value = email;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;opacity:0;pointer-events:none";
        document.body.appendChild(ta);
        ta.select();
        try { ok = document.execCommand("copy"); } catch { ok = false; }
        ta.remove();
      }
      if (!ok) { if (!hasIcon) a.textContent = email; live.textContent = `Email: ${email}`; return; }
      if (!hasIcon) a.textContent = "Email copied!";
      a.classList.add("is-copied");
      live.textContent = `${email} copied to clipboard`;
      clearTimeout(timer);
      timer = setTimeout(() => { if (!hasIcon) a.textContent = label; a.classList.remove("is-copied"); }, 1800);
    });
  });

  // ---- Nav gets a frosted background once you scroll ----------------------
  const nav = document.querySelector(".nav");
  if (nav) onScroll((y) => nav.classList.toggle("is-scrolled", y > 24));

  return { onScroll, reduce, fine, lenis };
})();
