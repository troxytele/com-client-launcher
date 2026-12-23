// The game's rendered menu backgrounds in the launcher: the same pictures, depth and animals (Scenes.java, SceneCam.java),
// drawn with WebGL. The picture comes with its depth, so near things slide past far ones while the camera drifts.
export const SCENES = [
  { name: "Winter Village", file: "village" },
  { name: "Fireside", file: "cabin" },
  { name: "Cherry Lake", file: "cherry" },
  { name: "Aurora Fjord", file: "aurora" },
  { name: "Sunny Farm", file: "farm" },
  { name: "Glow Cave", file: "cave" },
];

type Data = {
  file: string;
  twinkle?: number[][];
  lights?: number[][];
  fires?: number[][];
  water?: number[][];
  smoke?: number[][];
  snow?: number[];
  petals?: number[];
  aurora?: number[];
  focal: number;
  near: number;
  middle: number;
  sway: number;
  dolly: number;
  atlasW: number;
  atlasH: number;
  depth: string;
  acts: string;
};

const GX = 80;
const GY = 45;
const N = 9; // numbers per animal frame
const TAU = Math.PI * 2;
const { sin, cos, min, max, floor, random } = Math;

const frac = (v: number) => v - floor(v);
const wave = (t: number, period: number, phase: number) => sin((t * TAU) / period + phase);
/** 0..1 pseudo random from an index (the same numbers as in the game). */
function rnd(i: number, salt: number) {
  let h = (Math.imul(i, 374761393) + Math.imul(salt, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) & 0xffff) / 65535;
}

const VERT = `attribute vec2 p;attribute vec2 t;attribute vec4 c;uniform vec2 size;varying vec2 uv;varying vec4 col;
void main(){uv=t;col=c;gl_Position=vec4(p.x/size.x*2.0-1.0,1.0-p.y/size.y*2.0,0.0,1.0);}`;
const FRAG = `precision mediump float;uniform sampler2D s;varying vec2 uv;varying vec4 col;
void main(){vec4 c=texture2D(s,uv);gl_FragColor=vec4(c.rgb*col.rgb*col.a,c.a*col.a);}`;

type Act = { fps: number; stops: number[][]; f: number[]; n: number; pos: number; hold: number; speed: number; looking: boolean };

function image(src: string) {
  return new Promise<HTMLImageElement>((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error("couldn't load " + src));
    i.src = src;
  });
}

