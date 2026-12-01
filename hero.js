// Hero background: a slow, fleshy heliotrope field with a faint rotating sigil
// and live TV static. Plain WebGL, no libraries. Falls back to the CSS gradient.
(() => {
  const canvas = document.querySelector('.hero-canvas');
  if (!canvas) return;
  const gl = canvas.getContext('webgl', {
    antialias: false, alpha: false, depth: false, stencil: false,
    preserveDrawingBuffer: false, powerPreference: 'low-power',
  });
  if (!gl) return;

  const vert = `
    attribute vec2 p;
    void main() { gl_Position = vec4(p, 0.0, 1.0); }
  `;

  const frag = `
    precision highp float;
    uniform vec2 res;
    uniform float t;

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

    void main() {
      vec2 uv = gl_FragCoord.xy / res;
      vec2 p = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);
      float time = t * 0.035;

      // Domain-warped flesh: layered warps give a slow, organic, visceral drift.
      vec2 q = vec2(fbm(p * 1.4 + time), fbm(p * 1.4 - time + 5.2));
      vec2 r = vec2(fbm(p * 1.8 + 3.0 * q + vec2(1.7, 9.2) + time * 1.3),
                    fbm(p * 1.8 + 3.0 * q + vec2(8.3, 2.8) - time));
      float f = fbm(p * 1.6 + 3.5 * r);

      // Sinew: thin ridges where the field folds over itself.
      float vein = 1.0 - smoothstep(0.0, 0.035, abs(fbm(p * 3.0 + 2.0 * r) - 0.5));

      vec3 void_ = vec3(0.035, 0.016, 0.055);
      vec3 heliotrope = vec3(0.68, 0.36, 0.96);
      vec3 oxblood = vec3(0.36, 0.04, 0.12);
      vec3 bone = vec3(0.93, 0.80, 0.74);

      vec3 col = mix(void_, oxblood, smoothstep(0.25, 0.75, f));
      col = mix(col, heliotrope, 0.85 * smoothstep(0.35, 0.85, length(q) * f));
      col = mix(col, bone, 0.55 * smoothstep(0.72, 1.0, f * r.x * 1.6));
      col += heliotrope * vein * 0.12;

      // Sigil: concentric rings and radial ticks, slowly turning, warped by the field.
      vec2 sp = p - vec2(0.42 * res.x / min(res.x, res.y) - 0.15, 0.05);
      sp += (r - 0.5) * 0.04;
      float rad = length(sp);
      float ang = atan(sp.y, sp.x);
      float ring = 0.0;
      ring += 1.0 - smoothstep(0.0, 0.004, abs(rad - 0.34));
      ring += 1.0 - smoothstep(0.0, 0.003, abs(rad - 0.40));
      ring += 0.6 * (1.0 - smoothstep(0.0, 0.003, abs(rad - 0.22)));
      float ticks = step(0.975, fract((ang + t * 0.02) * 36.0 / 6.2832)) *
                    step(0.34, rad) * step(rad, 0.40);
      float spokes = (1.0 - smoothstep(0.0, 0.006, abs(sin(3.0 * (ang - t * 0.015))))) *
                     step(0.22, rad) * step(rad, 0.34);
      float sigil = clamp(ring + ticks + spokes * 0.7, 0.0, 1.0);
      col += vec3(0.95, 0.85, 1.0) * sigil * 0.10;

      // Vignette.
      col *= 1.0 - 0.55 * pow(length(uv - 0.5) * 1.25, 2.0);

      // Analog texture: live static, scanlines and a faint rolling band.
      float grain = hash(gl_FragCoord.xy + fract(t * 61.0) * 917.0) - 0.5;
      col += grain * 0.085;
      col *= 0.97 + 0.03 * sin(gl_FragCoord.y * 1.6);
      col *= 1.0 + 0.035 * smoothstep(0.0, 0.06, 0.06 - abs(fract(uv.y - t * 0.05) - 0.5));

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
  const uRes = gl.getUniformLocation(prog, 'res');
  const uT = gl.getUniformLocation(prog, 't');

  // Render well below screen resolution: the field is soft anyway, and phones
  // (iOS Safari especially) kill the tab if the GPU is kept too busy.
  const MAX_PIXELS = 360000;
  let quality = 0.75;
  const resize = () => {
    let w = canvas.clientWidth * quality;
    let h = canvas.clientHeight * quality;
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

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start = performance.now() - 40000; // start mid-drift so the first frame is already interesting
  let visible = true;
  let raf = 0;
  let last = 0;
  let slow = 0;
  let dead = false;

  const draw = (now) => {
    if (dead) return;
    // Cap at ~30fps and back off if frames are slow.
    if (!still && now - last < 32) { raf = requestAnimationFrame(draw); return; }
    const dt = now - last;
    last = now;
    if (dt > 70 && dt < 1000) slow++;
    if (slow > 20) {
      slow = 0;
      if (quality > 0.3) quality *= 0.7;
      else { draw.stop = true; }
    }
    resize();
    gl.uniform1f(uT, (now - start) / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.classList.add('is-live');
    if (!still && visible && !draw.stop) raf = requestAnimationFrame(draw);
  };

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    dead = true;
    cancelAnimationFrame(raf);
    canvas.classList.remove('is-live'); // fall back to the CSS gradient
  });

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    cancelAnimationFrame(raf);
    if (visible) raf = requestAnimationFrame(draw);
  }).observe(canvas);

  window.addEventListener('resize', () => { if (still) requestAnimationFrame(draw); });
})();
