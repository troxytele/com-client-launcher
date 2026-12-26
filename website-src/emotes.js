import * as THREE from "three";

// The game's emotes on a skinview3d player, frame for frame: the keyframed ones (elbows, knees and a bending torso, like
// EmoteRig.java), the flex ones with their props (baked from the game's own code) and the simple poses.
let BASE = "/emotes";
export function setEmoteBase(b) {
  BASE = b;
}
const PI = Math.PI;
const PARTS = ["head", "body", "rightArm", "leftArm", "rightLeg", "leftLeg"];
const PIVOT = { head: [0, 0, 0], body: [0, 0, 0], rightArm: [-5, 2, 0], leftArm: [5, 2, 0], rightLeg: [-1.9, 12, 0.1], leftLeg: [1.9, 12, 0.1] };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (x) => ((x = clamp(x, 0, 1)), x * x * (3 - 2 * x));
const poses = () => window.CCEmotes;

// ---------------------------------------------------------------- keyframes (EmotecraftJsonReader.java)
const CH = ["x", "y", "z", "pitch", "yaw", "roll", "bend", "scale", "spread", "hold"];
const SCALE = ["scaleX", "scaleY", "scaleZ"];
const bounce = (d) => {
  const n = 7.5625, k = 2.75;
  if (d < 1 / k) return n * d * d;
  if (d < 2 / k) return n * (d -= 1.5 / k) * d + 0.75;
  if (d < 2.5 / k) return n * (d -= 2.25 / k) * d + 0.9375;
  return n * (d -= 2.625 / k) * d + 0.984375;
};
const IN = {
  sine: (d) => 1 - Math.cos((d * PI) / 2), quad: (d) => d * d, cubic: (d) => d ** 3, quart: (d) => d ** 4, quint: (d) => d ** 5,
  expo: (d) => (d === 0 ? 0 : 2 ** (10 * d - 10)), circ: (d) => 1 - Math.sqrt(1 - d * d), back: (d) => 2.70158 * d ** 3 - 1.70158 * d * d,
  elastic: (d) => (d === 0 || d === 1 ? d : -(2 ** (10 * d - 10)) * Math.sin((d * 10 - 10.75) * ((2 * PI) / 3))), bounce: (d) => 1 - bounce(1 - d),
};
function easing(name = "linear") {
  const n = name.toLowerCase().replace(/_/g, "");
  if (n === "constant" || n === "step") return () => 0;
  const m = /^ease(inout|in|out)(\w+)$/.exec(n);
  const f = m && IN[m[2]];
  if (!f) return (d) => d;
  if (m[1] === "in") return f;
  if (m[1] === "out") return (d) => 1 - f(1 - d);
  return (d) => (d < 0.5 ? f(2 * d) / 2 : 1 - f(2 - 2 * d) / 2);
}

function keyframes(json) {
  const e = json.emote;
  const ver = json.version ?? 1;
  const loop = !!e.isLoop && e.returnTick !== undefined;
  const back = loop ? e.returnTick : 0;
  const end = e.endTick;
  const begin = e.beginTick ?? 0;
  const deg = e.degrees !== false;
  const part = (n) => (n === "torso" ? (ver < 3 ? "whole" : "body") : n === "body" ? "whole" : PIVOT[n] || n === "prop" ? n : null);
  const tracks = {}; // "part.channel" -> { rest, keys }
  for (const m of e.moves) {
    const ease = easing(m.easing);
    for (const [name, vals] of Object.entries(m)) {
      if (typeof vals !== "object") continue;
      const p = part(name);
      if (!p) continue;
      for (const [k, raw] of Object.entries(vals)) {
        let c = CH.indexOf(k);
        if (p === "whole" && SCALE.includes(k)) c = 7 + SCALE.indexOf(k);
        if (c < 0 || (c >= 7 && p !== "prop" && p !== "whole")) continue;
        const angle = (c >= 3 && c <= 6) || (c === 8 && p === "prop");
        const v = angle && deg ? (raw * PI) / 180 : raw;
        const leave = angle && m.turn ? v + 2 * PI * m.turn : v;
        const t = (tracks[`${p}.${c}`] ||= { rest: c < 3 ? (PIVOT[p]?.[c] ?? 0) : c === 7 || (p === "whole" && c > 7) ? 1 : 0, keys: [] });
        const same = t.keys.find((q) => q.tick === m.tick);
        if (same) Object.assign(same, { leave, ease });
        else t.keys.push({ tick: m.tick, arrive: v, leave, ease });
      }
    }
  }
  for (const t of Object.values(tracks)) t.keys.sort((a, b) => a.tick - b.tick);
  const span = end - back + 1;
  function value(t, tick, f, wrapped) {
    const ok = (q) => !loop || q.tick <= end;
    let a = null, b = null, ta = begin, tb = 0;
    for (const q of t.keys) {
      if (!ok(q)) continue;
      if (q.tick <= tick && (!wrapped || q.tick >= back)) (a = q), (ta = q.tick);
      if (q.tick > tick && !b) (b = q), (tb = q.tick);
    }
    const inLoop = t.keys.filter((q) => q.tick >= back && q.tick <= end);
    if (loop && !a && wrapped && inLoop.length) (a = inLoop[inLoop.length - 1]), (ta = a.tick - span);
    if (loop && !b && inLoop.length) (b = inLoop[0]), (tb = b.tick + span);
    const from = a ? a.leave : t.rest;
    if (!b || tb <= ta) return from;
    const ease = e.easeBeforeKeyframe ? b.ease : a ? a.ease : (d) => d;
    return from + (b.arrive - from) * ease(clamp((tick + f - ta) / (tb - ta), 0, 1));
  }
  return {
    // one round of the preview: the intro plus the loop, at least two and a half seconds
    seconds: (loop ? end + 1 : (e.stopTick ?? end)) / 20,
    loopFrom: loop ? back / 20 : -1,
    loopLen: span / 20,
    hidden: (json.comclient_hide || []).map(part),
    noodle: !!json.comclient_noodle,
    bursts: (json.comclient_particles || []).map((b) => ({ t: b.tick / 20, count: b.count ?? 5, part: b.part || "head" })),
    sample(sec) {
      const ticks = Math.max(0, sec * 20);
      const t0 = Math.floor(ticks);
      const wrapped = loop && t0 > end;
      const tick = wrapped ? back + ((t0 - end - 1) % span) : t0;
      const get = (p, c) => {
        const t = tracks[`${p}.${c}`];
        return t ? value(t, tick, ticks - t0, wrapped) : NaN;
      };
      const w = smooth((sec * 20) / 3);
      const or = (v, d) => (Number.isNaN(v) ? d : d + (v - d) * w);
      const s = { parts: {}, bend: {}, whole: null, prop: null, cycle: (tick + ticks - t0 - back) / span };
      for (const p of PARTS) {
        s.parts[p] = [0, 1, 2, 3, 4, 5].map((c) => or(get(p, c), c < 3 ? PIVOT[p][c] : 0));
        s.bend[p] = p === "head" ? 0 : or(get(p, 6), 0);
      }
      s.whole = [0, 1, 2, 3, 4, 5, 7, 8, 9].map((c) => or(get("whole", c), c > 6 ? 1 : 0));
      s.prop = [0, 1, 2, 3, 4, 5, 7, 8].map((c) => (Number.isNaN(get("prop", c)) ? (c === 7 ? 1 : 0) : get("prop", c)));
      s.weight = w;
      s.tick = tick + ticks - t0;
      return s;
    },
  };
}

