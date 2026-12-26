// Card pictures for hats, face and back items worn on YOUR skin (like the game's Locker cards): one hidden 3D viewer
// renders them one after another and keeps the pictures (dozens of live 3D views would be too heavy).
import * as THREE from "three";
import { SkinViewer } from "skinview3d";
import { capeFrames, CUSTOM_CAPES, fitFace, makeHalo, makeHat, makeShield, makeVoxel, setHatBase } from "../website-src/helpers.js";
import { loadFollower } from "../website-src/followers.js";
import { dressMini } from "../website-src/mini.js";
import { loadPet, miniSkin, setMiniSkin } from "../website-src/pets.js";
import { wearOn } from "../website-src/wear.js";
import { makeWings } from "../website-src/wings.js";
import type { Look } from "./api";

let BASE = "/cosmetics"; // where the launcher keeps the cosmetics
setHatBase(BASE + "/hats");
/** The website keeps them somewhere else. */
export function setShotBase(base: string) {
  BASE = base;
  setHatBase(base + "/hats");
}

export type ShotKind = "cape" | "wings" | "halo" | "shield" | "hat" | "face" | "back" | "neck" | "mini" | BodyKind;
/** The whole player: with an overlay or orbit on, or plain ("front" / "side", what auras and trails are drawn around). */
type BodyKind = "overlay" | "orbit" | "front" | "side";
/** Which way the player on a "front" / "side" picture looks, and how much of the world it shows (blocks, 1 block = 16 units). */
export const BODY_YAW = { front: -0.45, side: -1.15 };
export const BODY_SPAN = 2.4;

const SIZE = 192;
const cache = new Map<string, string>();
let viewer: SkinViewer | null = null;

// One picture at a time, what was asked for last first: the cards you are looking at don't wait for a whole tab you left.
type Job = { run: () => Promise<void>; drop?: () => boolean };
const jobs: Job[] = [];
let busy = false;
async function work() {
  if (busy) return;
  busy = true;
  try {
    for (let j = jobs.pop(); j; j = jobs.pop()) if (!j.drop?.()) await j.run().catch(() => undefined);
  } finally {
    busy = false;
  }
}
function queued<T>(make: () => Promise<T>, drop?: () => boolean): Promise<T> {
  return new Promise((ok, no) => {
    jobs.push({ run: () => make().then(ok, no), drop });
    void work();
  });
}

/** Your skin on the hidden player, also for the Mini You things (they are made while fn runs). */
async function withSkin<T>(skin: string, slim: boolean, fn: (v: SkinViewer) => Promise<T>): Promise<T> {
  const v = getViewer();
  if (loadedSkin !== skin + slim) {
    await v.loadSkin(skin, { model: slim ? "slim" : "default" });
    loadedSkin = skin + slim;
  }
  const [cv, was] = miniSkin();
  setMiniSkin(v.skinCanvas, slim);
  try {
    return await fn(v);
  } finally {
    setMiniSkin(cv, was);
  }
}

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
export function itemShot(kind: ShotKind, id: string, color: number, skin: string, slim: boolean, drop?: () => boolean): Promise<string> {
  if (!skin) return Promise.reject(new Error("no skin"));
  const k = `${kind}:${id}:${color}:${slim ? "s" : "c"}:${skin.length}:${skin.slice(-32)}`;
  const hit = cache.get(k);
  if (hit) return Promise.resolve(hit);
  return queued(() => withSkin(skin, slim, async (v) => {
    const again = cache.get(k);
    if (again) return again;
    v.loadCape(null);
    const p = v.playerObject;
    const s = p.skin;
    for (const part of [s.leftArm, s.rightArm, s.leftLeg, s.rightLeg]) part.rotation.set(0, 0, 0);
    if (kind === "overlay" || kind === "orbit" || kind === "front" || kind === "side") {
      const url = await bodyShot(v, kind, id, slim);
      cache.set(k, url);
      return url;
    }
    if (kind === "mini") {
      const url = await miniShot(v, id);
      cache.set(k, url);
      return url;
    }
    if (kind === "cape" || kind === "wings" || kind === "halo" || kind === "shield") {
      const url = await wornShot(v, kind, id, color);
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
  }), drop);
}

/** Puts the camera so that the box fills the picture. */
function aim(v: SkinViewer, box: THREE.Box3, room: number, up: number) {
  const centre = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.y, size.z) * room;
  v.camera.position.set(centre.x, centre.y + span * up, centre.z + span / 2 / Math.tan((v.camera.fov * Math.PI) / 360));
  v.camera.lookAt(centre);
  v.controls.target.copy(centre);
}

