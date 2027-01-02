/* A product as a solid thing (page of Frontier): one that can be turned all the way round, or one that only leans after the mouse. build/model/ has the real
   shapes; Cycles has worked out the picture from 24 directions all round, or from 7 beside one another (set.step), with the lamps standing still. Here the shapes are a net of some 40 000 triangles. For every pixel the net says which
   place of the product is seen there, and the two nearest pictures say how that place looks; they are mixed by how near each of them is. What was
   hidden in a picture is not asked of it (that is what the depth maps are for); then four others further off are asked. At rest it is exactly the flat picture.
   Every direction is there twice: small, which is enough while it turns, and sharp, which comes when it slows down. Drawn only while it moves.
   site.js says how far it is turned. */
const SHARP = 5;
const V = `#version 300 es
in vec3 at; out vec3 p; uniform mat4 view; void main() { p = at; gl_Position = view * vec4(at, 1.); }`;
const NAMES = ['A', 'B', 'C', 'D', 'E', 'F'];          // four directions further off are asked about places that are hidden in the two nearest
const F = `#version 300 es
precision highp float; in vec3 p; out vec4 color;
uniform mat4 from[6]; uniform float share[6]; uniform vec2 slack, lens, same, grain; uniform vec3 here, eye[2];
${NAMES.map((k) => `uniform sampler2D skin${k}; uniform highp sampler2D depth${k};`).join(' ')}
struct Seen { vec4 sure, edge; float s, e; };                                   // what is surely seen in a picture, and what lies at the edge of something nearer there
const vec2 near[4] = vec2[4](vec2(1., 0.), vec2(-1., 0.), vec2(0., 1.), vec2(0., -1.));
float far(float d) { return lens.x * lens.y / (lens.y - d * (lens.y - lens.x)); }
vec3 place(mat4 m) { vec4 q = m * vec4(p, 1.); return q.xyz / q.w * .5 + .5; }
vec2 free(vec3 r, highp sampler2D depth, float same) {                           // same: it is looked at from the very direction of the picture, then whatever shows there is right
  float z = far(r.z), c = -1e9; ivec2 m = textureSize(depth, 0) - 1; vec2 g = r.xy * vec2(m + 1) - .5, f = fract(g); ivec2 i = ivec2(floor(g)); vec4 d;
  for (int k = 0; k < 4; k++) { float v = far(texelFetch(depth, clamp(i + ivec2(k & 1, k >> 1), ivec2(0), m), 0).r); d[k] = v; c = max(c, v); }          // the four points round the place, each weighed by how near it is: what hides it ends softly, not in steps
  vec4 w = vec4((1. - f.x) * (1. - f.y), f.x * (1. - f.y), (1. - f.x) * f.y, f.x * f.y), seen = 1. - smoothstep(slack.x, slack.y, z - d); float clear = 0.;
  for (int k = 0; k < 4; k++) { float v = far(textureLod(depth, r.xy + near[k] * grain, 0.).r); c = max(c, v); clear += 1. - smoothstep(slack.y * 3., slack.y * 4.5, z - v); }
  float edge = 1. - smoothstep(slack.x, slack.y, z - c), sure = dot(w, seen) * smoothstep(.45, 1., clear * .25); return vec2(mix(sure, edge, same), edge);
}
void add(inout Seen v, vec4 c, vec2 a) { v.sure += c * a.x; v.s += a.x; v.edge += c * a.y; v.e += a.y; }
vec4 dim = vec4(0.); float t = 0.;
void ask(mat4 m, sampler2D skin, highp sampler2D depth, float w, inout Seen v) { if (w < .001) return; vec3 r = place(m); add(v, textureLod(skin, vec2(r.x, 1. - r.y), 0.), w * free(r, depth, 0.)); }
void main() {
  vec3 ra = place(from[0]), rb = place(from[1]); vec2 pa = vec2(ra.x, 1. - ra.y), pb = vec2(rb.x, 1. - rb.y), a = free(ra, depthA, same.x), b2 = free(rb, depthB, same.y); vec4 ca = texture(skinA, pa, -.5), cb = texture(skinB, pb, -.5);
  vec3 n = normalize(cross(dFdx(p), dFdy(p))); if (dot(n, here - p) < 0.) n = -n;                                             // a picture that looks along the cloth knows little about it: lettering would come twice
  vec2 face = mix(vec2(smoothstep(.06, .42, dot(n, normalize(eye[0] - p))), smoothstep(.06, .42, dot(n, normalize(eye[1] - p)))) * .97 + .03, vec2(1.), same);
  float wa = max(share[0] * face.x, .02 * (1. - b2.x)), wb = max(share[1] * face.y, .02 * (1. - a.x));                                     // what one of the two does not see is taken from the other, even if that one is much further off
  Seen v = Seen((ca * a.x * wa + cb * b2.x * wb), (ca * a.y * wa + cb * b2.y * wb), a.x * wa + b2.x * wb, a.y * wa + b2.y * wb); dim = textureLod(skinA, pa, 5.) * share[0] + textureLod(skinB, pb, 5.) * share[1]; t = share[0] + share[1];
  float clear = smoothstep(.0, .55, max(a.x, b2.x)), rim = smoothstep(.0, .55, max(a.y, b2.y)); vec4 c = v.sure / max(v.s, .0002);
  if (clear < .999) {
    Seen f = Seen(vec4(0.), vec4(0.), 0., 0.); ask(from[2], skinC, depthC, share[2], f); ask(from[3], skinD, depthD, share[3], f);
    if (f.s < .2) { ask(from[4], skinE, depthE, share[4], f); ask(from[5], skinF, depthF, share[5], f); }
    vec4 b = dim / max(t, .001) * .8;                                           // hidden in all of them: only its blurred colour is known
    b = mix(b, f.edge / max(f.e, .001), smoothstep(.0, .10, f.e)); b = mix(b, v.edge / max(v.e, .0002), rim); b = mix(b, f.sure / max(f.s, .001), smoothstep(.0, .12, f.s)); c = mix(b, c, clear);
  }
  color = c; if (color.a < .012) discard;
}`;
/* the smallest file that is sharp enough */
const choose = (files, want) => { const w = Object.keys(files).map(Number).sort((a, b) => a - b); return w.find((v) => v >= want * 0.9) || w[w.length - 1]; };
const picture = (blob) => {
  if (window.createImageBitmap) return createImageBitmap(blob, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }).catch(() => createImageBitmap(blob));
  return new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(blob); i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = no; i.src = u; });
};