// ---------------------------------------------------------------- the player's boxes, folded in the middle
function box(x0, y0, z0, w, h, d, u, v, r0, r1, grow, top, bottom) {
  const x1 = x0 - grow, x2 = x0 + w + grow, z1 = z0 - grow, z2 = z0 + d + grow;
  const y1 = y0 + r0 - (r0 === 0 ? grow : 0), y2 = y0 + r1 + (r1 === h ? grow : 0);
  const f4 = u, f5 = u + d, f6 = u + d + w, f7 = f6 + w, f8 = f6 + d, f9 = f8 + w, a = v, b = v + d, V1 = b + r0, V2 = b + r1;
  const P = [], T = [], N = [];
  const quad = (n, ...c) => {
    const [p, q, r, s] = c;
    for (const k of [p, q, r, p, r, s]) P.push(k[0], k[1], k[2]), T.push(k[3] / 64, 1 - k[4] / 64), N.push(...n);
  };
  if (top && r0 === 0) quad([0, -1, 0], [x2, y1, z2, f6, a], [x1, y1, z2, f5, a], [x1, y1, z1, f5, b], [x2, y1, z1, f6, b]);
  if (bottom && r1 === h) quad([0, 1, 0], [x2, y2, z1, f7, b], [x1, y2, z1, f6, b], [x1, y2, z2, f6, a], [x2, y2, z2, f7, a]);
  quad([-1, 0, 0], [x1, y1, z1, f5, V1], [x1, y1, z2, f4, V1], [x1, y2, z2, f4, V2], [x1, y2, z1, f5, V2]);
  quad([0, 0, -1], [x2, y1, z1, f6, V1], [x1, y1, z1, f5, V1], [x1, y2, z1, f5, V2], [x2, y2, z1, f6, V2]);
  quad([1, 0, 0], [x2, y1, z2, f8, V1], [x2, y1, z1, f6, V1], [x2, y2, z1, f6, V2], [x2, y2, z2, f8, V2]);
  quad([0, 0, 1], [x1, y1, z2, f9, V1], [x2, y1, z2, f8, V1], [x2, y2, z2, f8, V2], [x1, y2, z2, f9, V2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(T, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  return g;
}

/** Half the bend as a tangent; past 150 degrees nothing changes any more. */
const jointOf = (bend) => Math.tan(Math.max(-1.3, Math.min(1.3, bend / 2)));

/**
 * The four sides of one half of a bent limb (EmoteRig.bentSides in the game). Plain boxes are open on the outside of the
 * bend and run into each other on the inside. Here the inside ends on the middle of the angle and the outside goes on
 * until the halves meet; sharp bends get a flat cap. The skin's pixels stay where they are.
 * Returns set(joint): writes the shape for that bend into the geometry, only when it changed.
 */
const BENT = 14 * 6;
function bentBox(x0, y0, z0, w, h, d, u, v, r0, r1, grow) {
  const x1 = x0 - grow, x2 = x0 + w + grow, z1 = z0 - grow, z2 = z0 + d + grow, lower = r0 !== 0;
  const cut = y0 + (lower ? r0 : r1), end = lower ? y0 + r1 + (r1 === h ? grow : 0) : y0 + r0 - (r0 === 0 ? grow : 0);
  const f4 = u, f5 = u + d, f6 = u + d + w, f7 = f6 + w, f8 = f6 + d, f9 = f8 + w, a = v, b = v + d, row = b;
  const P = new Float32Array(BENT * 3), T = new Float32Array(BENT * 2), N = new Float32Array(BENT * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(P, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(T, 2));
  g.setAttribute("normal", new THREE.BufferAttribute(N, 3));
  let n = 0, last = null;
  const quad = (nx, ny, nz, p, q, r, s) => {
    for (const k of [p, q, r, p, r, s]) {
      P.set([k[0], k[1], k[2]], n * 3), T.set([k[3] / 64, 1 - k[4] / 64], n * 2), N.set([nx, ny, nz], n * 3);
      n++;
    }
  };
  // how far the cut moves at depth z: onto the middle of the angle, outwards at most as far as the limb is deep
  const moved = (z, j) => {
    const k = lower ? z * j : -z * j, out = lower ? k < 0 : k > 0, most = out ? Math.abs(z) : 5.5;
    return Math.max(-most, Math.min(most, k));
  };
  const strip = (turn, ny, nz, ya, za, yb, zb, ul, ur, V) =>
    turn ? quad(0, ny, nz, [x2, ya, za, ur, V], [x1, ya, za, ul, V], [x1, yb, zb, ul, V], [x2, yb, zb, ur, V])
      : quad(0, ny, nz, [x2, yb, zb, ur, V], [x1, yb, zb, ul, V], [x1, ya, za, ul, V], [x2, ya, za, ur, V]);
  const side = (turn, nx, x, ya, za, yb, zb, u0, u1, V) =>
    turn ? quad(nx, 0, 0, [x, cut, 0, u0, V], [x, yb, zb, u1, V], [x, ya, za, u1, V], [x, cut, 0, u0, V])
      : quad(nx, 0, 0, [x, cut, 0, u0, V], [x, ya, za, u1, V], [x, yb, zb, u1, V], [x, cut, 0, u0, V]);
  const set = (j) => {
    if (last !== null && Math.abs(j - last) < 1e-4) return;
    last = j;
    n = 0;
    if (lower) quad(0, 1, 0, [x2, end, z1, f7, b], [x1, end, z1, f6, b], [x1, end, z2, f6, a], [x2, end, z2, f7, a]);
    else quad(0, -1, 0, [x2, end, z2, f6, a], [x1, end, z2, f5, a], [x1, end, z1, f5, b], [x2, end, z1, f6, b]);
    const VE = row + (lower ? r1 : r0), VM = row + cut - y0, d1 = moved(z1, j), d2 = moved(z2, j);
    const o1 = lower ? d1 < 0 : d1 > 0, o2 = lower ? d2 < 0 : d2 > 0, c1 = o1 ? cut : cut + d1, c2 = o2 ? cut : cut + d2;
    const V1 = VM + c1 - cut, V2 = VM + c2 - cut, V = VM + (lower ? 0.5 : -0.5), fw = (f4 + f5) / 2, fe = (f6 + f8) / 2;
    if (lower) {
      quad(-1, 0, 0, [x1, c1, z1, f5, V1], [x1, cut, 0, fw, VM], [x1, end, 0, fw, VE], [x1, end, z1, f5, VE]);
      quad(-1, 0, 0, [x1, cut, 0, fw, VM], [x1, c2, z2, f4, V2], [x1, end, z2, f4, VE], [x1, end, 0, fw, VE]);
      quad(0, 0, -1, [x2, c1, z1, f6, V1], [x1, c1, z1, f5, V1], [x1, end, z1, f5, VE], [x2, end, z1, f6, VE]);
      quad(1, 0, 0, [x2, c2, z2, f8, V2], [x2, cut, 0, fe, VM], [x2, end, 0, fe, VE], [x2, end, z2, f8, VE]);
      quad(1, 0, 0, [x2, cut, 0, fe, VM], [x2, c1, z1, f6, V1], [x2, end, z1, f6, VE], [x2, end, 0, fe, VE]);
      quad(0, 0, 1, [x1, c2, z2, f9, V2], [x2, c2, z2, f8, V2], [x2, end, z2, f8, VE], [x1, end, z2, f9, VE]);
    } else {
      quad(-1, 0, 0, [x1, end, z1, f5, VE], [x1, end, 0, fw, VE], [x1, cut, 0, fw, VM], [x1, c1, z1, f5, V1]);
      quad(-1, 0, 0, [x1, end, 0, fw, VE], [x1, end, z2, f4, VE], [x1, c2, z2, f4, V2], [x1, cut, 0, fw, VM]);
      quad(0, 0, -1, [x2, end, z1, f6, VE], [x1, end, z1, f5, VE], [x1, c1, z1, f5, V1], [x2, c1, z1, f6, V1]);
      quad(1, 0, 0, [x2, end, z2, f8, VE], [x2, end, 0, fe, VE], [x2, cut, 0, fe, VM], [x2, c2, z2, f8, V2]);
      quad(1, 0, 0, [x2, end, 0, fe, VE], [x2, end, z1, f6, VE], [x2, c1, z1, f6, V1], [x2, cut, 0, fe, VM]);
      quad(0, 0, 1, [x1, end, z2, f9, VE], [x2, end, z2, f8, VE], [x2, c2, z2, f8, V2], [x1, c2, z2, f9, V2]);
    }
    if (o1 || o2) {
      // the part past the cut: its outer face, its two sides, and the cap when the halves don't meet by themselves
      const front = o1, turn = lower === front, z = front ? z1 : z2, out = front ? d1 : d2, c = cut + out;
      const ul = front ? f5 : f9, ur = front ? f6 : f8, uw = front ? f5 : f4, ue = front ? f6 : f8;
      strip(turn, 0, front ? -1 : 1, c, z, cut, z, ul, ur, V);
      side(!turn, -1, x1, cut, z, c, z, fw, uw, V);
      side(turn, 1, x2, cut, z, c, z, fe, ue, V);
      if (Math.abs(j) > 1) {
        const dy = lower ? j : -j, l = Math.sqrt(1 + dy * dy), k = (out * dy + z) / l, my = cut + (k * dy) / l, mz = k / l;
        strip(turn, lower ? -0.7 : 0.7, front ? -0.7 : 0.7, my, mz, c, z, ul, ur, V);
        side(!turn, -1, x1, c, z, my, mz, fw, uw, V);
        side(turn, 1, x2, c, z, my, mz, fe, ue, V);
      }
    }
    g.setDrawRange(0, n);
    for (const k of ["position", "uv", "normal"]) g.attributes[k].needsUpdate = true;
  };
  set(0);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + w / 2, y0 + h / 2, 0), h);
  return { g, set };
}

/**
 * Noodle Arms (EmoteRig.noodle in the game): an arm of many short pieces, a wave runs through it. The shoulder and the hand
 * keep their size, what is between them gets long. set(sine and cosine of the wave, how long 0..1, the elbow's bend).
 */
const NOODLE = 16;
function noodle(x0, w, u, v, grow, left) {
  const quads = NOODLE * 4 + 2, P = new Float32Array(quads * 18), N = new Float32Array(quads * 18), T = new Float32Array(quads * 12);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(P, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(T, 2));
  g.setAttribute("normal", new THREE.BufferAttribute(N, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60);
  const x1 = x0 - grow, x2 = x0 + w + grow, z1 = -2 - grow, z2 = 2 + grow, d = 4, f4 = u, f5 = u + d, f6 = f5 + w, f7 = f6 + w, f8 = f6 + d, f9 = f8 + w, b = v + d;
  const rows = Array.from({ length: NOODLE + 1 }, (_, k) => (k === 0 ? 0 : k === NOODLE ? 12 : 3 + ((k - 1) * 6) / (NOODLE - 2)));
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const set = (sin, cos, k, bend) => {
    if (left) (sin = -sin), (cos = -cos);
    const rings = [], turns = [];
    p.set(0, -2 - grow, 0);
    q.identity();
    for (let i = 0; i <= NOODLE; i++) {
      rings.push([[x1, z1], [x2, z1], [x2, z2], [x1, z2]].map(([x, z]) => new THREE.Vector3(x, 0, z).applyQuaternion(q).add(p)));
      turns.push(q.clone());
      if (i === NOODLE) break;
      const row = rows[i + 1] - rows[i], end = i === 0 || i === NOODLE - 1;
      p.add(new THREE.Vector3(0, end ? row + grow : row * (1 + 3.2 * k), 0).applyQuaternion(q));
      const a = (i * 2 * PI * 1.45) / NOODLE, m = k * Math.sqrt((i + 1) / NOODLE);
      q.multiply(new THREE.Quaternion().setFromEuler(e.set(bend / NOODLE + 0.48 * m * (Math.sin(a) * cos - Math.cos(a) * sin), 0, (left ? -1 : 1) * 0.42 * m * (Math.cos(a) * cos + Math.sin(a) * sin))));
    }
    let n = 0;
    const quad = (t, nx, ny, nz, ...c) => {
      const o = new THREE.Vector3(nx, ny, nz).applyQuaternion(t);
      for (const i of [0, 1, 2, 0, 2, 3]) {
        const [r, a, b2] = c[i];
        P.set([r.x, r.y, r.z], n * 3), N.set([o.x, o.y, o.z], n * 3), T.set([a / 64, 1 - b2 / 64], n * 2);
        n++;
      }
    };
    const A = rings[0], Z = rings[NOODLE];
    quad(turns[0], 0, -1, 0, [A[2], f6, v], [A[3], f5, v], [A[0], f5, b], [A[1], f6, b]);
    quad(turns[NOODLE], 0, 1, 0, [Z[1], f7, b], [Z[0], f6, b], [Z[3], f6, v], [Z[2], f7, v]);
    for (let i = 0; i < NOODLE; i++) {
      const [a, c, t] = [rings[i], rings[i + 1], turns[i]], V1 = b + rows[i], V2 = b + rows[i + 1];
      quad(t, -1, 0, 0, [a[0], f5, V1], [a[3], f4, V1], [c[3], f4, V2], [c[0], f5, V2]);
      quad(t, 0, 0, -1, [a[1], f6, V1], [a[0], f5, V1], [c[0], f5, V2], [c[1], f6, V2]);
      quad(t, 1, 0, 0, [a[2], f8, V1], [a[1], f6, V1], [c[1], f6, V2], [c[2], f8, V2]);
      quad(t, 0, 0, 1, [a[3], f9, V1], [a[2], f8, V1], [c[2], f8, V2], [c[3], f9, V2]);
    }
    g.boundingBox = null;
    for (const k2 of ["position", "uv", "normal"]) g.attributes[k2].needsUpdate = true;
  };
  return { g, set };
}

const M = () => new THREE.Matrix4();
const move = (x, y, z) => M().makeTranslation(x, y, z);
const turn = (p, y, r) => M().makeRotationFromEuler(new THREE.Euler(p, y, r, "ZYX"));
const partM = (v) => move(v[0], v[1], v[2]).multiply(turn(v[3], v[4], v[5]));
const fold = (at, a) => move(0, at, 0).multiply(M().makeRotationX(a)).multiply(move(0, -at, 0));
const FLIP = M().makeRotationX(PI); // the game's model space (+y down, front at -z) <-> three.js

/** The bendable copy of the skin. Goes into the player's `skin` group; the real parts are only moved (hats hang on them). */
function makeRig(player) {
  const skin = player.skin;
  const slim = skin.modelType === "slim";
  const map = skin.map;
  const inner = new THREE.MeshStandardMaterial({ map, side: THREE.FrontSide });
  const outer = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, transparent: true, alphaTest: 0.1 });
  const root = new THREE.Group();
  root.matrixAutoUpdate = false;
  root.matrix.copy(FLIP);
  const w = slim ? 3 : 4;
  const DEF = {
    head: [-4, -8, -4, 8, 8, 8, 0, 0, 32, 0, 0.5],
    body: [-4, 0, -2, 8, 12, 4, 16, 16, 16, 32, 0.25],
    rightArm: [slim ? -2 : -3, -2, -2, w, 12, 4, 40, 16, 40, 32, 0.25],
    leftArm: [-1, -2, -2, w, 12, 4, 32, 48, 48, 48, 0.25],
    rightLeg: [-2, 0, -2, 4, 12, 4, 0, 16, 0, 32, 0.25],
    leftLeg: [-2, 0, -2, 4, 12, 4, 16, 48, 0, 48, 0.25],
  };
  const made = {};
  for (const p of PARTS) {
    const [x, y, z, bw, bh, bd, u, v, lu, lv, g] = DEF[p];
    const half = (r0, r1, top, bottom) => {
      const o = new THREE.Group();
      o.matrixAutoUpdate = false;
      const whole = r0 === 0 && r1 === bh;
      const A = whole ? { g: box(x, y, z, bw, bh, bd, u, v, r0, r1, 0, top, bottom) } : bentBox(x, y, z, bw, bh, bd, u, v, r0, r1, 0);
      const B = whole ? { g: box(x, y, z, bw, bh, bd, lu, lv, r0, r1, g, top, bottom) } : bentBox(x, y, z, bw, bh, bd, lu, lv, r0, r1, g);
      const a = new THREE.Mesh(A.g, inner);
      const b = new THREE.Mesh(B.g, outer);
      o.userData.bend = (j) => (A.set?.(j), B.set?.(j));
      b.renderOrder = 1;
      o.add(a, b);
      root.add(o);
      return o;
    };
    made[p] = p === "head" ? [half(0, 8, true, true)] : [half(0, 6, true, true), half(6, 12, true, true)];
  }
  const long = {}; // Noodle Arms
  const stretch = (p) => {
    if (long[p]) return long[p];
    const [x, , , bw, , , u, v, lu, lv, g] = DEF[p], o = new THREE.Group();
    const A = noodle(x, bw, u, v, 0, p === "leftArm"), B = noodle(x, bw, lu, lv, g, p === "leftArm");
    const b = new THREE.Mesh(B.g, outer);
    b.renderOrder = 1;
    o.matrixAutoUpdate = false;
    o.add(new THREE.Mesh(A.g, inner), b);
    root.add(o);
    return (long[p] = { o, set: (...n) => (A.set(...n), B.set(...n)) });
  };
  const upper = M(); // what the torso's fold does to the head and the arms
  return {
    root,
    arm: { rightArm: M(), leftArm: M() },
    /** s: parts (6 numbers each), bend; hidden: parts that aren't drawn. Moves the real parts along. */
    apply(s, hidden, noodles) {
      if (inner.map !== skin.map) {
        inner.map = outer.map = skin.map; // another skin was loaded
        inner.needsUpdate = outer.needsUpdate = true;
      }
      const body = partM(s.parts.body);
      const f = fold(6, s.bend.body || 0);
      const folded = body.clone().multiply(f);
      upper.copy(folded).multiply(body.clone().invert());
      for (const p of PARTS) {
        const top = p === "body" ? folded : p.endsWith("Leg") ? partM(s.parts[p]) : upper.clone().multiply(partM(s.parts[p]));
        const [a, b] = made[p];
        if (b) {
          const j = jointOf(p === "body" ? -(s.bend.body || 0) : s.bend[p] || 0); // of the torso the lower half stays, the upper one turns
          a.userData.bend(j);
          b.userData.bend(j);
        }
        a.matrix.copy(top);
        if (b) b.matrix.copy(p === "body" ? body : top.clone().multiply(fold(p.endsWith("Arm") ? 4 : 6, s.bend[p] || 0)));
        const show = !hidden.includes(p);
        a.visible = show;
        if (b) b.visible = show;
        if (noodles && p.endsWith("Arm")) {
          const n = stretch(p);
          n.o.matrix.copy(top);
          n.set(s.prop[0], s.prop[1], s.prop[7 - 1] * s.weight, s.bend[p] || 0);
          a.visible = b.visible = false;
        }
        if (this.arm[p]) this.arm[p].copy(top);
        const real = skin[p];
        real.matrixAutoUpdate = false;
        real.matrix.copy(FLIP).multiply(top).multiply(FLIP);
        if (p === "body") real.matrix.multiply(move(0, -6, 0));
      }
    },
    dispose() {
      root.traverse((o) => o.geometry?.dispose());
      inner.dispose();
      outer.dispose();
    },
  };
}

// ---------------------------------------------------------------- props
const textures = new Map();
function texture(name) {
  if (!textures.has(name)) {
    const t = new THREE.TextureLoader().load(`${BASE}/tex/${name}.png`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;
    t.magFilter = THREE.NearestFilter;
    textures.set(name, t);
  }
  return textures.get(name);
}
async function unzip(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error("no " + url);
  const buf = await r.arrayBuffer();
  const h = new Uint8Array(buf, 0, 2);
  if (h[0] !== 0x1f || h[1] !== 0x8b) return JSON.parse(new TextDecoder().decode(buf));
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
}
const col = new THREE.Color();
/** quads: x, y, z (1/2000 block), rgb, alpha, uv for each corner */
function quads(v) {
  const n = v.length / 24;
  const P = new Float32Array(n * 18), C = new Float32Array(n * 24), T = new Float32Array(n * 12);
  let a = 0, c = 0, t = 0;
  for (let q = 0; q < n; q++)
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const i = (q * 4 + k) * 6;
      P[a++] = v[i] / 2000;
      P[a++] = v[i + 1] / 2000;
      P[a++] = v[i + 2] / 2000;
      col.setHex(v[i + 3]);
      C[c++] = col.r;
      C[c++] = col.g;
      C[c++] = col.b;
      C[c++] = v[i + 4] / 255;
      T[t++] = Math.floor(v[i + 5] / 1001) / 1000;
      T[t++] = (v[i + 5] % 1001) / 1000;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(P, 3));
  g.setAttribute("color", new THREE.BufferAttribute(C, 4));
  g.setAttribute("uv", new THREE.BufferAttribute(T, 2));
  g.computeVertexNormals();
  return g;
}
function propMaterial(kind, made) {
  const [layer, path] = kind.split("|");
  const name = path.split("/").pop().replace(".png", "");
  const map = name === "white" ? null : texture(name);
  const glow = layer.endsWith("Emissive");
  const see = layer !== "entityCutoutNoCull";
  const m = new (glow ? THREE.MeshBasicMaterial : THREE.MeshStandardMaterial)({ map, vertexColors: true, side: THREE.DoubleSide, transparent: see, depthWrite: !see, alphaTest: see ? 0 : 0.1 });
  made.push(m);
  return m;
}

/** The props of a flex emote, one step per frame. The group is in blocks: feet at 0, +y up, +z forward. */
function flexProps(fx) {
  const group = new THREE.Group();
  group.scale.setScalar(16);
  group.position.y = -16;
  const made = [];
  const mats = {};
  const geo = [];
  const pool = [];
  return {
    group,
    show(i) {
      const f = fx.frames[i % fx.frames.length];
      f.g.forEach((d, k) => {
        const id = d[0];
        const m = (pool[k] ||= group.add(new THREE.Mesh()).children[group.children.length - 1]);
        if (!geo[id]) made.push((geo[id] = quads(fx.meshes[id].v)));
        const kind = fx.meshes[id].k;
        m.geometry = geo[id];
        m.material = mats[kind] ||= propMaterial(kind, made);
        m.renderOrder = m.material.transparent ? 3 : 0;
        m.matrixAutoUpdate = false;
        if (d.length > 1) m.matrix.set(...d.slice(1), 0, 0, 0, 1);
        else m.matrix.identity();
        m.visible = true;
        m.frustumCulled = false;
      });
      for (let k = f.g.length; k < pool.length; k++) pool[k].visible = false;
    },
    dispose: () => made.forEach((m) => m.dispose()),
  };
}

const HEART = ["_rr_rr_", "rwrrrrr", "rrrrrrr", "_rrrrr_", "__rrr__", "___r___"];
let heartTex = null;
function heart() {
  if (!heartTex) {
    const c = document.createElement("canvas");
    c.width = c.height = 8;
    const g = c.getContext("2d");
    HEART.forEach((r, y) => [...r].forEach((p, x) => p !== "_" && ((g.fillStyle = p === "w" ? "#ffd0d8" : "#f0243c"), g.fillRect(x, y + 1, 1, 1))));
    heartTex = new THREE.CanvasTexture(c);
    heartTex.magFilter = THREE.NearestFilter;
    heartTex.colorSpace = THREE.SRGBColorSpace;
  }
  return heartTex;
}
function hearts(bursts, low) {
  const group = new THREE.Group();
  const all = [];
  for (const b of bursts)
    for (let i = 0; i < b.count; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: heart(), transparent: true, depthWrite: false }));
      s.scale.setScalar(3.4);
      group.add(s);
      const r = (k) => Math.sin(i * 12.9 + k * 78.2 + b.t * 37) * 0.5;
      all.push({ s, t: b.t, x: b.part === "rightArm" ? -4.8 : b.part === "leftArm" ? 4.8 : 0, r });
    }
  return {
    group,
    show(t) {
      for (const h of all) {
        const u = (t - h.t) / 1.1;
        h.s.visible = u > 0 && u < 1;
        if (!h.s.visible) continue;
        const k = 1 - (1 - u) ** 2;
        h.s.position.set(h.x + h.r(1) * (5 + 22 * k), (low ? -4 : 8) + h.r(2) * (4 + 8 * k) + 13 * k, 7 + 10 * k + h.r(3) * 5);
        h.s.material.opacity = Math.min(1, (1 - u) * 3);
      }
    },
    dispose: () => all.forEach((h) => h.s.material.dispose()),
  };
}

