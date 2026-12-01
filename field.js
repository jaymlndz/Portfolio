// The field: one WebGL canvas fixed behind the whole page.
// Domain-warped heliotrope / oxblood "tissue", a sigil that turns as you scroll,
// a cursor that bends the flesh around it, and live TV static.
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
    uniform vec2 mouse;     // -1..1, smoothed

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
      for (int i = 0; i < 4; i++) { v += a * noise(p); p = m * p; a *= 0.5; }
      return v;
    }

    float ring(float d, float r, float w) { return 1.0 - smoothstep(0.0, w, abs(d - r)); }

    void main() {
      vec2 uv = gl_FragCoord.xy / res;
      float aspect = res.x / res.y;
      vec2 p = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);
      float time = t * 0.035;

      // Cursor lens: the tissue is drawn toward the pointer.
      vec2 m = mouse * vec2(0.5 * max(aspect, 1.0), 0.5 / min(aspect, 1.0));
      vec2 toM = p - m;
      float md = length(toM);
      p -= toM * 0.22 * exp(-md * md * 6.0);

      // Scroll pushes us deeper into the tissue.
      p *= 1.0 + scroll * 0.6;
      p.y += scroll * 0.8;

      vec2 q = vec2(fbm(p * 1.4 + time), fbm(p * 1.4 - time + 5.2));
      vec2 r = vec2(fbm(p * 1.8 + 3.0 * q + vec2(1.7, 9.2) + time * 1.3),
                    fbm(p * 1.8 + 3.0 * q + vec2(8.3, 2.8) - time));
      float f = fbm(p * 1.6 + 3.5 * r);
      float vein = 1.0 - smoothstep(0.0, 0.03, abs(f - 0.52));

      vec3 void_ = vec3(0.027, 0.016, 0.043);
      vec3 heliotrope = vec3(0.70, 0.40, 1.0);
      vec3 oxblood = vec3(0.40, 0.05, 0.13);
      vec3 bone = vec3(0.94, 0.84, 0.80);

      vec3 col = mix(void_, oxblood, smoothstep(0.28, 0.78, f));
      col = mix(col, heliotrope, 0.8 * smoothstep(0.38, 0.9, length(q) * f));
      col = mix(col, bone, 0.5 * smoothstep(0.74, 1.0, f * r.x * 1.6));
      col += heliotrope * vein * (0.16 + 0.25 * exp(-md * md * 8.0));
      col += heliotrope * 0.10 * exp(-md * md * 10.0);

      // Sigil: rings, ticks and spokes. It turns with time and scroll and
      // slides from the right of the hero toward the centre as you descend.
      vec2 c = vec2(mix(0.42 * max(aspect, 1.0) - 0.12, 0.0, 1.0 - hero), mix(0.04, 0.0, 1.0 - hero));
      vec2 sp = p - c + (r - 0.5) * 0.05;
      float rad = length(sp);
      float spin = t * 0.02 + scroll * 6.2832;
      float ang = atan(sp.y, sp.x);
      float s = ring(rad, 0.34, 0.004) + ring(rad, 0.40, 0.003) + 0.6 * ring(rad, 0.22, 0.003);
      s += step(0.975, fract((ang + spin) * 36.0 / 6.2832)) * step(0.34, rad) * step(rad, 0.40);
      s += 0.7 * (1.0 - smoothstep(0.0, 0.006, abs(sin(3.0 * (ang - spin * 0.75))))) * step(0.22, rad) * step(rad, 0.34);
      // inner glyph: a slowly opening eye of arcs
      s += 0.5 * ring(length(sp * vec2(1.0, 2.4 - 0.6 * sin(t * 0.3))), 0.12, 0.004);
      col += vec3(0.96, 0.86, 1.0) * clamp(s, 0.0, 1.0) * mix(0.07, 0.12, hero);

      // Below the hero, sink into darkness so the type reads.
      col *= mix(0.42, 1.0, hero);
      col *= 1.0 - 0.55 * pow(length(uv - 0.5) * 1.25, 2.0);

      // Analog texture.
      float grain = hash(gl_FragCoord.xy + fract(t * 61.0) * 917.0) - 0.5;
      col += grain * 0.08;
      col *= 0.97 + 0.03 * sin(gl_FragCoord.y * 1.6);
      col *= 1.0 + 0.04 * smoothstep(0.0, 0.05, 0.05 - abs(fract(uv.y - t * 0.05) - 0.5));
      // rare horizontal tear
      float tear = step(0.996, hash(vec2(floor(t * 8.0), floor(uv.y * 60.0))));
      col += tear * heliotrope * 0.15;

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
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
  const uRes = u('res'), uT = u('t'), uScroll = u('scroll'), uHero = u('hero'), uMouse = u('mouse');

  // Low internal resolution: the field is soft, and iOS kills tabs that work the GPU too hard.
  const MAX_PIXELS = 360000;
  let quality = 0.75;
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
  };

  // Pointer, eased.
  const target = { x: 0.35, y: 0.1 };
  const mouse = { x: 0.35, y: 0.1 };
  window.addEventListener('pointermove', (e) => {
    target.x = (e.clientX / window.innerWidth) * 2 - 1;
    target.y = -((e.clientY / window.innerHeight) * 2 - 1);
  }, { passive: true });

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
    mouse.x += (target.x - mouse.x) * 0.06;
    mouse.y += (target.y - mouse.y) * 0.06;
    gl.uniform1f(uT, (now - start) / 1000);
    gl.uniform1f(uScroll, Math.min(1, y / max));
    gl.uniform1f(uHero, 1 - Math.min(1, y / window.innerHeight));
    gl.uniform2f(uMouse, mouse.x, mouse.y);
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
