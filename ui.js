// Text and section motion: glyph-decode headings, words that light up as you
// read, and soft reveals. Everything is readable without JS or with reduced motion.
(() => {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const GLYPHS = '01░▒▓<>/\\|=+*#%§¤∆∇◊◇○●⌁⌇⏃⏚☍⚲✶';

  // Decode: characters resolve from noise into the real text.
  const decode = (el) => {
    const text = el.textContent;
    el.setAttribute('aria-label', text);
    if (still) return;
    const chars = [...text];
    const order = chars.map((_, i) => i * 1.6 + Math.random() * 14);
    let frame = 0;
    const tick = () => {
      let done = true;
      el.textContent = chars
        .map((ch, i) => {
          if (ch === ' ' || frame >= order[i]) return ch;
          done = false;
          return GLYPHS[(Math.random() * GLYPHS.length) | 0];
        })
        .join('');
      frame++;
      if (!done) setTimeout(() => requestAnimationFrame(tick), 28);
    };
    tick();
  };

  const decodeEls = [...document.querySelectorAll('[data-decode]')];
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      if (e.target.matches('[data-decode]')) decode(e.target);
      if (e.target.matches('.reveal')) {
        e.target.classList.add('is-in');
        e.target.querySelectorAll('.frame').forEach((f) => f.classList.add('is-in'));
      }
    }
  }, { threshold: 0.2 });
  decodeEls.forEach((el) => io.observe(el));
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

  // Illuminate: each word of the statement lights up as it crosses the middle of the screen.
  document.querySelectorAll('.illuminate').forEach((el) => {
    const words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.innerHTML = words.map((w) => `<span class="w" aria-hidden="true">${w}</span>`).join(' ');
    if (still) return;
    const spans = [...el.querySelectorAll('.w')];
    const update = () => {
      const box = el.getBoundingClientRect();
      const vh = window.innerHeight;
      // 0 when the heading's top hits 85% of the viewport, 1 when its bottom reaches 45%.
      const progress = (vh * 0.85 - box.top) / (box.height + vh * 0.4);
      const lit = Math.round(Math.max(0, Math.min(1, progress)) * spans.length);
      spans.forEach((s, i) => s.classList.toggle('lit', i < lit));
    };
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  });
})();