// money falling around Make It Rain (thrown bills aren't part of the baked props)
function rain() {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(5.4, 2.4);
  const mat = new THREE.MeshStandardMaterial({ map: texture("bill"), side: THREE.DoubleSide });
  const all = Array.from({ length: 26 }, () => group.add(new THREE.Mesh(geo, mat)).children.at(-1));
  return {
    group,
    show(t) {
      all.forEach((m, i) => {
        const r = (k) => (Math.sin(i * 91.7 + k * 47.3) + 1) / 2;
        const u = (t / 2.2 + i / all.length) % 1;
        const a = (r(1) - 0.5) * 2.6;
        const far = 6 + 18 * r(2) * u + 10 * u;
        m.position.set((i % 2 ? -6 : 6) + Math.sin(a) * far, 17 + 9 * Math.sin(Math.min(1, u * 2.2) * PI * 0.6) - 42 * Math.max(0, u - 0.25), Math.cos(a) * far * 0.8);
        m.rotation.set(t * (3 + 4 * r(3)) + i, t * 2 * (r(4) - 0.5) + i * 2, 0);
        m.visible = m.position.y > -15.6;
      });
    },
    dispose: () => (geo.dispose(), mat.dispose()),
  };
}

// ---- the chocolate cake (WingsFeature.java): boxes in model pixels, y down
function pixelBoxes(list, made) {
  const o = new THREE.Group();
  const mats = {};
  for (const [x0, y0, z0, x1, y1, z1, rgb] of list) {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    if (!mats[rgb]) made.push((mats[rgb] = new THREE.MeshStandardMaterial({ color: rgb, roughness: 0.8 })));
    made.push(g);
    const m = new THREE.Mesh(g, mats[rgb]);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    o.add(m);
  }
  return o;
}
function makeCake(rig) {
  const made = [];
  const plate = 0xe9e9ef, rim = 0xc9cbd3, sponge = 0x5c3521, glaze = 0x3a1f12, shine = 0x6e4630, steel = 0xd5d9e0;
  const L = [[-5.5, -0.6, -5.5, 5.5, 0, 5.5, plate], [-6, -0.9, -6, 6, -0.5, -5.5, rim], [-6, -0.9, 5.5, 6, -0.5, 6, rim], [-6, -0.9, -5.5, -5.5, -0.5, 5.5, rim], [5.5, -0.9, -5.5, 6, -0.5, 5.5, rim],
    [-4.5, -5, -3.5, 4.5, -0.6, 3.5, sponge], [-3.5, -5, -4.5, 3.5, -0.6, 4.5, sponge], [-4.65, -5.5, -3.6, 4.65, -4.6, 3.6, glaze], [-3.6, -5.5, -4.65, 3.6, -4.6, 4.65, glaze],
    [-4.8, -4.6, -1.2, -4.5, -2.6, -0.3, glaze], [4.5, -4.6, 0.5, 4.8, -3.2, 1.4, glaze], [-1.2, -5.55, -1.2, 1.2, -5.45, 1.2, 0x1c0f08], [-3.4, -5.56, -2.6, -2.2, -5.5, -1.8, shine], [1.8, -5.56, 2.2, 2.9, -5.5, 3, shine]];
  for (const [x, z, h] of [[-3.2, -4.65, 1.6], [-0.6, -4.65, 2.4], [2.1, -4.65, 1.2], [-2, 4.5, 2.2], [1, 4.5, 1.4], [3, 4.5, 2]]) L.push([x, -4.6, z < 0 ? z - 0.15 : z, x + 0.9, -4.6 + h, z < 0 ? z + 0.15 : z + 0.15, glaze]);
  const cake = pixelBoxes(L, made);
  const F = [[-1.3, 8.5, -0.3, -0.7, 14, 0.3, steel], [-1.75, 14, -0.25, -0.25, 14.6, 0.25, steel]];
  for (const x of [-1.75, -1.15, -0.55]) F.push([x, 14.6, -0.2, x + 0.3, 16.6, 0.2, steel]);
  const fork = pixelBoxes(F, made);
  const bite = pixelBoxes([[-1.9, 14.8, -0.8, -0.1, 16.4, 0.8, 0x4a2a18], [-1.95, 14.7, -0.85, -0.05, 15.2, 0.85, glaze]], made);
  fork.add(bite);
  fork.matrixAutoUpdate = false;
  const group = new THREE.Group();
  group.add(cake, fork);
  return {
    group,
    show(t, b) {
      const k = (1 - smooth((t - 4.75) / 0.25) + smooth((t - 7.3) / 0.3)) * b;
      cake.visible = k > 0.01;
      cake.scale.setScalar(Math.max(0.01, k));
      cake.position.set(4.5, -2.5 + 2.5 * k, -8); // on the left hand, held straight out
      fork.visible = t < 1.2 && b > 0.5;
      bite.visible = 0.5 - 0.5 * Math.cos((t * PI * 2) / 0.55) > 0.45;
      fork.matrix.copy(rig.arm.rightArm);
    },
    dispose: () => made.forEach((m) => m.dispose()),
  };
}

