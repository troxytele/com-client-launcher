// The emote cards' pictures: your own skin doing the emote, with its props. One hidden 3D viewer draws the still pictures
// one after another (kept for later); a second one plays the card you point at.
import * as THREE from "three";
import { SkinViewer } from "skinview3d";
import "../website/assets/emote-poses.js";
import { Emote, emoteYaw, loadEmote, playEmote } from "../website-src/emotes.js";

const SIZE = 224;
type Stage = { v: SkinViewer; skin: string };
let still: Stage | null = null;
let live: Stage | null = null;
let chain: Promise<unknown> = Promise.resolve();
let stopLive: (() => void) | null = null;
const pictures = new Map<string, string>();
const frames = new Map<string, { centre: THREE.Vector3; radius: number }>();

/** The moment (part of one round) that shows an emote best; the rest use 0.4. */
const BEST: Record<string, number> = { wave: 0.267, clap: 0.708, cake: 0.333, popcorn: 0.214, high_five: 0.267, ak_spray: 0.252, champagne: 0.472, trophy_lift: 0.484, briefcase: 0.557, watch_flex: 0.541, gold_chain: 0.505, car_keys: 0.721, cigar: 0.268, stonks_phone: 0.65, mogged: 0.24, stretch: 0.3, blow_kiss: 0.75, breakdance_flare: 0.7, gangnam_style: 0.3, love: 0.95, larp: 0.65,
  air_guitar: 0.31, grand_bow: 0.5, tantrum: 0.43, bobblehead: 0.23, zen_float: 0.38, snow_angel: 0.58, push_ups: 0.38, jumping_jacks: 0.57, sleepy_nod: 0.48, moon_hop: 0.34, drama_faint: 0.13, brrr: 0.41, snowball_throw: 0.48, hot_cocoa: 0.22, rocket_launch: 0.6,
  moonwalk: 0.241, chicken_dance: 0.116, floss: 0.226, worm: 0.274, noodle_arms: 0.321, hmph: 0.315, make_it_rain: 0.647, money_gun: 0.243, cheer: 0.246, point: 0.221, facepalm: 0.289, dab: 0.34, sit: 0.185, tpose: 0.102, chair: 0.605, head_dribble: 0.375, headspin: 0.5, gold_throne: 0.581, money_bath: 0.574 };
/** Emotes that need more room than a standing player: half as wide, half as high (pixels). */
const WIDE: Record<string, [number, number]> = { moonwalk: [27, 18], worm: [23, 16], noodle_arms: [34, 23], chicken_dance: [18, 19], make_it_rain: [16, 22], money_gun: [21, 19], champagne: [16, 24], briefcase: [21, 20], ak_spray: [21, 19], cheer: [17, 22], dab: [16, 19], cake: [15, 19], gold_throne: [16, 24], money_bath: [22, 20] };
const CAR = new Set(["larp", "maybach_bounce"]);

function stage(): Stage {
  const v = new SkinViewer({ canvas: document.createElement("canvas"), width: SIZE, height: SIZE, pixelRatio: 1, preserveDrawingBuffer: true, renderPaused: true, fov: 30 });
  v.globalLight.intensity = 3;
  v.cameraLight.intensity = 0.7;
  v.background = null;
  return { v, skin: "" };
}
async function dress(s: Stage, skin: string, slim: boolean) {
  const want = skin + slim;
  if (s.skin === want) return;
  if (skin) {
    try {
      await s.v.loadSkin(skin, { model: slim ? "slim" : "default" });
    } catch (e) {
      if (!skin.includes("/public/cape/")) throw e;
      await s.v.loadSkin("/assets/house-skin.png", { model: "default" }); // website: the default player's skin comes from our server; it's down
    }
  }
  else {
    const c = document.createElement("canvas"); // no skin yet: a plain grey figure
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    g.fillStyle = "#8b8b99";
    g.fillRect(0, 0, 64, 32);
    g.fillRect(16, 48, 32, 16);
    await s.v.loadSkin(c, { model: "default" });
  }
  s.skin = want;
}