/** A cape or wings from behind, a halo over the head, a shield in the hand. */
async function wornShot(v: SkinViewer, kind: "cape" | "wings" | "halo" | "shield", id: string, color: number) {
  const p = v.playerObject, s = p.skin;
  let undo = () => {};
  const box = new THREE.Box3(new THREE.Vector3(-8, -9, -4), new THREE.Vector3(8, 17, 4));
  try {
    p.rotation.y = kind === "cape" || kind === "wings" ? Math.PI + 0.4 : -0.45;
    if (kind === "cape") {
      const img = CUSTOM_CAPES[id] && (await image(`${BASE}/capes/${id.slice(3)}.png`));
      if (!img) throw new Error("no cape " + id);
      v.loadCape(capeFrames(img, CUSTOM_CAPES[id][0])[0], { backEquipment: "cape" });
      undo = () => v.loadCape(null);
    } else if (kind === "wings") {
      const w = await makeWings(id, `${BASE}/wings/${id}.png`);
      if (!w) throw new Error("no wings " + id);
      p.add(w.group);
      w.tick(400);
      undo = () => (p.remove(w.group), w.dispose());
      await wait(30);
      p.updateMatrixWorld(true);
      box.union(new THREE.Box3().setFromObject(w.group));
    } else if (kind === "halo") {
      const h = makeHalo(id, color & 0xffffff);
      h.position.y = 11;
      s.head.add(h);
      undo = () => s.head.remove(h);
      p.updateMatrixWorld(true);
      box.setFromObject(s.head).union(new THREE.Box3().setFromObject(h));
    } else {
      const g = makeShield(id);
      s.add(g);
      undo = () => {
        s.remove(g);
        s.leftArm.rotation.set(0, 0, 0);
        g.userData.dispose?.();
      };
      for (let i = 0; i < 40; i++) {
        let shows = 0; // its plain box is there at once, but hidden until the picture has come
        g.traverseVisible((o) => {
          if ((o as THREE.Mesh).isMesh) shows++;
        });
        if (shows) break;
        await wait(50);
      }
      await wait(60);
      g.userData.tick?.(1000, s.leftArm);
      p.rotation.y = -0.6;
      box.min.y = -14;
    }
    p.updateMatrixWorld(true);
    aim(v, box, 1.08, 0.06);
    v.render();
    return v.canvas.toDataURL("image/png");
  } finally {
    undo();
  }
}

/** A Mini You alone: it is you, so it wears your skin and not the one on the ready-made picture. */
async function miniShot(v: SkinViewer, id: string) {
  const p = v.playerObject;
  const m = id === "mini_you_sit" ? await loadPet(id, `${BASE}/pets`, false) : await loadFollower(id, `${BASE}/followers`);
  if (!m) throw new Error("no model " + id);
  p.add(m.group);
  p.skin.visible = false;
  try {
    m.tick(0);
    m.group.scale.setScalar(1);
    m.group.rotation.y = 0;
    p.rotation.y = -0.4;
    await wait(40); // the clothes of a festive one
    p.updateMatrixWorld(true);
    aim(v, new THREE.Box3().setFromObject(m.group), 1.12, 0.1);
    v.render();
    return v.canvas.toDataURL("image/png");
  } finally {
    p.remove(m.group);
    m.dispose();
    p.skin.visible = true;
  }
}

const image = (src: string) => new Promise<HTMLImageElement | null>((ok) => {
  const i = new Image();
  i.onload = () => ok(i);
  i.onerror = () => ok(null);
  i.src = src;
});