// the mug of Hot Cocoa and the ball of Snowball Throw (EmoteProps.java): the emote's own prop track moves them
const THINGS = {
  hot_cocoa: [[-1.6, -1.8, -1.6, 1.6, 2, 1.6, 0xd2453e], [-1.75, -2.2, -1.75, 1.75, -1.7, 1.75, 0xf4efe6], [-1.7, 0, -1.7, 1.7, 0.7, 1.7, 0xf4efe6], [-1.25, -2.35, -1.25, 1.25, -2.1, 1.25, 0x5a3420],
    [-0.9, -2.85, -0.7, 0.1, -2.2, 0.3, 0xfff6ee], [0, -2.75, -0.1, 0.9, -2.2, 0.8, 0xffffff], [-0.4, -1, -2.8, 0.4, -0.4, -1.6, 0xd2453e], [-0.4, 0.8, -2.8, 0.4, 1.4, -1.6, 0xd2453e], [-0.4, -1, -3, 0.4, 1.4, -2.4, 0xd2453e]],
  snowball_throw: [[-1.5, -1, -1, 1.5, 1, 1, 0xf2f8ff], [-1, -1.5, -1, 1, 1.5, 1, 0xffffff], [-1, -1, -1.5, 1, 1, 1.5, 0xe3eefb]],
};
function makeThing(id) {
  const made = [];
  const group = pixelBoxes(THINGS[id], made);
  return {
    group,
    show(s) {
      const [x, y, z, pitch, , , size] = s.prop;
      const k = size * s.weight;
      group.visible = k > 0.02;
      group.position.set(x, y, z);
      group.rotation.set(pitch, 0, 0);
      group.scale.setScalar(Math.max(0.001, k));
    },
    dispose: () => made.forEach((m) => m.dispose()),
  };
}

