// Shoes, hands, tails, hip items, overlays and orbits: one voxel model each, its top parts named after the body part they go
// with ("b_right_leg"), like the game's Wear / WingsFeature.renderWear. Also the "Mini You" models in the player's own skin.
import * as THREE from "three";
import { buildPart, modelAndTex } from "./pets.js";

export const WEAR_SLOTS = ["shoes", "hands", "tail", "hip", "overlay", "orbit"];
const jsons = {};
export const loadModelFile = (base) => (jsons[base] ||= fetch(`${base}/models.json`).then((r) => r.json()));

/** VoxelModels.animate for these parts. age = ticks. */
export function animateParts(parts, age) {
  for (const [n, p] of Object.entries(parts)) {
    const r = p.userData.rest;
    if (!r) continue;
    const num = /^(orbit|bob|turn)(\d+)$/.exec(n);
    if (n.startsWith("anim")) {
      const [f, c] = n.slice(4).split("_").map(Number);
      p.visible = Math.floor(age / 2) % c === f;
    } else if (num) {
      const k = +num[2];
      if (num[1] === "orbit") p.rotation.y = r.yaw + (k % 2 ? -1 : 1) * age * (0.035 + (k % 3) * 0.006);
      else if (num[1] === "turn") p.rotation.y = r.yaw + age * 0.12 + k * 1.3;
      else p.position.y = r.y + Math.sin(age * 0.08 + k * 1.9) * 1.4;
    } else if (n === "tail") p.rotation.y = r.yaw + Math.sin(age * 0.3) * 0.4;
    else if (n === "spin") p.rotation.y = r.yaw + age * 0.12;
    else if (n === "wheel") p.rotation.z = r.roll + age * 0.05;
    else if (n === "sway") p.rotation.z = r.roll + Math.sin(age * 0.05) * 0.06;
    else if (n === "waddle") p.rotation.z = r.roll + Math.sin(age * 0.22) * 0.08;
    else if (n === "float") p.position.y = r.y + Math.sin(age * 0.07) * 1.2;
    else if (n.startsWith("ribbon")) p.rotation.x = r.pitch + Math.sin(age * 0.12 + (n.endsWith("l") ? 1 : 0)) * 0.12;
    else if (n.startsWith("tentacle")) {
      p.rotation.x = r.pitch + Math.sin(age * 0.15 + n.length + n.charCodeAt(n.length - 1)) * 0.18;
      p.rotation.z = r.roll + Math.cos(age * 0.12 + n.charCodeAt(n.length - 1)) * 0.1;
    } else if (n.endsWith("_ear")) p.rotation.z = r.roll + (n.includes("left") ? 1 : -1) * Math.max(0, Math.sin(age * 0.155)) * 0.25;
    else if (n.endsWith("_wing")) p.rotation.z = r.roll - (n.includes("left") ? 1 : -1) * Math.max(0, Math.sin(age * 0.45)) * Math.max(0, Math.sin(age * 0.045)) * 0.6;
  }
}

export function voxelMaterial(m, tex) {
  const o = { map: tex, side: THREE.DoubleSide, alphaTest: m.soft ? 0.01 : 0.1, transparent: !!m.soft, depthWrite: !m.soft };
  return m.glow ? new THREE.MeshBasicMaterial(o) : new THREE.MeshLambertMaterial(o);
}

// where the bone's own space starts in skinview3d's body part (its body is centred, the game's hangs from the neck)
const BONES = { b_head: ["head", 0], b_body: ["body", 6], b_right_arm: ["rightArm", 0], b_left_arm: ["leftArm", 0], b_right_leg: ["rightLeg", 0], b_left_leg: ["leftLeg", 0] };

/** Puts one thing on the viewer's player. Returns { tick(now), dispose() } or null. */
export async function wearOn(viewer, id, base, slim) {
  const all = await loadModelFile(base);
  const [m, tex] = await modelAndTex(all, id, base);
  if (!m || !tex) return null;
  const mat = voxelMaterial(m, tex), parts = {}, added = [], unit = m.unit || 1;
  for (const b of m.root.ch) {
    const bone = BONES[b.n];
    if (!bone) continue;
    const on = viewer.playerObject.skin[bone[0]];
    const g = new THREE.Group();
    g.position.y = bone[1];
    const flip = new THREE.Group();
    flip.rotation.x = Math.PI;
    flip.scale.setScalar(unit);
    if (slim && b.n.endsWith("_arm")) {
      flip.scale.x = unit * 0.76;
      g.position.x = b.n === "b_right_arm" ? 0.25 : -0.25;
    }
    flip.add(buildPart(b, m.w, m.h, mat, parts));
    g.add(flip);
    on.add(g);
    added.push([on, g]);
  }
  return {
    tick(now) {
      animateParts(parts, now / 50);
    },
    dispose() {
      for (const [on, g] of added) {
        on.remove(g);
        g.traverse((o) => o.geometry?.dispose());
      }
      mat.dispose();
    },
  };
}

/** Keeps a viewer wearing what its look says: set(look, slim) when it changes, tick(now) every frame. */
export function wearer(viewer, base) {
  const on = {};
  return {
    set(look, slim) {
      for (const s of WEAR_SLOTS) {
        const id = look[s] && look[s] !== "none" ? look[s] : "";
        const key = id && id + (slim ? ":slim" : "");
        if ((on[s]?.key ?? "") === key) continue;
        on[s]?.thing?.dispose();
        const mine = (on[s] = { key, thing: null });
        if (id)
          wearOn(viewer, id, base, slim).then((t) => {
            if (on[s] === mine) mine.thing = t;
            else t?.dispose();
          }).catch(() => {});
      }
    },
    /** The skin changed: whoever wears it is made again. */
    reset() {
      for (const s of WEAR_SLOTS) {
        on[s]?.thing?.dispose();
        delete on[s];
      }
    },
    tick(now) {
      for (const s of WEAR_SLOTS) on[s]?.thing?.tick(now);
    },
  };
}
