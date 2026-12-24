// Card pictures for hats, face and back items worn on YOUR skin (like the game's Locker cards): one hidden 3D viewer
// renders them one after another and keeps the pictures (dozens of live 3D views would be too heavy).
import * as THREE from "three";
import { SkinViewer } from "skinview3d";
import { makeHat, makeVoxel, setHatBase } from "../website-src/helpers.js";
import { wearOn } from "../website-src/wear.js";

setHatBase("/cosmetics/hats"); // where the launcher keeps the voxel hats

export type ShotKind = "hat" | "face" | "back" | "neck" | BodyKind;
/** The whole player: with an overlay or orbit on, or plain ("front" / "side", what auras and trails are drawn around). */
type BodyKind = "overlay" | "orbit" | "front" | "side";
/** Which way the player on a "front" / "side" picture looks, and how much of the world it shows (blocks, 1 block = 16 units). */
export const BODY_YAW = { front: -0.45, side: -1.15 };
export const BODY_SPAN = 2.4;

const SIZE = 192;
const cache = new Map<string, string>();
let viewer: SkinViewer | null = null;
let chain: Promise<unknown> = Promise.resolve();
let loadedSkin = "";

function getViewer() {
  if (!viewer) {
    const c = document.createElement("canvas");
    viewer = new SkinViewer({ canvas: c, width: SIZE, height: SIZE, preserveDrawingBuffer: true, renderPaused: true, fov: 30 });
    viewer.globalLight.intensity = 3;
    viewer.cameraLight.intensity = 0.7;
    viewer.background = null;
  }
  return viewer;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Voxel items load their model and texture after they're made: wait until something is in the group (or give up). */
async function loaded(g: THREE.Object3D) {
  for (let i = 0; i < 40; i++) {
    let meshes = 0;
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
    });
    if (meshes > 0) {
      await wait(60); // the texture
      return;
    }
    await wait(50);
  }
}

/**
 * The item on your head (hat, face) or back, as a PNG data URL (cached). skin: the skin data URL; empty = no picture.
 */
export function itemShot(kind: ShotKind, id: string, color: number, skin: string, slim: boolean): Promise<string> {
  if (!skin) return Promise.reject(new Error("no skin"));
  const k = `${kind}:${id}:${color}:${slim ? "s" : "c"}:${skin.length}:${skin.slice(-32)}`;
  const hit = cache.get(k);
  if (hit) return Promise.resolve(hit);
  const job = chain.then(async () => {
    const v = getViewer();
    if (loadedSkin !== skin + slim) {
      await v.loadSkin(skin, { model: slim ? "slim" : "default" });
      loadedSkin = skin + slim;
    }
    v.loadCape(null);
    const p = v.playerObject;
    const s = p.skin;
    for (const part of [s.leftArm, s.rightArm, s.leftLeg, s.rightLeg]) part.rotation.set(0, 0, 0);
    if (kind === "overlay" || kind === "orbit" || kind === "front" || kind === "side") {
      const url = await bodyShot(v, kind, id, slim);
      cache.set(k, url);
      return url;
    }
    const back = kind === "back";
    const neck = kind === "neck";
    // only the head for hats and face items; head and body for back items and necklaces
    s.leftArm.visible = s.rightArm.visible = s.leftLeg.visible = s.rightLeg.visible = back || neck;
    s.body.visible = back || neck;
    const on = back || neck ? s.body : s.head;
    const g = kind === "hat" ? makeHat(id, color & 0xffffff) : makeVoxel(id, back || neck);
    on.add(g);
    try {
      await loaded(g);
      p.rotation.y = back ? Math.PI + 0.45 : -0.45;
      p.updateMatrixWorld(true);
      // aim the camera at the head (or the back) with the item on it
      // necklaces: from the front, the top of the chest with the head above it
      const box = new THREE.Box3().setFromObject(back ? s.body : s.head);
      box.union(new THREE.Box3().setFromObject(g));
      const centre = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const span = Math.max(size.x, size.y, size.z) * 1.25;
      const cam = v.camera;
      const dist = span / 2 / Math.tan((cam.fov * Math.PI) / 360);
      cam.position.set(centre.x, centre.y + span * 0.18, centre.z + dist);
      cam.lookAt(centre);
      v.controls.target.copy(centre);
      v.render();
      const url = v.canvas.toDataURL("image/png");
      cache.set(k, url);
      return url;
    } finally {
      on.remove(g);
      g.userData.dispose?.();
      s.leftArm.visible = s.rightArm.visible = s.leftLeg.visible = s.rightLeg.visible = s.body.visible = true;
    }
  });
  chain = job.catch(() => undefined);
  return job;
}

/** The whole player from far away with a narrow lens (no perspective), so points can be drawn onto the picture exactly. */
async function bodyShot(v: SkinViewer, kind: BodyKind, id: string, slim: boolean) {
  const p = v.playerObject;
  const worn = kind === "overlay" || kind === "orbit" ? await wearOn(v, id, "/cosmetics/wear", slim) : null;
  if ((kind === "overlay" || kind === "orbit") && !worn) throw new Error("no model " + id);
  const cam = v.camera;
  const fov = cam.fov;
  try {
    worn?.tick(1000);
    p.rotation.y = kind === "side" ? BODY_YAW.side : BODY_YAW.front;
    p.updateMatrixWorld(true);
    const span = kind === "overlay" ? 36 : BODY_SPAN * 16;
    cam.fov = 8;
    cam.position.set(0, 0, span / 2 / Math.tan((cam.fov * Math.PI) / 360));
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    v.controls.target.set(0, 0, 0);
    v.render();
    return v.canvas.toDataURL("image/png");
  } finally {
    worn?.dispose();
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }
}
