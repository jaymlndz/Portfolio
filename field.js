// The field: one WebGL canvas fixed behind the page. Quiet ink, a sharp noisy
// blade of light along the bottom edge on first load, and in the hero a
// single prismatic light. Tap or click the hero and the light nearest you divides,
// like a cell in meiosis: two daughters pinch apart, drift, and stay linked by faint
// filaments. Keep tapping and the colony grows (up to 12). A refresh starts again
// from one. The more light there is, the warmer and hotter it burns: the colony
// melts into a gradient mesh that blooms toward white heat. Cheap by design so it stays smooth on phones.
(() => {
  const canvas = document.querySelector('.field');
  if (!canvas) return;
  const gl = canvas.getContext('webgl', {
    antialias: false, alpha: false, depth: false, stencil: false,
    preserveDrawingBuffer: false, powerPreference: 'low-power',
  });
  if (!gl) return;

  const MAX = 12;
  const vert = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';

  const frag = `
    precision highp float;
    #define MAX ${MAX}
    uniform vec2 res;
    uniform float t;
    uniform float hero;
    uniform int count;
    uniform vec4 lights[MAX];   // x, y, energy (0..1), hue (0..1)
    uniform vec4 bonds[MAX];    // x1, y1, x2, y2 of a parent/daughter link (strength in links[i])
    uniform float bondk[MAX];
    uniform float edge;    // bottom light: 1 at the top of the page, fades out on scroll
    uniform float intro;   // 0..1 over the first seconds: the bottom light opening
    uniform float heat;    // 0 with one light, 1 at a full colony: warmer, brighter, burning

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    vec3 spectrum(float x) {
      return clamp(vec3(
        1.5 - abs(4.0 * x - 0.6) + 0.6 * smoothstep(0.75, 1.0, x),
        1.5 - abs(4.0 * x - 2.0),
        1.5 - abs(4.0 * x - 3.2)
      ), 0.0, 1.0);
    }
    float segDist(vec2 p, vec2 a, vec2 b) {
      vec2 pa = p - a, ba = b - a;
      float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
      return length(pa - ba * h);
    }

    // warm palette for the mesh: ember, coral, amber, rose
    vec3 warm(float h) {
      vec3 a = vec3(0.85, 0.12, 0.10), b = vec3(1.0, 0.38, 0.12);
      vec3 c = vec3(1.0, 0.70, 0.30), d = vec3(0.92, 0.22, 0.42);
      float x = fract(h) * 4.0;
      return x < 1.0 ? mix(a, b, x) : x < 2.0 ? mix(b, c, x - 1.0) : x < 3.0 ? mix(c, d, x - 2.0) : mix(d, a, x - 3.0);
    }

    float vnoise(float x) {
      float i = floor(x), f = fract(x);
      float a = hash(vec2(i, 1.7)), b = hash(vec2(i + 1.0, 1.7));
      return mix(a, b, f * f * (3.0 - 2.0 * f));
    }

    // Light slicing in along the bottom edge of the screen: a hairline blade split
    // into spectral fringes, noisy shafts rising off it, live static through both.
    // It opens from the centre on load and fades away once you scroll.
    vec3 blade(vec2 uv, vec2 px) {
      if (edge < 0.001) return vec3(0.0);
      float aspect = res.x / res.y;
      float x = uv.x;
      float y = uv.y * (1.0 / aspect) * 1.0;   // height in width units, so it stays thin on phones
      float y0 = 0.010;

      // opening sweep from the centre
      float open = smoothstep(0.0, 0.08, intro * 0.62 - abs(x - 0.5));

      // where the light comes through hardest: a hot spot that wanders slowly
      float hot = 0.64 + 0.08 * sin(t * 0.11) + 0.03 * sin(t * 0.37);
      float dx = x - hot;
      float along = 0.25 + 0.75 * exp(-abs(dx) * 3.2);

      // noisy intensity along the blade, with fast flicker
      float n = 0.6 + 0.4 * vnoise(x * 38.0 + t * 0.6) * vnoise(x * 9.0 - t * 0.25);
      float flick = 0.88 + 0.12 * hash(vec2(floor(x * 220.0), floor(t * 24.0)));
      float I = n * flick * open * along;

      float dy = y - y0;
      float ady = abs(dy);
      // white-hot core with a soft bloom
      vec3 core = vec3(1.0, 0.99, 0.97) * (exp(-pow(dy / 0.0011, 2.0)) * 2.6 + exp(-ady * 70.0) * 0.5 + exp(-ady * 14.0) * 0.12);
      // dispersion: thin fringes either side of the core
      vec3 line = vec3(
        exp(-pow((dy - 0.0030) / 0.0016, 2.0)) * 0.9,
        exp(-pow((dy - 0.0004) / 0.0016, 2.0)) * 0.35,
        exp(-pow((dy + 0.0028) / 0.0016, 2.0)) * 0.9
      ) + spectrum(clamp(0.5 - dy / 0.012, 0.0, 1.0)) * exp(-ady * 160.0) * 0.4;
      vec3 glow = vec3(0.70, 0.78, 1.0) * (exp(-max(dy, 0.0) * 24.0) * 0.16 + exp(-abs(dx) * 5.0) * exp(-max(dy, 0.0) * 7.0) * 0.16);

      // the hot spot itself: a point source with a vertical spike
      vec2 hp = vec2(dx, dy);
      float hs = 0.004 / (dot(hp, hp) * 900.0 + 0.004);
      float spike = exp(-abs(dx) * 900.0) * exp(-max(dy, 0.0) * 9.0) * 0.6;

      // shafts: uneven columns of light rising off the blade
      float cols = vnoise(x * 70.0 + t * 0.15) * vnoise(x * 23.0 - t * 0.08);
      float shaft = pow(cols, 2.0) * exp(-max(dy, 0.0) * mix(4.0, 12.0, 1.0 - cols)) * step(0.0, dy);
      vec3 shafts = mix(vec3(0.75, 0.8, 1.0), spectrum(fract(x * 3.0 + t * 0.02)), 0.3) * shaft * 0.55;

      vec3 hotc = vec3(1.0, 0.98, 0.95) * (hs * 2.0 + spike) * open;
      vec3 c = (line + core + glow + shafts) * I + hotc;
      // static rides on the light
      float grain = hash(px + fract(t * 37.0) * 311.0);
      c *= 0.55 + 0.9 * grain;
      return c * edge;
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / res;
      vec2 p = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);
      float breathe = 0.85 + 0.15 * sin(t * 0.35) + 0.05 * sin(t * 1.3);
      float k = hero * breathe;
      vec3 col = vec3(0.0);
      float gain = 1.0 + heat * 0.9;
      // the mesh is sampled on a slowly warped plane so its seams stay organic
      vec2 pm = p + 0.035 * vec2(sin(p.y * 5.0 + t * 0.30), cos(p.x * 4.0 - t * 0.24));
      vec3 msum = vec3(0.0);
      float wsum = 0.0, dens = 0.0;
      float spread = mix(16.0, 5.5, heat);

      for (int i = 0; i < MAX; i++) {
        if (i >= count) break;
        vec4 L = lights[i];
        vec2 d = p - L.xy;
        float r = length(d);
        float e = L.z;
        vec3 tint = mix(mix(vec3(1.0, 0.98, 0.96), spectrum(L.w), 0.35), mix(vec3(1.0, 0.86, 0.66), warm(L.w), 0.3), heat);

        // gradient mesh: every light owns a warm colour, blended by proximity
        vec2 dm = pm - L.xy;
        float rm2 = dot(dm, dm);
        float w = e / (rm2 * 10.0 + 0.015);
        msum += warm(L.w + 0.08 * sin(t * 0.2 + float(i))) * w;
        wsum += w;
        dens += e * exp(-rm2 * spread);

        // core + bloom
        col += tint * (0.035 * e / (r * r * 60.0 / max(e, 0.3) + 0.035)) * k * gain;
        col += mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.6, 0.35), heat) * exp(-r * 3.2 / max(e, 0.3)) * 0.12 * e * k * gain;
        // streak
        col += vec3(0.55, 0.72, 1.0) * exp(-abs(d.y) * 260.0) * exp(-abs(d.x) * 1.6 / e) * 0.45 * e * k;
        // spectral halo, radius scales with energy, phase drifts per light
        float band = (r - 0.30 * e) / (0.07 * e);
        float ring = exp(-band * band * 1.6);
        col += spectrum(clamp(0.5 + band * 0.32 + (L.w - 0.5) * 0.15, 0.0, 1.0)) * ring * 0.20 * e * k;

        // filament / pinch between a daughter and its sibling
        float bk = bondk[i];
        if (bk > 0.001) {
          vec4 B = bonds[i];
          float sd = segDist(p, B.xy, B.zw);
          float len = length(B.zw - B.xy);
          // a bright, pinched bridge while dividing; a hair-thin spectral thread afterwards
          float thread = (exp(-sd * sd * 12000.0) * 0.16 + exp(-sd * 120.0) * 0.03) * smoothstep(0.7, 0.15, len);
          float bridge = exp(-sd * sd / (0.0004 + 0.002 * max(0.0, 0.18 - len))) * smoothstep(0.25, 0.0, len);
          col += mix(vec3(0.9, 0.92, 1.0), spectrum(fract(L.w + 0.5 * length(p - B.xy) / max(len, 0.01))), 0.6) * thread * bk * k;
          col += vec3(0.95, 0.95, 1.0) * bridge * 0.5 * k;
        }
      }

      // Bloom and burn: where light piles up the mesh saturates through ember and
      // amber toward white heat, like film overexposed by its own glow.
      if (heat > 0.001) {
        vec3 mesh = msum / max(wsum, 1e-4);
        float m = dens * heat * k * (0.9 + 0.1 * sin(t * 0.5));
        vec3 burn = 1.0 - exp(-mesh * m * vec3(2.2, 1.5, 1.1));
        col += burn * 0.85 + vec3(1.0, 0.9, 0.75) * smoothstep(1.2, 3.0, m) * 0.25;
      }

      // Ghosts from the first light only, so the frame stays clean.
      vec2 src = lights[0].xy;
      for (int g = 1; g <= 3; g++) {
        float fg = float(g);
        vec2 c = src - src * (0.55 + fg * 0.42);
        float gr = length(p - c);
        float size = 0.03 + fg * 0.025;
        float ghost = smoothstep(size, size * 0.7, gr) * 0.04;
        float edge = exp(-pow((gr - size) / 0.008, 2.0));
        col += mix(vec3(0.6, 0.8, 1.0), spectrum(fract(fg * 0.37)), 0.7) * (ghost + edge * 0.08) * k;
      }

      col += blade(uv, gl_FragCoord.xy);
      col += vec3(0.020, 0.020, 0.028);
      col *= 1.0 - 0.5 * pow(length(uv - 0.5) * 1.2, 2.0);
      col += (hash(gl_FragCoord.xy + fract(t * 23.0) * 517.0) - 0.5) * 0.035;
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
    return s;
  };
  const vs = compile(gl.VERTEX_SHADER, vert);
  const fs = compile(gl.FRAGMENT_SHADER, frag);
  if (!vs || !fs) return;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n) => gl.getUniformLocation(prog, n);
  const uRes = U('res'), uT = U('t'), uHero = U('hero'), uCount = U('count');
  const uEdge = U('edge'), uIntro = U('intro'), uHeat = U('heat');
  let heatV = 0;
  const uLights = U('lights'), uBonds = U('bonds'), uBondk = U('bondk');

  const MAX_PIXELS = 420000;
  const resize = () => {
    let w = window.innerWidth * 0.8;
    let h = window.innerHeight * 0.8;
    const over = Math.sqrt((w * h) / MAX_PIXELS);
    if (over > 1) { w /= over; h /= over; }
    w = Math.max(1, Math.round(w));
    h = Math.max(1, Math.round(h));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.uniform2f(uRes, w, h);
  };

  const toField = (x, y) => {
    const m = Math.min(window.innerWidth, window.innerHeight);
    return [(x - window.innerWidth / 2) / m, -(y - window.innerHeight / 2) / m];
  };
  const homePoint = () => toField(window.innerWidth * 0.74, window.innerHeight * 0.3);

  // The colony. Each light: position, velocity, energy, hue, and its sibling (for the filament).
  let [hx, hy] = homePoint();
  const lights = [{ x: hx, y: hy, vx: 0, vy: 0, e: 1, hue: 0.55, sib: -1, born: 0 }];
  let lean = [0, 0], leanT = [0, 0];

  window.addEventListener('pointermove', (e) => {
    const [px, py] = toField(e.clientX, e.clientY);
    leanT = [(px - hx) * 0.2, (py - hy) * 0.2];
  }, { passive: true });
  window.addEventListener('resize', () => { [hx, hy] = homePoint(); });

  // Divide the light nearest the tap.
  const hero = document.getElementById('hero');
  const divide = (cx, cy) => {
    if (lights.length >= MAX) return;
    const [px, py] = toField(cx, cy);
    let best = 0, bd = Infinity;
    lights.forEach((l, i) => {
      const d = (l.x - px) ** 2 + (l.y - py) ** 2;
      if (d < bd) { bd = d; best = i; }
    });
    const parent = lights[best];
    const a = Math.atan2(py - parent.y, px - parent.x) + Math.PI / 2 + (Math.random() - 0.5) * 0.8;
    const speed = 0.010 + Math.random() * 0.004;
    const e = Math.max(0.42, parent.e * 0.8);
    const child = {
      x: parent.x, y: parent.y,
      vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      e, hue: (parent.hue + 0.18 + Math.random() * 0.25) % 1,
      sib: best, born: performance.now(),
    };
    parent.vx -= Math.cos(a) * speed;
    parent.vy -= Math.sin(a) * speed;
    parent.e = e;
    lights.push(child);
  };
  hero?.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a, button')) return;
    divide(e.clientX, e.clientY);
  });

  // Gentle physics: siblings push apart then settle; everyone is held near home.
  const step = () => {
    const cx = hx + lean[0], cy = hy + lean[1];
    const spread = 0.04 + 0.035 * Math.sqrt(lights.length);
    for (let i = 0; i < lights.length; i++) {
      const a = lights[i];
      for (let j = i + 1; j < lights.length; j++) {
        const b = lights[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy + 1e-4;
        const f = 0.000025 / d2;
        a.vx -= dx * f; a.vy -= dy * f;
        b.vx += dx * f; b.vy += dy * f;
      }
      const ox = cx - a.x, oy = cy - a.y;
      const od = Math.hypot(ox, oy);
      const pull = od > spread ? 0.003 : 0.0005;
      a.vx += ox * pull; a.vy += oy * pull;
      // slow orbiting drift so the colony feels alive
      a.vx += -oy * 0.00025; a.vy += ox * 0.00025;
      a.vx *= 0.94; a.vy *= 0.94;
      a.x += a.vx; a.y += a.vy;
    }
  };

  const L = new Float32Array(MAX * 4);
  const B = new Float32Array(MAX * 4);
  const BK = new Float32Array(MAX);
  const upload = (now) => {
    L.fill(0); B.fill(0); BK.fill(0);
    lights.forEach((l, i) => {
      L.set([l.x, l.y, l.e, l.hue], i * 4);
      if (l.sib >= 0) {
        const s = lights[l.sib];
        B.set([s.x, s.y, l.x, l.y], i * 4);
        const age = (now - l.born) / 1000;
        BK[i] = Math.min(1, age * 0.8);
      }
    });
    gl.uniform1i(uCount, lights.length);
    gl.uniform4fv(uLights, L);
    gl.uniform4fv(uBonds, B);
    gl.uniform1fv(uBondk, BK);
  };

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = 0, raf = 0, lost = false;
  // The bottom light shows on first load only: once you scroll, it fades and stays gone.
  let scrolled = window.scrollY > 4, edgeV = scrolled ? 0 : 1;
  const born = performance.now();

  const draw = (now) => {
    if (lost) return;
    if (!still && now - last < 32) { raf = requestAnimationFrame(draw); return; }
    last = now;
    resize();
    const sy = window.scrollY;
    if (sy > 4) scrolled = true;
    edgeV += ((scrolled ? 0 : 1) - edgeV) * (scrolled ? 0.06 : 0.2);
    if (scrolled && edgeV < 0.002) edgeV = 0;
    gl.uniform1f(uEdge, still ? (sy > 4 ? 0 : 1) : edgeV);
    gl.uniform1f(uIntro, still ? 1 : Math.min(1, (now - born) / 1800));
    lean[0] += (leanT[0] - lean[0]) * 0.04;
    lean[1] += (leanT[1] - lean[1]) * 0.04;
    step();
    upload(now);
    const heatT = Math.pow((lights.length - 1) / (MAX - 1), 0.75);
    heatV = still ? heatT : heatV + (heatT - heatV) * 0.03;
    gl.uniform1f(uHeat, heatV);
    gl.uniform1f(uT, now / 1000);
    gl.uniform1f(uHero, 1 - Math.min(1, window.scrollY / (window.innerHeight * 0.9)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!still && !document.hidden) raf = requestAnimationFrame(draw);
  };

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !still) { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); }
  });
  if (still) {
    const once = () => requestAnimationFrame(draw);
    window.addEventListener('scroll', once, { passive: true });
    window.addEventListener('resize', once);
    hero?.addEventListener('pointerdown', () => {
      // let the daughters settle into place over a few frames, then hold still
      let n = 0;
      const settle = (t) => { draw(t); if (++n < 90) requestAnimationFrame(settle); };
      requestAnimationFrame(settle);
    });
  }
  raf = requestAnimationFrame(draw);
})();
