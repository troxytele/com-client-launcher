import * as THREE from "three";

// A small block world around the player (biomes.py): the cosmetics preview's backgrounds. The same files as in the game.
export const WORLDS = [
  ["meadow", "Meadow"],
  ["cherry", "Cherry Grove"],
  ["taiga", "Snowy Taiga"],
  ["desert", "Desert"],
  ["jungle", "Jungle"],
  ["autumn", "Autumn Woods"],
  ["mushroom", "Mushroom Fields"],
  ["nether", "Nether"],
  ["end", "The End"],
];
let BASE = "/assets/worlds";
export function setWorldBase(b) {
  BASE = b;
}
const UNIT = 16; // skinview3d: 16 units per block, the feet at -16
const FEET = -16;

let list = null; // biomes.json, loaded once
function common() {
  list ||= fetch(`${BASE}/biomes.json`)
    .then((r) => r.json())
    .catch((e) => {
      list = null;
      throw e;
    });
  return list;
}

// The launcher has the player's own Minecraft: it hands over the game's block textures (name -> data URL) and the world
// is built with them. Without it (the website, or no game installed yet) Com Client's own textures are used.
let gameTextures = null;
export function setGameTextures(load) {
  gameTextures = load;
}

const picture = (src) =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error("no picture " + src.slice(0, 60)));
    i.src = src;
  });
function pixels(img, x, y, w, h, to) {
  const c = document.createElement("canvas");
  c.width = c.height = to;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingEnabled = false;
  g.drawImage(img, x, y, w, h, 0, 0, to, to);
  return g.getImageData(0, 0, to, to).data;
}

/** The world's texture sheet: 16 x 8 tiles, each with its edge repeated around it; below, the same tiles in coarse for far away. */
async function sheet(id, tiles) {
  const own = await picture(`${BASE}/${id}_tiles.png`);
  const names = [...new Set(tiles.flat().map((l) => l.name))];
  let game = {};
  if (gameTextures) {
    const got = await Promise.resolve(gameTextures(names)).catch(() => ({}));
    await Promise.all(Object.entries(got || {}).map(async ([n, src]) => (game[n] = await picture(src).catch(() => null))));
  }
  let k = 16; // pixels per tile: higher with a high resolution texture pack
  for (const i of Object.values(game)) if (i) k = Math.max(k, Math.min(64, i.width));
  const cell = k * 2;
  const half = k / 2;
  const W = cell * 16;
  const out = new ImageData(W, W);
  tiles.forEach((layers, t) => {
    let px = null;
    if (layers.length && layers.every((l) => game[l.name])) {
      px = new Uint8ClampedArray(k * k * 4);
      for (const l of layers) {
        const img = game[l.name];
        const d = pixels(img, 0, 0, img.width, img.width, k); // animated ones: the first frame
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 100) continue;
          for (let c = 0; c < 3; c++) px[i + c] = (d[i + c] * l.tint[c]) / 255;
          px[i + 3] = 255;
        }
      }
    } else px = pixels(own, (t % 16) * 16, (t >> 4) * 16, 16, 16, k);
    // coarse copy: 4 x 4
    const lo = new Uint8ClampedArray(px.length);
    const q = k / 4;
    for (let by = 0; by < 4; by++)
      for (let bx = 0; bx < 4; bx++) {
        let a = 0;
        const s = [0, 0, 0];
        for (let y = by * q; y < by * q + q; y++)
          for (let x = bx * q; x < bx * q + q; x++) {
            const i = (y * k + x) * 4;
            if (px[i + 3] < 128) continue;
            a++;
            for (let c = 0; c < 3; c++) s[c] += px[i + c];
          }
        const on = a > q * q * 0.35;
        for (let y = by * q; y < by * q + q; y++)
          for (let x = bx * q; x < bx * q + q; x++) {
            const i = (y * k + x) * 4;
            for (let c = 0; c < 3; c++) lo[i + c] = s[c] / Math.max(1, a);
            lo[i + 3] = on ? 255 : 0;
          }
      }
    [px, lo].forEach((p, h) => {
      const x0 = (t % 16) * cell;
      const y0 = (t >> 4) * cell + (h * W) / 2;
      for (let y = 0; y < cell; y++)
        for (let x = 0; x < cell; x++) {
          const sx = Math.max(0, Math.min(k - 1, x - half));
          const sy = Math.max(0, Math.min(k - 1, y - half));
          const i = (sy * k + sx) * 4;
          out.data.set(p.subarray(i, i + 4), ((y0 + y) * W + x0 + x) * 4);
        }
    });
  });
  const tex = new THREE.DataTexture(out.data, W, W);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

