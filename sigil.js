// Footer sigil: a cloud of sparks that morphs flame -> bird -> glimmering light -> star, then loops.
(() => {
  const canvas = document.querySelector('.sigil');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const N = 150;
  const SIZE = 100; // shapes are authored in a 100x100 box

  const fromPath = (d) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
    svg.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden';
    document.body.appendChild(svg);
    const len = path.getTotalLength();
    const pts = [];
    for (let i = 0; i < N; i++) {
      const pt = path.getPointAtLength((i / N) * len);
      pts.push([pt.x, pt.y]);
    }
    svg.remove();
    return pts;
  };

  const flame = fromPath(
    'M50 4 C60 22 80 34 78 60 C77 82 64 96 50 96 C36 96 23 82 22 62 C21 48 31 40 35 28 C39 40 43 45 48 47 C45 31 49 18 50 4 Z',
  );
  const bird = fromPath(
    'M4 36 C20 26 37 30 50 52 C63 30 80 26 96 36 C80 36 64 44 55 62 L50 74 L45 62 C36 44 20 36 4 36 Z',
  );

  // Glimmering light: a burst of rays of uneven length.
  const light = Array.from({ length: N }, (_, i) => {
    const ray = i % 8;
    const along = Math.floor(i / 8) / (N / 8);
    const a = (ray / 8) * Math.PI * 2 + Math.PI / 8;
    const reach = ray % 2 ? 22 : 46;
    const r = 4 + along * reach;
    return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r];
  });

  // Five-point star outline.
  const star = (() => {
    const corners = [];
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const r = k % 2 ? 19 : 46;
      corners.push([50 + Math.cos(a) * r, 52 + Math.sin(a) * r]);
    }
    const pts = [];
    for (let i = 0; i < N; i++) {
      const s = (i / N) * 10;
      const k = Math.floor(s);
      const f = s - k;
      const [ax, ay] = corners[k];
      const [bx, by] = corners[(k + 1) % 10];
      pts.push([ax + (bx - ax) * f, ay + (by - ay) * f]);
    }
    return pts;
  })();

  // Order every shape by angle around its centre so sparks travel short, swirling paths.
  const byAngle = (pts) =>
    [...pts].sort((p, q) => Math.atan2(p[1] - 50, p[0] - 50) - Math.atan2(q[1] - 50, q[0] - 50));

  const shapes = [
    { pts: byAngle(flame), hue: [255, 120, 90] },
    { pts: byAngle(bird), hue: [190, 120, 255] },
    { pts: byAngle(light), hue: [255, 250, 255] },
    { pts: byAngle(star), hue: [245, 215, 175] },
  ];

  const seeds = Array.from({ length: N }, () => [Math.random() * 6.28, 0.6 + Math.random() * 1.8]);
  const HOLD = 1800;
  const MORPH = 1300;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const mix = (a, b, f) => a + (b - a) * f;

  // One small glow sprite, recoloured per frame, instead of a gradient per spark.
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 32;
  const sctx = sprite.getContext('2d');
  const paintSprite = ([r, g, b]) => {
    const grad = sctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    sctx.clearRect(0, 0, 32, 32);
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 32, 32);
  };

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
  };
  resize();
  window.addEventListener('resize', resize);

  const draw = (now) => {
    const cycle = HOLD + MORPH;
    const step = Math.floor(now / cycle);
    const local = now % cycle;
    const from = shapes[step % shapes.length];
    const to = shapes[(step + 1) % shapes.length];
    const f = local < HOLD ? 0 : ease((local - HOLD) / MORPH);
    const swirl = Math.sin(f * Math.PI); // sparks scatter mid-morph

    const w = canvas.width;
    const scale = w / SIZE;
    ctx.clearRect(0, 0, w, canvas.height);
    ctx.globalCompositeOperation = 'lighter';
    const hue = from.hue.map((c, i) => Math.round(mix(c, to.hue[i], f)));
    paintSprite(hue);

    for (let i = 0; i < N; i++) {
      const [ph, sp] = seeds[i];
      const a = from.pts[i];
      const b = to.pts[i];
      const jitter = 0.6 + swirl * 6;
      const x = mix(a[0], b[0], f) + Math.sin(now * 0.003 * sp + ph) * jitter;
      const y = mix(a[1], b[1], f) + Math.cos(now * 0.0027 * sp + ph) * jitter;
      const twinkle = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(now * 0.008 * sp + ph * 3), 3);
      const r = (0.9 + twinkle * 1.6) * scale * 2.2;
      ctx.globalAlpha = 0.9 * twinkle;
      ctx.drawImage(sprite, x * scale - r, y * scale - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    if (!still && onScreen) raf = requestAnimationFrame(draw);
  };

  // Only animate while the footer is on screen.
  let onScreen = true;
  let raf = 0;
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    cancelAnimationFrame(raf);
    if (onScreen && !still) raf = requestAnimationFrame(draw);
  }).observe(canvas);
  // With reduced motion, show the star and stop.
  if (still) requestAnimationFrame(() => draw(3 * (HOLD + MORPH)));
})();