// Effects of an emote (EmoteFx.java): small boxes, each with a place, turn and size for every tick it is there
// (made by tools/emotes/r3emotes.py, the same file as in the game)
const EFFECTS = new Set(["moonwalk", "chicken_dance", "floss", "worm", "hmph"]);
function makeEffects(data) {
  const made = [], group = new THREE.Group(), mats = new Map();
  const items = data.items.map((i) => {
    const [x0, y0, z0, x1, y1, z1] = i.b, g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const key = i.c + (i.g ? "g" : "");
    if (!mats.has(key)) mats.set(key, i.g ? new THREE.MeshBasicMaterial({ color: i.c }) : new THREE.MeshStandardMaterial({ color: i.c }));
    const m = new THREE.Mesh(g, mats.get(key));
    m.frustumCulled = false;
    made.push(g);
    group.add(m);
    return { m, t: i.t, k: i.k };
  });
  made.push(...mats.values());
  const q = new THREE.Quaternion();
  return {
    group,
    show(s) {
      for (const { m, t, k } of items) {
        const at = s.tick - t, i = Math.floor(at);
        m.visible = at >= 0 && i < k.length - 1;
        if (!m.visible) continue;
        const a = k[i], b = k[i + 1], f = at - i, size = (a[7] + (b[7] - a[7]) * f) * s.weight;
        m.visible = size > 0.03;
        if (!m.visible) continue;
        m.position.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
        m.quaternion.set(a[3], a[4], a[5], a[6]).slerp(q.set(b[3], b[4], b[5], b[6]), f);
        m.scale.setScalar(size);
      }
    },
    dispose: () => made.forEach((x) => x.dispose()),
  };
}

