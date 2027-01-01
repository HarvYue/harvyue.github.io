/* The ground of the homepage's cover: the white hexagon terrain of Cycleur's landing page, and the light that passes over it.
   The hills are drawn once, into a picture that only says which cell each pixel belongs to. After that a frame costs next to
   nothing: the colours of the 30,000 cells are worked out in a picture of 176 x 176, and every pixel looks its own cell up.
   Between two passes of the light nothing is drawn at all, nor when the cover is out of view or the tab is hidden. */
const SIZE = [2880, 1620], STRIPS = 8, SIDE = 176, EVERY = 9, LASTS = 6.8;

const HUE = `
// The light from its front (1) to its tail (0): orange, a cream gold heart, pink, lilac, icy blue
vec3 hue(float k) {
  const vec3 ICE = vec3(.80, .93, .99), BLUE = vec3(.78, .84, 1.), LILAC = vec3(.90, .82, .99), PINK = vec3(1., .82, .87), PEACH = vec3(1., .86, .76), GOLD = vec3(1., .92, .71), ORANGE = vec3(1., .80, .60);
  k = clamp(k, 0., 1.) * 6.; return k < 1. ? mix(ICE, BLUE, k) : k < 2. ? mix(BLUE, LILAC, k - 1.) : k < 3. ? mix(LILAC, PINK, k - 2.) : k < 4. ? mix(PINK, PEACH, k - 3.) : k < 5. ? mix(PEACH, GOLD, k - 4.) : mix(GOLD, ORANGE, k - 5.);
}`;

/* 1. Once: which cell is where. Red and green hold its number, blue how much of the pixel is seam, alpha above a half = there is ground: .52 the last
   ridge, .99 the slope at your feet */
