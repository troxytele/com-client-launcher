// Wings in 3D, the same as the game (WingsFeature.java): each wing is two textured panels pressed out into solid shapes (an arm and a hand, or a
// butterfly's fore and hind wing), posed and beating from wing_rigs.json, which the game reads too. They are their own
// model with their own texture, so a cape (animated ones too) still shows under them.
import * as THREE from "three";
import RIGS from "./wing_rigs.json";

const RAD = Math.PI / 180;
// the wings hang from the top of the body: the neck is y 8 here (the game's body pivot)
const NECK = 8;

/** The wing types, for labels ("Feathered", "Dragon", ...). */
export const WING_SHAPES = Object.fromEntries(Object.entries(RIGS.shapes).map(([k, v]) => [k, { label: v.label }]));

/** Which type a wing design is (WingsFeature.shapeOf). */
export function wingShape(id) {
  return RIGS.designs[id] || "feather";
}

const loadImage = (url) =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });

/** The panel's picture as a solid mask (alpha >= 128), at the image's own resolution. */
function maskOf(img, p) {
  const [tw] = RIGS.texture;
  const k = img.width / tw;
  const [u, v, uw, vh] = p.uv;
  const x0 = Math.round(u * k), y0 = Math.round(v * k), w = Math.round(uw * k), h = Math.round(vh * k);
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d");
  ctx.drawImage(img, x0, y0, w, h, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const solid = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) solid[i] = data[i * 4 + 3] >= 128 ? 1 : 0;
  return { solid, w, h, x0, y0, k };
}

/**
 * One panel pressed out into a solid, cupped shape (the same as the game's WingMesh.java): the picture front and back,
 * a side wall along every edge of its outline, arched across, curving back toward the tip and thinner there. In three's
 * space (the game's x, -y, -z), starting at the panel's top-inner corner and running along +x (side 1) or -x (side -1).
 * Without a mask (the picture couldn't be read) it's one flat quad.
 */
