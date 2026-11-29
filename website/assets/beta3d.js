"use strict";
// The beta homepage's background in real 3D: a small Minecraft world (hills, cherry trees, a lake, a beach) at sunset,
// built from blocks with textures made here, and a camera that slowly flies around it. Plain WebGL 2, no libraries.
// Without WebGL 2 the flat version (beta.js) runs instead.
(() => {
  const cv = document.getElementById("world");
  if (!cv) return;
  const gl = cv.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" });
  if (!gl) {
    const s = document.createElement("script");
    s.src = "/assets/beta.js";
    document.head.append(s);
    return;
  }
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------------------------------------------------------------- noise (same world every visit)
  const hash = (x, y, s) => {
    let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  const noise2 = (x, y, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = smooth(x - xi), yf = smooth(y - yi);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };

  // ---------------------------------------------------------------- the world
  const N = 128, H = 40, SEA = 11;
  const AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, SAND = 4, LOG = 5, LEAVES = 6, WATER = 7;
  const world = new Uint8Array(N * N * H);
  const idx = (x, y, z) => (y * N + z) * N + x;
  const get = (x, y, z) => (x < 0 || z < 0 || x >= N || z >= N || y < 0 || y >= H ? AIR : world[idx(x, y, z)]);
  const set = (x, y, z, b) => {
    if (x >= 0 && z >= 0 && x < N && z < N && y >= 0 && y < H) world[idx(x, y, z)] = b;
  };
  const heights = new Int16Array(N * N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    let n = noise2(x / 28, z / 28, 1) * 1 + noise2(x / 12, z / 12, 2) * 0.45 + noise2(x / 5, z / 5, 3) * 0.12;
    n /= 1.57;
    const h = Math.min(H - 10, Math.round(4 + n * 16 + Math.pow(noise2(x / 34, z / 34, 4), 2.2) * 22));
    heights[z * N + x] = h;
    for (let y = 0; y <= h; y++) {
      const top = y === h, beach = h <= SEA;
      set(x, y, z, top ? (beach ? SAND : GRASS) : y > h - 3 ? (beach ? SAND : DIRT) : STONE);
    }
    for (let y = h + 1; y <= SEA; y++) set(x, y, z, WATER);
  }
  // trees on the grass
  const PATH = 26; // radius of the camera's flight
  for (let z = 3; z < N - 3; z++) for (let x = 3; x < N - 3; x++) {
    const h = heights[z * N + x];
    if (get(x, h, z) !== GRASS || hash(x, z, 9) > 0.02) continue;
    if (Math.abs(Math.hypot(x - N / 2, z - N / 2) - PATH) < 6) continue; // keep the camera's path clear
    // a cherry tree: a short trunk and a wide, round pink crown
    const t = 4 + Math.floor(hash(x, z, 10) * 2);
    for (let y = 1; y <= t; y++) set(x, h + y, z, LOG);
    for (let y = t - 1; y <= t + 2; y++) {
      const r = y === t + 2 ? 1 : y === t - 1 ? 2 : 3;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dz * dz > r * r + 1) continue;
        if (Math.abs(dx) + Math.abs(dz) >= r + 1 && hash(x + dx, z + dz, y) > 0.55) continue;
        if (get(x + dx, h + y, z + dz) === AIR) set(x + dx, h + y, z + dz, LEAVES);
      }
    }
  }

  // ---------------------------------------------------------------- textures: a 16x16 atlas row, one tile per face kind
  const TILES = ["grass_top", "grass_side", "dirt", "stone", "sand", "log_side", "log_top", "leaves", "water"];
  const T = Object.fromEntries(TILES.map((n, i) => [n, i]));
  const atlas = document.createElement("canvas");
  atlas.width = 16 * TILES.length;
  atlas.height = 16;
  const ax = atlas.getContext("2d");
  const px = (tile, x, y, rgb, k, a = 1) => {
    ax.fillStyle = `rgba(${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join(",")},${a})`;
    ax.fillRect(tile * 16 + x, y, 1, 1);
  };
  const G = [95, 159, 53], D = [134, 96, 67], S = [125, 125, 125], SA = [219, 207, 163], L = [86, 58, 62], LV = [246, 170, 206], W = [70, 96, 190];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const r = hash(x, y, 77), r2 = hash(x, y, 78);
    px(T.grass_top, x, y, G, 0.78 + r * 0.4);
    const edge = 3 + Math.floor(hash(x, 0, 79) * 2);
    px(T.grass_side, x, y, y < edge ? G : D, y < edge ? 0.78 + r * 0.4 : 0.72 + r * 0.4);
    px(T.dirt, x, y, D, 0.72 + r * 0.42);
    px(T.stone, x, y, S, 0.72 + r * 0.38 - (r2 > 0.9 ? 0.2 : 0));
    px(T.sand, x, y, SA, 0.86 + r * 0.2);
    px(T.log_side, x, y, L, (x % 4 === 0 ? 0.7 : 0.92) + r * 0.2);
    const ring = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    px(T.log_top, x, y, ring > 6.5 ? L : [150, 104, 98], (Math.floor(ring) % 2 ? 0.85 : 1) + r * 0.1);
    if (r2 > 0.14) px(T.leaves, x, y, r2 > 0.93 ? [255, 236, 244] : LV, 0.82 + r * 0.3); // blossoms, a few nearly white
    px(T.water, x, y, W, 0.85 + r * 0.25, 0.75);
  }
  const faceTile = (b, face) => { // face: 0 top, 1 bottom, 2 side
    switch (b) {
      case GRASS: return face === 0 ? T.grass_top : face === 1 ? T.dirt : T.grass_side;
      case DIRT: return T.dirt;
      case STONE: return T.stone;
      case SAND: return T.sand;
      case LOG: return face === 2 ? T.log_side : T.log_top;
      case LEAVES: return T.leaves;
      default: return T.water;
    }
  };

  // ---------------------------------------------------------------- mesh: only faces that can be seen
  const solid = [], water = [];
  const see = (b, n) => n === AIR || (n === LEAVES && b !== LEAVES) || (n === WATER && b !== WATER);
  // dir, normal light, 4 corners (unit cube)
  const FACES = [
    [[0, 1, 0], 1.0, 0, [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]]],
    [[0, -1, 0], 0.5, 1, [[0, 0, 1], [1, 0, 1], [1, 0, 0], [0, 0, 0]]],
    [[1, 0, 0], 0.75, 2, [[1, 1, 1], [1, 1, 0], [1, 0, 0], [1, 0, 1]]],
    [[-1, 0, 0], 0.75, 2, [[0, 1, 0], [0, 1, 1], [0, 0, 1], [0, 0, 0]]],
    [[0, 0, 1], 0.88, 2, [[0, 1, 1], [1, 1, 1], [1, 0, 1], [0, 0, 1]]],
    [[0, 0, -1], 0.62, 2, [[1, 1, 0], [0, 1, 0], [0, 0, 0], [1, 0, 0]]],
  ];
  const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (let y = 0; y < H; y++) for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const b = world[idx(x, y, z)];
    if (b === AIR) continue;
    for (const [d, light, kind, corners] of FACES) {
      const n = get(x + d[0], y + d[1], z + d[2]);
      if (!see(b, n)) continue;
      if (b === WATER && d[1] !== 1) continue; // only the water's surface
      const out = b === WATER ? water : solid;
      const tile = faceTile(b, kind);
      const lift = b === WATER ? -0.12 : 0;
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const c = corners[k];
        out.push(x + c[0] - N / 2, y + c[1] + (c[1] ? lift : 0), z + c[2] - N / 2, (tile + UV[k][0]) / TILES.length, UV[k][1], light);
      }
    }
  }

  // ---------------------------------------------------------------- GL
  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = (vs, fs) => {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  };
  const FOG = [0.98, 0.62, 0.56]; // the sunset haze far away
  const blocks = program(
    `#version 300 es
    in vec3 pos; in vec2 uv; in float light;
    uniform mat4 mvp; uniform vec3 eye; uniform float time; uniform float wave;
    out vec2 vUv; out float vLight; out float vDist;
    void main() {
      vec3 p = pos;
      p.y += wave * sin(time * 1.3 + pos.x * 0.7 + pos.z * 0.5) * 0.05;
      vUv = uv; vLight = light; vDist = distance(p, eye);
      gl_Position = mvp * vec4(p, 1.0);
    }`,
    `#version 300 es
    precision mediump float;
    in vec2 vUv; in float vLight; in float vDist;
    uniform sampler2D tex; uniform vec3 fog; uniform float alphaMul;
    out vec4 color;
    void main() {
      vec4 c = texture(tex, vUv);
      if (c.a < 0.5 && alphaMul > 0.99) discard;
      // low evening sun: warm, faces lit by their direction
      vec3 lit = c.rgb * vLight * vec3(1.0, 0.8, 0.74);
      float f = smoothstep(28.0, 78.0, vDist) * 0.92;
      color = vec4(mix(lit, fog, f), c.a * alphaMul);
    }`,
  );
  const sky = program(
    `#version 300 es
    in vec2 p; out vec2 vP;
    void main() { vP = p; gl_Position = vec4(p, 0.999, 1.0); }`,
    `#version 300 es
    precision highp float;
    in vec2 vP; uniform float time; uniform vec2 res; uniform vec3 fog; uniform float yaw;
    out vec4 color;
    float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      float y = vP.y * 0.5 + 0.5;
      // sunset: orange at the horizon, pink, then purple up high
      vec3 c = mix(fog, vec3(0.96, 0.45, 0.58), smoothstep(0.42, 0.62, y));
      c = mix(c, vec3(0.42, 0.24, 0.5), smoothstep(0.6, 1.0, y));
      // a few early stars high up
      vec2 sp = vec2(vP.x * res.x / res.y + yaw * 1.6, vP.y) * 90.0;
      float s = h(floor(sp));
      if (s > 0.992 && y > 0.82) {
        vec2 f = fract(sp);
        if (max(abs(f.x - 0.5), abs(f.y - 0.5)) < 0.16) c += vec3(0.5) * (0.5 + 0.5 * sin(time * 2.0 + s * 60.0)) * smoothstep(0.82, 1.0, y);
      }
      // blocky pink clouds drifting by
      vec2 cp = vec2(vP.x * res.x / res.y + yaw * 1.6 + time * 0.012, vP.y * 1.6) * 4.0;
      if (y > 0.5) {
        vec2 cc = floor(cp);
        float cl = h(floor(cc / vec2(3.0, 1.0))) > 0.78 ? 1.0 : 0.0;
        c = mix(c, vec3(1.0, 0.78, 0.84), cl * 0.38 * smoothstep(0.5, 0.62, y));
      }
      // the square sun, low over the horizon, with a big glow
      vec2 m = vec2((vP.x + 0.55 + yaw * 0.6) * res.x / res.y, vP.y - 0.06);
      m.x = mod(m.x + 3.0, 6.0) - 3.0;
      float d = max(abs(m.x), abs(m.y));
      if (d < 0.11) c = mix(vec3(1.0, 0.92, 0.6), vec3(1.0, 0.7, 0.42), smoothstep(0.0, 0.11, -m.y + 0.05));
      else c += vec3(1.0, 0.62, 0.38) * 0.5 * exp(-d * 4.0);
      color = vec4(c, 1.0);
    }`,
  );

  // falling cherry petals: little pink squares drifting down and sideways, wrapping around a box over the world
  const petals = program(
    `#version 300 es
    in vec4 seed; uniform mat4 mvp; uniform vec3 eye; uniform float time; uniform float scale;
    out float vA; out float vTint;
    void main() {
      float t = time * (0.6 + seed.w * 0.5);
      vec3 p = seed.xyz;
      p.y = mod(p.y - t * 1.6, 30.0) + 6.0;
      p.x += t * 1.1 + sin(t * 1.7 + seed.w * 40.0) * 1.2;
      p.z += cos(t * 1.3 + seed.w * 30.0) * 1.2;
      // keep them in a 60-block box around the camera
      p.xz = eye.xz + mod(p.xz - eye.xz + 30.0, 60.0) - 30.0;
      gl_Position = mvp * vec4(p, 1.0);
      float dist = distance(p, eye);
      gl_PointSize = clamp(scale / dist, 2.0, 11.0);
      vA = 1.0 - smoothstep(30.0, 55.0, dist);
      vTint = seed.w;
    }`,
    `#version 300 es
    precision mediump float;
    in float vA; in float vTint; out vec4 color;
    void main() { color = vec4(mix(vec3(1.0, 0.72, 0.85), vec3(1.0, 0.92, 0.96), vTint), vA * 0.95); }`,
  );
  const PETALS = 1400;
  const petalSeeds = new Float32Array(PETALS * 4);
  for (let i = 0; i < PETALS; i++) {
    petalSeeds[i * 4] = (hash(i, 1, 91) - 0.5) * 60;
    petalSeeds[i * 4 + 1] = hash(i, 2, 91) * 30;
    petalSeeds[i * 4 + 2] = (hash(i, 3, 91) - 0.5) * 60;
    petalSeeds[i * 4 + 3] = hash(i, 4, 91);
  }
  const petalVao = gl.createVertexArray();
  gl.bindVertexArray(petalVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, petalSeeds, gl.STATIC_DRAW);
  const seedLoc = gl.getAttribLocation(petals, "seed");
  gl.enableVertexAttribArray(seedLoc);
  gl.vertexAttribPointer(seedLoc, 4, gl.FLOAT, false, 0, 0);
  const up = { mvp: gl.getUniformLocation(petals, "mvp"), eye: gl.getUniformLocation(petals, "eye"),
    time: gl.getUniformLocation(petals, "time"), scale: gl.getUniformLocation(petals, "scale") };

  const buffer = (data) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    const at = (name, size, off) => {
      const loc = gl.getAttribLocation(blocks, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 24, off);
    };
    at("pos", 3, 0);
    at("uv", 2, 12);
    at("light", 1, 20);
    return { vao, count: data.length / 6 };
  };
  const solidMesh = buffer(solid);
  const waterMesh = buffer(water);
  const skyVao = gl.createVertexArray();
  gl.bindVertexArray(skyVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const skyP = gl.getAttribLocation(sky, "p");
  gl.enableVertexAttribArray(skyP);
  gl.vertexAttribPointer(skyP, 2, gl.FLOAT, false, 0, 0);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const U = (p, n) => gl.getUniformLocation(p, n);
  const u = { mvp: U(blocks, "mvp"), eye: U(blocks, "eye"), time: U(blocks, "time"), wave: U(blocks, "wave"), fog: U(blocks, "fog"), alphaMul: U(blocks, "alphaMul"), tex: U(blocks, "tex") };
  const us = { time: U(sky, "time"), res: U(sky, "res"), fog: U(sky, "fog"), yaw: U(sky, "yaw") };

  // ---------------------------------------------------------------- camera
  const perspective = (fov, aspect, near, far) => {
    const f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  };
  const lookAt = (e, c) => {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
    let l = Math.hypot(zx, zy, zz);
    zx /= l; zy /= l; zz /= l;
    let xx = zz, xy = 0, xz = -zx; // up x z
    l = Math.hypot(xx, xz);
    xx /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1];
  };
  const mul = (a, b) => {
    const o = new Array(16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k];
      o[i * 4 + j] = s;
    }
    return o;
  };
  const groundAt = (x, z) => {
    const ix = Math.max(0, Math.min(N - 1, Math.round(x + N / 2))), iz = Math.max(0, Math.min(N - 1, Math.round(z + N / 2)));
    let y = H - 1;
    while (y > 0 && get(ix, y, iz) === AIR) y--; // trees too, so the camera flies over them
    return Math.max(y, SEA);
  };

  let w = 0, h = 0;
  const resize = () => {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    w = Math.max(1, Math.round(cv.clientWidth * dpr));
    h = Math.max(1, Math.round(cv.clientHeight * dpr));
    cv.width = w;
    cv.height = h;
  };
  addEventListener("resize", resize);
  resize();

  let camY = 26;
  const start = performance.now();
  function frame(now) {
    const t = still ? 20 : (now - start) / 1000 + 20;
    // a slow circle around the middle of the world, looking a little inwards and down
    const a = t * 0.07, r = PATH;
    const ex = Math.cos(a) * r, ez = Math.sin(a) * r;
    let ground = 0;
    for (let k = -4; k <= 4; k++) ground = Math.max(ground, groundAt(Math.cos(a + k * 0.05) * r, Math.sin(a + k * 0.05) * r));
    camY += (Math.max(ground + 6, 28) - camY) * (still ? 1 : 0.02);
    const eye = [ex, camY, ez];
    const sway = Math.sin(t * 0.4) * 0.12;
    const look = [Math.cos(a + 0.7 + sway) * (r - 4), camY - 3.2 + Math.sin(t * 0.3) * 1.2, Math.sin(a + 0.7 + sway) * (r - 4)];
    eye[1] += Math.sin(t * 0.5) * 0.4;
    const mvp = mul(perspective(1.05, w / h, 0.1, 200), lookAt(eye, look));

    gl.viewport(0, 0, w, h);
    gl.clearColor(FOG[0], FOG[1], FOG[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // sky
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(sky);
    gl.uniform1f(us.time, t);
    gl.uniform2f(us.res, w, h);
    gl.uniform3fv(us.fog, FOG);
    gl.uniform1f(us.yaw, -a);
    gl.bindVertexArray(skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // blocks, then the see-through water on top
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.frontFace(gl.CW);
    gl.useProgram(blocks);
    gl.uniformMatrix4fv(u.mvp, false, mvp);
    gl.uniform3fv(u.eye, eye);
    gl.uniform1f(u.time, t);
    gl.uniform3fv(u.fog, FOG);
    gl.uniform1i(u.tex, 0);
    gl.uniform1f(u.wave, 0);
    gl.uniform1f(u.alphaMul, 1);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(solidMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, solidMesh.count);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniform1f(u.wave, 1);
    gl.uniform1f(u.alphaMul, 0.85);
    gl.bindVertexArray(waterMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, waterMesh.count);
    // petals on top (still behind hills and trees, they don't write depth)
    gl.useProgram(petals);
    gl.uniformMatrix4fv(up.mvp, false, mvp);
    gl.uniform3fv(up.eye, eye);
    gl.uniform1f(up.time, t);
    gl.uniform1f(up.scale, h * 0.11);
    gl.bindVertexArray(petalVao);
    gl.drawArrays(gl.POINTS, 0, PETALS);
    gl.depthMask(true);
    if (!still) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if (still) addEventListener("resize", () => requestAnimationFrame(frame));
})();