const CELL_V = `
layout(location = 0) in vec2 c; layout(location = 1) in vec4 ab; layout(location = 2) in vec2 d; layout(location = 3) in float far;
uniform vec4 fit; uniform float pixel; out float inner, deep; flat out float high, thin, line; flat out int id;
void main() {
  vec2 k[6] = vec2[6](ab.xy, ab.zw, d, -ab.xy, -ab.zw, -d); float area = 0., low = 1e4;
  for (int q = 0; q < 6; q++) { vec2 x = k[q], y = k[(q + 1) % 6]; float z = abs(x.x * y.y - x.y * y.x); area += z * .5; low = min(low, z / max(length(y - x), 1e-3)); }
  float wide = sqrt(area); int i = gl_VertexID / 3, j = gl_VertexID % 3; vec2 a = k[i], b = k[(i + 1) % 6];
  high = abs(a.x * b.y - a.y * b.x) / max(length(b - a), 1e-3); thin = .0405 * wide; line = mix(.55, 1., smoothstep(5., 14., wide)); id = gl_InstanceID;
  float grow = 1. + .9 / max(pixel * low, 1.); vec2 p = c; inner = 1.; if (j > 0) { p = c + (j == 1 ? a : b) * grow; inner = 1. - grow; }
  deep = far; p = p / vec2(2880., 1620.) * fit.xy + fit.zw; gl_Position = vec4(p.x * 2. - 1., 1. - p.y * 2., 0., 1.);
}`;
const CELL_F = `
in float inner, deep; flat in float high, thin, line; flat in int id; uniform float pixel; out vec4 color;
void main() {
  float d = inner * high * pixel, w = max(thin * pixel, .5); if (d < -.8) discard;
  gl_FragDepth = deep * .98 + (d < 0. ? .004 : 0.);
  color = vec4(float(id & 255) / 255., float(id >> 8) / 255., (1. - smoothstep(w - .5, w + .7, abs(d))) * line, .52 + .47 * clamp(deep, 0., 1.));
}`;
/* 2. Once: where the combs of two hills do not quite meet, the open pixel joins the nearest cell. The sky stays open */
const MEND_F = `uniform sampler2D map; out vec4 color;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), top = textureSize(map, 0) - 1; color = texelFetch(map, p, 0); if (color.a > .5) return;
  const ivec2 way[8] = ivec2[8](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1), ivec2(1, 1), ivec2(-1, 1), ivec2(1, -1), ivec2(-1, -1));
  const int far[8] = int[8](1, 2, 3, 5, 8, 12, 17, 23);
  vec4 first = vec4(0); int n = 0, best = 99; for (int q = 0; q < 8; q++) for (int r = 0; r < 8; r++) { vec4 t = texelFetch(map, clamp(p + way[q] * far[r], ivec2(0), top), 0); if (t.a > .5) { if (r < best) { best = r; first = t; } n++; break; } }
  if (n > 5) color = vec4(first.rg, .35, first.a);
}`;
/* 3. Every frame: the two colours of each cell, its face and its seam */
const LIGHT_F = `
uniform sampler2D cells; uniform vec4 fit, words; uniform vec2 beam; uniform float time, night; layout(location = 0) out vec4 face; layout(location = 1) out vec4 seam;
const vec3 LUMA = vec3(.2627, .678, .0593);
${HUE}
vec3 shine(float d) { float k = clamp((d + .165) / .315, .10, 1.); return pow(hue(k), vec3(mix(1.85, 1.30, smoothstep(.25, .75, k)))); }
float power(float d) { float u = d / (d > 0. ? .075 : .17); return exp(-u * u); }
// A cell does not follow the light smoothly. It looks up now and then, each at its own moment, and keeps what it found until the next time
vec3 look(float place, float own, float often, float quick) { float s = (beam.x / .045 + own) * often, n = floor(s); return vec3(place + (own - vec2(n - 1., n) / often) * .045, smoothstep(0., quick, s - n)); }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec4 c = texelFetch(cells, at, 0); uint n = uint(at.y * ${SIDE} + at.x) * 73856093u ^ 19349663u; n = (n ^ n >> 13) * 1540483477u; n ^= n >> 15; vec2 lot = vec2(n & 1023u, n >> 10 & 1023u) / 1023.; float own = lot.x + time * .3;
  vec2 win = c.xy / vec2(2880., 1620.) * fit.xy + fit.zw, soft = vec2(.075, .11), q = smoothstep(words.xy - soft, words.xy + soft * .1, win) * (1. - smoothstep(words.zw - soft * .1, words.zw + soft, win)); float hush = .82 * q.x * q.y;
  vec3 a = look(c.z, own, 1., .4), b = look(c.z, own, 2., .7); vec3 h = mix(shine(a.x), shine(a.y), a.z); float lit = clamp(mix(power(b.x), power(b.y), b.z) * beam.y * .92, 0., 1.) * (1. - .40 * hush);
  float g = mix(mix(.800, .975, smoothstep(.66, .965, c.w)), .957, hush); vec3 tint = h / dot(h, LUMA), pale = vec3(mix(g, 1., .42)), edge = vec3(g * mix(.930, .985, hush));
  pale = mix(pale, mix(vec3(1.), h, .86) * mix(1., .97, 1. - c.w) * (1. - .03 * lot.y * lit), lit); edge = mix(edge, min(edge * tint * .985, 1.), lit);
  // at night the ground is nearly black and the same light glows on it
  float k = mix(mix(.052, .118, smoothstep(.66, .965, c.w)), .062, hush); vec3 dark = vec3(k * .94, k * .97, k * 1.12), glow = pow(h, vec3(2.6)) * mix(.50, .62, c.w); dark = mix(dark, glow, lit * .86);
  face = vec4(mix(pale, dark, night), 1.); seam = vec4(mix(edge, dark * mix(1.55, 1.18, lit) + .012, night), 1.);
}`;
/* 4. Every frame: each pixel takes the colours of its cell. As through a lens, what is near is sharp, and the last ridges and the sky behind them are soft:
   first the far part alone goes into a small picture, then every far pixel takes the mean of a disc in it. Near slopes do not bleed into it */
const SCENE = `uniform sampler2D map, faces, seams; uniform vec4 fit; uniform vec2 view; uniform float night;
vec4 scene(ivec2 p) {
  vec4 m = texelFetch(map, p, 0); float y = (1. - (float(p.y) + .5) / view.y - fit.w) / fit.y, soft = 1.;
  vec3 c = mix(vec3(mix(.956, .986, smoothstep(.02, .34, y))), vec3(.048, .050, .060) * mix(.80, 1., smoothstep(.0, .3, y)), night);
  if (m.a > .5) { int id = int(m.r * 255. + .5) + int(m.g * 255. + .5) * 256; ivec2 at = ivec2(id % ${SIDE}, id / ${SIDE}); c = mix(texelFetch(faces, at, 0).rgb, texelFetch(seams, at, 0).rgb, m.b); soft = 1. - smoothstep(.10, .50, (m.a - .52) / .47); }
  return vec4(c, soft);
}`;
const FAR_F = SCENE + `
out vec4 color; void main() { vec4 s = scene(min(ivec2(gl_FragCoord.xy) * 2, ivec2(view) - 1)); color = vec4(s.rgb * s.a, s.a); }`;
const SHOW_F = SCENE + `
uniform sampler2D far; uniform float wide; out vec4 color;
float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
void main() {
  vec4 s = scene(ivec2(gl_FragCoord.xy)); vec3 c = s.rgb;
  if (s.a > .02) {
    vec4 sum = vec4(0); float size = wide * s.a, level = max(0., log2(size / 7.));
    for (int i = 0; i < 20; i++) { float r = sqrt((float(i) + .5) / 20.), a = float(i) * 2.39996; sum += textureLod(far, (gl_FragCoord.xy + vec2(cos(a), sin(a)) * r * size) / view, level); }
    c = mix(c, sum.rgb / max(sum.a, 1e-3), smoothstep(.02, .30, s.a));
  }
  color = vec4(c + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
}`;
const FULL_V = `void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`;

