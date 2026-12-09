/**
 * Home page: cover tilt + sheen.
 * (Cards fade up via .reveal in main.js; the hero wash lives in top-wash.js.)
 */
(function () {
  const cards = [...document.querySelectorAll(".card")];

  if (window.site.fine) {
    cards.forEach((card) => {
      const media = card.querySelector(".card__media");
      media.addEventListener("pointermove", (e) => {
        const r = media.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        media.style.setProperty("--ry", `${(px - 0.5) * 5}deg`);
        media.style.setProperty("--rx", `${(0.5 - py) * 5}deg`);
        media.style.setProperty("--mx", `${px * 100}%`);
        media.style.setProperty("--my", `${py * 100}%`);
      });
      media.addEventListener("pointerleave", () => {
        media.style.setProperty("--rx", "0deg");
        media.style.setProperty("--ry", "0deg");
      });
    });
  }
})();
