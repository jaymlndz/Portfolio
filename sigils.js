// Sigils generated from words, the chaos-magic way: each letter is a point on a
// wheel, the word is drawn as one stroke through its letters, with a ring at the
// start and a bar at the end. The glyphs are then rendered with grit.
//
// Usage: Sigils.mount(canvas, { style: 'bloom' | 'corrode' | 'flesh' | 'signal', words: [...] })
window.Sigils = (() => {
  const N = 96; // internal resolution (pixels per side)

  // Letter -> point. Repeated letters removed, as in classic sigil work.
  const reduce = (w) => [...new Set(w.toUpperCase().replace(/[^A-Z]/g, ''))];
  const point = (ch) => {
    const i = ch.charCodeAt(0) - 65;
    const a = (i / 26) * Math.PI * 2 - Math.PI / 2;
    const r = i % 3 === 0 ? 0.40 : i % 3 === 1 ? 0.28 : 0.16; // three concentric wheels
    return [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r];
  };

  // Rasterise a word's sigil into coverage (sharp) and a blurred field (for organic styles).
  const build = (word) => {
    const SS = 3, S = N * SS;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    const pts = reduce(word).map(point).map(([u, v]) => [u * S, v * S]);
    x.strokeStyle = x.fillStyle = '#fff';
    x.lineWidth = S * 0.04;
    x.lineJoin = 'miter'; x.miterLimit = 3; x.lineCap = 'butt';
    x.beginPath();
    pts.forEach(([u, v], i) => (i ? x.lineTo(u, v) : x.moveTo(u, v)));
    x.stroke();
    // start: hollow ring; end: crossbar perpendicular to the last stroke
    const [sx, sy] = pts[0];
    x.beginPath(); x.arc(sx, sy, S * 0.045, 0, Math.PI * 2); x.lineWidth = S * 0.03; x.stroke();
    const [ax, ay] = pts[pts.length - 2] || pts[0], [bx, by] = pts[pts.length - 1];
    const ang = Math.atan2(by - ay, bx - ax) + Math.PI / 2;
    x.beginPath(); x.lineWidth = S * 0.04;
    x.moveTo(bx - Math.cos(ang) * S * 0.07, by - Math.sin(ang) * S * 0.07);
    x.lineTo(bx + Math.cos(ang) * S * 0.07, by + Math.sin(ang) * S * 0.07);
    x.stroke();
    // nodes: small rings on every other vertex, perpendicular ticks on the rest
    for (let k = 1; k < pts.length - 1; k++) {
      const [px, py] = pts[k];
      if (k % 2 || pts.length < 5) {
        x.beginPath(); x.lineWidth = S * 0.02; x.arc(px, py, S * 0.05, 0, Math.PI * 2); x.stroke();
      } else {
        const [qx, qy] = pts[k - 1];
        const a2 = Math.atan2(py - qy, px - qx) + Math.PI / 2;
        x.beginPath(); x.lineWidth = S * 0.025;
        x.moveTo(px - Math.cos(a2) * S * 0.045, py - Math.sin(a2) * S * 0.045);
        x.lineTo(px + Math.cos(a2) * S * 0.045, py + Math.sin(a2) * S * 0.045);
        x.stroke();
      }
    }
    // a hairline echo of the stroke, offset, like a second pass of the pen
    x.beginPath(); x.lineWidth = S * 0.012;
    pts.forEach(([u, v], i) => (i ? x.lineTo(u + S * 0.05, v - S * 0.035) : x.moveTo(u + S * 0.05, v - S * 0.035)));
    x.stroke();
    // binding ring with twelve ticks, and a still point at the centre
    x.beginPath(); x.lineWidth = S * 0.012; x.arc(S / 2, S / 2, S * 0.47, 0, Math.PI * 2); x.stroke();
    for (let k = 0; k < 12; k++) {
      const a3 = (k / 12) * Math.PI * 2;
      x.beginPath(); x.lineWidth = S * (k % 3 ? 0.01 : 0.02);
      x.moveTo(S / 2 + Math.cos(a3) * S * 0.47, S / 2 + Math.sin(a3) * S * 0.47);
      x.lineTo(S / 2 + Math.cos(a3) * S * (k % 3 ? 0.44 : 0.41), S / 2 + Math.sin(a3) * S * (k % 3 ? 0.44 : 0.41));
      x.stroke();
    }
    x.beginPath(); x.arc(S / 2, S / 2, S * 0.012, 0, Math.PI * 2); x.fill();

    const d = x.getImageData(0, 0, S, S).data;
    const cov = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let s = 0;
      for (let v = 0; v < SS; v++) for (let u = 0; u < SS; u++) s += d[((j * SS + v) * S + (i * SS + u)) * 4 + 3];
      cov[j * N + i] = s / (255 * SS * SS);
    }
    // blurred copy (two box passes) for tissue-like falloff
    const blur = (src, r) => {
      const tmp = new Float32Array(N * N), out = new Float32Array(N * N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        let s = 0, n = 0;
        for (let k = -r; k <= r; k++) { const ii = i + k; if (ii >= 0 && ii < N) { s += src[j * N + ii]; n++; } }
        tmp[j * N + i] = s / n;
      }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        let s = 0, n = 0;
        for (let k = -r; k <= r; k++) { const jj = j + k; if (jj >= 0 && jj < N) { s += tmp[jj * N + i]; n++; } }
        out[j * N + i] = s / n;
      }
      return out;
    };
    return { cov, soft: blur(blur(cov, 2), 2) };
  };

  // Cheap value noise for erosion and pulsing.
  const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const vnoise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  // warm light sources for the bloom style: colour, drift speeds, phase
  const EMBERS = [
    [[0.85, 0.12, 0.10], 0.21, 0.17, 0.0],
    [[1.0, 0.38, 0.12], 0.13, 0.23, 2.1],
    [[1.0, 0.70, 0.30], 0.18, 0.11, 4.0],
    [[0.92, 0.22, 0.42], 0.09, 0.19, 5.3],
  ];
  const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

  const mount = (canvas, { style = 'corrode', words = ['JJ Melendez', 'Signal', 'Strategy', 'Limn'], hold = 2600, morph = 1600 } = {}) => {
    const ctx = canvas.getContext('2d');
    const glyphs = words.map(build);
    const seed = Float32Array.from({ length: N * N }, () => Math.random());
    const img = ctx.createImageData(N, N);
    const off = document.createElement('canvas');
    off.width = off.height = N;
    const octx = off.getContext('2d');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const SN = N / 6;
    const small = document.createElement('canvas');
    small.width = small.height = SN;
    const sctx = small.getContext('2d');

    let vig = null;
    const resize = () => {
      vig = null;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0, last = 0, onScreen = true;

    const frame = (now) => {
      if (!still && now - last < 40) { raf = requestAnimationFrame(frame); return; }
      last = now;
      const t = now / 1000;
      const cyc = hold + morph;
      const k = Math.floor(now / cyc);
      const ph = now % cyc;
      const A = glyphs[k % glyphs.length], B = glyphs[(k + 1) % glyphs.length];
      const f = ph < hold ? 0 : (ph - hold) / morph;

      const W = canvas.width, H = canvas.height;
      ctx.clearRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = false;

      if (style === 'bloom') {
        // Bloom: the same warm light as the hero colony. Drifting embers tint the glyph
        // like a gradient mesh; where its strokes cross, the light piles up and burns
        // through amber to white. It flares as one sigil melts into the next.
        const d = img.data;
        const flare = Math.sin(Math.PI * f);
        const gain = 1.5 + 0.25 * Math.sin(t * 0.8) + 1.1 * flare;
        const pts = EMBERS.map(([c, sx, sy, ph]) => [c,
          N * (0.5 + 0.32 * Math.sin(t * sx + ph)), N * (0.5 + 0.32 * Math.cos(t * sy + ph * 1.7))]);
        for (let j = 0; j < N; j++) {
          for (let i = 0; i < N; i++) {
            const kk = j * N + i;
            const m = smooth(seed[kk] * 0.5, seed[kk] * 0.5 + 0.5, f);
            const soft = A.soft[kk] * (1 - m) + B.soft[kk] * m;
            const cov = A.cov[kk] * (1 - m) + B.cov[kk] * m;
            const o = kk * 4;
            const dens = (soft * 1.6 + cov * 0.9) * (0.9 + 0.2 * vnoise(i * 0.12 + t * 0.4, j * 0.12 - t * 0.3));
            if (dens < 0.01) { d[o + 3] = 0; continue; }
            // gradient mesh colour: embers blended by proximity
            let r = 0, g = 0, b = 0, ws = 0;
            for (const [c, px, py] of pts) {
              const w = 1 / ((i - px) ** 2 + (j - py) ** 2 + 60);
              r += c[0] * w; g += c[1] * w; b += c[2] * w; ws += w;
            }
            const x = dens * gain;
            const grain = 0.92 + 0.16 * Math.random();
            const R = (1 - Math.exp(-(r / ws) * x * 2.2)) * grain;
            const G = (1 - Math.exp(-(g / ws) * x * 1.5)) * grain;
            const Bc = (1 - Math.exp(-(b / ws) * x * 1.1)) * grain;
            d[o] = 255 * R; d[o + 1] = 255 * G; d[o + 2] = 255 * Bc;
            d[o + 3] = 255 * Math.min(1, Math.max(R, G, Bc) * 1.2);
          }
        }
        octx.putImageData(img, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(off, 0, 0, W, H);
        // bloom: a tiny copy scaled back up makes a soft halo, cheap on every browser
        sctx.clearRect(0, 0, SN, SN);
        sctx.drawImage(off, 0, 0, SN, SN);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.55 + 0.35 * flare;
        ctx.drawImage(small, -W * 0.08, -H * 0.08, W * 1.16, H * 1.16);
        ctx.globalAlpha = 1;
        // round off the halo so the canvas edge never shows as a square
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = vig || (vig = (() => {
          const gr = ctx.createRadialGradient(W / 2, H / 2, W * 0.44, W / 2, H / 2, W * 0.5);
          gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          return gr;
        })());
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over';
      } else if (style === 'signal') {
        // Raster: horizontal scan lines displaced upward by the glyph, RGB split.
        const rows = 30;
        ctx.globalCompositeOperation = 'lighter';
        const chans = [['rgba(255,60,100,', -1], ['rgba(110,255,170,', 0], ['rgba(70,150,255,', 1]];
        for (const [col, dir] of chans) {
          for (let r = 0; r < rows; r++) {
            const y0 = ((r + 0.5) / rows) * N;
            const jj = Math.min(N - 1, Math.floor(y0));
            const lineJit = (h2(r, Math.floor(t * 12)) - 0.5) * (Math.random() < 0.06 ? 6 : 0.6);
            ctx.beginPath();
            for (let i = 0; i < N; i++) {
              const kk = jj * N + i;
              const m = smooth(seed[kk] * 0.6, seed[kk] * 0.6 + 0.4, f);
              let v = A.soft[kk] * (1 - m) + B.soft[kk] * m;
              v += (vnoise(i * 0.4 + t * 2, r * 0.7) - 0.5) * 0.06;
              const disp = v * 14 + Math.sin(t * 3 + i * 0.4 + r) * v * 1.2;
              const x = ((i + 0.5 + lineJit + dir * (0.4 + v * 1.2)) / N) * W;
              const y = ((y0 - disp) / N) * H;
              i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
            }
            const a = 0.35 + 0.5 * (r % 2);
            ctx.strokeStyle = `${col}${a})`;
            ctx.lineWidth = Math.max(1, W / 160);
            ctx.stroke();
          }
        }
        ctx.globalCompositeOperation = 'source-over';
      } else {
        const d = img.data;
        for (let j = 0; j < N; j++) {
          const tear = Math.random() < 0.015 ? ((Math.random() * 5) | 0) - 2 : 0;
          for (let i = 0; i < N; i++) {
            const kk = j * N + i;
            const m = smooth(seed[kk] * 0.6, seed[kk] * 0.6 + 0.4, f);
            const edge = 4 * m * (1 - m);
            let on = 0, lum = 1, fringe = 0;
            if (style === 'flesh') {
              // Tissue: threshold the blurred field at a level that breathes and crawls,
              // so strokes swell, pinch and grow nodules.
              const v = A.soft[kk] * (1 - m) + B.soft[kk] * m;
              const crawl = vnoise(i * 0.18 + t * 0.35, j * 0.18 - t * 0.25);
              const level = 0.24 + 0.08 * Math.sin(t * 0.9) + (crawl - 0.5) * 0.22 + edge * (Math.random() - 0.5) * 0.3;
              const inside = v - level;
              on = inside > 0 ? 1 : 0;
              // dither the body darker toward its core, keep a bright membrane at the edge
              const membrane = Math.exp(-Math.pow(inside / 0.035, 2));
              lum = 0.35 + 0.65 * membrane;
              if (on && Math.random() > lum * 1.1 + 0.08) on = 0;
              fringe = membrane;
            } else {
              // Corrode: sharp glyph eaten by a slow rust field, dead bits, bleed.
              const v = A.cov[kk] * (1 - m) + B.cov[kk] * m;
              const bleed = (A.soft[kk] * (1 - m) + B.soft[kk] * m) * 0.5;
              const rust = vnoise(i * 0.22 + t * 0.12, j * 0.22 + 4.0) * 0.7 + vnoise(i * 0.9, j * 0.9 - t * 0.5) * 0.3;
              let val = v * (1.1 - rust * 0.75) + bleed * (rust > 0.62 ? 0.8 : 0);
              val += edge * (Math.random() - 0.35) * 0.8;
              if (Math.random() < 0.004) val = 1; // stray live bit
              if (Math.random() < 0.03 && v > 0.5) val = 0; // dead bit
              on = val > BAYER[(j % 4) * 4 + (i % 4)] * 0.85 ? 1 : 0;
              lum = 0.55 + 0.45 * Math.min(1, val);
              fringe = rust > 0.6 ? 1 : 0;
            }
            const ii = Math.min(N - 1, Math.max(0, i + tear));
            const o = (j * N + ii) * 4;
            if (!on) { d[o + 3] = 0; continue; }
            const g = (0.8 + 0.2 * Math.random()) * lum;
            // mostly bone; a prismatic cast where the glyph is corroded or membranous
            const hue = (i / N + t * 0.05) % 1;
            const pr = fringe * 0.35;
            d[o] = 255 * g * (1 - pr + pr * (0.5 + 0.5 * Math.cos(6.283 * hue)));
            d[o + 1] = 250 * g * (1 - pr + pr * (0.5 + 0.5 * Math.cos(6.283 * (hue - 0.33))));
            d[o + 2] = 245 * g * (1 - pr + pr * (0.5 + 0.5 * Math.cos(6.283 * (hue - 0.66))));
            d[o + 3] = 255;
          }
        }
        octx.putImageData(img, 0, 0);
        // draw with a slight RGB split for edge distortion
        ctx.globalAlpha = 1;
        ctx.drawImage(off, 0, 0, W, H);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.25;
        ctx.filter = 'none';
        ctx.drawImage(off, -W / N * 0.6, 0, W, H);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      if (!still && onScreen) raf = requestAnimationFrame(frame);
    };

    new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (onScreen && !still) raf = requestAnimationFrame(frame);
    }).observe(canvas);
    if (still) requestAnimationFrame(() => frame(10));
  };

  return { mount };
})();