async function read(id) {
  const r = await fetch(`${BASE}/${id}.dat`);
  if (!r.ok) throw new Error("no world " + id);
  let buf = await r.arrayBuffer();
  const h = new Uint8Array(buf, 0, 2);
  if (h[0] === 0x1f && h[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  return new DataView(buf);
}

const SOLID_VERT = `attribute vec2 tuv;attribute vec3 tint;attribute float kind;uniform float time;varying vec2 vUv;varying vec3 vTint;varying float vFog;varying float vFar;varying float vKind;
void main(){vec3 p=position;
if(kind==8.0){float s=sin(time*1.6+p.x*0.05+p.z*0.07);p.x+=s*0.5;p.z+=s*0.35;}
vUv=tuv;vTint=tint;vKind=kind;float r=length(p.xz)/16.0;vFog=kind==2.0?0.28:0.9*smoothstep(24.0,41.0,r)+0.1*step(40.0,r);vec4 v=modelViewMatrix*vec4(p,1.0);vFar=-v.z/16.0;gl_Position=projectionMatrix*v;}`;
const SOLID_FRAG = `uniform sampler2D map;uniform vec3 fog;uniform float opacity;varying vec2 vUv;varying vec3 vTint;varying float vFog;varying float vFar;varying float vKind;
void main(){vec4 a=texture2D(map,vUv),b=texture2D(map,vUv+vec2(0.0,0.5));vec2 w=fwidth(vUv)*512.0;float k=smoothstep(1.2,2.6,max(w.x,w.y));
float al=mix(a.a,b.a,k);if(al<0.5)discard;vec3 c=mix(a.rgb,b.rgb,k)*vTint;gl_FragColor=vec4(mix(c,fog,vFog),opacity);}`;
const SKY_VERT = `varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const SKY_FRAG = `uniform vec3 zen,hor,low;uniform float stars;varying vec3 d;
float h(vec3 p){p=fract(p*vec3(443.897,441.423,437.195));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}
void main(){vec3 n=normalize(d);vec3 c=mix(hor,zen,smoothstep(0.02,0.55,n.y));c=mix(c,low,smoothstep(0.0,0.3,-n.y));
if(stars>0.0){vec3 q=floor(n*90.0);float s=step(0.9965,h(q));c+=s*(0.35+0.65*h(q+3.0))*vec3(0.85,0.8,1.0)*stars;}
gl_FragColor=vec4(c,1.0);}`;
const DUST_VERT = `attribute vec3 tint;attribute float size;uniform float scale;varying vec3 vTint;void main(){vTint=tint;vec4 v=modelViewMatrix*vec4(position,1.0);gl_PointSize=clamp(size*scale/-v.z,1.0,9.0);gl_Position=projectionMatrix*v;}`;
const DUST_FRAG = `varying vec3 vTint;uniform float opacity;void main(){gl_FragColor=vec4(vTint,opacity);}`;

const rgb = (h) => new THREE.Vector3(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);

/** Builds one world. Add `group` next to the player (skinview3d's playerWrapper), call tick(now) every frame. */
export async function makeWorld(id) {
  const [all, d] = await Promise.all([common(), read(id)]);
  const spec = all.biomes.find((b) => b.id === id);
  // the tiles: which of the game's textures each one is, then the quads (see biomes.py)
  let at = 2;
  const text = () => {
    const len = d.getUint16(at);
    let s = "";
    for (let i = 0; i < len; i++) s += String.fromCharCode(d.getUint8(at + 2 + i));
    at += 2 + len;
    return s;
  };
  const tiles = [];
  for (let i = 0; i < d.getUint8(1); i++) {
    const layers = [];
    const many = d.getUint8(at++);
    for (let l = 0; l < many; l++) {
      const name = text();
      text(); // its name in 1.8
      const c = d.getInt32(at);
      at += 4;
      layers.push({ name, tint: [(c >> 16) & 255, (c >> 8) & 255, c & 255] });
    }
    tiles.push(layers);
  }
  const atlas = await sheet(id, tiles);
  const n = d.getInt32(at);
  at += 4;
  const pos = new Float32Array(n * 12);
  const uv = new Float32Array(n * 8);
  const tint = new Float32Array(n * 12);
  const kind = new Float32Array(n * 4);
  const solid = new Uint32Array(n * 6);
  const water = [];
  let s = 0;
  for (let q = 0; q < n; q++) {
    const t = d.getUint16(at);
    at += 2;
    const cell = t & 0xff;
    const flag = t & 0x8000 ? 8 : t & 0x4000 ? 1 : t & 0x2000 ? 2 : 0;
    const cx = (cell % 16) * 32 + 8;
    const cy = Math.floor(cell / 16) * 32 + 8;
    for (let v = 0; v < 4; v++) {
      const i = q * 4 + v;
      pos[i * 3] = (d.getInt16(at) / 64) * UNIT;
      pos[i * 3 + 1] = (d.getInt16(at + 2) / 64) * UNIT;
      pos[i * 3 + 2] = (d.getInt16(at + 4) / 64) * UNIT;
      uv[i * 2] = (cx + d.getUint8(at + 6) / 15) / 512;
      uv[i * 2 + 1] = (cy + d.getUint8(at + 7) / 15) / 512;
      for (let c = 0; c < 3; c++) tint[i * 3 + c] = d.getUint8(at + 8 + c) / 220;
      // plants: only the upper two corners sway
      kind[i] = flag === 8 ? (v === 0 || v === 3 ? 8 : 9) : flag;
      at += 11;
    }
    const b = q * 4;
    // cut each quad along the brighter diagonal, so the soft corner shadows look even
    const sum = (i) => tint[i * 3] + tint[i * 3 + 1] + tint[i * 3 + 2];
    const tri = sum(b) + sum(b + 2) >= sum(b + 1) + sum(b + 3) ? [b, b + 1, b + 2, b, b + 2, b + 3] : [b + 1, b + 2, b + 3, b + 1, b + 3, b];
    if (flag === 1) water.push(...tri);
    else {
      solid.set(tri, s);
      s += 6;
    }
  }
  const attrs = { position: [pos, 3], tuv: [uv, 2], tint: [tint, 3], kind: [kind, 1] };
  const made = [atlas];
  const geo = (index) => {
    const g = new THREE.BufferGeometry();
    for (const [k, [a, w]] of Object.entries(attrs)) g.setAttribute(k, new THREE.BufferAttribute(a, w));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    made.push(g);
    return g;
  };
  const group = new THREE.Group();
  const time = { value: 0 };
  const mat = (opacity) => {
    const m = new THREE.ShaderMaterial({
      vertexShader: SOLID_VERT,
      fragmentShader: SOLID_FRAG,
      uniforms: { map: { value: atlas }, fog: { value: rgb(spec.hor) }, opacity: { value: opacity }, time },
      side: THREE.DoubleSide,
      transparent: opacity < 1,
      depthWrite: opacity === 1,
    });
    made.push(m);
    return m;
  };
  const land = new THREE.Mesh(geo(solid.subarray(0, s)), mat(1));
  land.position.y = FEET;
  land.frustumCulled = false;
  group.add(land);
  if (water.length) {
    const w = new THREE.Mesh(geo(new Uint32Array(water)), mat(0.72));
    w.position.y = FEET;
    w.frustumCulled = false;
    w.renderOrder = 1;
    group.add(w);
  }
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: { zen: { value: rgb(spec.zen) }, hor: { value: rgb(spec.hor) }, low: { value: rgb(spec.low) }, stars: { value: spec.stars } },
    side: THREE.BackSide,
    depthWrite: false,
  });
  const skyGeo = new THREE.SphereGeometry(900, 24, 16);
  made.push(skyMat, skyGeo);
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  group.add(sky);

  // falling petals, snow, embers, fireflies
  let dust = null;
  if (spec.dust) {
    const [what, c0, c1] = spec.dust;
    const N = what === "snow" ? 420 : what === "fall" ? 150 : 90;
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(N * 3);
    const c = new Float32Array(N * 3);
    const z = new Float32Array(N);
    const seed = [];
    for (let i = 0; i < N; i++) {
      seed.push([Math.random(), Math.random(), Math.random(), Math.random()]);
      (i % 2 ? rgb(c0) : rgb(c1)).toArray(c, i * 3);
      z[i] = (what === "fire" || what === "ash" ? 0.035 : 0.055) * (0.7 + 0.6 * Math.random()) * UNIT;
    }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("tint", new THREE.BufferAttribute(c, 3));
    g.setAttribute("size", new THREE.BufferAttribute(z, 1));
    const m = new THREE.ShaderMaterial({ vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, uniforms: { scale: { value: 600 }, opacity: { value: 0.9 } }, transparent: true, depthWrite: false });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    pts.renderOrder = 2;
    pts.onBeforeRender = (r, _s, cam) => {
      const h = r.getRenderTarget() ? r.getRenderTarget().height : r.domElement.height;
      m.uniforms.scale.value = h / 2 / Math.tan(((cam.fov / 2) * Math.PI) / 180);
    };
    group.add(pts);
    made.push(g, m);
    dust = (t) => {
      for (let i = 0; i < N; i++) {
        const [a, b, e, f] = seed[i];
        const R = 13;
        let x = (a - 0.5) * 2 * R;
        let zz = (b - 0.5) * 2 * R;
        let y;
        if (what === "fire") {
          x += Math.sin(t * (0.2 + 0.3 * e) + i) * 1.5;
          zz += Math.cos(t * (0.2 + 0.3 * f) + i * 2) * 1.5;
          y = 0.4 + 3.2 * e + 0.5 * Math.sin(t * (0.5 + f) + i);
        } else {
          const up = what === "ash";
          const k = (e + t * (up ? 0.04 + 0.04 * f : 0.07 + 0.05 * f)) % 1;
          y = up ? k * 9 : 9 * (1 - k);
          x += Math.sin(t * (0.6 + f) + i) * 0.5;
          zz += Math.cos(t * (0.5 + e) + i) * 0.5;
        }
        // not inside the player
        const r = Math.hypot(x, zz);
        if (r < 0.9) {
          x += 1.6;
          zz += 1.6;
        }
        p[i * 3] = x * UNIT;
        p[i * 3 + 1] = FEET + y * UNIT;
        p[i * 3 + 2] = zz * UNIT;
      }
      g.attributes.position.needsUpdate = true;
    };
  }
  return {
    group,
    tick(now) {
      time.value = now / 1000;
      dust?.(now / 1000);
    },
    dispose() {
      for (const m of made) m.dispose();
    },
  };
}

/** Puts a world (or none) around a viewer's player and keeps the camera above the ground. */
export function worldSwitch(viewer) {
  let cur = null;
  let call = 0;
  const free = viewer.controls.maxPolarAngle;
  return {
    async set(id) {
      const mine = ++call;
      let next = null;
      if (id && id !== "none") next = await makeWorld(id);
      if (mine !== call) return next?.dispose();
      if (cur) {
        viewer.playerWrapper.remove(cur.group);
        cur.dispose();
      }
      cur = next;
      if (cur) viewer.playerWrapper.add(cur.group);
      viewer.controls.maxPolarAngle = cur ? 1.72 : free;
      viewer.controls.minPolarAngle = cur ? 0.35 : 0;
    },
    tick(now) {
      cur?.tick(now);
    },
    dispose() {
      call++;
      if (cur) cur.dispose();
      cur = null;
    },
  };
}

const KEY = "cc-world";
const remember = (k, v) => {
  try {
    if (v !== undefined) localStorage.setItem(k, v);
    return localStorage.getItem(k) || "";
  } catch {
    return "";
  }
};
const ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17.5 8.5 9l4 6 2.5-3.5 6 6z"/><path d="M3 20.5h18"/><circle cx="17" cy="6.5" r="2"/></svg>';

/**
 * The background button on a preview: off until it's pressed. It opens a panel with a big picture of every biome next to
 * the preview; pointing at one shows it live, a click keeps it. The choice is remembered.
 * `box` holds the canvas (position: relative). Returns { tick(now), dispose() }.
 */
export function worldPicker(box, viewer) {
  const worlds = worldSwitch(viewer);
  const zoom = viewer.zoom;
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    if (tag === "button") e.type = "button";
    return e;
  };
  let kept = "none"; // what was picked
  let shown = "none"; // what's drawn: the picked one, or the one being pointed at
  let timer = 0;

  const btn = el("button", "world-btn");
  btn.innerHTML = ICON;
  const label = el("span", "", "Background");
  btn.append(label);
  btn.setAttribute("aria-expanded", "false");

  const panel = el("div", "world-panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Background");
  const head = el("div", "world-head");
  const title = el("div");
  title.append(el("b", "", "Background"), el("small", "", "Point at one to try it, click to keep it"));
  const power = el("button", "world-switch");
  power.setAttribute("role", "switch");
  power.title = "Show a background";
  power.append(el("i"));
  head.append(title, power);
  const grid = el("div", "world-grid");
  const cards = WORLDS.map(([id, name]) => {
    const c = el("button", "world-card");
    const i = el("img");
    i.alt = "";
    i.loading = "lazy";
    i.decoding = "async";
    i.src = `${BASE}/${id}.webp`;
    c.append(i, el("span", "", name));
    c.onclick = () => keep(id);
    c.onpointerenter = () => {
      clearTimeout(timer);
      timer = setTimeout(() => draw(id), 160);
    };
    c.onpointerleave = () => {
      clearTimeout(timer);
      timer = setTimeout(() => draw(kept), 260);
    };
    grid.append(c);
    return [id, c];
  });
  panel.append(head, grid);

  async function draw(id) {
    if (id === shown) return;
    shown = id;
    try {
      await worlds.set(id);
      if (shown !== id) return;
      viewer.zoom = id === "none" ? zoom : zoom * 0.84;
      box.classList.toggle("has-world", id !== "none");
    } catch (e) {
      console.warn("world", e);
      if (shown === id && id !== "none") keep("none", false);
    }
  }
  function keep(id, store = true) {
    kept = id;
    for (const [i, c] of cards) {
      c.classList.toggle("on", i === id);
      c.setAttribute("aria-pressed", String(i === id));
    }
    const on = id !== "none";
    btn.classList.toggle("on", on);
    power.classList.toggle("on", on);
    power.setAttribute("aria-checked", String(on));
    if (store) {
      remember(KEY, id);
      if (on) remember(KEY + "-last", id);
    }
    clearTimeout(timer);
    draw(id);
  }
  const known = (id) => (WORLDS.some((w) => w[0] === id) ? id : null);
  power.onclick = () => keep(kept === "none" ? known(remember(KEY + "-last")) || WORLDS[0][0] : "none");

  // beside the preview where there's room, otherwise over its lower part
  function place() {
    const r = box.getBoundingClientRect();
    const right = window.innerWidth - r.right - 28;
    const side = right >= 340;
    const w = side ? Math.min(560, right) : Math.min(560, window.innerWidth - 24);
    panel.style.width = `${w}px`;
    panel.classList.toggle("small", w < 440);
    if (side) {
      const top = Math.max(12, Math.min(r.top, window.innerHeight - 320));
      panel.style.left = `${r.right + 14}px`;
      panel.style.top = `${top}px`;
      panel.style.bottom = "auto";
      panel.style.maxHeight = `${window.innerHeight - top - 12}px`;
    } else {
      panel.style.left = `${Math.max(12, Math.min(r.left, window.innerWidth - w - 12))}px`;
      panel.style.top = "auto";
      panel.style.bottom = "12px";
      panel.style.maxHeight = `${Math.max(220, window.innerHeight * 0.42)}px`;
    }
  }
  const away = (e) => {
    if (!panel.contains(e.target) && !box.contains(e.target)) show(false);
  };
  const key = (e) => {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    show(false);
    btn.focus();
  };
  const scrolled = (e) => {
    if (!panel.contains(e.target)) place();
  };
  function show(open) {
    if (open === panel.isConnected) return;
    btn.setAttribute("aria-expanded", String(open));
    const on = open ? "addEventListener" : "removeEventListener";
    document[on]("pointerdown", away, true);
    document[on]("keydown", key, true);
    window[on]("resize", place);
    window[on]("scroll", scrolled, true);
    if (open) {
      document.body.append(panel);
      place();
    } else {
      panel.remove();
      clearTimeout(timer);
      draw(kept);
    }
  }
  btn.onclick = () => {
    const open = !panel.isConnected;
    show(open);
    if (open && kept === "none") power.onclick();
  };
  box.append(btn);
  keep(known(remember(KEY)) || "none", false);
  return {
    tick: worlds.tick,
    dispose() {
      show(false);
      clearTimeout(timer);
      worlds.dispose();
      btn.remove();
    },
  };
}
