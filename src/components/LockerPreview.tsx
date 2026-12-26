import { useEffect, useRef } from "react";
// the halo, hat and aura shapes are shared with the website's 3D viewer, so both look like the game
import { CUSTOM_CAPES, auraColour, auraPoints, fitFace, glow, makeHalo, makeHat, makeShield, makeVoxel, playCape, setHatBase, setShieldBase } from "../../website-src/helpers.js";
import { loadFollower } from "../../website-src/followers.js";
import { loadPet, setMiniSkin } from "../../website-src/pets.js";
import { dressMini, miniKey } from "../../website-src/mini.js";
import { wearer } from "../../website-src/wear.js";
import { makeWings } from "../../website-src/wings.js";
import { setGameTextures, setWorldBase, worldPicker } from "../../website-src/world.js";

export { auraPoints };
setHatBase("/cosmetics/hats"); // the launcher keeps the voxel hats here
setShieldBase("/cosmetics/shields");
setWorldBase("/worlds");
setGameTextures(async (names) => {
  const got = await api.icons(names.map((n) => "block:" + n));
  return Object.fromEntries(Object.entries(got).map(([n, png]) => [n.slice(6), png]));
}); // the real blocks, out of the installed game
import * as THREE from "three";
import { IdleAnimation, SkinViewer } from "skinview3d";
import { api, Look } from "../api";
import "../../website/assets/emote-poses.js"; // window.CCEmotes: the simple poses
import { emoteYaw, loadEmote, playEmote } from "../../website-src/emotes.js";



/** A Mini You that wears your cosmetics too, when the Locker says so. */
function dressed<T extends { parts: Record<string, THREE.Object3D>; tick(now: number): void; dispose(): void }>(p: T, id: string, look: Look): T {
  if (!id.startsWith("mini_you") || !look.miniWear) return p;
  const on = dressMini(p.parts, look, "/cosmetics/capes", "/cosmetics/wings");
  return { ...p, tick: (now: number) => (p.tick(now), on.tick(now)), dispose: () => (on.dispose(), p.dispose()) };
}

