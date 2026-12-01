// Motion, kept slow: the headline surfaces letter by letter out of blur and a
// single prismatic glint passes through it; the statement lights up as you read;
// sections settle in; buttons lean gently toward the cursor.
(() => {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Soft reveal: split into words (kept unbreakable) and letters.
  document.querySelectorAll('.soft').forEach((el) => {
    const text = el.textContent.trim();
    el.setAttribute('aria-label', text);
    let n = 0;
    el.innerHTML = text
      .split(' ')
      .map((w) => `<span class="word" aria-hidden="true">${[...w]
        .map((c) => `<span class="ch" style="transition-delay:${(n * 0.045).toFixed(3)}s;--g:${(n++ * 0.035).toFixed(3)}s">${c}</span>`)
        .join('')}</span>`)
      .join(' ');
    const total = n * 45 + 1400;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.classList.add('is-in');
      if (!still && el.classList.contains('glint')) setTimeout(() => el.classList.add('glinting'), total);
    }));
  });

  // Sections settle in as they enter.
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      e.target.classList.add('is-in');
    }
  }, { threshold: 0.2 });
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
      const progress = (vh * 0.85 - box.top) / (box.height + vh * 0.4);
      const lit = Math.round(Math.max(0, Math.min(1, progress)) * spans.length);
      spans.forEach((s, i) => s.classList.toggle('lit', i < lit));
    };
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  });

  // Depth in the hero: type tilts gently toward the pointer as if floating in
  // front of the light, and recedes into the dark as you scroll away.
  const heroEl = document.getElementById('hero');
  if (heroEl && !still) {
    let rx = 0, ry = 0, tx = 0, ty = 0;
    const aim = (x, y) => {
      ty = ((x / window.innerWidth) - 0.5) * 8;   // degrees around Y
      tx = -((y / window.innerHeight) - 0.5) * 6; // degrees around X
    };
    // Tilt only with a mouse or trackpad; on touch, 3D text rasterises soft.
    if (window.matchMedia('(pointer: fine)').matches) {
      window.addEventListener('pointermove', (e) => aim(e.clientX, e.clientY), { passive: true });
    }
    let lastP = -1;
    const loop = () => {
      rx += (tx - rx) * 0.06;
      ry += (ty - ry) * 0.06;
      const p = Math.min(1, window.scrollY / (window.innerHeight * 0.85));
      heroEl.style.setProperty('--rx', `${rx.toFixed(3)}deg`);
      heroEl.style.setProperty('--ry', `${ry.toFixed(3)}deg`);
      if (Math.abs(p - lastP) > 0.0005) {
        heroEl.style.setProperty('--p', p.toFixed(4));
        heroEl.style.setProperty('--f', p > 0.01 ? `blur(${(p * 6).toFixed(2)}px)` : 'none');
        lastP = p;
      }
      requestAnimationFrame(loop);
    };
    loop();
  }

  // Buttons drift a few pixels toward a nearby pointer (fine pointers only).
  if (!still && window.matchMedia('(pointer: fine)').matches) {
    document.querySelectorAll('.button').forEach((b) => {
      b.addEventListener('pointermove', (e) => {
        const r = b.getBoundingClientRect();
        const x = (e.clientX - r.left - r.width / 2) / r.width;
        const y = (e.clientY - r.top - r.height / 2) / r.height;
        b.style.transform = `translate(${x * 8}px, ${y * 6}px)`;
      });
      b.addEventListener('pointerleave', () => { b.style.transform = ''; });
    });
  }
})();