export async function solid(canvas, set, width, paint) {
  const crop = set.crop || 1, gl = canvas.getContext('webgl2', { alpha: true, antialias: true, depth: true, powerPreference: 'low-power' });          // crop: the pictures, and this canvas, hold only the middle of the frame, that much of its width
  if (!gl) return null;
  const n = set.views.length, step = set.step || 360 / n, round = n * step;
  const want = Math.min(width * Math.min(2, devicePixelRatio || 1), (navigator.deviceMemory || 8) < 8 ? 1900 : 9999) * crop, small = choose(set.files[0], Math.min(want, 960 * crop)), large = choose(set.files[0], want);
  const bytes = {}, get = (k, w) => (bytes[`${k}-${w}`] = bytes[`${k}-${w}`] || fetch(set.files[k][w]).then((r) => { if (!r.ok) throw r.status; return r.blob(); }).catch((e) => { delete bytes[`${k}-${w}`]; throw e; }));
  const [net, first] = await Promise.all([fetch(set.net).then((r) => { if (!r.ok) throw r.status; return r.arrayBuffer(); }), get(0, large).then(picture)]);

  const build = (v, f) => {
    const program = gl.createProgram();
    for (const [kind, code] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(kind); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(program, s); }
    gl.bindAttribLocation(program, 0, 'at'); gl.linkProgram(program); return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
  };
  const show = build(V, F), measure = build(V, '#version 300 es\nprecision mediump float; void main() {}');
  if (!show || !measure) return null;
  const u = Object.fromEntries(['view', 'from', 'share', 'slack', 'lens', 'same', 'grain', 'here', 'eye', ...NAMES.flatMap((k) => [`skin${k}`, `depth${k}`])].map((k) => [k, gl.getUniformLocation(show, k)])), seen = gl.getUniformLocation(measure, 'view');

  // the net: the places, then three numbers for every triangle
  const places = set.verts * 6 + (set.verts % 2) * 2, wide = set.verts > 65535, kind = wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, count = set.tris * 3, mesh = gl.createVertexArray();
  gl.bindVertexArray(mesh);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(net, 0, set.verts * 6), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, true, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(net, places, count * (wide ? 4 : 2)), gl.STATIC_DRAW);

  // the camera of the renders, and a turn: first about the upright axis, then about the level one
  const sx = 2 / set.wide, sy = sx / set.tall, A = (set.far + set.near) / (set.far - set.near), B = -2 * set.far * set.near / (set.far - set.near);
  const view = (ax, ay, part = 1) => {
    const a = ax * Math.PI / 180, b = ay * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), m = [];
    for (const [x, y, z] of [[cb, sa * sb, -ca * sb], [0, ca, sa], [sb, -sa * cb, ca * cb]]) m.push(sx / part * x * set.unit, sy * y * set.unit, -A * z * set.unit, -z * set.unit);
    return [...m, 0, 0, A * set.eye + B, set.eye];
  };
  const views = set.views.map((v) => view(...v, crop)), [tilt, start] = set.views[0];
  const eye = (ax, ay) => { const a = ax * Math.PI / 180, b = ay * Math.PI / 180, r = set.eye / set.unit; return [-Math.cos(a) * Math.sin(b) * r, Math.sin(a) * r, Math.cos(a) * Math.cos(b) * r]; }, eyes = set.views.map((v) => eye(...v));          // where the camera stands, as the product sees it
  const plain = (unit, t, soft) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, soft ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, soft ? gl.LINEAR : gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  const fine = gl.getExtension('EXT_texture_filter_anisotropic'), frame = gl.createFramebuffer(), MAP = crop < 1 ? 720 : 1152, high = Math.round(MAP * set.tall / crop);

  /* what is there of every direction: how far away things are (depth), the small picture, the sharp one */
  const depth = [], soft = [], sharp = []; let order = [], lost = false, queue = Promise.resolve(), awake = true;
  const deepOf = (k) => {
    if (depth[k]) return depth[k];
    const t = gl.createTexture(); plain(13, t, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, MAP, high, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.viewport(0, 0, MAP, high); gl.useProgram(measure); gl.uniformMatrix4fv(seen, false, views[k]); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(mesh); gl.drawElements(gl.TRIANGLES, count, kind, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return (depth[k] = t);
  };
  const lay = (store, k, img) => {
    if (lost || store[k]) return;
    const t = gl.createTexture(); plain(13, t, true); if (fine) gl.texParameterf(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !(window.ImageBitmap && img instanceof ImageBitmap)); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); if (img.close) img.close();
    store[k] = t;
    if (store === sharp) { order = [...order.filter((v) => v !== k), k]; while (order.length > SHARP) { const old = order.find((v) => v !== k && !pair.includes(v)); if (old === undefined) break; gl.deleteTexture(sharp[old]); sharp[old] = null; order = order.filter((v) => v !== old); } }
  };
  /* one picture after the other, so that nothing stops for them */
  const asked = new Set();
  const bring = (store, k, w) => {
    const id = `${k}-${w}`; if (store[k] || asked.has(id)) return; asked.add(id);
    get(k, w).then((b) => { queue = queue.then(() => (awake && !lost ? picture(b).then((img) => { lay(store, k, img); paint(); }) : 0)).catch(() => {}).then(() => { asked.delete(id); }); }).catch(() => { asked.delete(id); });
  };
  let pair = [0, 0], ease = 1, still = true, box = width;
  gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0); deepOf(0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame); const whole = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (!whole) return null;
  lay(sharp, 0, first); if (crop < 1) { canvas.style.left = `${(1 - crop) * 50}%`; canvas.style.width = `${crop * 100}%`; }
  canvas.addEventListener('webglcontextlost', () => { lost = true; canvas.dispatchEvent(new Event('gone')); });
  const mod = (v, m) => ((v % m) + m) % m, has = (k) => sharp[k] || soft[k];
  return {
    fit(px) { box = px || box; const r = Math.min(2, devicePixelRatio || 1) * (still ? 1 : ease), x = Math.round(box * crop * r), y = Math.round(box * r * set.tall); if (canvas.width !== x || canvas.height !== y) { canvas.width = x; canvas.height = y; } },
    /* this machine cannot keep up: fewer points while it moves. At rest it is as sharp as ever */
    lighter() { if (ease > 0.45) ease *= 0.78; },
    /* degrees from the place of rest: ax about the level axis (more than 0: it looks down), ay about the upright one (more than 0: it looks to the right); fast: it is turning quickly */
    draw(ax, ay, fast, rests = true) {
      if (lost) return;
      if (still !== rests && ease < 1) { still = rests; this.fit(); } still = rests;
      const a = mod(ay, round) / step, i = Math.floor(a) % n, j = (i + 1) % n, f = a - Math.floor(a), g = Math.max(0, Math.min(1, (f - 0.5) * 1.5 + 0.5)), e = g * g * (3 - 2 * g); let p = i, q = j, s = 1 - e;
      pair = [i, j];
      if (!fast) { if (f < 0.985) bring(sharp, i, large); if (f > 0.015) bring(sharp, j, large); }
      if (!has(p) && !has(q)) { let best = 999; for (let k = 0; k < n; k++) if (has(k)) { const d = Math.abs(mod(k - a + n / 2, n) - n / 2); if (d < best) { best = d; p = q = k; } } s = 1; } else if (!has(p)) { p = q; s = 1; } else if (!has(q)) { q = p; s = 1; }
      const six = [p, q, mod(i - 1, n), mod(j + 1, n), mod(i - 2, n), mod(j + 2, n)], weight = [s, 1 - s, 1, 1, 1, 1].map((w, k) => (has(six[k]) ? w : 0)), safe = six.map((k) => (has(k) ? k : p)), far = safe.map(deepOf);
      gl.useProgram(show); gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(mesh);
      safe.forEach((k, m) => { gl.activeTexture(gl.TEXTURE0 + 2 * m); gl.bindTexture(gl.TEXTURE_2D, m < 2 ? has(k) : soft[k] || sharp[k]); gl.uniform1i(u[`skin${NAMES[m]}`], 2 * m); gl.activeTexture(gl.TEXTURE0 + 2 * m + 1); gl.bindTexture(gl.TEXTURE_2D, far[m]); gl.uniform1i(u[`depth${NAMES[m]}`], 2 * m + 1); });
      gl.uniform1fv(u.share, weight); gl.uniform2f(u.slack, ...set.slack); gl.uniform2f(u.grain, 1.6 / MAP, 1.6 / high); gl.uniform2f(u.lens, set.near, set.far); const by = (k) => { const d = Math.abs(mod(k - a + n / 2, n) - n / 2) * step + Math.abs(ax); return Math.max(0, 1 - d / 1.6); }; gl.uniform2f(u.same, by(p), by(q));
      gl.uniform3fv(u.eye, [...eyes[safe[0]], ...eyes[safe[1]]]); gl.uniform3fv(u.here, eye(tilt + ax, start + ay)); gl.uniformMatrix4fv(u.from, false, safe.flatMap((k) => views[k])); gl.uniformMatrix4fv(u.view, false, view(tilt + ax, start + ay, crop)); gl.drawElements(gl.TRIANGLES, count, kind, 0);
    },
    /* those beside the picture at rest: enough for a look to the left and right, `lean` degrees far */
    beside(lean) { const m = Math.ceil(lean / step); for (let k = 1; k <= m + 1; k++) for (const v of [k, n - k]) { if (k <= m) bring(sharp, v, large); else bring(soft, v, small); } },
    /* all directions, the nearest first: somebody wants to turn it */
    around() { awake = true; for (let k = 0; k <= n / 2; k++) { bring(soft, k, small); if (k) bring(soft, (n - k) % n, small); } },
    /* far off the screen: what can be fetched again is given back */
    rest() { awake = false; for (let k = 1; k < n; k++) for (const store of [sharp, soft, depth]) if (store[k]) { gl.deleteTexture(store[k]); store[k] = null; } order = order.filter((k) => !k); },
    wake() { awake = true; },
  };
}