/* A strip of the terrain (build/terrain.py): differences from cell to cell, column by column, deflated */
async function strip(url) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(url);
  const raw = new Uint8Array(await new Response(answer.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), n = raw[0] | raw[1] << 8, out = new Int32Array(n * 11);
  for (let c = 0; c < 11; c++) { const low = 2 + c * 2 * n, high = low + n; for (let i = 0, v = 0; i < n; i++) { const z = raw[low + i] | raw[high + i] << 8; v += z >> 1 ^ -(z & 1); out[i * 11 + c] = v; } }
  return out;
}

/* canvas: where to draw. words(): the box of the text on the canvas, 0 to 1, where the ground is kept quieter. dark(): night or not */
export async function cover(canvas, { base, words, dark, still }) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl || !window.DecompressionStream) return null;
  const soon = gl.getExtension('KHR_parallel_shader_compile');
  const build = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n' + src); gl.compileShader(s); gl.attachShader(p, s); }
    gl.linkProgram(p); return p;
  };
  const made = [build(CELL_V, CELL_F), build(FULL_V, MEND_F), build(FULL_V, LIGHT_F), build(FULL_V, FAR_F), build(FULL_V, SHOW_F)];
  const ready = async (p) => {          // wait for the compiler without holding the page up
    if (soon) while (!gl.getProgramParameter(p, soon.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 12));
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader');
    const at = {}; return { p, u: (n) => n in at ? at[n] : (at[n] = gl.getUniformLocation(p, n)) };
  };

  let W = 1, H = 1, fit = [1, 1, 0, 0], quality = 1;
  const measure = () => {
    const w = canvas.offsetWidth, h = canvas.offsetHeight, k = Math.min(devicePixelRatio || 1, 2, 2880 / w) * quality;
    W = Math.max(1, Math.round(w * k)); H = Math.max(1, Math.round(h * k));
    const s = Math.max(W / SIZE[0], H / SIZE[1]); fit = [SIZE[0] * s / W, SIZE[1] * s / H, (W - SIZE[0] * s) * .5 / W, (H - SIZE[1] * s) * .6 / H];
  };
  measure();
  const shown = () => { const a = -fit[2] / fit[0], b = (1 - fit[2]) / fit[0]; return Array.from({ length: STRIPS }, (_, i) => i).filter((i) => (i + 1.05) / STRIPS > a && (i - .05) / STRIPS < b); };
  const strips = [], load = (list) => Promise.all(list.map((i) => (strips[i] = strips[i] || strip(`${base}${i}.bin`))));
  let have = shown().join();
  await load(shown());
  const [cell, mend, light, away_, show] = await Promise.all(made.map(ready));

  const picture = (w, h, format, f = gl.NEAREST) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, f); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t; };
  const onto = (...ts) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return f; };
  const faces = picture(SIDE, SIDE, gl.RGBA8), seams = picture(SIDE, SIDE, gl.RGBA8), colours = onto(faces, seams), none = gl.createVertexArray();
  let cells, vao, store, count = 0, map, soft, softly, W0 = 0, H0 = 0;
  const read = (g, name, unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(g.u(name), unit); };

  const fill = async () => {          // the cells of the strips that show, once for the hills and once for their colours
    const parts = (await load(shown())), n = parts.reduce((s, p) => s + p.length / 11, 0), shape = new Float32Array(n * 9), look = new Float32Array(SIDE * SIDE * 4);
    let i = 0;
    for (const p of parts) for (let q = 0; q < p.length; q += 11, i++) { for (let c = 0; c < 8; c++) shape[i * 9 + c] = p[q + c] / 4; shape[i * 9 + 8] = p[q + 10] / 255; look[i * 4] = p[q] / 4; look[i * 4 + 1] = p[q + 1] / 4; look[i * 4 + 2] = p[q + 8] / 255; look[i * 4 + 3] = p[q + 9] / 255; }
    count = n;
    if (!cells) { cells = picture(SIDE, SIDE, gl.RGBA32F); vao = gl.createVertexArray(); store = gl.createBuffer(); }
    gl.bindTexture(gl.TEXTURE_2D, cells); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SIDE, SIDE, gl.RGBA, gl.FLOAT, look);
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, store); gl.bufferData(gl.ARRAY_BUFFER, shape, gl.STATIC_DRAW);
    [[2, 0], [4, 8], [2, 24], [1, 32]].forEach(([size, off], k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, size, gl.FLOAT, false, 36, off); gl.vertexAttribDivisor(k, 1); });
    gl.bindVertexArray(none);
  };
  const lay = () => {          // the hills, once for this size of window
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const pixel = fit[0] * W / SIZE[0], first = picture(W, H, gl.RGBA8), a = onto(first), depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.viewport(0, 0, W, H); gl.useProgram(cell.p); gl.uniform4f(cell.u('fit'), ...fit); gl.uniform1f(cell.u('pixel'), pixel);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 18, count); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(none);
    if (map) gl.deleteTexture(map); map = picture(W, H, gl.RGBA8); const b = onto(map); gl.useProgram(mend.p); read(mend, 'map', 0, first); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.deleteFramebuffer(a); gl.deleteFramebuffer(b); gl.deleteTexture(first); gl.deleteRenderbuffer(depth); W0 = W; H0 = H;
    if (soft) { gl.deleteTexture(soft); gl.deleteFramebuffer(softly); }          // the far part, half as large, with three smaller copies
    soft = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, soft); gl.texStorage2D(gl.TEXTURE_2D, 4, gl.RGBA8, Math.max(8, W >> 1), Math.max(8, H >> 1));
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    softly = onto(soft);
  };
  let box = [2, 2, 3, 3], night = dark() ? 1 : 0;
  const draw = (beam, time) => {
    gl.bindVertexArray(none); gl.bindFramebuffer(gl.FRAMEBUFFER, colours); gl.viewport(0, 0, SIDE, SIDE); gl.useProgram(light.p); read(light, 'cells', 0, cells);
    gl.uniform4f(light.u('fit'), ...fit); gl.uniform4f(light.u('words'), ...box); gl.uniform2f(light.u('beam'), ...beam); gl.uniform1f(light.u('time'), time); gl.uniform1f(light.u('night'), night); gl.drawArrays(gl.TRIANGLES, 0, 3);
    for (const [g, on, w, h] of [[away_, softly, Math.max(8, W >> 1), Math.max(8, H >> 1)], [show, null, W, H]]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, on); gl.viewport(0, 0, w, h); gl.useProgram(g.p); read(g, 'map', 0, map); read(g, 'faces', 1, faces); read(g, 'seams', 2, seams);
      if (!on) { read(g, 'far', 3, soft); gl.uniform1f(g.u('wide'), .0078 * fit[0] * W); }
      gl.uniform4f(g.u('fit'), ...fit); gl.uniform2f(g.u('view'), W, H); gl.uniform1f(g.u('night'), night); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (on) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, soft); gl.generateMipmap(gl.TEXTURE_2D); }
    }
  };

  /* The clock. Where the light is: from -0.17 (before the first cell) to beyond the last; [9, 0] = away */
  const where = (t) => { const s = t / LASTS; return s > 1 ? [9, 0] : [-.17 + 1.561 * s, 1]; };
  let clock = 0, since = -.5, before = 0, asked = 0, near = true, held = false, away = false, slow = 0, seen = 0, timer = 0;
  const paint = () => draw(still ? [.52, 1] : where(since), clock);
  const step = (now) => {
    asked = 0;
    if (!near || held || document.hidden) { before = 0; return; }
    const dt = before ? (now - before) / 1000 : 0; before = now;
    if (dt > 0 && dt < .5 && quality > .5) { seen++; if (dt > .024) slow++; if (seen === 90) { if (slow > 45) { quality *= .75; measure(); lay(); } seen = slow = 0; } }          // a slow machine gets fewer pixels, not fewer frames
    clock += Math.min(.05, dt); since += Math.min(.05, dt);
    if (since > LASTS + .1) { if (!away) { draw([9, 0], clock); away = true; } before = 0; timer = setTimeout(() => { since = 0; away = false; go(); }, (EVERY - LASTS) * 1000); return; }
    away = false; paint(); go();
  };
  const go = () => { if (!asked && !still) asked = requestAnimationFrame(step); };
  const wake = () => { if (still) return paint(); if (away && timer) { paint(); return; } go(); };
  const place = async () => { measure(); const now = shown().join(); if (now !== have) { have = now; await fill(); W0 = 0; } if (W !== W0 || H !== H0) lay(); box = words(); wake(); };

  await fill(); lay(); box = words(); paint();
  let wait = 0; new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(place, 90); }).observe(canvas);
  new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) wake(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); near = false; canvas.classList.remove('on'); });
  if (!still) go();
  return { hold: (on) => { held = on; if (!on) wake(); }, theme: () => { night = dark() ? 1 : 0; paint(); wake(); }, words: () => { box = words(); wake(); }, at: (t, c = clock) => { since = t; clock = c; paint(); } };
}