/** Where the camera has to look so the whole emote fits. */
function frame(s: Stage, id: string, e: Emote, at: (t: number) => void) {
  s.v.playerWrapper.rotation.y = emoteYaw(id);
  const known = frames.get(id);
  if (known) return known;
  const box = new THREE.Box3();
  const one = new THREE.Box3();
  for (const q of id === "moonwalk" ? [0.08, 0.41, 0.53, 0.99] : [0.25, 0.45, 0.65, 0.85]) { // (it turns around at the far ends)
    at(e.seconds * q);
    s.v.playerWrapper.updateMatrixWorld(true);
    s.v.playerObject.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry.attributes.position) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      one.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld);
      box.union(one);
    });
  }
  // flying money, casings and drops may leave the picture; the player and a car stay in it
  const [w, h] = CAR.has(id) ? [44, 26] : (WIDE[id] ?? [15, 19]);
  const low = new THREE.Vector3(-w, -17, -99);
  const high = new THREE.Vector3(w, -17 + 2 * h, 99);
  box.intersect(new THREE.Box3(low, high));
  if (id === "briefcase") box.min.y -= 6; // the open case lies in front of the player, so it shows lower
  const centre = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const out = { centre: new THREE.Vector3(centre.x, centre.y, 0), radius: Math.max(size.x, size.y, 15) / 2 + 2.6 };
  frames.set(id, out);
  return out;
}
function draw(s: Stage, f: { centre: THREE.Vector3; radius: number }) {
  const cam = s.v.camera;
  const d = f.radius / Math.tan((cam.fov * Math.PI) / 360) + 6;
  cam.position.set(f.centre.x, f.centre.y + d * 0.13, d);
  cam.lookAt(f.centre);
  cam.updateMatrixWorld();
  s.v.render();
}
const paint = (to: HTMLCanvasElement, from: CanvasImageSource) => {
  to.width = to.height = SIZE;
  to.getContext("2d")!.drawImage(from, 0, 0, SIZE, SIZE);
};
const key = (id: string, skin: string, slim: boolean) => `${id}:${slim ? "s" : "c"}:${skin.length}:${skin.slice(-32)}`;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The still picture of an emote with this skin, as a data URL. */
export function emotePicture(id: string, skin: string, slim: boolean, wanted: () => boolean): Promise<string | null> {
  const k = key(id, skin, slim);
  const hit = pictures.get(k);
  if (hit) return Promise.resolve(hit);
  const job = chain.then(async () => {
    if (!wanted()) return null;
    still ||= stage();
    await dress(still, skin, slim);
    const e = await loadEmote(id);
    const p = playEmote(still.v.playerObject, id, e);
    try {
      const f = frame(still, id, e, p.at);
      p.at(e.seconds * (BEST[id] ?? 0.4));
      draw(still, f);
      if (e.kind !== "pose") {
        await wait(50); // the props' textures
        draw(still, f);
      }
      const url = still.v.canvas.toDataURL("image/webp", 0.9);
      pictures.set(k, url);
      return url;
    } finally {
      p.dispose();
    }
  });
  chain = job.catch(() => undefined);
  return job;
}

/** Plays an emote on a card until the returned function is called. Only one card plays at a time. */
export function emotePlay(canvas: HTMLCanvasElement, id: string, skin: string, slim: boolean, first: () => void): () => void {
  stopLive?.();
  let on = true;
  let raf = 0;
  let mine: ReturnType<typeof playEmote> | null = null;
  const stop = () => {
    if (!on) return;
    on = false;
    cancelAnimationFrame(raf);
    mine?.dispose();
    if (stopLive === stop) stopLive = null;
  };
  stopLive = stop;
  (async () => {
    live ||= stage();
    const s = live;
    await dress(s, skin, slim);
    const e = await loadEmote(id);
    if (!on) return;
    mine = playEmote(s.v.playerObject, id, e);
    const f = frame(s, id, e, mine.at);
    const start = performance.now();
    let last = 0;
    const step = (now: number) => {
      if (!on) return;
      raf = requestAnimationFrame(step);
      if (now - last < 24) return; // about 40 pictures a second are plenty for a card
      mine!.at((now - start) / 1000);
      draw(s, f);
      paint(canvas, s.v.canvas);
      if (!last) first();
      last = now;
    };
    raf = requestAnimationFrame(step);
  })().catch((err) => console.warn("emote", id, err));
  return stop;
}
