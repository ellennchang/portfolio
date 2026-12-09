/**
 * Case study section nav (left side, desktop only).
 *
 * Each case study lists its sections below: a short label, the start of the
 * heading it jumps to, and whether it's a sub-item (indented). The script finds
 * each heading on the page, gives it an id, builds the list, and highlights the
 * section you're reading as you scroll. Clicking a label glides to it.
 *
 * To edit a page's sections, change SECTIONS. `at` only has to match the start
 * of the heading text (case doesn't matter).
 */
(function () {
  const SECTIONS = {
    disney: [
      { label: "Overview", at: "Overview" },
      { label: "Challenge", at: "Corporate communications emails" },
      { label: "My role", at: "I started by learning" },
      { label: "Process", at: "Version 1" },
      { label: "Developer feedback", at: "What the developer feedback", sub: true },
      { label: "The decision", at: "The decision", sub: true },
      { label: "Iteration", at: "Version 2" },
      { label: "What's next", at: "Project still in progress" },
    ],
    ballotbud: [
      { label: "Overview", at: "TL;DR" },
      { label: "Background", at: "Background" },
      { label: "Problem", at: "Voting isn" },
      { label: "Solution", at: "Introducing BallotBud" },
      { label: "Research", at: "Learning about the voter" },
      { label: "Insights", at: "Transforming feedback", sub: true },
      { label: "Pain points", at: "We found 3 main pain points", sub: true },
      { label: "Ideation", at: "From research to design" },
      { label: "Design process", at: "Turning insights into ideas", sub: true },
      { label: "Testing", at: "But does our solution work" },
      { label: "Navigation", at: "Siloed navigation", sub: true },
      { label: "Comparison tool", at: "Buried Candidate", sub: true },
      { label: "Color usage", at: "Misleading Color", sub: true },
      { label: "Final designs", at: "Bringing BallotBud to life" },
      { label: "Reflection", at: "This experience sharpened" },
    ],
    arc: [
      { label: "Overview", at: "TL;DR" },
      { label: "Background", at: "Background" },
      { label: "Problem", at: "The Problem" },
      { label: "Solution", at: "The Solution" },
      { label: "Research", at: "Research & Discovery" },
      { label: "What we heard", at: "What we heard from users", sub: true },
      { label: "Insights", at: "Transforming feedback", sub: true },
      { label: "User flows", at: "Designing the main user flows" },
      { label: "Ideation", at: "Turning insights into ideas" },
      { label: "Lo-fi designs", at: "Lo-fis in Figma", sub: true },
      { label: "Iterations", at: "Iterations, Design Decisions" },
      { label: "Final designs", at: "High-fidelity designs" },
      { label: "Logging hours", at: "Log hours", sub: true },
      { label: "Finding drives", at: "Find nearby blood drives", sub: true },
      { label: "Hosting drives", at: "Start your own blood drives", sub: true },
      { label: "Reflection", at: "Reflecting back" },
    ],
  };

  const page = location.pathname.split("/").pop().replace(/\.html$/, "");
  const list = SECTIONS[page];
  const root = document.querySelector(".fx");
  if (!list || !root) return;

  // find each heading: the first big text element whose text starts with `at`
  const texts = [...root.querySelectorAll("p, h1, h2, h3, h4, div")].filter((el) => {
    if (el.children.length > 3) return false;
    return parseFloat(getComputedStyle(el).fontSize) >= 18;
  });
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const items = [];
  for (const s of list) {
    const key = s.at.toLowerCase();
    const el = texts.find((t) => t.textContent.trim().toLowerCase().startsWith(key));
    if (!el) continue;
    if (!el.id) el.id = slug(s.label);
    items.push({ ...s, el, id: el.id });
  }
  if (items.length < 2) return;

  // build the nav
  const nav = document.createElement("nav");
  nav.className = "case-nav";
  nav.setAttribute("aria-label", "Sections");
  const marker = document.createElement("span");
  marker.className = "case-nav__marker";
  marker.setAttribute("aria-hidden", "true");
  nav.appendChild(marker);
  const links = items.map((it) => {
    const a = document.createElement("a");
    a.href = `#${it.id}`;
    a.textContent = it.label;
    a.className = "case-nav__link" + (it.sub ? " is-sub" : "");
    nav.appendChild(a);
    return a;
  });
  document.body.appendChild(nav);

  const OFFSET = 150; // clears the fixed top nav and the small label above each heading
  nav.addEventListener("click", (e) => {
    const a = e.target.closest("a");
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    const el = document.getElementById(a.hash.slice(1));
    const lenis = window.site && window.site.lenis;
    if (lenis) lenis.scrollTo(el, { offset: -OFFSET, duration: 1.2 });
    else window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - OFFSET, behavior: "smooth" });
    history.replaceState(null, "", a.hash);
  });

  // highlight the section being read: the last heading above 35% of the screen
  let active = -1;
  function update() {
    const line = window.innerHeight * 0.35;
    let idx = 0;
    items.forEach((it, i) => { if (it.el.getBoundingClientRect().top <= line) idx = i; });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
      // at the very bottom, make sure the last section can light up
      const last = items.length - 1;
      if (items[last].el.getBoundingClientRect().top < window.innerHeight) idx = last;
    }
    if (idx === active) return;
    active = idx;
    links.forEach((a, i) => {
      a.classList.toggle("is-active", i === idx);
      if (i === idx) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    });
    const a = links[idx];
    marker.style.transform = `translate3d(${a.offsetLeft - 12}px, ${a.offsetTop + a.offsetHeight / 2 - 2}px, 0)`;
  }
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; update(); });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", () => { active = -1; onScroll(); });

  // tuck the nav away while the footer is on screen
  const footer = document.querySelector(".footer");
  if (footer) {
    new IntersectionObserver(([e]) => nav.classList.toggle("is-hidden", e.isIntersecting), {
      rootMargin: "0px 0px -20% 0px",
    }).observe(footer);
  }

  update();
  requestAnimationFrame(() => nav.classList.add("is-ready"));
})();
