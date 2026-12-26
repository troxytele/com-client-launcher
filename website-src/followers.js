// Pets: the animals that walk behind you in game (the small ones on the shoulder are the Buddies, see pets.js). In the
// viewer they stand beside the player's feet and look around, posed like Followers.java does.
import * as THREE from "three";
import { buildPart, modelAndTex } from "./pets.js";

let modelsP = null;

/** Loads a pet. base: where models.json and tex/ live. Returns { group, tick(now), dispose() } or null. */
export async function loadFollower(id, base) {
  const models = await (modelsP ||= fetch(`${base}/models.json`).then((r) => r.json()));
  const [m, tex] = await modelAndTex(models, id, base);
  if (!m || !tex) return null;
  const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.1, side: THREE.DoubleSide });
  const holder = new THREE.Group();
  const flip = new THREE.Group(); // the game's model space (+y down, front at -z) -> three.js (+y up, front at +z)
  flip.rotation.x = Math.PI;
  holder.add(flip);
  const parts = {};
  const root = buildPart(m.root, m.w, m.h, mat, parts);
  root.position.y -= 24; // its feet on the ground
  flip.add(root);
  // the clothes of a festive Mini You: a second model in the same pose
  const over = {};
  if (m.with) {
    const [w, wt] = await modelAndTex(models, m.with, base);
    if (w && wt) {
      const r2 = buildPart(w.root, w.w, w.h, new THREE.MeshLambertMaterial({ map: wt, alphaTest: 0.1, side: THREE.DoubleSide }), over);
      r2.position.y -= 24;
      flip.add(r2);
    }
  }
  holder.position.set(-13, -16, 4.8); // beside the player's right foot
  holder.rotation.y = -0.2;
  const rest = (p) => p.userData.rest;
  const born = performance.now();
  return {
    group: holder,
    parts,
    tick(now) {
      const t = now / 1000;
      const P = (n) => parts[n];
      // it pops up when you pick it
      const s = Math.min(1, (performance.now() - born) / 260);
      holder.scale.setScalar(Math.max(0.01, s < 1 ? s * (1 + 0.35 * Math.sin(s * Math.PI)) : 1));
      const head = P("head");
      if (head) {
        head.rotation.x = rest(head).pitch + Math.sin(t * 2.2) * 0.06 - 0.1;
        head.rotation.y = rest(head).yaw + Math.sin(t * 0.6) * 0.38;
        head.rotation.z = rest(head).roll + Math.sin(t * 0.42) * 0.05;
        if (over.head) over.head.rotation.copy(head.rotation);
      }
      const tail = P("tail");
      if (tail) tail.rotation.y = rest(tail).yaw + Math.sin(t * 5) * 0.28;
      for (const [n, k] of [["left_ear", 1], ["right_ear", -1]]) if (P(n)) P(n).rotation.z = rest(P(n)).roll + k * Math.max(0, Math.sin(t * 3.1)) * 0.25;
      for (const [n, k] of [["left_wing", -1], ["right_wing", 1]]) if (P(n)) P(n).rotation.z = rest(P(n)).roll + k * Math.max(0, Math.sin(t * 9)) * Math.max(0, Math.sin(t * 0.9)) * 0.6;
    },
    dispose() {
      holder.traverse((o) => o.geometry && o.geometry.dispose());
      mat.dispose();
    },
  };
}
