/**
 * Easter egg: clicking the logo on the home page opens the full lily pond.
 * It's painted by the hero's pond painter (top-wash.js) in full-screen mode,
 * set up the first time it's opened.
 * Close with the button, Escape, or the logo again.
 */
(function () {
  const pond = document.getElementById("pond");
  const trigger = document.querySelector("[data-pond]");
  if (!pond || !trigger) return;
  const closeBtn = pond.querySelector(".pond__close");
  let open = false;

  // The pond uses the same painter as the hero wash (js/top-wash.js), full-screen.
  let field = null;
  function load() {
    if (!field && window.PondPainter) field = window.PondPainter(pond.querySelector("#field"), { full: true });
    return field;
  }

  function show() {
    if (open) return;
    open = true;
    pond.hidden = false;
    window.site?.lenis?.stop();
    document.documentElement.style.overflow = "hidden";
    load(); // canvas is visible now, so the pond measures the full screen
    field?.setFade(1);
    window.heroWash?.setFade(0); // the hero is covered, so let it rest
    requestAnimationFrame(() => pond.classList.add("is-open"));
    closeBtn.focus({ preventScroll: true });
  }

  function hide() {
    if (!open) return;
    open = false;
    pond.classList.remove("is-open");
    window.site?.lenis?.start();
    window.heroWash?.setFade(1);
    document.documentElement.style.overflow = "";
    setTimeout(() => {
      if (open) return;
      pond.hidden = true;
      field?.setFade(0); // pauses the animation
    }, 700);
    trigger.focus({ preventScroll: true });
  }

  // Capture phase so the "#top" smooth-scroll handler in main.js doesn't run
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-pond]")) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    open ? hide() : show();
  }, true);
  closeBtn.addEventListener("click", hide);
  window.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
})();