/** You in a whole outfit, from the front (0) or from behind (1). cape: the picture of your own Minecraft cape, if you have one. */
export function outfitShot(look: Look, cape: string, side: 0 | 1, skin: string, slim: boolean, drop?: () => boolean): Promise<string> {
  if (!skin) return Promise.reject(new Error("no skin"));
  const { statusIcon: _a, statusText: _b, ...what } = look;
  const k = `outfit${side}:${JSON.stringify(what)}:${cape.length}:${slim ? "s" : "c"}:${skin.length}:${skin.slice(-32)}`;
  const hit = cache.get(k);
  if (hit) return Promise.resolve(hit);
  return queued(() => withSkin(skin, slim, async (v) => {
    const again = cache.get(k);
    if (again) return again;
    const p = v.playerObject, s = p.skin, undo: (() => void)[] = [];
    const on = (x?: string) => !!x && x !== "none";
    const put = async (to: THREE.Object3D, g: THREE.Object3D) => {
      to.add(g);
      undo.push(() => {
        to.remove(g);
        g.userData.dispose?.();
      });
      await loaded(g);
      g.userData.tick?.(1000);
    };
    try {
      for (const [part, z] of [[s.leftArm, 0.06], [s.rightArm, -0.06]] as const) part.rotation.set(0, 0, z);
      v.loadCape(null);
      if (CUSTOM_CAPES[look.cape]) {
        const img = await image(`${BASE}/capes/${look.cape.slice(3)}.png`);
        if (img) v.loadCape(capeFrames(img, CUSTOM_CAPES[look.cape][0])[0], { backEquipment: "cape" });
      } else if (cape) await v.loadCape(cape, { backEquipment: "cape" });
      if (on(look.wings)) {
        const w = await makeWings(look.wings, `${BASE}/wings/${look.wings}.png`);
        if (w) {
          p.add(w.group);
          w.tick(400);
          undo.push(() => (p.remove(w.group), w.dispose()));
        }
      }
      if (on(look.halo)) {
        const h = makeHalo(look.halo, look.haloColor & 0xffffff);
        h.position.y = 11;
        s.head.add(h);
        undo.push(() => s.head.remove(h));
      }
      if (on(look.hat)) await put(s.head, makeHat(look.hat, look.hatColor & 0xffffff));
      if (on(look.face)) await put(s.head, fitFace(makeVoxel(look.face!, false), look));
      if (on(look.back)) await put(s.body, makeVoxel(look.back!, true));
      if (on(look.neck)) await put(s.body, makeVoxel(look.neck!, true));
      for (const id of [look.overlay, look.orbit])
        if (on(id)) {
          const w = await wearOn(v, id!, `${BASE}/wear`, slim);
          w?.tick(1000);
          undo.push(() => w?.dispose());
        }
      for (const [id, load] of [[look.follower, () => loadFollower(look.follower!, `${BASE}/followers`)], [look.pet, () => loadPet(look.pet, `${BASE}/pets`, look.petLeft)]] as const)
        if (on(id)) {
          const m = await load();
          if (!m) continue;
          const dress = look.miniWear && id!.startsWith("mini_you") ? dressMini(m.parts, look, `${BASE}/capes`, `${BASE}/wings`) : null;
          p.add(m.group);
          await wait(dress ? 160 : 0);
          m.tick(1000);
          dress?.tick(1000);
          m.group.scale.setScalar(1);
          undo.push(() => (p.remove(m.group), dress?.dispose(), m.dispose()));
        }
      p.rotation.y = side ? Math.PI - 0.5 : -0.4;
      p.updateMatrixWorld(true);
      const box = new THREE.Box3(new THREE.Vector3(-9, -17, -6), new THREE.Vector3(9, 18, 6)); // the same size on every card
      if (on(look.wings)) box.expandByVector(new THREE.Vector3(14, 4, 0));
      if (on(look.follower)) box.expandByVector(new THREE.Vector3(5, 0, 0));
      aim(v, box, 1.05, 0.06);
      v.render();
      const url = v.canvas.toDataURL("image/png");
      cache.set(k, url);
      return url;
    } finally {
      for (const u of undo) u();
      v.loadCape(null);
      s.leftArm.rotation.set(0, 0, 0);
      s.rightArm.rotation.set(0, 0, 0);
    }
  }), drop);
}

/** The whole player from far away with a narrow lens (no perspective), so points can be drawn onto the picture exactly. */
async function bodyShot(v: SkinViewer, kind: BodyKind, id: string, slim: boolean) {
  const p = v.playerObject;
  const worn = kind === "overlay" || kind === "orbit" ? await wearOn(v, id, `${BASE}/wear`, slim) : null;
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
