/* The picture of PulseWeave as a solid thing (page of Frontier). build/brace.py has taken the render apart into its parts and worked out
   for every place how near it is: the sleeve is a round tube, its opening is hollow, the pads are plates that come forward. Here every part
   becomes a fine net that bulges by as much, with the picture on it. Seen straight on it is exactly the flat picture; when it turns, what is
   near moves more than what is far, within each part too, the light on the surface changes, and lines of light travel along the edges.
   Drawn only while it moves. site.js says how far it is turned. */
const V = `#version 300 es
in vec3 at; in vec2 uv; in vec3 up; out vec2 t; out float shade;
uniform mat3 turn; uniform float tall, open, eye;
const vec3 LAMP = vec3(.447, -.745, .497);                                   // from the upper right, y runs down
void main() {
  vec3 q = turn * vec3(at.xy * (eye - at.z) / eye, at.z * open);               // drawn smaller by as much as it is nearer, so at rest it stands where the flat picture has it
  gl_Position = vec4(q.x * 2., -q.y * 2. / tall, 0., (eye - q.z) / eye);
  t = uv; shade = dot(turn * up - up, LAMP);
}`;
const F = `#version 300 es
precision highp float; in vec2 t; in float shade; out vec4 color;
uniform sampler2D skin, one, two; uniform vec4 oneAt, twoAt; uniform vec2 side;
vec3 line(sampler2D s, vec4 b, float k) { vec2 p = (t - b.xy) / b.zw; vec2 i = step(vec2(0.), p) * step(p, vec2(1.)); return texture(s, p).rgb * (k * i.x * i.y); }
void main() { color = texture(skin, t); color.rgb = color.rgb * max(0., 1. + 2.3 * shade) + line(one, oneAt, side.x) + line(two, twoAt, side.y); }`;
const EYE = 1.3;                                                               // how far away the eye is, in widths of the picture

const picture = (src) => new Promise((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => i.decode().then(() => ok(i), () => ok(i)); i.onerror = no; i.src = src; });
/* the smallest file that is sharp enough */
const choose = (files, want) => { const w = Object.keys(files).map(Number).sort((a, b) => a - b); return files[w.find((v) => v >= want * 0.92) || w[w.length - 1]]; };

export async function solid(canvas, set, width) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const want = width * Math.min(2, devicePixelRatio || 1);
  const [net, ...skins] = await Promise.all([picture(set.relief), ...set.parts.flatMap((p) => [p, p.left, p.right]).map((q, i) => (q ? picture(choose(q.files, want * q.at[2] * (i % 3 ? 0.5 : 1))) : null))]);

  const program = gl.createProgram();
  for (const [kind, code] of [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, F]]) { const s = gl.createShader(kind); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(program, s); }
  ['at', 'uv', 'up'].forEach((n, i) => gl.bindAttribLocation(program, i, n));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const u = Object.fromEntries(['turn', 'tall', 'open', 'eye', 'skin', 'one', 'two', 'oneAt', 'twoAt', 'side'].map((n) => [n, gl.getUniformLocation(program, n)]));
  gl.uniform1i(u.skin, 0); gl.uniform1i(u.one, 1); gl.uniform1i(u.two, 2); gl.uniform1f(u.tall, set.tall); gl.uniform1f(u.eye, EYE);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);

  const soft = gl.getExtension('EXT_texture_filter_anisotropic');
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const skin = (img) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    if (img) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, img ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (soft) gl.texParameterf(gl.TEXTURE_2D, soft.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  };

  const flat = new OffscreenCanvas(net.naturalWidth, net.naturalHeight).getContext('2d', { willReadFrequently: true });
  flat.drawImage(net, 0, 0);
  const wide = net.naturalWidth, height = flat.getImageData(0, 0, wide, net.naturalHeight).data;
  const parts = set.parts.map((p, k) => {
    const [bx, by, bw, bh] = p.at, n = p.cols, m = p.rows, v = new Float32Array(n * m * 8), ix = new Uint16Array((n - 1) * (m - 1) * 6);
    const z = (i, j) => p.low + (p.high - p.low) * height[((p.row + Math.min(m - 1, Math.max(0, j))) * wide + Math.min(n - 1, Math.max(0, i))) * 4] / 255;
    const dx = bw / (n - 1), dy = (bh / (m - 1)) * set.tall;
    for (let j = 0, o = 0; j < m; j++) for (let i = 0; i < n; i++, o += 8) {
      const gx = (z(i + 1, j) - z(i - 1, j)) / (2 * dx), gy = (z(i, j + 1) - z(i, j - 1)) / (2 * dy), l = Math.hypot(gx, gy, 1);
      v.set([bx + i * dx - 0.5, (by - 0.5) * set.tall + j * dy, z(i, j), i / (n - 1), j / (m - 1), -gx / l, -gy / l, 1 / l], o);
    }
    for (let j = 0, o = 0; j < m - 1; j++) for (let i = 0; i < n - 1; i++, o += 6) { const a = j * n + i; ix.set([a, a + 1, a + n, a + 1, a + n + 1, a + n], o); }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    [[3, 0], [2, 12], [3, 20]].forEach(([size, from], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 32, from); });
    const within = (q) => (q ? [(q.at[0] - bx) / bw, (q.at[1] - by) / bh, q.at[2] / bw, q.at[3] / bh] : [2, 2, 1, 1]);
    return { vao, count: ix.length, skins: [0, 1, 2].map((i) => skin(skins[k * 3 + i])), one: within(p.left), two: within(p.right) };
  });
  gl.bindVertexArray(null);

  let lost = false;
  canvas.addEventListener('webglcontextlost', () => { lost = true; canvas.dispatchEvent(new Event('gone')); });
  return {
    fit(w) { const r = Math.min(2, devicePixelRatio || 1), x = Math.round(w * r), y = Math.round(w * r * set.tall); if (canvas.width !== x || canvas.height !== y) { canvas.width = x; canvas.height = y; } },
    /* degrees about the level and the upright axis, as in CSS; open: 1 at rest, more while the parts come together; left, right: the travelling light */
    draw(ax, ay, open, left, right) {
      if (lost) return;
      const a = ax * Math.PI / 180, b = ay * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniformMatrix3fv(u.turn, false, [cb, sa * sb, -ca * sb, 0, ca, sa, sb, -sa * cb, ca * cb]); gl.uniform1f(u.open, open); gl.uniform2f(u.side, left, right);
      for (const p of parts) {
        gl.bindVertexArray(p.vao); p.skins.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
        gl.uniform4fv(u.oneAt, p.one); gl.uniform4fv(u.twoAt, p.two); gl.drawElements(gl.TRIANGLES, p.count, gl.UNSIGNED_SHORT, 0);
      }
    },
  };
}
