// The two things on the page that have depth, drawn with the browser's own WebGL and no library: a cloth that a voice
// moves, and the model as 23 clear plates. Without WebGL 2 the canvases stay empty and the page is whole without them.
export const BANDS = 12;
const still = matchMedia("(prefers-reduced-motion: reduce)");
const ease = (x) => ((x = Math.min(1, Math.max(0, x))), x * x * (3 - 2 * x));
const linear = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
const phone = () => innerWidth < 832;

// ---- a little of what a 3D library would do

const norm = (a) => a.map((v) => v / Math.hypot(...a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** A camera at `eye` that looks at `to`; `m` is for the shader, the rest to find what the pointer is over. */
function look(eye, to, degrees, aspect) {
  const z = norm(eye.map((v, i) => v - to[i])), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  const t = Math.tan((degrees * Math.PI) / 360), f = 1 / t, near = 0.5, far = 90, a = (far + near) / (near - far), b = (2 * far * near) / (near - far);
  const row = (v, k) => [v[0] * k, v[1] * k, v[2] * k, -dot(v, eye) * k];
  const X = row(x, f / aspect), Y = row(y, f), Z = row(z, 1);
  return { m: new Float32Array([0, 1, 2, 3].flatMap((i) => [X[i], Y[i], Z[i] * a + (i === 3 ? b : 0), -Z[i]])), eye, x, y, z, t, aspect };
}

const HEAD = "#version 300 es\nprecision highp float;\n";
const LIGHT = `out vec4 seen;
void show(vec3 o, float a) { o = clamp(o, 0., 1.); o = mix(o * 12.92, 1.055 * pow(o, vec3(1. / 2.4)) - .055, step(.0031308, o)); seen = vec4(o * a, a); }
`;
/** A canvas that draws while it can be seen. */
function stage(canvas, frame) {
  const gl = canvas.getContext("webgl2", { antialias: true, powerPreference: "high-performance" });
  if (!gl) return;
  const program = (vertex, fragment) => {
    const p = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, HEAD + vertex], [gl.FRAGMENT_SHADER, HEAD + LIGHT + fragment]]) {
      const s = gl.createShader(kind);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    const at = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const { name } = gl.getActiveUniform(p, i);
      at[name.replace("[0]", "")] = gl.getUniformLocation(p, name);
    }
    return { p, at };
  };
  const draw = (now) => {
    const w = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)), h = Math.round(canvas.clientHeight * Math.min(devicePixelRatio, 2));
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    frame(now / 1000, w / h);
  };
  let seen = false, asked = 0;
  const loop = (now) => {
    draw(now);
    asked = seen && !still.matches ? requestAnimationFrame(loop) : 0;
  };
  const again = () => (asked ||= requestAnimationFrame(loop));
  new IntersectionObserver(([e]) => (seen = e.isIntersecting) && again(), { rootMargin: "80px" }).observe(canvas);
  new ResizeObserver(again).observe(canvas);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return { gl, program, again };
}

// ---- the cloth

// the dyes of a cloth, from its deep side to its light side; a language always wears the same one
const DYES = [
  ["#1f4fa8", "#e2452f", "#ff9f4a", "#ffe2bd"],
  ["#0c6b66", "#36a88c", "#f5bd45", "#fff0cf"],
  ["#6a2c8f", "#ea3f6c", "#ff9c86", "#ffe3d8"],
  ["#2443b8", "#3f92ea", "#ff9a6e", "#ffe8da"],
].map((d) => d.flatMap(linear));
const FIRST = ["fa", "de", "ja", "en"];
const dyeOf = (lang) => DYES[FIRST.includes(lang) ? FIRST.indexOf(lang) : (lang.charCodeAt(0) * 7 + lang.charCodeAt(1)) % 4];

