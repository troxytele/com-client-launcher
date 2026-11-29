"use strict";
// The beta homepage's background: a Minecraft night that scrolls by. Three layers of block hills (far ones fade into
// the night), trees, a square moon, twinkling square stars, blocky clouds and fireflies. Everything is drawn from
// 16x16 textures made here, so there is nothing to download.
(() => {
  const cv = document.getElementById("world");
  if (!cv) return;
  const g = cv.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- deterministic noise, so the world is the same every visit and endless to the right
  const hash = (i, s) => {
    let h = (i * 374761393 + s * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const noise = (x, s) => {
    const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f);
    return hash(i, s) * (1 - t) + hash(i + 1, s) * t;
  };

  // ---- 16x16 block textures
  const tile = (paint) => {
    const c = document.createElement("canvas");
    c.width = c.height = 16;
    const x = c.getContext("2d");
    for (let py = 0; py < 16; py++) for (let px = 0; px < 16; px++) {
      const col = paint(px, py, hash(px * 31 + py, 7 + paint.length));
      if (!col) continue;
      x.fillStyle = col;
      x.fillRect(px, py, 1, 1);
    }
    return c;
  };
  const shade = (rgb, k) => `rgb(${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join(",")})`;
  const GRASS = [95, 159, 53], DIRT = [134, 96, 67], STONE = [125, 125, 125], LOG = [102, 81, 50], LEAF = [60, 120, 40];
  const tex = {
    grass: tile((x, y, r) => {
      const edge = 3 + (hash(x, 3) * 2 | 0);
      return y < edge ? shade(GRASS, .8 + r * .35) : shade(DIRT, .75 + r * .4);
    }),
    dirt: tile((x, y, r) => shade(DIRT, .72 + r * .42)),
    stone: tile((x, y, r) => shade(STONE, .7 + r * .4 - (hash(x + y * 5, 9) > .9 ? .2 : 0))),
    log: tile((x, y, r) => shade(LOG, (x % 4 === 0 ? .7 : .9) + r * .25)),
    leaf: tile((x, y, r) => (r > .86 ? null : shade(LEAF, .7 + r * .5))),
  };

  // every texture again, darkened and pushed towards the night blue: one set per layer (far layers fade more)
  const tint = (src, dark, fog) => {
    const c = document.createElement("canvas");
    c.width = c.height = 16;
    const x = c.getContext("2d");
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = "source-atop";
    x.fillStyle = `rgba(7, 9, 22, ${dark})`;
    x.fillRect(0, 0, 16, 16);
    x.fillStyle = `rgba(40, 52, 96, ${fog})`;
    x.fillRect(0, 0, 16, 16);
    return c;
  };
  const LAYERS = [
    { size: 0.55, speed: 5, seed: 11, base: 0.60, amp: 6, scale: 9, dark: 0.55, fog: 0.42, trees: 0 },
    { size: 0.78, speed: 12, seed: 23, base: 0.73, amp: 4, scale: 7, dark: 0.45, fog: 0.22, trees: 0.06 },
    { size: 1.0, speed: 26, seed: 37, base: 0.86, amp: 3, scale: 6, dark: 0.32, fog: 0.06, trees: 0.09 },
  ].map((l) => ({ ...l, t: Object.fromEntries(Object.entries(tex).map(([k, v]) => [k, tint(v, l.dark, l.fog)])) }));

  // ---- sky things
  const stars = Array.from({ length: 140 }, (_, i) => ({ x: hash(i, 1), y: hash(i, 2) * 0.62, s: hash(i, 3) > 0.85 ? 3 : 2, p: hash(i, 4) * 6.28 }));
  const clouds = Array.from({ length: 7 }, (_, i) => ({ x: hash(i, 5), y: 0.08 + hash(i, 6) * 0.25, w: 5 + (hash(i, 7) * 7 | 0), seed: i }));
  const flies = Array.from({ length: 26 }, (_, i) => ({ x: hash(i, 8), y: 0.6 + hash(i, 9) * 0.35, p: hash(i, 10) * 6.28 }));

  let W = 0, H = 0, B = 32, dpr = 1;
  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = cv.clientWidth;
    H = cv.clientHeight;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingEnabled = false;
    B = Math.max(22, Math.round(H / 20)); // block size of the nearest layer
  };
  addEventListener("resize", resize);
  resize();

  function sky(t) {
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, "#05060d");
    grd.addColorStop(0.55, "#0d1226");
    grd.addColorStop(1, "#1b2346");
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    for (const s of stars) {
      g.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.3 + s.p));
      g.fillStyle = "#fff";
      g.fillRect(Math.round(s.x * W), Math.round(s.y * H), s.s, s.s);
    }
    g.globalAlpha = 1;
    // the moon: a square with a soft glow and a few darker pixels
    const m = Math.round(B * 2.2), mx = Math.round(W * 0.8), my = Math.round(H * 0.14);
    const glow = g.createRadialGradient(mx + m / 2, my + m / 2, m * 0.3, mx + m / 2, my + m / 2, m * 2.4);
    glow.addColorStop(0, "rgba(220,230,255,.18)");
    glow.addColorStop(1, "rgba(220,230,255,0)");
    g.fillStyle = glow;
    g.fillRect(mx - m * 2, my - m * 2, m * 5, m * 5);
    g.fillStyle = "#e9edf7";
    g.fillRect(mx, my, m, m);
    g.fillStyle = "#c9cfdf";
    const px = m / 8;
    for (const [a, b] of [[1, 1], [2, 1], [5, 2], [5, 3], [2, 5], [3, 5], [6, 6], [1, 4]]) g.fillRect(mx + a * px, my + b * px, px, px);
    // blocky clouds drifting left
    g.fillStyle = "rgba(255,255,255,.07)";
    const cb = Math.round(B * 0.9);
    for (const c of clouds) {
      const span = W + c.w * cb * 2;
      const x = ((c.x * span - t * 8) % span + span) % span - c.w * cb;
      const y = Math.round(c.y * H);
      for (let i = 0; i < c.w; i++) {
        const h = hash(i, c.seed + 40) > 0.5 ? 2 : 1;
        g.fillRect(Math.round(x + i * cb), y - (h - 1) * cb * 0.5, cb, cb * 0.5 * h + cb * 0.5);
      }
    }
  }

  function layer(l, t) {
    const b = Math.round(B * l.size);
    const off = t * l.speed;
    const first = Math.floor(off / b) - 1;
    const shift = -(off % b) - b;
    const cols = Math.ceil(W / b) + 3;
    const rows = Math.ceil(H / b) + 1;
    const top = (col) => {
      const n = noise(col / l.scale, l.seed) + 0.5 * noise(col / (l.scale * 0.4), l.seed + 1);
      return Math.round((H * l.base) / b - n * l.amp * 0.66);
    };
    for (let i = 0; i < cols; i++) {
      const col = first + i;
      const x = Math.round(shift + i * b);
      const y0 = top(col);
      for (let r = y0; r < rows; r++) {
        const depth = r - y0;
        const t2 = depth === 0 ? l.t.grass : depth < 3 + (hash(col, 2) * 2 | 0) ? l.t.dirt : l.t.stone;
        g.drawImage(t2, x, r * b, b, b);
      }
      // a tree now and then (not two side by side)
      if (l.trees && hash(col, l.seed + 5) < l.trees && hash(col - 1, l.seed + 5) >= l.trees) {
        const h = 4 + (hash(col, l.seed + 6) * 2 | 0);
        for (let k = 1; k <= h; k++) g.drawImage(l.t.log, x, (y0 - k) * b, b, b);
        for (let dy = -h - 1; dy <= -h + 2; dy++) {
          const reach = dy <= -h ? 1 : 2;
          for (let dx = -reach; dx <= reach; dx++) {
            if (dx === 0 && dy > -h) continue;
            if (Math.abs(dx) === reach && hash(col * 7 + dx, dy + 50) > 0.6) continue;
            g.drawImage(l.t.leaf, x + dx * b, (y0 + dy) * b, b, b);
          }
        }
      }
    }
  }

  function fireflies(t) {
    for (const f of flies) {
      const x = ((f.x * W - t * 10 + Math.sin(t * 0.7 + f.p) * 30) % W + W) % W;
      const y = f.y * H + Math.sin(t * 0.9 + f.p * 2) * 18;
      const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.2 + f.p));
      g.fillStyle = `rgba(214,255,140,${a * 0.18})`;
      g.fillRect(x - 4, y - 4, 10, 10);
      g.fillStyle = `rgba(230,255,170,${a})`;
      g.fillRect(x, y, 3, 3);
    }
  }

  const start = performance.now();
  function frame(now) {
    const t = still ? 40 : (now - start) / 1000 + 40;
    sky(t);
    for (const l of LAYERS) layer(l, t);
    fireflies(t);
    if (!still) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if (still) addEventListener("resize", () => requestAnimationFrame(frame));
})();