// A 3D player wearing the look: cape or wings on the back, halo and hat on the head, the aura around the body.
export default function LockerPreview({ skin, slim, look, cape, wings, zoom = 0.78, front = false, emote = null, worlds = false, tag }: { skin: string; slim: boolean; look: Look; cape: string | null; wings: string | null; zoom?: number; front?: boolean; emote?: string | null; worlds?: boolean; tag?: React.RefObject<HTMLElement | null> }) {
  const box_ = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewer = useRef<SkinViewer | null>(null);
  const extras = useRef<{ halo?: THREE.Group; hat?: THREE.Group; aura?: THREE.Group; shield?: THREE.Group }>({});
  const wears = useRef<ReturnType<typeof wearer> | null>(null);
  const follower = useRef<{ group: THREE.Group; tick(now: number): void; dispose(): void } | null>(null);
  const pet = useRef<{ group: THREE.Group; tick(now: number): void; setColor(c: number): void; dispose(): void } | null>(null);
  const wingObj = useRef<{ group: THREE.Group; tick(now: number): void; dispose(): void } | null>(null);
  const lookRef = useRef(look);
  lookRef.current = look;
  const idleRef = useRef<IdleAnimation | null>(null);
  const acting = useRef<((now: number) => void) | null>(null); // the emote being played

  useEffect(() => {
    if (!canvas.current || !box_.current) return;
    const v = new SkinViewer({ canvas: canvas.current, width: box_.current.clientWidth || 320, height: box_.current.clientHeight || 420, zoom, fov: 40 });
    v.controls.enableZoom = false;
    v.controls.enablePan = false;
    v.autoRotate = true;
    v.autoRotateSpeed = 0.6;
    v.playerWrapper.rotation.y = front ? -0.45 : Math.PI + 0.5; // the Locker starts from behind, so the cape / wings show
    v.globalLight.intensity = 3;
    v.cameraLight.intensity = 0.7;
    const idle = new IdleAnimation();
    v.animation = idle;
    idleRef.current = idle;
    viewer.current = v;
    wears.current = wearer(v, "/cosmetics/wear");
    // skinview3d only stops "user rotating" on a mouseup over the canvas: let go outside it and the spin stopped for good
    const letGo = () => { (v as unknown as { isUserRotating: boolean }).isUserRotating = false; };
    window.addEventListener("pointerup", letGo);
    window.addEventListener("blur", letGo);
    // once you turn the player yourself it stays where you left it: no more idle spin and no drifting on
    v.controls.enableDamping = false;
    const el = canvas.current;
    const grab = () => { v.autoRotate = false; };
    el.addEventListener("pointerdown", grab);
    const ro = new ResizeObserver(() => box_.current && v.setSize(box_.current.clientWidth, box_.current.clientHeight));
    ro.observe(box_.current);

    // the aura: a pool of glowing dots moved every frame
    const aura = new THREE.Group();
    const dots: THREE.Mesh[] = [];
    for (let i = 0; i < 160; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), glow(0xffffff, 0));
      dots.push(m);
      aura.add(m);
    }
    v.playerObject.add(aura);
    extras.current.aura = aura;
    // the button with the block worlds around the player (off until it's pressed)
    const world = worlds ? worldPicker(box_.current, v) : null;
    // the name tag (an element of the page) sits right above the head, or above what's worn on it
    const headBox = new THREE.Box3();
    const part = new THREE.Box3();
    const top = new THREE.Vector3();
    let measured = 0;
    let headTop = 16;
    let tagY = NaN;
    const placeTag = (now: number) => {
      const el = tag?.current;
      const host = el?.offsetParent;
      if (!el || !host || !canvas.current) return;
      if (now - measured > 400) {
        measured = now;
        headBox.makeEmpty();
        v.playerObject.skin.head.updateWorldMatrix(true, true);
        // only what shows: skinview3d keeps hidden ears on every head
        v.playerObject.skin.head.traverseVisible((o) => {
          const g = (o as THREE.Mesh).geometry;
          if (!g) return;
          if (!g.boundingBox) g.computeBoundingBox();
          if (g.boundingBox) headBox.union(part.copy(g.boundingBox).applyMatrix4(o.matrixWorld));
        });
        if (Number.isFinite(headBox.max.y)) headTop = headBox.max.y;
      }
      const c = canvas.current.getBoundingClientRect();
      const h = host.getBoundingClientRect();
      top.set(0, headTop, 0).project(v.camera);
      const y = Math.max(12, c.top - h.top + ((1 - top.y) / 2) * c.height - el.offsetHeight - 10);
      tagY = Number.isNaN(tagY) ? y : tagY + (y - tagY) * 0.12;
      el.style.top = `${Math.round(tagY)}px`;
    };
    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const now = performance.now();
      const l = lookRef.current;
      pet.current?.tick(now);
      follower.current?.tick(now);
      wears.current?.tick(now);
      world?.tick(now);
      acting.current?.(now);
      placeTag(now);
      // feet of the model: skinview3d's player is 32 units tall, centred on 0
      const unit = 16;
      const feet = -16;
      let i = 0;
      // the aura, then the walk trail (its own slot)
      for (const style of [l.aura, l.trail ?? "none"]) {
        if (style === "none") continue;
        auraPoints(style, now, (x, y, z, size, bright, t) => {
          const d = dots[i++];
          if (!d) return;
          d.visible = true;
          d.position.set(x * unit, feet + y * unit, z * unit);
          d.scale.setScalar(Math.max(0.35, size * unit * 0.8));
          const mat = d.material as THREE.MeshBasicMaterial;
          mat.color = auraColour(style, l.auraColor, t, now);
          mat.opacity = Math.max(0, Math.min(1, bright));
        });
      }
      for (; i < dots.length; i++) dots[i].visible = false;
      // wings: the elytra shape held out to the sides and beating, like the client (WingsFeature.java)
      wingObj.current?.tick(now);
      extras.current.hat?.userData.tick?.(now); // the fire of the Fire horns
      extras.current.shield?.userData.tick?.(now, viewer.current?.playerObject.skin.leftArm); // animated, blocks now and then
      // orbiting sparks of the halo
      const halo = extras.current.halo;
      if (halo) {
        halo.position.y = 11 + Math.sin(now / 700) * 0.25;
        if (halo.userData.spin) halo.rotation.y = -(now / 1000) * 0.21; // the wreath turns slowly, like in game
        halo.userData.tick?.(now); // the smoke ring
        halo.children.forEach((c) => {
          if (c.userData.orbit !== undefined) {
            const a = now / 600 + (c.userData.orbit * Math.PI * 2) / 3;
            c.position.set(Math.cos(a) * 4.6, 0, Math.sin(a) * 4.6);
          }
        });
      }
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointerup", letGo);
      window.removeEventListener("blur", letGo);
      el.removeEventListener("pointerdown", grab);
      ro.disconnect();
      world?.dispose();
      v.dispose();
      viewer.current = null;
      extras.current = {};
    };
  }, []);

  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    if (skin) {
      const mini = () => setMiniSkin(v.skinCanvas, slim); // the Mini You cosmetics wear it too
      mini();
      Promise.resolve(v.loadSkin(skin, { model: slim ? "slim" : "default" })).then(mini, () => {});
    } else v.loadSkin(null);
  }, [skin, slim]);

  // overlay, orbit
  useEffect(() => {
    wears.current?.set(look, slim);
  }, [look, slim, skin]);

  // the cape: Com Client's capes are (mostly animated) strips that come with the launcher. Wings are their own
  // model (below), so the cape keeps showing under them, like in game.
  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    let stop: (() => void) | null = null;
    let gone = false;
    if (CUSTOM_CAPES[look.cape]) {
      const img = new Image();
      img.onload = () => {
        if (!gone) stop = playCape(v, img, look.cape);
      };
      img.src = `/cosmetics/capes/${look.cape.slice(3)}.png`;
    } else if (cape) v.loadCape(cape, { backEquipment: "cape" });
    else v.loadCape(null);
    return () => {
      gone = true;
      if (stop) stop();
    };
  }, [cape, look.cape]);

  // wings, in their type (classic, butterfly, seraph, fairy, drake)
  useEffect(() => {
    const v = viewer.current;
    if (!v || !wings || look.wings === "none") return;
    let gone = false;
    let mine: typeof wingObj.current = null;
    makeWings(look.wings, wings).then((w) => {
      if (!w) return;
      if (gone) return w.dispose();
      mine = w;
      wingObj.current = w;
      v.playerObject.add(w.group);
    });
    return () => {
      gone = true;
      if (mine) {
        v.playerObject.remove(mine.group);
        mine.dispose();
        if (wingObj.current === mine) wingObj.current = null;
      }
    };
  }, [wings, look.wings]);

  // halo + hat on the head
  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    const head = v.playerObject.skin.head;
    for (const k of ["halo", "hat"] as const) {
      const old = extras.current[k];
      if (old) {
        head.remove(old);
        old.userData.dispose?.();
        delete extras.current[k];
      }
    }
    if (look.halo !== "none") {
      extras.current.halo = makeHalo(look.halo, look.haloColor & 0xffffff);
      head.add(extras.current.halo);
    }
    if (look.hat !== "none") {
      extras.current.hat = makeHat(look.hat, look.hatColor & 0xffffff);
      head.add(extras.current.hat);
    }
  }, [look.halo, look.haloColor, look.hat, look.hatColor]);

  // the shield, in the left hand like in game
  useEffect(() => {
    const v = viewer.current;
    const id = look.shield ?? "none";
    if (!v || id === "none") return;
    const g = makeShield(id);
    const skin = v.playerObject.skin;
    skin.add(g);
    extras.current.shield = g;
    return () => {
      skin.remove(g);
      skin.leftArm.rotation.x = 0;
      g.userData.dispose?.();
      if (extras.current.shield === g) delete extras.current.shield;
    };
  }, [look.shield]);

  // face item on the head, back item on the body
  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    const parts = { face: v.playerObject.skin.head, back: v.playerObject.skin.body, neck: v.playerObject.skin.body };
    for (const k of ["face", "back", "neck"] as const) {
      const old = (extras.current as Record<string, THREE.Group | undefined>)[k];
      if (old) {
        parts[k].remove(old);
        delete (extras.current as Record<string, THREE.Group | undefined>)[k];
      }
      const id = look[k] ?? "none";
      if (id !== "none") {
        const g = makeVoxel(id, k !== "face");
        if (k === "face") fitFace(g, look); // where it was fitted to the skin's eyes in game
        (extras.current as Record<string, THREE.Group | undefined>)[k] = g;
        parts[k].add(g);
      }
    }
  }, [look.face, look.back, look.neck, look.faceX, look.faceY, look.faceFlip]);

  // the pet that walks behind you: here it stands beside your feet
  useEffect(() => {
    const v = viewer.current;
    const id = look.follower ?? "none";
    if (!v || id === "none") return;
    let gone = false;
    let mine: typeof follower.current = null;
    loadFollower(id, "/cosmetics/followers").then((p) => {
      if (!p) return;
      p = dressed(p, id, lookRef.current);
      if (gone) return p.dispose();
      mine = p;
      follower.current = p;
      v.playerObject.add(p.group);
    });
    return () => {
      gone = true;
      if (mine) {
        v.playerObject.remove(mine.group);
        mine.dispose();
        if (follower.current === mine) follower.current = null;
      }
    };
  }, [look.follower, look.follower?.startsWith("mini_you") ? miniKey(look) : "", skin]);

  // the buddy on (or beside) the shoulder
  useEffect(() => {
    const v = viewer.current;
    if (!v || look.pet === "none") return;
    let gone = false;
    let mine: typeof pet.current = null;
    loadPet(look.pet, "/cosmetics/pets", look.petLeft).then((p) => {
      if (!p) return;
      p = dressed(p, look.pet, lookRef.current);
      if (gone) return p.dispose();
      mine = p;
      pet.current = p;
      p.setColor(lookRef.current.petColor ?? -1);
      v.playerObject.add(p.group);
    });
    return () => {
      gone = true;
      if (mine) {
        v.playerObject.remove(mine.group);
        mine.dispose();
        if (pet.current === mine) pet.current = null;
      }
    };
  }, [look.pet, look.petLeft, look.pet.startsWith("mini_you") ? miniKey(look) : "", skin]);

  // the pet's color (own colors, a tint or a rainbow), the same as in game
  useEffect(() => {
    pet.current?.setColor(look.petColor ?? -1);
  }, [look.petColor, look.pet]);

  // an emote (the Locker's Emotes tab): the player does it like in game, seen from the front; none = back to standing idle
  useEffect(() => {
    const v = viewer.current;
    if (!v || !emote) return;
    let gone = false;
    let mine: ReturnType<typeof playEmote> | null = null;
    loadEmote(emote)
      .then((e) => {
        if (gone) return;
        v.animation = null;
        v.autoRotate = false;
        v.playerWrapper.rotation.y = emoteYaw(emote);
        mine = playEmote(v.playerObject, emote, e);
        const start = performance.now();
        acting.current = (now) => mine?.at((now - start) / 1000);
      })
      .catch((e) => console.warn("emote", emote, e));
    return () => {
      gone = true;
      acting.current = null;
      mine?.dispose();
      if (idleRef.current) v.animation = idleRef.current;
    };
  }, [emote]);

  return (
    <div ref={box_} className="skin-model locker-model">
      <canvas ref={canvas} />
    </div>
  );
}
