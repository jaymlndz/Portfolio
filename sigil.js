// Footer sigil, made of bits. A low-resolution bit field that dissolves between
// flame, bird, glimmering light and star. Shapes are sampled into coverage masks,
// then ordered-dithered, scrambled and split into prismatic RGB fringes every frame.
(() => {
  const canvas = document.querySelector('.sigil');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const G = 28; // bits per side
  const SS = 4; // supersampling for soft coverage

  // Rasterise a drawing into a G x G coverage mask (0..1).
  const mask = (paint) => {
    const c = document.createElement('canvas');
    c.width = c.height = G * SS;
    const x = c.getContext('2d');
    x.scale((G * SS) / 100, (G * SS) / 100);
    x.fillStyle = x.strokeStyle = '#fff';
    paint(x);
    const data = x.getImageData(0, 0, G * SS, G * SS).data;
    const out = new Float32Array(G * G);
    for (let j = 0; j < G; j++) {
      for (let i = 0; i < G; i++) {
        let sum = 0;
        for (let v = 0; v < SS; v++) {
          for (let u = 0; u < SS; u++) sum += data[(((j * SS + v) * G * SS) + (i * SS + u)) * 4 + 3];
        }
        out[j * G + i] = sum / (255 * SS * SS);
      }
    }
    return out;
  };

  const flame = mask((x) => {
    x.fill(new Path2D('M50 6 C60 24 80 36 77 61 C75 83 63 95 50 95 C37 95 24 83 23 63 C22 49 31 41 35 29 C39 41 43 46 48 48 C45 32 49 19 50 6 Z'));
    x.globalCompositeOperation = 'destination-out';
    x.fill(new Path2D('M50 52 C56 62 62 70 60 80 C58 88 54 91 50 91 C46 91 42 88 41 81 C40 72 46 64 50 52 Z'));
  });
  const bird = mask((x) => {
    x.fill(new Path2D('M4 38 C20 26 37 30 50 54 C63 30 80 26 96 38 C80 37 64 45 55 63 L50 76 L45 63 C36 45 20 37 4 38 Z'));
  });
  const light = mask((x) => {
    const g = x.createRadialGradient(50, 50, 0, 50, 50, 26);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 100, 100);
    x.lineCap = 'round';
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const len = k % 2 ? 26 : 46;
      x.lineWidth = k % 2 ? 2 : 3.5;
      x.beginPath();
      x.moveTo(50, 50);
      x.lineTo(50 + Math.cos(a) * len, 50 + Math.sin(a) * len);
      x.stroke();
    }
  });
  const star = mask((x) => {
    x.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const r = k % 2 ? 19 : 46;
      x.lineTo(50 + Math.cos(a) * r, 53 + Math.sin(a) * r);
    }
    x.closePath();
    x.fill();
  });
  const shapes = [flame, bird, light, star];

  // 4x4 Bayer matrix for ordered dithering.
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  const seed = Float32Array.from({ length: G * G }, () => Math.random());

  // Each bit is drawn three times, once per colour channel, slightly offset:
  // the icon sits behind the same prism glass as the rest of the page.
  const CHANNELS = [
    [255, 50, 90, -1],
    [90, 255, 150, 0],
    [60, 140, 255, 1],
  ];

  const HOLD = 2000;
  const MORPH = 1400;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
  };
  resize();
  window.addEventListener('resize', resize);

  let onScreen = true;
  let raf = 0;
  let last = 0;

  const draw = (now) => {
    if (!still && now - last < 40) { raf = requestAnimationFrame(draw); return; }
    last = now;
    const cycle = HOLD + MORPH;
    const step = Math.floor(now / cycle);
    const phase = now % cycle;
    const A = shapes[step % shapes.length];
    const B = shapes[(step + 1) % shapes.length];
    const f = phase < HOLD ? 0 : (phase - HOLD) / MORPH;
    const t = now / 1000;

    const W = canvas.width;
    const cell = W / G;
    ctx.clearRect(0, 0, W, W);
    ctx.globalCompositeOperation = 'lighter';

    // Occasional scanline glitch: shift a band of rows sideways.
    const glitchRow = Math.random() < 0.08 ? (Math.random() * G) | 0 : -10;
    const glitchShift = ((Math.random() * 5) | 0) - 2;

    for (let j = 0; j < G; j++) {
      const shift = Math.abs(j - glitchRow) < 2 ? glitchShift : 0;
      for (let i = 0; i < G; i++) {
        const k = j * G + i;
        const n = seed[k];
        // Dissolve: each bit flips from A to B at its own moment, with a noisy edge.
        const mixAB = smooth(n * 0.7, n * 0.7 + 0.3, f);
        let v = A[k] * (1 - mixAB) + B[k] * mixAB;
        const edge = 4 * mixAB * (1 - mixAB);
        v += edge * (Math.random() - 0.3) * 0.9;
        // Breathing shimmer and a slow wave running through the field.
        v *= 0.85 + 0.25 * Math.sin(t * 3 + i * 0.5 - j * 0.35 + n * 6);
        // Sparse carrier bits keep the field alive between shapes.
        if (v < 0.05 && Math.random() < 0.012) v = 0.35;

        const threshold = BAYER[(j % 4) * 4 + (i % 4)];
        if (v <= threshold * 0.9) continue;
        const x = (i + shift) * cell;
        const y = j * cell;
        const b = Math.min(1, v * (0.7 + 0.4 * Math.random()));
        // Fringes widen where bits are changing and in glitched rows.
        const split = cell * (0.18 + edge * 0.6 + (shift ? 0.5 : 0));
        for (const [r, g, bl, dir] of CHANNELS) {
          ctx.fillStyle = `rgba(${r},${g},${bl},${b})`;
          ctx.fillRect(x + cell * 0.14 + dir * split, y + cell * 0.14, cell * 0.72, cell * 0.72);
        }
      }
    }
    if (!still && onScreen) raf = requestAnimationFrame(draw);
  };

  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    cancelAnimationFrame(raf);
    if (onScreen && !still) raf = requestAnimationFrame(draw);
  }).observe(canvas);
  // With reduced motion, show the star and stop.
  if (still) requestAnimationFrame(() => draw(3 * (HOLD + MORPH) + 10));
})();
