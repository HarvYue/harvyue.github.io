/* The product picture of PulseWeave as a solid thing (page of Frontier). build/model/ has the brace, the module, the frame and the pads as real
   shapes; Cycles has worked out the picture from seven directions, with the lamps standing still. Here the shapes are a net of some 17 000 places.
   For every pixel the net says which place of the product is seen there, and the pictures say how that place looks from the nearest directions;
   they are mixed by how near each of them is. What was hidden in a picture is not asked of it (that is what the depth maps are for).
   Seen straight on it is exactly the flat picture. Drawn only while it moves. site.js says how far it is turned. */
const NEAR = 40, FAR = 112, UNIT = 32, MAP = 1152;
const V = `#version 300 es
in vec3 at; out vec3 p; uniform mat4 view; void main() { p = at; gl_Position = view * vec4(at, 1.); }`;
const F = (n) => `#version 300 es
precision highp float; precision highp sampler2DArray; in vec3 p; out vec4 color;
uniform mat4 from[${n}]; uniform float share[${n}]; uniform sampler2DArray skin, depth;
float far(float d) { return ${(NEAR * FAR).toFixed(1)} / (${FAR.toFixed(1)} - d * ${(FAR - NEAR).toFixed(1)}); }
void main() {
  vec4 c = vec4(0.), dim = vec4(0.); float s = 0., t = 0.;
  for (int k = 0; k < ${n}; k++) if (share[k] > .001) {
    vec4 q = from[k] * vec4(p, 1.); vec3 r = q.xyz / q.w * .5 + .5;
    float a = share[k] * (1. - smoothstep(.24, .70, far(r.z) - far(texture(depth, vec3(r.xy, float(k))).r))); vec3 at = vec3(r.x, 1. - r.y, float(k));
    c += texture(skin, at, -.5) * a; s += a; dim += textureLod(skin, at, 5.) * share[k]; t += share[k];
  }
  float blind = 1. - smoothstep(.0, .12, s);                                    // hidden in all of them: only its blurred colour is known
  color = mix(c / max(s, .001), dim / t * .8, blind); if (color.a < .012) discard;
}`;
const picture = (src) => new Promise((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => i.decode().then(() => ok(i), () => ok(i)); i.onerror = no; i.src = src; });
/* the smallest file that is sharp enough */
const choose = (files, want) => { const w = Object.keys(files).map(Number).sort((a, b) => a - b); return files[w.find((v) => v >= want * 0.9) || w[w.length - 1]]; };
const rest = () => new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 300 }) : setTimeout(ok, 30)));