// Rocket Launch (EmoteProps.java): the rocket on its stick, then a ball of sparks; its pitch is the burst (10 to 190 degrees)
const SPARKS = [0xffd75a, 0xff5a4e, 0xffffff, 0x5ac8ff, 0xffd75a, 0xff7ac0];
function makeRocket() {
  const made = [];
  const group = new THREE.Group();
  const body = pixelBoxes([[-1.5, -6, -1.5, 1.5, 1, 1.5, 0xd8453e], [-1.6, -4.4, -1.6, 1.6, -3.2, 1.6, 0xfff3d0], [-1.6, -1.6, -1.6, 1.6, -0.4, 1.6, 0xfff3d0], [-1, -7.4, -1, 1, -6, 1, 0xf2c230],
    [-0.5, -8.4, -0.5, 0.5, -7.4, 0.5, 0xf2c230], [0.9, -3, 1.2, 1.4, 7.4, 1.7, 0xc79a5a]], made);
  const lit = (g, c) => {
    const m = new THREE.MeshBasicMaterial({ color: c });
    made.push(g, m);
    return new THREE.Mesh(g, m);
  };
  const flame = new THREE.Group();
  const hot = lit(new THREE.BoxGeometry(2, 3, 2), 0xffe58a), tip = lit(new THREE.BoxGeometry(1.2, 3, 1.2), 0xff8a2c);
  hot.position.y = 2.5;
  tip.position.y = 5.2;
  flame.add(hot, tip);
  const cube = new THREE.BoxGeometry(2, 2, 2);
  const sparks = [];
  const burst = new THREE.Group();
  for (let i = 0; i < 44; i++)
    for (let tail = 0; tail < 3; tail++) {
      const m = lit(cube, SPARKS[i % 6]);
      const up = 1 - (2 * (i + 0.5)) / 44, a = i * 2.39996;
      sparks.push({ m, up, tail, x: Math.cos(a) * Math.sqrt(1 - up * up), z: Math.sin(a) * Math.sqrt(1 - up * up) });
      burst.add(m);
    }
  group.add(body, flame, burst);
  return {
    group,
    show(s) {
      const [x, y, z, pitch, , , size] = s.prop;
      const k = size * s.weight, deg = (pitch * 180) / PI;
      group.visible = k > 0.02;
      group.position.set(x, y, z);
      group.scale.setScalar(Math.max(0.001, k));
      const open = deg >= 5;
      body.visible = !open;
      burst.visible = open;
      flame.visible = !open && y < 14;
      flame.scale.y = 0.7 + 0.3 * Math.sin(y * 2.3);
      if (!open) return;
      const b = Math.min(1, (deg - 10) / 180), wide = 1 - (1 - b) ** 3, fall = 7 * b * b;
      for (const p of sparks) {
        const r = 11 * wide * (1 - 0.17 * p.tail), w = (p.tail ? 0.42 - 0.1 * p.tail : 0.62) * Math.sqrt(Math.max(0, 1 - b));
        p.m.visible = w > 0.05;
        p.m.scale.setScalar(Math.max(0.001, w));
        p.m.position.set(p.x * r, p.up * r + fall * (1 - 0.1 * p.tail), p.z * r);
      }
    },
    dispose: () => made.forEach((m) => m.dispose()),
  };
}