const ROWS = 128, RATE = 40, ACROSS = 460, BACK = 120;
const FOLDS = `uniform sampler2D voice; uniform float t, head, way; uniform vec3 hand;
float fold(vec2 p) { float a = p.x * .42 + .9 * sin(p.y * .55 + t * .17) + t * .12; return .62 * sin(a) + .30 * sin(p.x * .95 - p.y * 1.1 - t * .21 + 1.3 * sin(a * .7)) + .13 * sin(p.x * 2.1 + p.y * 1.9 + t * .34 + sin(a)); }
// between the samples runs a B-spline, in four looks, so that the light finds no steps on the cloth
float smooth_(vec2 q) { q -= .5; vec2 i = floor(q), f = q - i, e = 1. - f, a = e * e * e / 6., d = f * f * f / 6., b = (4. - 6. * f * f + 3. * f * f * f) / 6., l = a + b, r = 1. - l, n = i - .5 + b / l, m = i + 1.5 + d / r, s = 1. / vec2(${BANDS}., ${ROWS}.);
  return l.y * (l.x * texture(voice, n * s).r + r.x * texture(voice, vec2(m.x, n.y) * s).r) + r.y * (l.x * texture(voice, vec2(n.x, m.y) * s).r + r.x * texture(voice, m * s).r); }
// what was heard: the bands go across the cloth, and it runs away along it
float heard(vec2 p) { float ago = (.5 + way * p.x / 15.) * 2.6; return smooth_(vec2((p.y / 5.6 + .5) * ${BANDS}., head - ago * ${RATE}.)) * smoothstep(.0, .3, ago) * smoothstep(2.9, 2.4, ago); }
float high(vec2 p) { vec2 d = p - hand.xy; return fold(p) * .74 + heard(p) * 1.9 + hand.z * exp(-dot(d, d) * .55); }
`;
/** A cloth on a canvas. `wear` gives it a language's dyes, `hear` a function with the loudness of the bands now, 0 to 1. */
export function cloth(canvas) {
  const rows = new Uint8Array(BANDS * ROWS), level = new Float32Array(BANDS), calm = new Float32Array(BANDS), colour = new Float32Array(DYES[0]), hand = [0, 0, 0], aim = [0, 0, 0];
  let to = DYES[0], way = 1, listen, last = 0, head = 0, row = 0, cam;
  const s = stage(canvas, (now, aspect) => {
    const dt = last ? Math.min(0.05, now - last) : 0;
    last = now;
    head += dt * RATE;
    const bands = listen?.();
    // smoothed twice: a syllable is a fold in silk, not a tooth
    for (let i = 0; i < BANDS; i++) {
      calm[i] += ((bands?.[i] ?? 0) - calm[i]) * Math.min(1, dt * 15);
      level[i] += (calm[i] - level[i]) * Math.min(1, dt * 15);
    }
    for (; row < head; row++) for (let i = 0; i < BANDS; i++) rows[(row % ROWS) * BANDS + i] = level[i] * 255;
    for (let i = 0; i < 12; i++) colour[i] += (to[i] - colour[i]) * (still.matches ? 1 : Math.min(1, dt * 2.4));
    for (let i = 0; i < 3; i++) hand[i] += (aim[i] - hand[i]) * Math.min(1, dt * 5);
    cam = look([0, 7.6, phone() ? 15 : 13.2], [0, phone() ? -1.5 : -0.95, 0], 24, aspect);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, BANDS, ROWS, gl.RED, gl.UNSIGNED_BYTE, rows);
    gl.uniformMatrix4fv(at.cam, false, cam.m);
    gl.uniform3fv(at.eye, cam.eye);
    gl.uniform3fv(at.c, colour);
    gl.uniform3fv(at.hand, hand);
    gl.uniform1f(at.t, still.matches ? 4 : 4 + (now % 3600));
    gl.uniform1f(at.head, (head - 2) % ROWS);
    gl.uniform1f(at.way, way);
    gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_INT, 0);
  });
  if (!s) return { wear() {}, hear() {} };
  const { gl } = s;
  const { p, at } = s.program(
    `${FOLDS}uniform mat4 cam; out vec2 p; out vec3 w;
void main() { p = vec2(float(gl_VertexID % ${ACROSS + 1}) / ${ACROSS}. - .5, float(gl_VertexID / ${ACROSS + 1}) / ${BACK}. - .5) * vec2(21., 5.6); w = vec3(p.x, high(p) + .25 * sin(p.x * .3 + t * .1) - .045 * p.x, -p.y); gl_Position = cam * vec4(w, 1.); }`,
    `${FOLDS}uniform vec3 eye, c[4]; in vec2 p; in vec3 w;
float noise(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  const float e = .035; float h = high(p); vec3 n = normalize(vec3(h - high(p + vec2(e, 0.)), e, high(p + vec2(0., e)) - h)), v = normalize(eye - w); if (dot(n, v) < 0.) n = -n;
  float k = clamp(p.y / 5.6 + .5 + .20 * sin(p.x * .5 + t * .1) + .16 * h + heard(p) * .35, 0., 1.);
  vec3 b = mix(c[0], c[1], smoothstep(0., .38, k)); b = mix(b, c[2], smoothstep(.34, .70, k)); b = mix(b, c[3], smoothstep(.68, 1., k));
  vec3 l = normalize(vec3(-.35, .9, .45)); float d = dot(n, l) * .5 + .5, rim = pow(1. - abs(dot(n, v)), 2.6);
  // in shade it turns to its deeper dye, never to grey
  vec3 o = mix(mix(b, c[0], .30) * (.55 + .35 * k), b * 1.06, smoothstep(.45, .95, d)); o += c[3] * pow(max(dot(n, normalize(l + v)), 0.), 18.) * .30; o = mix(o, mix(b, c[3], .7), rim * .6);
  o *= 1. + .018 * sin(p.y * 210.) * sin(p.x * 160.); o += (noise(gl_FragCoord.xy + fract(t)) - .5) * .045;
  show(o, smoothstep(10.4, 7.6, abs(p.x)));
}`);
  const index = new Uint32Array(ACROSS * BACK * 6);
  for (let y = 0, i = 0; y < BACK; y++) for (let x = 0; x < ACROSS; x++) { const a = y * (ACROSS + 1) + x, b = a + ACROSS + 1; index.set([a, a + 1, b, b, a + 1, b + 1], i); i += 6; }
  gl.useProgram(p);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, BANDS, ROWS, 0, gl.RED, gl.UNSIGNED_BYTE, rows);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.enable(gl.DEPTH_TEST);
  // it rises a little under the pointer
  canvas.parentElement.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || !cam) return;
    const b = canvas.getBoundingClientRect(), X = (((e.clientX - b.left) / b.width) * 2 - 1) * cam.t * cam.aspect, Y = (1 - ((e.clientY - b.top) / b.height) * 2) * cam.t;
    const d = [0, 1, 2].map((i) => cam.x[i] * X + cam.y[i] * Y - cam.z[i]), far = -cam.eye[1] / d[1];
    if (far > 0) aim.splice(0, 3, d[0] * far, -(cam.eye[2] + d[2] * far), 0.55);
  }, { passive: true });
  canvas.parentElement.addEventListener("pointerleave", () => (aim[2] = 0));
  return {
    wear(lang, rtl) {
      to = dyeOf(lang);
      // the newest sound is where the newest word is
      way = rtl ? 1 : -1;
      s.again();
    },
    hear: (f) => (listen = f),
  };
}