export async function solid(canvas, set, width) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, depth: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const want = Math.min(width * Math.min(2, devicePixelRatio || 1), (navigator.deviceMemory || 8) < 8 ? 1900 : 9999), n = set.views.length;
  const [net, first] = await Promise.all([fetch(set.net).then((r) => { if (!r.ok) throw r.status; return r.arrayBuffer(); }), picture(choose(set.files[0], want))]);

  const build = (v, f) => {
    const program = gl.createProgram();
    for (const [kind, code] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(kind); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(program, s); }
    gl.bindAttribLocation(program, 0, 'at'); gl.linkProgram(program); return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
  };
  const show = build(V, F(n)), measure = build(V, '#version 300 es\nprecision mediump float; void main() {}');
  if (!show || !measure) return null;
  const u = Object.fromEntries(['view', 'from', 'share', 'skin', 'depth'].map((k) => [k, gl.getUniformLocation(show, k)])), seen = gl.getUniformLocation(measure, 'view');

  // the net: every part is a sheet of rows and columns, some of them closed to a ring
  const count = set.parts.reduce((s, [a, b, c]) => s + (a - 1) * (c ? b : b - 1) * 6, 0), ix = new Uint16Array(count);
  let o = 0, base = 0;
  for (const [a, b, c] of set.parts) { for (let i = 0; i < a - 1; i++) for (let j = 0; j < (c ? b : b - 1); j++) { const p = base + i * b + j, q = base + i * b + ((j + 1) % b); ix.set([p, p + b, q, q, p + b, q + b], o); o += 6; } base += a * b; }
  gl.bindVertexArray(gl.createVertexArray());
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, net, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, true, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);

  // the camera of the renders, and a turn: first about the upright axis, then about the level one
  const sx = 2 / set.wide, sy = sx / set.tall, A = (FAR + NEAR) / (FAR - NEAR), B = -2 * FAR * NEAR / (FAR - NEAR);
  const view = (ax, ay) => {
    const a = ax * Math.PI / 180, b = ay * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), m = [];
    for (const [x, y, z] of [[cb, sa * sb, -ca * sb], [0, ca, sa], [sb, -sa * cb, ca * cb]]) m.push(sx * x * UNIT, sy * y * UNIT, -A * z * UNIT, -z * UNIT);
    return [...m, 0, 0, A * set.eye + B, set.eye];
  };
  const views = set.views.map((v) => view(...v));
  const sheet = (unit, format, w, h, levels) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, format, w, h, n); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const w = first.naturalWidth, h = first.naturalHeight, maps = sheet(1, gl.DEPTH_COMPONENT24, MAP, Math.round(MAP * set.tall), 1);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0); gl.useProgram(measure); gl.viewport(0, 0, MAP, Math.round(MAP * set.tall));
  const frame = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  views.forEach((m, k) => { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, maps, 0, k); gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniformMatrix4fv(seen, false, m); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0); });
  const whole = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(frame);
  if (!whole) return null;

  sheet(0, gl.RGBA8, w, h, 7);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const fine = gl.getExtension('EXT_texture_filter_anisotropic'); if (fine) gl.texParameterf(gl.TEXTURE_2D_ARRAY, fine.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const here = views.map(() => 0), lay = (k, img) => { gl.activeTexture(gl.TEXTURE0); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, img); here[k] = 1; };
  lay(0, first); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.useProgram(show); gl.uniform1i(u.skin, 0); gl.uniform1i(u.depth, 1); gl.uniformMatrix4fv(u.from, false, views.flat());

  // how much each picture counts: between the two nearest to the left and right, and towards the one from above or below
  const level = set.views.map(([a, b], k) => [a, b, k]).filter(([a]) => !a).sort((p, q) => p[1] - q[1]), tip = set.views.map(([a, b], k) => [a, b, k]).filter(([a]) => a);
  const shares = (ax, ay) => {
    const s = new Float32Array(n), y = Math.max(level[0][1], Math.min(level[level.length - 1][1], ay)); let i = 0; while (i < level.length - 2 && y > level[i + 1][1]) i++;
    const f = (y - level[i][1]) / (level[i + 1][1] - level[i][1]), e = f * f * (3 - 2 * f); s[level[i][2]] = 1 - e; s[level[i + 1][2]] = e;
    const t = tip.find(([a]) => a * ax > 0); if (t) { const g = Math.min(1, ax / t[0]) * Math.max(0, 1 - Math.abs(ay) / 13); for (let k = 0; k < n; k++) s[k] *= 1 - g; s[t[2]] = g; }
    let sum = 0; for (let k = 0; k < n; k++) { s[k] *= here[k]; sum += s[k]; } if (sum < .02) s[0] = 1; else if (sum < .999) for (let k = 0; k < n; k++) s[k] /= sum;
    return s;
  };
  let lost = false;
  canvas.addEventListener('webglcontextlost', () => { lost = true; canvas.dispatchEvent(new Event('gone')); });
  const thing = {
    fit(px) { const r = Math.min(2, devicePixelRatio || 1), x = Math.round(px * r), y = Math.round(px * r * set.tall); if (canvas.width !== x || canvas.height !== y) { canvas.width = x; canvas.height = y; } },
    /* degrees: ax about the level axis (more than 0: it looks down), ay about the upright one (more than 0: it looks to the right) */
    draw(ax, ay) {
      if (lost) return;
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(u.view, false, view(ax, ay)); gl.uniform1fv(u.share, shares(ax, ay)); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    },
    /* the other directions, one after the other, so that nothing stops for them */
    async more(after) {
      const all = await Promise.all(set.files.slice(1).map((f) => picture(choose(f, want)).catch(() => null)));
      for (let k = 0; k < all.length; k++) { if (lost) return; if (all[k] && all[k].naturalWidth === w) { await rest(); if (lost) return; lay(k + 1, all[k]); } }
      await rest(); if (!lost) { gl.activeTexture(gl.TEXTURE0); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); after(); }
    },
  };
  return thing;
}
