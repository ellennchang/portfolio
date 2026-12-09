/**
 * Case study page:
 *  - Cover image "opens up" (clip-path inset shrinks) as it scrolls into view.
 *  - Sticky table of contents tracks the current section + reading progress.
 */
(function () {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const cover = document.querySelector(".cs-cover");
  const img = cover?.querySelector("img");
  const links = [...document.querySelectorAll(".toc a")];
  const sections = links.map((a) => document.querySelector(a.getAttribute("href")));
  const progress = document.querySelector(".toc__progress span");
  const body = document.querySelector(".cs-content");

  window.site.onScroll(() => {
    const vh = window.innerHeight;

    if (cover && !window.site.reduce) {
      const r = cover.getBoundingClientRect();
      const p = clamp((vh - r.top) / (vh * 0.9));
      const ix = 6 * (1 - p), iy = 8 * (1 - p), rad = 28 - 10 * p;
      cover.style.clipPath = `inset(${iy}% ${ix}% ${iy}% ${ix}% round ${rad}px)`;
      img.style.setProperty("--s", 1.15 - 0.15 * p);
    }

    let current = 0;
    sections.forEach((s, i) => { if (s && s.getBoundingClientRect().top < vh * 0.4) current = i; });
    links.forEach((a, i) => a.classList.toggle("is-active", i === current));

    if (body && progress) {
      const r = body.getBoundingClientRect();
      progress.style.setProperty("--p", clamp((vh * 0.4 - r.top) / r.height));
    }
  });
})();
