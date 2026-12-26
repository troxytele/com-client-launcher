// The website's 3D player: skin + cape / wings + halo + hat + aura, the same as the launcher's Locker and the game.
// Built into website/assets/viewer.js with:  npm run build:web
import * as THREE from "three";
import { IdleAnimation, SkinViewer } from "skinview3d";
import { CUSTOM_CAPES, auraColour, auraPoints, ownColour, fitFace, glow, makeHalo, makeHat, makeShield, makeVoxel, playCape } from "./helpers.js";
import { loadPet } from "./pets.js";
import { loadFollower } from "./followers.js";
import { dressMini, miniKey } from "./mini.js";
import { setMiniSkin } from "./pets.js";
import { wearer } from "./wear.js";
import { makeWings } from "./wings.js";
import { worldPicker, worldSwitch } from "./world.js";
import { emoteYaw, loadEmote, playEmote, setEmoteBase } from "./emotes.js";
import { itemShot, setShotBase } from "../src/itemShots"; // the cards of everything worn
import { emotePicture, emotePlay } from "../src/emoteShots"; // the emote cards, the same as in the launcher

setEmoteBase("/assets/emotes");
setShotBase("/assets/cosmetics");

// the cosmetics cards: every item worn on Steve or on the skin you typed in, the same pictures as in the launcher
const skinData = new Map();
function skinFor(urls) {
  const key = urls.join("|");
  if (!skinData.has(key))
    skinData.set(key, (async () => {
      for (const u of urls) {
        const img = await loadImage(u, 7000);
        if (!img) continue;
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        c.getContext("2d").drawImage(img, 0, 0);
        return c.toDataURL("image/png");
      }
      skinData.delete(key); // offline: the next card tries again
      return "";
    })());
  return skinData.get(key);
}
const itemPicture = async (kind, id, color, urls, slim, drop) => itemShot(kind, id, color, await skinFor(urls), slim, drop);

const loadImage = (url, ms) =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const t = setTimeout(() => resolve(null), ms);
    img.onload = () => {
      clearTimeout(t);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(t);
      resolve(null);
    };
    img.src = url;
  });

