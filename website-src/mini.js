// The Mini You wears what its owner wears (an option of the Locker), like WingsFeature.dressMini in the game: its head is as
// big as a player's, its body a good deal smaller. parts = the built parts of its model (buildPart).
import * as THREE from "three";
import { CUSTOM_CAPES, capeFrames, fitFace, makeHalo, makeHat, makeVoxel } from "./helpers.js";
import { makeWings } from "./wings.js";

const worn = (v) => v && v !== "none";
const isMini = (v) => String(v).startsWith("mini_you");

/** A place in the model (the game's space: +y down) turned back into the viewer's space (+y up). */
function place(on, y, sx, sy, sz, inner) {
  const g = new THREE.Group();
  g.position.y = y;
  g.rotation.x = Math.PI;
  g.scale.set(sx, sy, sz);
  const i = new THREE.Group();
  i.position.y = inner;
  g.add(i);
  on.add(g);
  return [i, g];
}

/** Dresses it. capes, wings: the folders with the pictures. Returns { tick(now), dispose() }. */
export function dressMini(parts, look, capes, wings) {
  const head = parts.head, frame = parts.frame;
  if (!head || !frame) return { tick() {}, dispose() {} };
  const outer = [], ticks = [];
  let gone = false, beat = null;
  const at = (...a) => {
    const [i, g] = place(...a);
    outer.push(g);
    return i;
  };
  const add = (to, g) => {
    if (!g) return;
    to.add(g);
    ticks.push((now) => g.userData.tick?.(now));
  };
  const onHead = at(head, 0, 1, 1, 1, 0);
  if (worn(look.hat) && !isMini(look.hat)) add(onHead, makeHat(look.hat, (look.hatColor ?? 0xededed) & 0xffffff));
  if (worn(look.face)) add(onHead, fitFace(makeVoxel(look.face, false), look));
  if (worn(look.halo)) {
    const h = makeHalo(look.halo, (look.haloColor ?? 0xffe07a) & 0xffffff);
    h.position.y = 11;
    add(onHead, h);
  }
  // skinview3d's body hangs around its middle, 6 below the shoulders; wings are placed around the whole player, 8 below them
  if (worn(look.neck) && !isMini(look.neck)) add(at(frame, -12, 0.78, 0.6, 0.95, -6), makeVoxel(look.neck, true));
  if (worn(look.back)) add(at(frame, -12, 0.7, 0.7, 0.95, -6), makeVoxel(look.back, true));
  if (worn(look.wings) && wings)
    makeWings(look.wings, `${wings}/${look.wings}.png`).then((w) => {
      if (!w) return;
      if (gone) return w.dispose();
      beat = w;
      at(frame, -12, 0.7, 0.7, 0.95, -8).add(w.group);
    });
  if (worn(look.cape) && CUSTOM_CAPES[look.cape] && capes) {
    const img = new Image();
    img.onload = () => {
      if (gone) return;
      const frames = capeFrames(img, CUSTOM_CAPES[look.cape][0]), ms = CUSTOM_CAPES[look.cape][1];
      const cv = document.createElement("canvas");
      const k = frames[0].width / 64;
      cv.width = 10 * k;
      cv.height = 16 * k;
      const ctx = cv.getContext("2d"), tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.NearestFilter;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 10.4), new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, alphaTest: 0.1 }));
      mesh.position.y = -5.2;
      mesh.rotation.y = Math.PI; // its outside looks backwards
      const hang = new THREE.Group();
      hang.position.set(0, -0.2, -2.1);
      hang.add(mesh);
      at(frame, -12, 1, 1, 1, 0).add(hang);
      let last = -1;
      ticks.push((now) => {
        const f = Math.floor(Date.now() / ms) % frames.length;
        if (f !== last) {
          last = f;
          ctx.clearRect(0, 0, cv.width, cv.height);
          ctx.drawImage(frames[f], k, k, 10 * k, 16 * k, 0, 0, 10 * k, 16 * k);
          tex.needsUpdate = true;
        }
        hang.rotation.x = 0.16 + Math.sin(now / 700) * 0.05;
      });
    };
    img.src = `${capes}/${look.cape.slice(3)}.png`;
  }
  return {
    tick(now) {
      for (const t of ticks) t(now);
      beat?.tick(now);
    },
    dispose() {
      gone = true;
      for (const g of outer) g.removeFromParent();
      beat?.dispose();
    },
  };
}

/** What changes the clothes of a Mini You: made again when this changes. */
export const miniKey = (look) => (look?.miniWear ? JSON.stringify(["hat", "hatColor", "face", "faceX", "faceY", "faceFlip", "halo", "haloColor", "neck", "back", "wings", "cape"].map((k) => look[k] ?? "")) : "");
