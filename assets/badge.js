/* The clear plastic of the badge on the cover. The photo and the words are ordinary page elements; this draws only what lies on
   top of them: what the plastic reflects. For every point it works out where a ray from your eye goes after it has bounced off the
   sheet, and what stands there: a large window, a lamp, a pale room. The sheet is not quite flat, so the edges of the window
   run wavy across it, and they break up into colours a little, as in real acrylic. It is drawn only while the badge moves. */
const V = `#version 300 es
out vec2 uv; void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; uv = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const F = `#version 300 es
precision highp float; in vec2 uv; out vec4 color;
uniform vec2 size, hole; uniform float corner, side, night, px; uniform mat3 turn; uniform vec3 eye; uniform sampler2D skin;
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return min(max(q.x, q.y), 0.) + length(max(q, 0.)) - r; }
vec2 slope(vec2 p, vec2 b, float r) { vec2 e = vec2(.6, 0.); return vec2(box(p + e.xy, b, r) - box(p - e.xy, b, r), box(p + e.yx, b, r) - box(p - e.yx, b, r)) / 1.2; }
float pane(float a, float lo, float hi, float soft) { return smoothstep(lo - soft, lo + soft, a) * (1. - smoothstep(hi - soft, hi + soft, a)); }
// The room, seen in the direction a (degrees to the right, degrees up). r: how far the three colours are apart.
// Straight ahead it is plain, so that nothing lies over the face; the window and the lamp come in as the badge turns
vec3 room(vec2 a, float r) {
  vec3 x = a.x + vec3(-r, 0., r);
  vec3 one = vec3(pane(x.r, -66., -23., .6), pane(x.g, -66., -23., .6), pane(x.b, -66., -23., .6)) * pane(a.y, -9., 44., 1.);                 // the window, upper left
  vec3 two = vec3(pane(x.r, 27., 41., .6), pane(x.g, 27., 41., .6), pane(x.b, 27., 41., .6)) * pane(a.y, -34., 36., 1.);                      // a long lamp, right
  vec3 far = vec3(pane(x.r, 66., 112., 5.), pane(x.g, 66., 112., 5.), pane(x.b, 66., 112., 5.));                                              // the bright wall beside it
  float bars = 1. - .42 * pane(abs(a.x + 44.), -1., .7, .35) - .30 * pane(abs(a.y - 19.), -1., .6, .35);                                       // the window's bars
  float wall = mix(mix(.68, .10, night), .80, smoothstep(40., 110., abs(a.x))) + .16 * smoothstep(-16., 34., a.y) - .16 * smoothstep(-2., -30., a.y) * (1. - night);
  return wall + one * bars * (2.9 + .02 * a.y) + two * 2.5 + far * .9;
}
void main() {
  vec2 p = (uv - .5) * size, half_ = size * .5, at = p - vec2(0., hole.y); vec2 slot = vec2(hole.x, hole.x * .2375);
  float edge = box(p, half_, corner), cut = box(at, slot, slot.y); if (edge > .7 || cut < -.7) { color = vec4(0.); return; }
  float shown = clamp(.5 - edge / px, 0., 1.) * clamp(.5 + cut / px, 0., 1.);
  // the sheet: slow waves, a slight bow, rounded off at the rim and round the hole
  vec2 w = (texture(skin, uv * vec2(.9, 1.15)).rg - .5) * .215 + (texture(skin, uv.yx * vec2(2.3, 1.7) + .37).rg - .5) * .060, n = w;
  n += vec2(uv.x - .5, uv.y - .5) * vec2(.050, .036);
  float rim = size.x * .021, k = clamp(1. + edge / rim, 0., 1.), m = clamp(1. - cut / (rim * .8), 0., 1.);
  n += slope(p, half_, corner) * k * k * 1.15 - slope(at, slot, slot.y) * m * m * .95;
  vec3 N = turn * normalize(vec3(n.x * side, n.y, side)), P = turn * vec3(p.x * side, p.y, 6. * side), I = normalize(P - eye), R = reflect(I, N);
  float face = clamp(-dot(I, N), 0., 1.), f = .072 + .928 * pow(1. - face, 4.2);
  vec2 a = vec2(atan(R.x, R.z), asin(clamp(-R.y, -1., 1.))) * 57.29578;
  vec3 seen = room(a, .32 + .8 * (1. - face));
  // the far side of the sheet reflects too, a little lower and fainter: that is what makes it look thick
  vec3 N2 = turn * normalize(vec3((n.x * .55 - w.x * .6) * side, n.y * .55 + .012, side)), R2 = reflect(I, N2); vec2 b = vec2(atan(R2.x, R2.z), asin(clamp(-R2.y, -1., 1.))) * 57.29578;
  seen += room(b, .9) * .26 * (1. - f);
  // a very thin film on it: its colours come and go with the angle
  float thick = dot(w, vec2(21., 15.)) + (1. - face) * 3.4 + uv.y * .7 + uv.x * .3; vec3 film = .5 + .5 * cos(6.28318 * (thick + vec3(0., .24, .52)));
  float where_ = smoothstep(.012, .10, 1. - face) * (1. - smoothstep(.30, .62, 1. - face)); seen = mix(seen, seen * (.55 + .95 * film) + film * .34, where_ * .26);
  vec3 light = seen * f; float veil = f;
  // the rim is where you look through the edge of the sheet: a fine grey line, then a bright one
  float line = smoothstep(-px * 1.9, -px * .4, edge) + smoothstep(px * 1.9, px * .4, cut); vec3 rimmed = mix(vec3(.52, .52, .55), vec3(.86), night);
  light = mix(light, rimmed, clamp(line, 0., 1.) * mix(.52, .42, night)); veil = mix(veil, 1., clamp(line, 0., 1.) * mix(.52, .42, night));
  float inner = smoothstep(-px * 5., -px * 3., edge) * (1. - smoothstep(-px * 2.6, -px * 1.4, edge)); light += inner * mix(.40, .16, night);
  color = vec4(min(light, 1.) * shown, min(veil, 1.) * shown);
}`;

/* the waves of the sheet: slopes in x and y, from a few layers of smooth noise */
function waves(W, H) {
  let s = 9; const rnd = () => ((s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  const h = new Float32Array(W * H);
  for (const [nx, ny, amp] of [[3, 4, 1], [6, 7, .42], [11, 9, .20]]) {
    const g = Float32Array.from({ length: nx * ny }, rnd), at = (x, y) => g[(y % ny) * nx + x % nx], e = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / W * nx, v = y / H * ny, i = Math.floor(u), j = Math.floor(v), a = e(u - i), b = e(v - j);
      h[y * W + x] += amp * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
    }
  }
  const out = new Uint8Array(W * H * 4), q = (v) => Math.max(0, Math.min(255, Math.round(128 + v * 620)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, c = (a, b) => h[((b + H) % H) * W + (a + W) % W]; out[o] = q(c(x + 1, y) - c(x - 1, y)); out[o + 1] = q(c(x, y + 1) - c(x, y - 1)); out[o + 3] = 255; }
  return out;
}

/* canvas: lies on the side of the badge that is up. size(): its width and height in px. Returns draw(degrees round x, round y, side) */
export function plastic(canvas, { size, dark }) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const p = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, F]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'plastic');
  gl.useProgram(p); gl.bindVertexArray(gl.createVertexArray());
  const u = Object.fromEntries(['size', 'hole', 'corner', 'side', 'night', 'px', 'turn', 'eye', 'skin'].map((n) => [n, gl.getUniformLocation(p, n)]));
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 160, 200, 0, gl.RGBA, gl.UNSIGNED_BYTE, waves(160, 200));
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.uniform1i(u.skin, 0); gl.disable(gl.BLEND);
  let W = 0, H = 0, lost = false, last = [0, 0, 0];
  const fit = () => {
    const [w, h] = size(), k = Math.min(devicePixelRatio || 1, 2) * 0.86;
    if (w === W && h === H) return; W = w; H = h;
    canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.size, w, h); gl.uniform2f(u.hole, w * 0.08, w * 0.061 - h * 0.5); gl.uniform1f(u.corner, w * 0.074); gl.uniform1f(u.px, 1 / k);
  };
  const draw = (x, y, side) => {
    last = [x, y, side]; if (lost || !W) return;
    const a = x * Math.PI / 180, b = y * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    gl.uniformMatrix3fv(u.turn, false, [cb, sa * sb, -ca * sb, 0, ca, sa, sb, -sa * cb, ca * cb]);          // rotateX(x) rotateY(y), as in the style of the card
    gl.uniform3f(u.eye, 0, -H * 0.12, 1500); gl.uniform1f(u.side, side ? -1 : 1); gl.uniform1f(u.night, dark() ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  canvas.addEventListener('webglcontextlost', () => { lost = true; canvas.style.visibility = 'hidden'; });
  fit();
  return { draw, fit: () => { fit(); draw(...last); } };
}

/* The strap, its metal end and the hook that goes through the badge: small solid bodies, followed ray by ray, so that they have
   real roundness, reflect the same room, shade one another and throw a shadow on the plastic. The part of the hook that is behind
   the badge is seen through it. Measured in px for a badge of 412 px, y down, z toward you, 0 = middle of the badge's upper edge. */
const G = `#version 300 es
precision highp float; in vec2 uv; out vec4 color;
uniform vec4 area; uniform vec3 at, slot; uniform mat3 card, link; uniform float len, top, soft, night; uniform sampler2D logo;
float brick(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
float tube(vec3 p, float h, float r, float e) { vec2 q = vec2(length(p.xz) - r, abs(p.y) - h) + e; return min(max(q.x, q.y), 0.) + length(max(q, 0.)) - e; }
float hook(vec3 p, out float nut) {          // an oval link of round wire with a screwed sleeve on one side
  vec3 q = (p - at) * link; vec2 c = vec2(q.x, q.y - clamp(q.y, -len, len)); float wire = length(vec2(length(c) - 11.4, q.z)) - 2.95;
  nut = tube(q - vec3(11.4, -1.5, 0.), 7.4, 4.35, .9); return min(wire, nut);
}
vec2 near(vec3 p) {          // distance and what it is: 1 link, 2 sleeve, 3 swivel, 4 clamp, 5 strap
  float n, h = hook(p, n); vec2 d = vec2(h, n < h + .001 ? 2. : 1.);
  vec3 e = p - vec3(0., -41.2, 0.); float eye = length(vec2(length(e.zy) - 5.3, e.x)) - 2.25;
  float stem = min(min(eye, tube(p - vec3(0., -51.2, 0.), 4., 3.3, .8)), min(length((p - vec3(0., -50.2, 0.)) * vec3(1., 1.35, 1.)) / 1.2 - 4.7, tube(p - vec3(0., -56.4, 0.), 2.2, 7.6, 1.1)));
  if (stem < d.x) d = vec2(stem, 3.);
  vec3 c = p - vec3(0., -67., 0.); float clamp_ = brick(c, vec3(25.5, 9., 5.2 - .0022 * c.x * c.x), 2.7); c.x = abs(c.x) - 16.5; clamp_ = min(clamp_, length(c - vec3(0., 0., 3.4)) - 3.1);
  if (clamp_ < d.x) d = vec2(clamp_, 4.);
  float strap = brick(p - vec3(0., (top - 70.) * .5, 0.), vec3(16., (-70. - top) * .5, 1.7), 1.2); if (strap < d.x) d = vec2(strap, 5.);
  return d;
}
vec3 normal(vec3 p) { vec2 e = vec2(.09, -.09); return normalize(e.xyy * near(p + e.xyy).x + e.yyx * near(p + e.yyx).x + e.yxy * near(p + e.yxy).x + e.xxx * near(p + e.xxx).x); }
float band(float a, float lo, float hi, float s) { return smoothstep(lo - s, lo + s, a) * (1. - smoothstep(hi - s, hi + s, a)); }
vec3 studio(vec3 d, float s) {          // what the metal sees: a pale ceiling, a dark horizon, the white page below, two lamps
  float up = -d.y, a = atan(d.x, d.z); float v = mix(.13, .80, smoothstep(-.10 - s, .72 + s, up)) + .46 * smoothstep(-.20, -.95, up);
  v += 1.05 * band(a, -1.75, -.62, .05 + s) * band(up, -.12, .80, .05 + s) + .85 * band(a, .78, 1.22, .04 + s) * band(up, -.62, .92, .05 + s) + .30 * band(a, -.22, .10, .08 + s) * band(up, .10, .60, .06 + s) + 2.6 * s * band(a, -1.05, .95, .5) * band(up, -.70, .75, .4);          // the last one only lights what is brushed
  v *= mix(1., .62, night); return v * mix(vec3(.965, .985, 1.03), vec3(1.03, 1., .955), smoothstep(-1.2, 1.2, a));
}
float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
void main() {
  vec2 xy = area.xy + uv * area.zw; vec3 p = vec3(xy, 24.); float t = 0., best = 1e3; vec3 q = p; vec2 d = vec2(1e3, 0.);
  for (int i = 0; i < 44; i++) { d = near(p); if (d.x < best) { best = d.x; q = p; } if (d.x < .015 || p.z < -24.) break; p.z -= max(d.x, .05); }
  float cover = 1. - smoothstep(0., soft, best); vec4 c = vec4(0.);
  // where this ray meets the badge
  vec3 face = card * vec3(0., 0., 1.); float z = slot.z - (face.x * (xy.x - slot.x) + face.y * (xy.y - slot.y)) / (abs(face.z) < .05 ? .05 : face.z); vec3 on = (vec3(xy, z) - slot) * card;
  vec2 b = abs(on.xy) - vec2(25.3, 0.); float hole = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - 7.8, inside = smoothstep(0., .8, on.y + 25.1) * smoothstep(-.4, .5, hole) * step(.12, abs(face.z));
  if (cover > 0.) {
    vec2 m = near(q); vec3 n = normal(q), local = (n) * link, r; float shade = 0.;
    for (int i = 1; i < 5; i++) { float h = float(i) * 1.1; shade += (h - near(q + n * h).x) / float(i * i); } shade = clamp(1. - .30 * shade, .25, 1.);
    vec3 k;
    if (m.y > 4.5) {          // the strap: woven, matt, a little light along the threads
      vec2 w = q.xy * vec2(1.05, .62); float row = floor(w.y), th = fract(w.x * .5 + row * .5), f = fract(w.y); vec3 g = normalize(n + vec3((th - .5) * 1.1, (f - .5) * .9, 0.));
      float l = .055 + .16 * pow(max(dot(g, normalize(vec3(-.45, -.62, .65))), 0.), 1.5) + .10 * pow(1. - abs(n.z), 2.); l *= .80 + .40 * hash(floor(vec2(w.x + row, row) * .5)); l *= .55 + .45 * smoothstep(1., 7., -70. - q.y - 4.); l += .10 * step(abs(abs(q.x) - 12.6), .55) * step(.35, fract(q.y * .23));
      k = vec3(l) * vec3(1., .99, 1.02); vec2 s = (q.xy - vec2(0., -88.)) / vec2(22., 9.03) + .5; if (s.x > 0. && s.x < 1. && s.y > 0. && s.y < 1. && q.z > 0.) k = mix(k, vec3(.90) * (.86 + .14 * f), textureLod(logo, s, log2(48. * soft) - .3).a * .94);
    } else {          // steel. The sleeve is knurled, the clamp brushed
      if (m.y == 2.) { vec3 o = (q - at) * link; float a = atan(o.x - 11.4, o.z) * 11.; n = normalize(n + link * vec3(sin(a) * .30, 0., cos(a) * .10) * band(o.y, -7.6, 4.6, .3)); }
      if (m.y == 4.) n = normalize(n + vec3(0., (hash(vec2(floor(q.y * 5.), 3.)) - .5) * .07, 0.));
      r = reflect(vec3(0., 0., -1.), n); float f = pow(1. - max(n.z, 0.), 5.); k = studio(r, m.y == 4. ? .12 : m.y == 2. ? .10 : .02) * mix(vec3(.80, .81, .83), vec3(1.), f); k *= mix(shade, 1., .25) * mix(.72, 1., shade); k += .9 * pow(max(dot(r, normalize(vec3(-.42, -.66, .62))), 0.), 70.);
      if (m.y == 4.) k *= .90 + .10 * smoothstep(.4, .9, abs(abs(q.y + 67.) - 6.1));
      float back = smoothstep(.2, 1.2, (z - q.z) * (1.)) * inside; k = mix(k, mix(vec3(.93), vec3(.10), night) + k * .16, back * .62);
    }
    c = vec4(min(k, 1.), 1.) * cover;
  }
  if (cover < 1. && inside > 0. && z > -20.) {          // its shadow on the badge
    vec3 o = vec3(xy, z) + face * sign(face.z) * .6, l = normalize(vec3(-.34, -.62, .74)); float s = 1., u = .8, n; for (int i = 0; i < 14; i++) { float h = hook(o + l * u, n); s = min(s, 3.4 * h / u); u += clamp(h, .5, 3.); if (s < .01 || u > 30.) break; }
    c += vec4(0., 0., 0., (1. - clamp(s, 0., 1.)) * mix(.15, .38, night) * inside) * (1. - c.a);
  }
  color = c;
}`;

/* canvas: lies over the strap and the upper edge of the badge. unit(): a hundredth of the badge's width. Returns draw(...) */
export function clasp(canvas, { unit, bar, dark, logo }) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const p = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, G]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'clasp');
  gl.useProgram(p); gl.bindVertexArray(gl.createVertexArray());
  const u = Object.fromEntries(['area', 'at', 'slot', 'card', 'link', 'len', 'top', 'soft', 'night', 'logo'].map((n) => [n, gl.getUniformLocation(p, n)]));
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, logo); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(u.logo, 0);
  const turn = (x, y, z) => {          // rotateZ(z) rotateX(x) rotateY(y), column by column
    const r = Math.PI / 180, [a, b, c] = [x * r, y * r, z * r], ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c), m = [cb, sa * sb, -ca * sb, 0, ca, sa, sb, -sa * cb, ca * cb];
    return [0, 3, 6].flatMap((i) => [cc * m[i] - sc * m[i + 1], sc * m[i] + cc * m[i + 1], m[i + 2]]);
  };
  let W = 0, H = 0, s = 1, lost = false, last = null;
  const fit = () => {
    const w = canvas.offsetWidth, h = canvas.offsetHeight, k = Math.min(3, Math.max(2, (devicePixelRatio || 1) * 1.5));
    s = unit() / 4.12; W = w; H = h; canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform1f(u.soft, 1.1 / (k * s));
  };
  /* x, y: how the badge is turned; lag: how it hangs behind its strap; fall: px it still has to come down; edge: where its upper edge is on the canvas */
  const draw = (x, y, lag, fall, edge, height) => {
    last = [x, y, lag, fall, edge, height]; if (lost || !W) return;
    const px = (v) => v / s, a = lag * Math.PI / 180, pivot = -33, half = height / s / 2, ax = x * Math.PI / 180;
    // the slot of the badge, after it has been tilted and seen from 1500 px away
    const far = 25.1 - half, ty = far * Math.cos(ax), tz = far * Math.sin(ax), eye = 1500 / s, big = eye / (eye - tz), dy = (ty + half - 25.1) + (ty) * (big - 1) * 0.6;
    const spot = (v) => [-(v - pivot) * Math.sin(a), pivot + (v - pivot) * Math.cos(a)], low = 21.3 + dy, high = -37.4, len = (low - high) / 2 - 11.4, mid = spot((low + high) / 2), hole = spot(25.1 + dy);
    gl.uniform4f(u.area, -W / s / 2, px(-edge), px(W), px(H)); gl.uniform3f(u.at, mid[0], mid[1], 0); gl.uniform3f(u.slot, hole[0], hole[1], 0); gl.uniform1f(u.len, len);
    gl.uniformMatrix3fv(u.card, false, turn(x, y, lag)); gl.uniformMatrix3fv(u.link, false, turn(x * 0.4, y + 34, lag));
    gl.uniform1f(u.top, Math.min(px(bar() - edge - fall) - 1, -77)); gl.uniform1f(u.night, dark() ? 1 : 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  canvas.addEventListener('webglcontextlost', () => { lost = true; canvas.style.visibility = 'hidden'; });
  fit();
  return { draw, fit: () => { fit(); if (last) draw(...last); } };
}