// ---- the model

// the numbers in each of the 23 layers that listen, in millions
const LAYERS = [...Array(3).fill(1.625), ...Array(4).fill(3.37), ...Array(12).fill(2.308), ...Array(4).fill(3.37)];
const SIDE = 4, HUES = ["#2443b8", "#3f92ea", "#e8446e", "#ff9a4d", "#ffd596"].flatMap(linear);
/** The plates on a canvas; `picture` is the weights of every layer, 8 to a row. */
export function plates(canvas, picture) {
  const N = LAYERS.length, each = new Float32Array(N * 3);
  let open = 0, turn = 0, to = 0, last = 0;
  const s = stage(canvas, (now, aspect) => {
    const dt = last ? Math.min(0.05, now - last) : 0, box = canvas.getBoundingClientRect(), d = phone() ? 41 : 25.5;
    last = now;
    const want = still.matches ? 1 : ease((0.82 - (box.top + box.height * 0.35) / innerHeight) / 0.5);
    open += (want - open) * (still.matches ? 1 : Math.min(1, dt * 5));
    turn += (to - turn) * Math.min(1, dt * 2.5);
    const gap = 0.02 + open * (phone() ? 0.22 : 0.36), thick = LAYERS.map((n) => n * 0.05), total = thick.reduce((a, b) => a + b + gap, -gap);
    let z = -total / 2;
    for (let i = 0; i < N; i++) {
      // light goes through it from the first layer to the last, and then there is a pause
      each.set([z, thick[i], still.matches ? 0 : Math.exp(-((((now * 7.5) % 34) - 4 - i) ** 2) / 5)], i * 3);
      z += thick[i] + gap;
    }
    const cam = look([0, d * 0.24, d], [0, -0.1, 0], 17, aspect), yaw = -0.98 + turn * 0.12 + (still.matches ? 0 : Math.sin(now * 0.2) * 0.05);
    for (const { p, at } of [floor, glass]) {
      gl.useProgram(p);
      gl.uniformMatrix4fv(at.cam, false, cam.m);
      gl.uniform2f(at.yaw, Math.cos(yaw), Math.sin(yaw));
    }
    gl.useProgram(floor.p);
    gl.uniform2f(floor.at.size, SIDE * 1.9, total * 1.25 + 2.5);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.useProgram(glass.p);
    gl.uniform3fv(glass.at.eye, cam.eye);
    gl.uniform3fv(glass.at.c, HUES);
    gl.bindBuffer(gl.ARRAY_BUFFER, moving);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, each);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, shape.length / 6, N);
  });
  if (!s) return;
  const { gl } = s, TURN = "uniform mat4 cam; uniform vec2 yaw; vec3 turned(vec3 q) { return vec3(q.x * yaw.x + q.z * yaw.y, q.y, q.z * yaw.x - q.x * yaw.y); }\n";
  const floor = s.program(`${TURN}uniform vec2 size; out vec2 q; void main() { q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; gl_Position = cam * vec4(turned(vec3(q.x * size.x * .5, ${-SIDE / 2 - 0.12}, q.y * size.y * .5)), 1.); }`, "in vec2 q; void main() { float r = max(0., 1. - length(q)); show(vec3(.021, .032, .08), .30 * r * r * (1.6 - .6 * r)); }");
  const glass = s.program(
    `${TURN}layout(location = 0) in vec3 at; layout(location = 1) in vec3 side; layout(location = 2) in vec3 own; uniform vec3 eye; out float lit, i, face; out vec3 n, v; out vec2 p;
void main() { lit = own.z; i = float(gl_InstanceID); face = abs(side.z); p = at.xy; vec3 w = turned(vec3(at.xy, own.x + at.z * own.y)); n = turned(side); v = eye - w; gl_Position = cam * vec4(w, 1.); }`,
    `uniform sampler2D weights; uniform vec3 c[5]; in float lit, i, face; in vec3 n, v; in vec2 p;
void main() {
  float k = i / 22. * 4.; vec3 b = mix(c[0], c[1], clamp(k, 0., 1.)); b = mix(b, c[2], clamp(k - 1., 0., 1.)); b = mix(b, c[3], clamp(k - 2., 0., 1.)); b = mix(b, c[4], clamp(k - 3., 0., 1.));
  float edge = pow(1. - abs(dot(normalize(n), normalize(v))), 3.), up = smoothstep(-2., 2., p.y); vec2 q = p / 3.3 + .5; float in_ = step(abs(q.x - .5), .5) * step(abs(q.y - .5), .5) * face;
  float w = texture(weights, (vec2(mod(i, 8.), floor(i / 8.)) + clamp(vec2(q.x, 1. - q.y), .01, .99)) / vec2(8., 3.)).r * in_;
  vec3 o = face > .5 ? mix(mix(b * .96, mix(b, vec3(1.), .5), up * .55 + edge * .4), b * .72, w * .7) : mix(b, vec3(1.), .22 + .4 * up);
  float a = face > .5 ? .24 + .18 * (1. - up) + w * .42 + edge * .3 : .78, rim = smoothstep(.06, .0, 2. - max(abs(p.x), abs(p.y))) * face;
  show(mix(o, vec3(1.), min(1., rim * .5 + lit * .55)), min(1., a + rim * .35 + lit * .28));
}`);
  // one plate: two rounded faces and the wall between them
  const round = [], R = 0.34, shape = [];
  for (const [x, y, from] of [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]]) for (let i = 0; i <= 14; i++) { const a = ((from + (i * 90) / 14) * Math.PI) / 180; round.push([x * (SIDE / 2 - R) + Math.cos(a) * R, y * (SIDE / 2 - R) + Math.sin(a) * R, Math.cos(a), Math.sin(a)]); }
  round.forEach((a, i) => {
    const b = round[(i + 1) % round.length];
    shape.push(0, 0, 0, 0, 0, -1, b[0], b[1], 0, 0, 0, -1, a[0], a[1], 0, 0, 0, -1, 0, 0, 1, 0, 0, 1, a[0], a[1], 1, 0, 0, 1, b[0], b[1], 1, 0, 0, 1);
    for (const [q, z] of [[a, 0], [b, 0], [b, 1], [a, 0], [b, 1], [a, 1]]) shape.push(q[0], q[1], z, q[2], q[3], 0);
  });
  const buffer = (data, use) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use); return b; };
  buffer(new Float32Array(shape), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  const moving = buffer(each, gl.DYNAMIC_DRAW);
  gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 12, 0);
  gl.vertexAttribDivisor(2, 1);
  for (const i of [0, 1, 2]) gl.enableVertexAttribArray(i);
  gl.enable(gl.CULL_FACE);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  gl.generateMipmap(gl.TEXTURE_2D);
  if (!still.matches) addEventListener("pointermove", (e) => (to = (e.clientX / innerWidth) * 2 - 1), { passive: true });
}