function create(canvas, { width = 320, height = 420, rotate = true, fromBehind = true, zoom = 0.78 } = {}) {
  const v = new SkinViewer({ canvas, width, height, zoom, fov: 40 });
  v.controls.enableZoom = false;
  v.controls.enablePan = false;
  v.autoRotate = rotate;
  v.autoRotateSpeed = 0.6;
  v.playerWrapper.rotation.y = fromBehind ? Math.PI + 0.5 : 0.45;
  v.globalLight.intensity = 3;
  v.cameraLight.intensity = 0.7;
  v.animation = new IdleAnimation();
  // skinview3d only stops "user rotating" on a mouseup over the canvas: let go outside it and the spin stopped for good
  const letGo = () => { v.isUserRotating = false; };
  window.addEventListener("pointerup", letGo);
  window.addEventListener("blur", letGo);
  // once you turn the player yourself it stays where you left it: no more idle spin and no drifting on
  v.controls.enableDamping = false;
  const grab = () => { v.autoRotate = false; };
  canvas.addEventListener("pointerdown", grab);

  let look = { cape: "none", wings: "none", halo: "none", haloColor: 0, hat: "none", hatColor: 0, aura: "none", auraColor: 0 };
  const extras = {};
  let skinCall = 0;
  let capeCall = 0;
  let pet = null;
  let petKey = "";
  let slimNow = false;
  const wears = wearer(v, PET_BASE.replace(/pets$/, "wear"));
  let follower = null; // the pet beside your feet
  let followerKey = "";
  let followerCall = 0;
  let petCall = 0;
  let stopCape = null;
  let wings = null;
  let wingKey = "";
  let wingCall = 0;
  const aura = new THREE.Group();
  const dots = [];
  for (let i = 0; i < 160; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), glow(0xffffff, 0));
    dots.push(m);
    aura.add(m);
  }
  v.playerObject.add(aura);

  let world = null; // the block worlds around the player (worlds())
  let act = null; // the emote being played
  let actCall = 0;
  const idle = v.animation;
  let frame = 0;
  const tick = () => {
    frame = requestAnimationFrame(tick);
    const now = performance.now();
    let i = 0;
    // the aura, then the walk trail (its own slot)
    for (const style of [look.aura, look.trail]) {
      if (!style || style === "none") continue;
      auraPoints(style, now, (x, y, z, size, bright, t) => {
        const d = dots[i++];
        if (!d) return;
        d.visible = true;
        d.position.set(x * 16, -16 + y * 16, z * 16);
        d.scale.setScalar(Math.max(0.35, size * 16 * 0.8));
        d.material.color = auraColour(style, look.auraColor, t, now);
        d.material.opacity = Math.max(0, Math.min(1, bright));
      });
    }
    for (; i < dots.length; i++) dots[i].visible = false;
    if (wings) wings.tick(now);
    if (world) world.tick(now);
    if (act) act.p.at((now - act.start) / 1000);
    const halo = extras.halo;
    if (pet) pet.tick(now);
    if (follower) follower.tick(now);
    wears.tick(now);
    if (extras.hat && extras.hat.userData.tick) extras.hat.userData.tick(now); // the fire of the Fire horns
    if (extras.shield) extras.shield.userData.tick(now, v.playerObject.skin.leftArm); // animated, blocks now and then
    if (halo) {
      halo.position.y = 11 + Math.sin(now / 700) * 0.25;
      if (halo.userData.spin) halo.rotation.y = -(now / 1000) * 0.21; // the wreath turns slowly, like in game
      halo.children.forEach((c) => {
        if (c.userData.orbit !== undefined) {
          const a = now / 600 + (c.userData.orbit * Math.PI * 2) / 3;
          c.position.set(Math.cos(a) * 4.6, 0, Math.sin(a) * 4.6);
        }
      });
    }
  };
  tick();

  return {
    viewer: v,
    setSize: (w, h) => v.setSize(w, h),
    /** Adds the background button (off until it's pressed) to the box around the canvas. */
    worlds(box) {
      world ||= worldPicker(box, v);
    },
    /** One of the block worlds without the button (the home page): a biome's id, or "none". */
    world(id) {
      world ||= worldSwitch(v);
      return world.set(id);
    },
    /** Plays an emote until the next one; null = back to standing. */
    async emote(id, turn = true) {
      const mine = ++actCall;
      const e = id ? await loadEmote(id).catch((err) => console.warn("emote", id, err)) : null;
      if (mine !== actCall) return;
      act?.p.dispose();
      act = null;
      v.animation = e ? null : idle;
      if (!e) return;
      if (turn) {
        v.autoRotate = false;
        v.playerWrapper.rotation.y = emoteYaw(id);
      }
      act = { p: playEmote(v.playerObject, id, e), start: performance.now() };
    },
    /** Shows the first skin of `urls` that loads (each gets a few seconds), so a slow server never leaves the
     *  player blank. A newer setSkin call always wins over an older one that finishes late. */
    async setSkin(urls, slim) {
      const mine = ++skinCall;
      for (const url of [].concat(urls).filter(Boolean)) {
        const img = await loadImage(url, 7000);
        if (mine !== skinCall) return;
        if (img) {
          v.loadSkin(img, { model: slim ? "slim" : "default" });
          slimNow = !!slim;
          setMiniSkin(v.skinCanvas, slim);
          wears.reset();
          wears.set(look, slimNow);
          return;
        }
      }
      if (mine === skinCall) v.loadSkin(null);
    },
    /** look as the backend stores it; capeUrl / wingUrl are texture URLs (or null). */
    setLook(next, capeUrl, wingUrl) {
      look = { ...look, ...(next || {}) };
      const mine = ++capeCall;
      if (stopCape) {
        stopCape();
        stopCape = null;
      }
      // wings are their own model, so the cape (animated or not) shows under them, like in game
      const wk = wingUrl && look.wings && look.wings !== "none" ? look.wings + "|" + wingUrl : "";
      if (wk !== wingKey) {
        wingKey = wk;
        const mineW = ++wingCall;
        if (wings) {
          v.playerObject.remove(wings.group);
          wings.dispose();
          wings = null;
        }
        if (wk)
          makeWings(look.wings, wingUrl).then((w) => {
            if (!w) return;
            if (mineW !== wingCall) return w.dispose();
            wings = w;
            v.playerObject.add(w.group);
          });
      }
      try {
        if (CUSTOM_CAPES[look.cape]) {
          // Com Client's own capes are animated strips that come with the website
          loadImage(`/assets/cosmetics/capes/${look.cape.slice(3)}.png`, 7000).then((img) => {
            if (img && mine === capeCall) stopCape = playCape(v, img, look.cape);
          });
        } else if (capeUrl) v.loadCape(capeUrl, { backEquipment: "cape" });
        else v.loadCape(null);
      } catch {
        v.loadCape(null);
      }
      const head = v.playerObject.skin.head;
      for (const k of ["halo", "hat"]) {
        if (extras[k]) {
          head.remove(extras[k]);
          if (extras[k].userData.dispose) extras[k].userData.dispose();
          delete extras[k];
        }
      }
      if (look.halo && look.halo !== "none") head.add((extras.halo = makeHalo(look.halo, look.haloColor & 0xffffff)));
      if (look.hat && look.hat !== "none") head.add((extras.hat = makeHat(look.hat, look.hatColor & 0xffffff)));
      // face item on the head, back item on the body
      const bodyPart = v.playerObject.skin.body;
      if (extras.face) head.remove(extras.face);
      if (extras.back) bodyPart.remove(extras.back);
      if (extras.neck) bodyPart.remove(extras.neck);
      delete extras.face;
      delete extras.back;
      delete extras.neck;
      if (look.face && look.face !== "none") head.add((extras.face = fitFace(makeVoxel(look.face, false), look)));
      if (look.back && look.back !== "none") bodyPart.add((extras.back = makeVoxel(look.back, true)));
      if (look.neck && look.neck !== "none") bodyPart.add((extras.neck = makeVoxel(look.neck, true)));
      // the shield, in the left hand like in game (rebuilt only when it changes)
      const sid = look.shield && look.shield !== "none" ? look.shield : "";
      if (sid !== (extras.shield ? extras.shield.userData.id : "")) {
        const skin = v.playerObject.skin;
        if (extras.shield) {
          skin.remove(extras.shield);
          skin.leftArm.rotation.x = 0;
          extras.shield.userData.dispose();
          delete extras.shield;
        }
        if (sid) {
          extras.shield = makeShield(sid);
          extras.shield.userData.id = sid;
          skin.add(extras.shield);
        }
      }
      wears.set(look, slimNow);
      const dress = (p, id) => (id.startsWith("mini_you") && look.miniWear ? wearing(p, dressMini(p.parts, look, PET_BASE.replace(/pets$/, "capes"), PET_BASE.replace(/pets$/, "wings"))) : p);
      const fkey = look.follower && look.follower !== "none" ? look.follower + (look.follower.startsWith("mini_you") ? miniKey(look) : "") : "";
      if (fkey !== followerKey) {
        followerKey = fkey;
        const mine3 = ++followerCall;
        if (follower) {
          v.playerObject.remove(follower.group);
          follower.dispose();
          follower = null;
        }
        if (fkey)
          loadFollower(look.follower, PET_BASE.replace(/pets$/, "followers")).then((p) => {
            if (!p) return;
            p = dress(p, look.follower);
            if (mine3 !== followerCall) return p.dispose();
            follower = p;
            v.playerObject.add(p.group);
          });
      }
      // the buddy on (or beside) the shoulder
      const key = look.pet && look.pet !== "none" ? look.pet + (look.petLeft ? ":left" : "") + (look.pet.startsWith("mini_you") ? miniKey(look) : "") : "";
      if (pet) pet.setColor(look.petColor ?? -1);
      if (key !== petKey) {
        petKey = key;
        const mine2 = ++petCall;
        if (pet) {
          v.playerObject.remove(pet.group);
          pet.dispose();
          pet = null;
        }
        if (key)
          loadPet(look.pet, PET_BASE, !!look.petLeft).then((p) => {
            if (!p) return;
            p = dress(p, look.pet);
            if (mine2 !== petCall) return p.dispose();
            pet = p;
            p.setColor(look.petColor ?? -1);
            v.playerObject.add(p.group);
          });
      }
    },
    dispose() {
      window.removeEventListener("pointerup", letGo);
      if (extras.shield) extras.shield.userData.dispose();
      window.removeEventListener("blur", letGo);
      canvas.removeEventListener("pointerdown", grab);
      cancelAnimationFrame(frame);
      actCall++;
      act?.p.dispose();
      if (stopCape) stopCape();
      if (wings) wings.dispose();
      if (world) world.dispose();
      v.dispose();
    },
  };
}

/** A pet together with what it wears. */
function wearing(p, on) {
  return { ...p, tick: (now) => (p.tick(now), on.tick(now)), dispose: () => (on.dispose(), p.dispose()) };
}

// where pets' models and textures are (the launcher sets its own before creating a viewer)
let PET_BASE = "/assets/cosmetics/pets";
window.CCViewer = { create, setPetBase: (b) => (PET_BASE = b), ownColour, emotePicture, emotePlay, itemPicture };
