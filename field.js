// The field: one WebGL canvas fixed behind the whole page.
// Limn: thin lines of light (beams, a sigil, the cursor) seen through a slab of
// faceted, slowly flowing glass. Each wavelength refracts a little differently,
// so edges split into prismatic fringes. Static and scanlines on top.
// Rendered at low resolution and capped at 30fps so phones stay happy.
(() => {
  const canvas = document.querySelector('.field');
  if (!canvas) return;
  const gl = canvas.getContext('webgl', {
    antialias: false, alpha: false, depth: false, stencil: false,
    preserveDrawingBuffer: false, powerPreference: 'low-power',
  });
  if (!gl) return;

  const vert = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';

  const frag = `
    precision highp float;
    uniform vec2 res;
    uniform float t;
    uniform float scroll;   // 0 at top, 1 at bottom of page
    uniform float hero;     // 1 while the hero fills the screen, fades to 0 below
    uniform vec2 mouse;     // field coordinates, smoothed
    uniform float aspect;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
                 mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
    }
    float fbm(vec2 p) {
      float v = 0.0, a = 0.5;
      mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
      for (int i = 0; i < 3; i++) { v += a * noise(p); p = m * p; a *= 0.5; }
      return v;
    }
    mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

    // Glass thickness: broad flowing swell plus crisp prism facets.
    float glass(vec2 p) {
      float time = t * 0.04;
      vec2 w = p + 0.35 * vec2(fbm(p * 1.2 + time), fbm(p * 1.2 - time + 4.0));
      float h = 0.55 * fbm(w * 1.5);
      vec2 a = rot(0.6 + scroll * 1.2) * w;
      vec2 b = rot(-0.9 - scroll * 0.8) * w;
      h += 0.20 * abs(fract(a.x * 1.7) - 0.5);
      h += 0.14 * abs(fract(b.x * 2.6 + time) - 0.5);
      return h;
    }

    float ring(float d, float r, float w) { return 1.0 - smoothstep(0.0, w, abs(d - r)); }

    // The light being limned: beams, sigil and the cursor.
    float light(vec2 p) {
      float L = 0.0;
      // slow diagonal beams
      for (int i = 0; i < 3; i++) {
        float fi = float(i);
        vec2 d = rot(0.5 + fi * 1.3 + scroll * 0.9) * vec2(1.0, 0.0);
        float o = sin(t * (0.05 + fi * 0.02) + fi * 2.1) * 0.6;
        float x = dot(p, d) - o;
        L += 0.55 * exp(-x * x * 140.0) + 0.06 * exp(-x * x * 6.0);
      }
      // sigil: rings, ticks, spokes; drifts to centre and turns as you scroll
      vec2 c = mix(vec2(0.0, 0.0), vec2(0.42 * max(aspect, 1.0) - 0.12, 0.06), hero);
      vec2 sp = p - c;
      float r = length(sp);
      float ang = atan(sp.y, sp.x);
      float spin = t * 0.02 + scroll * 6.2832;
      float s = ring(r, 0.34, 0.005) + ring(r, 0.40, 0.004) + 0.6 * ring(r, 0.22, 0.004);
      s += step(0.97, fract((ang + spin) * 36.0 / 6.2832)) * step(0.34, r) * step(r, 0.40);
      s += 0.7 * (1.0 - smoothstep(0.0, 0.008, abs(sin(3.0 * (ang - spin * 0.75))))) * step(0.22, r) * step(r, 0.34);
      L += s * 0.9;
      // cursor: a point source
      float md = length(p - mouse);
      L += 0.9 * exp(-md * md * 40.0) + 0.15 * exp(-md * md * 4.0);
      return L;
    }

    // Approximate visible-spectrum colour for 0 (red) .. 1 (violet).
    vec3 spectrum(float x) {
      return clamp(vec3(
        1.5 - abs(4.0 * x - 0.6) + 0.6 * smoothstep(0.75, 1.0, x),
        1.5 - abs(4.0 * x - 2.0),
        1.5 - abs(4.0 * x - 3.2)
      ), 0.0, 1.0);
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / res;
      vec2 p = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);

      // Surface normal from the glass thickness.
      float e = 0.004;
      float h = glass(p);
      vec2 g = vec2(glass(p + vec2(e, 0.0)) - h, glass(p + vec2(0.0, e)) - h) / e;

      // Dispersion: each wavelength bends by a slightly different amount.
      vec3 col = vec3(0.0);
      vec3 norm = vec3(0.0);
      for (int i = 0; i < 6; i++) {
        float w = float(i) / 5.0;
        vec3 sc = spectrum(w);
        col += sc * light(p + g * (0.030 + 0.022 * w));
        norm += sc;
      }
      col /= norm;

      // Fresnel-ish sheen along facet edges, and the dark body of the glass.
      float edge = smoothstep(0.6, 2.4, length(g));
      col += vec3(0.80, 0.84, 0.95) * edge * 0.06;
      vec3 ink = vec3(0.018, 0.018, 0.026);
      col = ink + col * vec3(0.92, 0.94, 1.0);

      // Below the hero, dim so the type reads.
      col *= mix(0.45, 1.0, hero);
      col *= 1.0 - 0.6 * pow(length(uv - 0.5) * 1.2, 2.0);

      // Analog texture.
      float grain = hash(gl_FragCoord.xy + fract(t * 61.0) * 917.0) - 0.5;
      col += grain * 0.06;
      col *= 0.975 + 0.025 * sin(gl_FragCoord.y * 1.6);
      float tear = step(0.996, hash(vec2(floor(t * 8.0), floor(uv.y * 60.0))));
      col += tear * vec3(0.10, 0.12, 0.16);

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
  const u = (n) => gl.getUniformLocation(prog, n);
  const uRes = u('res'), uT = u('t'), uScroll = u('scroll'), uHero = u('hero'), uMouse = u('mouse'), uAspect = u('aspect');

  // Low internal resolution: the field is soft, and iOS kills tabs that work the GPU too hard.
  const MAX_PIXELS = 300000;
  let quality = 0.7;
  const resize = () => {
    let w = window.innerWidth * quality;
    let h = window.innerHeight * quality;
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
    gl.uniform1f(uAspect, w / h);
  };

  // Pointer in field coordinates, eased. Starts near the sigil.
  const toField = (x, y) => {
    const m = Math.min(window.innerWidth, window.innerHeight);
    return [(x - window.innerWidth / 2) / m, -(y - window.innerHeight / 2) / m];
  };
  let [tx, ty] = toField(window.innerWidth * 0.72, window.innerHeight * 0.38);
  let mx = tx, my = ty;
  window.addEventListener('pointermove', (e) => { [tx, ty] = toField(e.clientX, e.clientY); }, { passive: true });

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start = performance.now() - 40000;
  let last = 0, slow = 0, raf = 0, stopped = false, lost = false;

  const draw = (now) => {
    if (lost) return;
    if (!still && now - last < 32) { raf = requestAnimationFrame(draw); return; }
    const dt = now - last;
    last = now;
    if (dt > 70 && dt < 1000 && ++slow > 20) {
      slow = 0;
      if (quality > 0.3) quality *= 0.7; else stopped = true;
    }
    resize();
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const y = window.scrollY;
    mx += (tx - mx) * 0.08;
    my += (ty - my) * 0.08;
    gl.uniform1f(uT, (now - start) / 1000);
    gl.uniform1f(uScroll, Math.min(1, y / max));
    gl.uniform1f(uHero, 1 - Math.min(1, y / window.innerHeight));
    gl.uniform2f(uMouse, mx, my);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!still && !stopped && !document.hidden) raf = requestAnimationFrame(draw);
  };

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    cancelAnimationFrame(raf);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !still && !stopped) { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); }
  });
  if (still) {
    window.addEventListener('scroll', () => requestAnimationFrame(draw), { passive: true });
    window.addEventListener('resize', () => requestAnimationFrame(draw));
  }
  raf = requestAnimationFrame(draw);
})();