/** Draws one scene on a canvas until stop() is called. moving = false: a still picture. */
export async function startScene(canvas: HTMLCanvasElement, file: string, moving: boolean, ready: () => void) {
  const base = `/scenes/${file}`;
  const [d, pic, atlas] = await Promise.all([fetch(base + ".json").then((r) => r.json() as Promise<Data>), image(base + ".webp"), image(base + "_anim.webp")]);
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) throw new Error("no WebGL");

  const prog = gl.createProgram()!;
  for (const [type, src] of [
    [gl.VERTEX_SHADER, VERT],
    [gl.FRAGMENT_SHADER, FRAG],
  ] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("scene shader: " + gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  ([["p", 2, 0], ["t", 2, 8], ["c", 4, 16]] as const).forEach(([name, count, at]) => {
    const a = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, count, gl.FLOAT, false, 32, at);
  });
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  const texture = (src: TexImageSource) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    for (const [k, v] of [
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const small = (n: number, draw: (c: CanvasRenderingContext2D) => void) => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = n;
    draw(cv.getContext("2d")!);
    return texture(cv);
  };
  const scene = texture(pic);
  const animals = texture(atlas);
  const glow = small(128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgba(255,255,255,${(1 - i / 8) ** 2})`);
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const white = small(4, (c) => {
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 4, 4);
  });

  // ---- depth and animals
  const iz = new Float32Array((GX + 1) * (GY + 1));
  for (let i = 0; i < iz.length; i++) iz[i] = (((d.depth.charCodeAt(i * 2) - 35) * 90 + d.depth.charCodeAt(i * 2 + 1) - 35) / 8099) * d.near;
  const acts: Act[] = d.acts
    ? d.acts.split(";").map((a) => {
        const v = a.split(" ").map(Number);
        const stops: number[][] = [];
        for (let k = 0; k < v[1]; k++) stops.push([v[2 + k * 2], v[3 + k * 2]]);
        const f = v.slice(2 + v[1] * 2);
        const n = f.length / N;
        return { fps: v[0], stops, f, n, pos: stops.length ? 0 : random() * (n - 1), hold: random() * 3, speed: 1, looking: false };
      })
    : [];

  /** Walkers stop for as long as they like, look around or not, and set off again. */
  const live = (a: Act, dt: number) => {
    if (!a.stops.length) {
      a.pos = (a.pos + dt * a.fps) % a.n;
      return;
    }
    const stop = a.stops.find((s) => a.pos >= s[0] && a.pos < s[0] + s[1]);
    if (stop && !a.looking) {
      a.hold -= dt;
      if (a.hold <= 0) {
        if (stop[1] >= a.n || random() < 0.6) a.looking = true;
        else {
          a.pos = (stop[0] + stop[1]) % a.n;
          a.speed = 0.8 + 0.45 * random();
        }
      }
      return;
    }
    let next = a.pos + dt * a.fps * (stop ? 1 : a.speed);
    if (stop) {
      if (next >= stop[0] + stop[1]) {
        a.looking = false;
        if (stop[1] >= a.n || random() < 0.35) {
          next = stop[0];
          a.hold = 0.4 + (stop[1] >= a.n ? 5 : 2) * random();
        } else a.speed = 0.8 + 0.45 * random();
      }
    } else {
      for (const s of a.stops) {
        const at = s[0] <= a.pos ? s[0] + a.n : s[0];
        if (next >= at) {
          next = s[0];
          a.hold = 0.2 + 3.2 * random();
        }
      }
    }
    a.pos = next % a.n;
  };

  // ---- quads
  let buf = new Float32Array(32 * 6 * (GX * GY + 64));
  let used = 0;
  let tex: WebGLTexture | null = null;
  const flush = () => {
    if (used) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.bufferData(gl.ARRAY_BUFFER, buf.subarray(0, used), gl.STREAM_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, used / 8);
      used = 0;
    }
  };
  const use = (t: WebGLTexture | null) => {
    if (t !== tex) {
      flush();
      tex = t;
    }
  };
  const vert = (x: number, y: number, u: number, v: number, rgb: number, a: number) => {
    buf[used++] = x;
    buf[used++] = y;
    buf[used++] = u;
    buf[used++] = v;
    buf[used++] = ((rgb >> 16) & 255) / 255;
    buf[used++] = ((rgb >> 8) & 255) / 255;
    buf[used++] = (rgb & 255) / 255;
    buf[used++] = a;
  };
  const quad = (t: WebGLTexture | null, x: number, y: number, w: number, h: number, rgb: number, a: number, u0 = 0, v0 = 0, u1 = 1, v1 = 1) => {
    if (a <= 0.003) return;
    use(t);
    if (used + 48 > buf.length) flush();
    vert(x, y, u0, v0, rgb, a);
    vert(x, y + h, u0, v1, rgb, a);
    vert(x + w, y + h, u1, v1, rgb, a);
    vert(x, y, u0, v0, rgb, a);
    vert(x + w, y + h, u1, v1, rgb, a);
    vert(x + w, y, u1, v0, rgb, a);
  };
  const dot = (x: number, y: number, size: number, rgb: number, a: number) => quad(glow, x - size / 2, y - size / 2, size, size, rgb, a);

  // ---- the camera
  let W = 0, H = 0, scale = 1, tx = 0, ty = 0, tz = 0, ox = 0, oy = 0, X = 0, Y = 0, zoom = 1;
  let mx = 0, my = 0, wantX = 0, wantY = 0;
  const place = (t: number) => {
    scale = max(W / 1600, H / 900) * 1.17;
    const k = moving ? 1 : 0;
    tx = d.sway * (k * (0.68 * wave(t, 26, 0) + 0.3 * wave(t, 15.7, 1)) + 0.25 * mx);
    ty = d.sway * (k * (0.28 * wave(t, 19, 2) + 0.1 * wave(t, 11.3, 0)) - 0.12 * my);
    tz = d.dolly * k * (0.5 - 0.32 * cos((t * TAU) / 34) - 0.18 * cos((t * TAU) / 21));
    ox = 22 * scale * k * wave(t, 31, 3);
    oy = 11 * scale * k * wave(t, 23, 1);
  };
  const project = (ix: number, iy: number, q: number) => {
    const g = 1 / (1 - tz * q);
    zoom = scale * g;
    X = W / 2 + ox + ((ix - 800 - d.focal * tx * q) * g + d.focal * tx * d.middle) * scale;
    Y = H / 2 + oy + ((iy - 450 + d.focal * ty * q) * g - d.focal * ty * d.middle) * scale;
  };
  const at = (fx: number, fy: number) => {
    const gx = max(0, min(GX - 0.001, fx * GX)), gy = max(0, min(GY - 0.001, fy * GY));
    const i = floor(gx), j = floor(gy), n = j * (GX + 1) + i, a = gx - i, b = gy - j;
    project(fx * 1600, fy * 900, (iz[n] * (1 - a) + iz[n + 1] * a) * (1 - b) + (iz[n + GX + 1] * (1 - a) + iz[n + GX + 2] * a) * b);
  };
  const px = new Float32Array(iz.length), py = new Float32Array(iz.length);

  const draw = (t: number, dt: number) => {
    const dpr = min(1.5, window.devicePixelRatio || 1);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    if (!W || !H) return;
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    gl.viewport(0, 0, cw, ch);
    gl.uniform2f(gl.getUniformLocation(prog, "size"), W, H);
    mx += (wantX - mx) * min(1, dt * 4);
    my += (wantY - my) * min(1, dt * 4);
    place(t);
    // the picture
    use(scene);
    for (let j = 0, n = 0; j <= GY; j++)
      for (let i = 0; i <= GX; i++, n++) {
        project((i * 1600) / GX, (j * 900) / GY, iz[n]);
        px[n] = X;
        py[n] = Y;
      }
    const corner = (n: number, i: number, j: number) => vert(px[n], py[n], i / GX, j / GY, 0xffffff, 1);
    for (let j = 0; j < GY; j++)
      for (let i = 0; i < GX; i++) {
        const n = j * (GX + 1) + i;
        corner(n, i, j);
        corner(n + GX + 1, i, j + 1);
        corner(n + GX + 2, i + 1, j + 1);
        corner(n, i, j);
        corner(n + GX + 2, i + 1, j + 1);
        corner(n + 1, i + 1, j);
      }
    flush();
    project(0, 0, 0);
    const iw = 1600 * zoom, ih = 900 * zoom, x0 = X, y0 = Y, pix = iw / 480;
    if (d.aurora)
      for (let i = 0; i < 7; i++) {
        const x = x0 + iw * (d.aurora[0] + (d.aurora[2] - d.aurora[0]) * frac(rnd(i, 1) + t * (0.006 + 0.01 * rnd(i, 2))));
        const y = y0 + ih * (d.aurora[1] + (d.aurora[3] - d.aurora[1]) * (0.2 + 0.4 * rnd(i, 3)));
        dot(x, y, pix * (60 + 40 * rnd(i, 5)), i % 3 === 0 ? 0x7a6bff : 0x3cffb0, 0.1 * (0.5 + 0.5 * sin(t * (0.4 + rnd(i, 4)) + i)));
      }
    d.water?.forEach((g, i) => {
      const a = sin(t * (0.7 + 1.1 * rnd(i, 61)) + rnd(i, 62) * 6.28);
      if (a <= 0.2) return;
      project(g[0] * 1600 + 5 * sin(t * 0.6 + i), g[1] * 900, 1 / g[2]);
      const w = (zoom * d.focal * (0.5 + 0.5 * rnd(i, 63))) / g[2], h = max(1, w * 0.09);
      quad(glow, X - w / 2, Y - h / 2, w, h, g[3], 0.7 * (a - 0.2));
    });
    for (const a of acts) {
      if (moving) live(a, dt);
      const i0 = min(a.n - 1, floor(a.pos)), f0 = i0 * N, f1 = ((i0 + 1) % a.n) * N, k = a.pos - i0, f = a.f;
      const still = Math.abs(f[f0] - f[f1]) + Math.abs(f[f0 + 1] - f[f1 + 1]) < 0.3;
      const step = still ? max(0, min(1, (k - 0.35) / 0.3)) : k < 0.5 ? 0 : 1;
      project(f[f0] + (f[f1] - f[f0]) * k, f[f0 + 1] + (f[f1 + 1] - f[f0 + 1]) * k, 1 / (f[f0 + 2] + (f[f1 + 2] - f[f0 + 2]) * k));
      [f0, f1].forEach((o, n) => {
        if (f[o + 7] > 0)
          quad(animals, X + (f[o + 3] - f[o]) * zoom, Y + (f[o + 4] - f[o + 1]) * zoom, f[o + 7] * zoom, f[o + 8] * zoom, 0xffffff, min(1, 2 * (n ? step : 1 - step)),
            f[o + 5] / d.atlasW, f[o + 6] / d.atlasH, (f[o + 5] + f[o + 7]) / d.atlasW, (f[o + 6] + f[o + 8]) / d.atlasH);
      });
    }
    d.smoke?.forEach((p, j) => {
      for (let i = 0; i < 9; i++) {
        const life = frac(i / 9 + t * 0.07 + rnd(j, 71));
        project(p[0] * 1600, p[1] * 900, 1 / p[2]);
        const u = (zoom * d.focal) / p[2];
        dot(X + u * (0.9 * life + 0.25 * sin(t * 0.7 + i * 2.1 + life * 5) * life), Y - u * 4.2 * life, u * (0.9 + 2.4 * life), p[3], 0.34 * min(1, life * 8) * (1 - life));
      }
    });
    d.lights?.forEach((l) => {
      at(l[0], l[1]);
      dot(X, Y, pix * 16 * l[3], l[2], 0.2 * (0.8 + 0.2 * sin(t * 0.8 + l[0] * 40)));
    });
    d.fires?.forEach((f) => {
      const fl = 0.75 + 0.15 * sin(t * 9.1) + 0.1 * sin(t * 23.7 + 1);
      at(f[0], f[1]);
      dot(X, Y, pix * 130 * fl * f[3], f[2], 0.13 * fl);
      dot(X, Y + pix * 4, pix * 40 * fl * f[3], 0xffd27a, 0.18 * fl);
    });
    d.twinkle?.forEach((p, i) => {
      const a = (0.5 + 0.5 * sin(t * (1.1 + 2.2 * rnd(i, 21)) + rnd(i, 22) * 6.28)) ** 2;
      at(p[0], p[1]);
      dot(X, Y, pix * 9 * p[3], p[2], 0.5 * a);
      dot(X, Y, pix * 2.4 * min(1, p[3] * 2), 0xffffff, 0.4 * a);
    });
    if (d.snow) {
      const all = d.snow[2] - d.snow[0] > 0.99;
      at(d.snow[0], d.snow[1]);
      const sx = all ? 0 : X, sy = all ? 0 : Y;
      at(d.snow[2], d.snow[3]);
      const ex = all ? W : X, ey = all ? H : Y;
      for (let i = 0; i < 140; i++) {
        const y = sy + (ey - sy) * frac(rnd(i, 42) + t * (0.035 + 0.05 * rnd(i, 41)));
        const x = sx + (ex - sx) * frac(rnd(i, 43) + 0.02 * sin(t * (0.6 + rnd(i, 44)) + i));
        const s = pix * (rnd(i, 45) < 0.3 ? 2 : 1);
        if (x + s <= ex && y + s <= ey) quad(white, x, y, s, s, 0xf2f6ff, 0.55 + 0.4 * rnd(i, 46));
      }
    }
    if (d.petals)
      for (let i = 0; i < 60; i++) {
        const life = frac(rnd(i, 51) + t * (0.03 + 0.03 * rnd(i, 52)));
        const s = pix * (1.5 + rnd(i, 54));
        quad(white, frac(rnd(i, 53) + life * 0.35 + 0.02 * sin(t * 1.3 + i)) * W, -10 + (H + 20) * life, s * 1.4, s, rnd(i, 55) < 0.5 ? 0xf9c8dd : 0xf2a6c6, 0.9);
      }
    flush();
  };

  // ---- running: 30 pictures a second, and none at all while the launcher isn't the window you look at (the game needs the power)
  let frame = 0, last = 0, clock = 20 + random() * 60, stopped = false, first = true;
  const tick = (now: number) => {
    if (stopped) return;
    frame = requestAnimationFrame(tick);
    if (!first && (now - last < 31 || document.hidden || !document.hasFocus())) return;
    const dt = first ? 0 : min(0.1, (now - last) / 1000);
    last = now;
    clock += moving ? dt : 0;
    draw(clock, dt);
    if (first) {
      first = false;
      ready();
    }
  };
  const mouse = (e: MouseEvent) => {
    wantX = e.clientX / window.innerWidth - 0.5;
    wantY = e.clientY / window.innerHeight - 0.5;
  };
  const again = () => {
    if (!stopped && !document.hasFocus()) draw(clock, 0); // resized in the background: fill the new size
  };
  window.addEventListener("mousemove", mouse);
  window.addEventListener("resize", again);
  frame = requestAnimationFrame(tick);
  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    window.removeEventListener("mousemove", mouse);
    window.removeEventListener("resize", again);
    [scene, animals, glow, white].forEach((x) => gl.deleteTexture(x));
    gl.deleteBuffer(vbo);
    gl.deleteProgram(prog);
  };
}