function panelMesh(p, side, material, mask, depth) {
  const [tw, th] = RIGS.texture;
  const [w, h] = p.size;
  const pos = [], uvs = [], nor = [], col = [];
  const [thick, arch, curve, taper] = depth || [0.8, 1, 1, 0.4];
  const z = (xn, yn) => arch * 4 * yn * (1 - yn) + curve * xn * xn;
  const t = (xn) => thick * (1 - taper * xn);
  // one quad: corners [xn, yn, z (px, + = back), u, v (0..1 in the picture)], its normal (game space) and shade
  const quad = (c, n, shade) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [xn, yn, zz, uu, vv] = c[i];
      pos.push(side * xn * w, -yn * h, -zz);
      uvs.push(uu, 1 - vv);
      nor.push(side * n[0], -n[1], -n[2]);
      col.push(shade, shade, shade);
    }
  };
  if (!mask) {
    const [u, v, uw, vh] = p.uv;
    quad([[0, 0, 0, u / tw, v / th], [0, 1, 0, u / tw, (v + vh) / th], [1, 1, 0, (u + uw) / tw, (v + vh) / th], [1, 0, 0, (u + uw) / tw, v / th]], [0, 0, -1], 1);
  } else {
    const { solid, w: mw, h: mh, x0, y0, k } = mask;
    const tu = 1 / (tw * k), tv = 1 / (th * k);
    const on = (x, y) => x >= 0 && y >= 0 && x < mw && y < mh && solid[y * mw + x] === 1;
    const F = 6;
    for (const s of [-1, 1]) {
      for (let i = 0; i < F; i++) {
        for (let j = 0; j < F; j++) {
          quad([[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([a, b]) => {
            const xn = a / F, yn = b / F;
            return [xn, yn, z(xn, yn) + (s * t(xn)) / 2, (x0 + xn * mw) * tu, (y0 + yn * mh) * tv];
          }), [0, 0, s], s < 0 ? 1 : 0.92);
        }
      }
    }
    const maxRun = Math.max(2, Math.floor(Math.min(mw, mh) / 8));
    for (const dy of [-1, 1]) {
      for (let y = 0; y < mh; y++) {
        let x = 0;
        while (x < mw) {
          if (on(x, y) && !on(x, y + dy)) {
            const start = x;
            while (x < mw && on(x, y) && !on(x, y + dy) && x - start < maxRun) x++;
            const yn = (dy < 0 ? y : y + 1) / mh, a = start / mw, b = x / mw, vv = (y0 + y + 0.5) * tv;
            quad([[a, yn, z(a, yn) - t(a) / 2, (x0 + start) * tu, vv], [b, yn, z(b, yn) - t(b) / 2, (x0 + x) * tu, vv],
              [b, yn, z(b, yn) + t(b) / 2, (x0 + x) * tu, vv], [a, yn, z(a, yn) + t(a) / 2, (x0 + start) * tu, vv]], [0, dy, 0], 0.78);
          } else x++;
        }
      }
    }
    for (const dx of [-1, 1]) {
      for (let x = 0; x < mw; x++) {
        let y = 0;
        while (y < mh) {
          if (on(x, y) && !on(x + dx, y)) {
            const start = y;
            while (y < mh && on(x, y) && !on(x + dx, y) && y - start < maxRun) y++;
            const xn = (dx < 0 ? x : x + 1) / mw, a = start / mh, b = y / mh, uu = (x0 + x + 0.5) * tu;
            quad([[xn, a, z(xn, a) - t(xn) / 2, uu, (y0 + start) * tv], [xn, b, z(xn, b) - t(xn) / 2, uu, (y0 + y) * tv],
              [xn, b, z(xn, b) + t(xn) / 2, uu, (y0 + y) * tv], [xn, a, z(xn, a) + t(xn) / 2, uu, (y0 + start) * tv]], [dx, 0, 0], 0.7);
          } else y++;
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Mesh(g, material);
}

/**
 * Wings for a skinview3d player: makeWings(id, url) -> Promise<{ group, tick(now), dispose() } | null>.
 * Add `group` to viewer.playerObject and call tick(performance.now()) every frame.
 */
export async function makeWings(id, url) {
  // animated designs have one picture per frame next to the still one: <id>_<frame>.png
  const anim = (RIGS.animated || {})[id];
  let frames = null;
  if (anim && anim.frames > 1) {
    frames = await Promise.all([...Array(anim.frames)].map((_, k) => loadImage(url.replace(/\.png(\?.*)?$/, `_${k}.png$1`))));
    if (frames.some((f) => !f)) frames = null;
  }
  const img = frames ? frames[0] : await loadImage(url);
  if (!img) return null;
  const cv = document.createElement("canvas");
  cv.width = img.width;
  cv.height = img.height;
  const ctx = cv.getContext("2d");
  ctx.drawImage(img, 0, 0);
  let shown = 0;
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, alphaTest: 0.5, vertexColors: true });
  const shape = RIGS.shapes[wingShape(id)];

  const group = new THREE.Group();
  group.position.y = NECK;
  const joints = []; // [object, panel, side]
  for (const side of [1, -1]) {
    const byId = {};
    for (const p of shape.panels) {
      const joint = new THREE.Group();
      joint.rotation.order = "YZX";
      const [ax, ay, az] = p.at;
      joint.position.set(side * ax, -ay, -az);
      if (!p.parent) joint.scale.setScalar(shape.scale);
      let mask = null;
      try {
        mask = maskOf(img, p);
      } catch {
        mask = null; // a picture from another site without CORS: flat then
      }
      joint.add(panelMesh(p, side, material, mask, shape.depth));
      (p.parent ? byId[p.parent] : group).add(joint);
      byId[p.id] = joint;
      joints.push([joint, p, side]);
    }
  }
  const tick = (now) => {
    if (frames) {
      const f = Math.floor(Date.now() / anim.ms) % frames.length;
      if (f !== shown) {
        shown = f;
        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.drawImage(frames[f], 0, 0);
        tex.needsUpdate = true;
      }
    }
    const a = ((now / 50) / shape.period) * Math.PI * 2;
    for (const [joint, p, side] of joints) {
      const [yaw, pitch, roll] = p.rot;
      const s = Math.sin(a + p.flap[2]);
      joint.rotation.set(pitch * RAD, side * (yaw + p.flap[1] * s) * RAD, side * (roll + p.flap[0] * s) * RAD);
    }
  };
  tick(performance.now());
  return {
    group,
    tick,
    dispose() {
      tex.dispose();
      material.dispose();
      group.traverse((o) => o.geometry && o.geometry.dispose());
    },
  };
}