// ---------------------------------------------------------------- loading
const KEYFRAMED = new Set(["maybach_bounce", "money_spread", "take_the_l", "stretch", "blow_kiss", "walking_head", "lie_back", "belly_flop", "cool_sit", "sit_cute", "pray", "breakdance_flare", "sobbing", "love", "apologize", "gangnam_style",
  "air_guitar", "grand_bow", "tantrum", "bobblehead", "zen_float", "snow_angel", "push_ups", "jumping_jacks", "sleepy_nod", "moon_hop", "drama_faint", "brrr", "snowball_throw", "hot_cocoa", "rocket_launch",
  "moonwalk", "chicken_dance", "floss", "worm", "noodle_arms", "hmph"]);
const cache = new Map();
/** What an emote does, loaded once. */
export function loadEmote(id) {
  if (!cache.has(id)) {
    const p = (async () => {
      if (poses()?.posed(id)) return { kind: "pose", seconds: poses().loop(id) };
      if (KEYFRAMED.has(id)) {
        const k = keyframes(await fetch(`${BASE}/anim/${id}.json`).then((r) => r.json()));
        const props = id === "maybach_bounce" || id === "money_spread" ? await unzip(`${BASE}/fx/${id}.dat`) : null;
        const boxes = EFFECTS.has(id) ? await fetch(`${BASE}/anim/${id}.fx.json`).then((r) => r.json()) : null;
        return { kind: "keys", seconds: k.seconds, k, props, boxes };
      }
      const fx = await unzip(`${BASE}/fx/${id}.dat`);
      return { kind: "flex", seconds: fx.frames.length / fx.fps, fx };
    })();
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return cache.get(id);
}

/** Plays a loaded emote on a skinview3d player: at(t) puts it at t seconds; dispose() gives the player back as he was. */
export function playEmote(player, id, emote) {
  const skin = player.skin;
  const rig = makeRig(player);
  skin.add(rig.root);
  const seen = [];
  for (const p of PARTS) for (const l of [skin[p].innerLayer, skin[p].outerLayer]) if (l) seen.push([l, l.visible]), (l.visible = false);
  // lying, sitting and dancing: no cape, wings or pet (they'd go through the body or the ground), like in game
  const bare = emote.kind === "keys" && id !== "maybach_bounce" && id !== "money_spread";
  const others = new Set();
  const undress = () => {
    // every frame: an animated cape shows itself again, wings load later
    for (const c of player.children) if (c !== skin && c.visible) others.add(c), (c.visible = false);
  };
  const old = { auto: player.matrixAutoUpdate, m: player.matrix.clone() };
  const extra = [];
  const add = (x, to = player) => (to.add(x.group), extra.push(x), x);
  let fx = null, sprites = null, car = null, fans = null, own = null, cake = null, thing = null;
  if (emote.kind === "flex") {
    fx = add(flexProps(emote.fx));
    if (id === "make_it_rain") sprites = add(rain());
  } else if (emote.kind === "keys") {
    // Love: hearts all the time
    const love = id === "love" ? Array.from({ length: 12 }, (_, i) => ({ t: 0.9 + i * 0.35, count: 2, part: ["head", "rightArm", "leftArm"][i % 3] })) : emote.k.bursts;
    if (love.length) sprites = add(hearts(love, id === "love"), player.parent || player);
    if (id === "maybach_bounce") car = add(makeCar(emote.props));
    if (id === "money_spread") fans = add(makeFans(emote.props, rig), rig.root);
    if (THINGS[id]) thing = add(makeThing(id), rig.root);
    if (id === "rocket_launch") thing = add(makeRocket(), rig.root);
    if (emote.boxes) thing = add(makeEffects(emote.boxes), rig.root);
  } else if (id === "cake") cake = add(makeCake(rig), rig.root);
  else if (poses().prop) {
    own = poses().prop(id, THREE);
    if (own) player.add(own);
  }
  const rest = { parts: Object.fromEntries(PARTS.map((p) => [p, [...PIVOT[p], 0, 0, 0]])), bend: {} };
  function whole(w) {
    player.matrixAutoUpdate = false;
    player.matrix.identity();
    if (!w) return;
    // around the player's middle, in blocks; the game's player is drawn at 15/16
    const u = 16 / 0.9375;
    player.matrix.copy(move(0, -16, 0)).multiply(M().makeRotationY(PI)).multiply(move(w[0] * u, (w[1] + 0.7) * u, w[2] * u))
      .multiply(M().makeRotationZ(w[5])).multiply(M().makeRotationY(w[4])).multiply(M().makeRotationX(w[3])).multiply(M().makeScale(w[6], w[7], w[8]))
      .multiply(move(0, -0.7 * u, 0)).multiply(M().makeRotationY(-PI)).multiply(move(0, 16, 0));
  }
  return {
    at(t) {
      t = Math.max(0, t);
      if (bare) undress();
      if (emote.kind === "keys") {
        if (emote.k.loopFrom < 0) t %= emote.seconds + 0.4;
        const s = emote.k.sample(t);
        rig.apply(s, emote.k.hidden, emote.k.noodle);
        whole(s.whole);
        const L = emote.k;
        if (id === "love") sprites?.show(t < 5 ? t : 1.6 + ((t - 1.6) % 3.4));
        else sprites?.show(L.loopFrom < 0 || t < L.loopFrom + L.loopLen ? t : L.loopFrom + ((t - L.loopFrom) % L.loopLen));
        car?.show(s, player);
        fans?.show(s);
        thing?.show(s);
        return;
      }
      const s = { parts: {}, bend: {} };
      for (const p of PARTS) s.parts[p] = [...rest.parts[p]];
      if (emote.kind === "flex") {
        const n = emote.fx.frames.length;
        const at = (t * emote.fx.fps) % n;
        const i = Math.floor(at);
        const a = emote.fx.frames[i], b = emote.fx.frames[(i + 1) % n];
        const mix = (k, p) => {
          if (!a[k]) return;
          for (let c = 0; c < a[k].length; c++) s.parts[p][3 + c] = a[k][c] + ((i + 1 < n ? b[k][c] : a[k][c]) - a[k][c]) * (at - i);
        };
        mix("ra", "rightArm");
        mix("la", "leftArm");
        mix("bo", "body");
        mix("he", "head");
        if (id === "larp") {
          // sitting on the hood, like in a minecart
          s.parts.rightLeg.splice(3, 3, -1.4137, 0.3142, 0.0785);
          s.parts.leftLeg.splice(3, 3, -1.4137, -0.3142, -0.0785);
          s.parts.rightArm[3] = s.parts.leftArm[3] = -0.6283;
        }
        fx.show(i);
        sprites?.show(t);
        rig.apply(s, []);
        whole(null);
        return;
      }
      const L = poses().loop(id);
      const u = t % (L + 0.6);
      const b = smooth(u / 0.25) * smooth((L + 0.6 - u) / 0.4);
      const { parts, drop } = poses().pose(id, u);
      for (const p of PARTS) (parts[p] || []).forEach((v, c) => (s.parts[p][3 + c] = v * b));
      rig.apply(s, []);
      player.matrixAutoUpdate = false;
      player.matrix.makeTranslation(0, -drop * b, 0);
      cake?.show(u, b);
      if (own) {
        own.position.y = drop * b * (id === "chair" ? 0 : 1);
        own.scale.setScalar(Math.max(0.001, b));
      }
    },
    dispose() {
      skin.remove(rig.root);
      rig.dispose();
      for (const x of extra) {
        x.group.removeFromParent();
        x.dispose();
      }
      if (own) player.remove(own);
      for (const [l, v] of seen) l.visible = v;
      for (const c of others) c.visible = true;
      for (const p of PARTS) skin[p].matrixAutoUpdate = true;
      player.matrixAutoUpdate = old.auto;
      player.matrix.copy(old.m);
    },
  };
}

function meshOf(p, name, made) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p.p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(p.t, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(p.c.flatMap((v) => [v / 255, v / 255, v / 255]), 3));
  const m = new THREE.MeshBasicMaterial({ map: texture(name), vertexColors: true, side: THREE.DoubleSide });
  made.push(g, m);
  const o = new THREE.Mesh(g, m);
  o.matrixAutoUpdate = false;
  o.frustumCulled = false;
  return o;
}
/** The car under Maybach Bounce: the body rides on its suspension, the wheels stay down. */
function makeCar(d) {
  const made = [];
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  const [body, wheels] = d.parts.map((p) => meshOf(p, "maybach", made));
  group.add(body, wheels);
  return {
    group,
    show(s, player) {
      const [x, y, z, pitch, yaw, roll, size] = s.prop;
      const k = size * s.weight;
      // stays on the ground while the dancer moves: take the player's own move back out
      group.matrix.copy(player.matrix).invert().multiply(move(0, -16, 0)).multiply(M().makeScale(16, 16, 16));
      const at = M().makeRotationY(PI).multiply(move(x * k, 0, z * k)).multiply(M().makeRotationY(yaw));
      wheels.matrix.copy(at).multiply(M().makeScale(k, k, k));
      body.matrix.copy(at).multiply(move(0, y * k, 0)).multiply(M().makeRotationZ(roll)).multiply(M().makeRotationX(pitch)).multiply(M().makeScale(k, k, k));
      group.visible = k > 0.001;
    },
    dispose: () => made.forEach((m) => m.dispose()),
  };
}
/** The bills fanned out in both hands. */
function makeFans(d, rig) {
  const made = [];
  const group = new THREE.Group();
  const right = d.frames.map((f) => meshOf(f.r, "cash", made));
  const left = d.frames.map((f) => meshOf(f.l, "cash", made));
  group.add(...right, ...left);
  return {
    group,
    show(s) {
      const i = Math.floor(((s.cycle % 1) + 1) % 1 * d.frames.length);
      [right, left].forEach((l, h) => l.forEach((m, k) => {
        m.visible = k === i;
        if (k === i && s.weight > 0.5) m.matrix.copy(rig.arm[h ? "leftArm" : "rightArm"]).multiply(M().makeScale(16, 16, 16));
      }));
    },
    dispose: () => made.forEach((m) => m.dispose()),
  };
}

/** How far the player is turned to show an emote best (skinview3d's playerWrapper.rotation.y). */
export const emoteYaw = (id) => (id === "cake" ? 0.75 : -0.45);
