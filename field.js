// The field: one WebGL canvas fixed behind the page. Mostly quiet ink, with a
// single prismatic light flare in the hero: a soft core, an anamorphic streak,
// a spectral halo and a few ghosts, breathing slowly and leaning toward the cursor.
// Cheap by design (no noise loops) so it stays smooth on phones.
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
    uniform float hero;   // 1 at the top of the page, 0 once the hero has scrolled away
    uniform vec2 src;     // flare source, field coordinates

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    // Approximate visible spectrum, 0 = red .. 1 = violet.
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

      float breathe = 0.85 + 0.15 * sin(t * 0.35) + 0.05 * sin(t * 1.3);
      float k = hero * breathe;

      vec2 d = p - src;
      float r = length(d);

      // Core and bloom.
      vec3 col = vec3(1.0, 0.98, 0.96) * (0.035 / (r * r * 60.0 + 0.035)) * k;
      col += vec3(0.75, 0.82, 1.0) * exp(-r * 3.2) * 0.18 * k;

      // Anamorphic streak, slightly blue, very thin.
      float streak = exp(-abs(d.y) * 260.0) * exp(-abs(d.x) * 1.6);
      col += vec3(0.55, 0.72, 1.0) * streak * 0.55 * k;

      // Spectral halo: the prism. Each radius in the ring maps to a wavelength.
      float ringR = 0.30;
      float band = (r - ringR) / 0.07;
      float ring = exp(-band * band * 1.6);
      col += spectrum(clamp(0.5 + band * 0.32, 0.0, 1.0)) * ring * 0.22 * k;

      // Ghosts along the line from the source through the centre.
      vec2 axis = -src;
      for (int i = 1; i <= 3; i++) {
        float fi = float(i);
        vec2 g = src + axis * (0.55 + fi * 0.42);
        float gr = length(p - g);
        float size = 0.03 + fi * 0.025;
        float ghost = smoothstep(size, size * 0.7, gr) * 0.05;
        float edge = exp(-pow((gr - size) / 0.008, 2.0));
        col += mix(vec3(0.6, 0.8, 1.0), spectrum(fract(fi * 0.37)), 0.7) * (ghost + edge * 0.10) * k;
      }

      // Ink body, faint cool lift around the source even after scrolling.
      col += vec3(0.020, 0.020, 0.028);
      col += vec3(0.05, 0.05, 0.07) * exp(-r * 1.8) * (1.0 - hero) * 0.6;
      col *= 1.0 - 0.5 * pow(length(uv - 0.5) * 1.2, 2.0);

      // Fine, quiet film grain.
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
  const uRes = gl.getUniformLocation(prog, 'res');
  const uT = gl.getUniformLocation(prog, 't');
  const uHero = gl.getUniformLocation(prog, 'hero');
  const uSrc = gl.getUniformLocation(prog, 'src');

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

  // The flare rests upper right and leans gently (a quarter of the way) toward the pointer.
  const toField = (x, y) => {
    const m = Math.min(window.innerWidth, window.innerHeight);
    return [(x - window.innerWidth / 2) / m, -(y - window.innerHeight / 2) / m];
  };
  const home = () => toField(window.innerWidth * 0.74, window.innerHeight * 0.3);
  let [tx, ty] = home();
  let [sx, sy] = home();
  window.addEventListener('pointermove', (e) => {
    const [hx, hy] = home();
    const [px, py] = toField(e.clientX, e.clientY);
    tx = hx + (px - hx) * 0.25;
    ty = hy + (py - hy) * 0.25;
  }, { passive: true });
  window.addEventListener('resize', () => { [tx, ty] = home(); });

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = 0, raf = 0, lost = false;

  const draw = (now) => {
    if (lost) return;
    if (!still && now - last < 32) { raf = requestAnimationFrame(draw); return; }
    last = now;
    resize();
    sx += (tx - sx) * 0.04;
    sy += (ty - sy) * 0.04;
    gl.uniform1f(uT, now / 1000);
    gl.uniform1f(uHero, 1 - Math.min(1, window.scrollY / (window.innerHeight * 0.9)));
    gl.uniform2f(uSrc, sx, sy);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!still && !document.hidden) raf = requestAnimationFrame(draw);
  };

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !still) { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); }
  });
  if (still) {
    window.addEventListener('scroll', () => requestAnimationFrame(draw), { passive: true });
    window.addEventListener('resize', () => requestAnimationFrame(draw));
  }
  raf = requestAnimationFrame(draw);
})();
