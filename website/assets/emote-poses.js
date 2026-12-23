"use strict";
// Com Client emotes on the 3D player (skinview3d), the same poses as in game (com.client.emote.Emotes).
// The game's model angles map to skinview3d as: x = pitch, y = -yaw, z = -roll; "down" pixels lower the model.
// window.CCEmotes.animation(id, THREE?) gives an object for SkinViewer.animation; props (chair, popcorn) are
// three.js boxes when THREE is passed in (the website's viewer bundle exposes it as CCViewer.THREE).
(() => {
  const PI = Math.PI;
  const smooth = (x) => {
    x = Math.max(0, Math.min(1, x));
    return x * x * (3 - 2 * x);
  };
  const lerp = (a, c, k) => a + (c - a) * k;

  // emotes posed on the model in game; the rest show a flex pose with their picture
  const POSED = new Set(["wave", "clap", "cheer", "point", "facepalm", "dab", "sit", "cake", "tpose", "chair", "popcorn", "high_five"]);
  // how long one round of the preview takes before it starts again (seconds)
  const LOOP = { wave: 3, clap: 3, cheer: 3, point: 3, facepalm: 3, dab: 2.2, sit: 5, cake: 9, tpose: 4, chair: 6, popcorn: 4.9, high_five: 3.5 };

  const POPCORN_START = 0.5, POPCORN_LOOP = 2.2, POPCORN_MOUTH = 0.55;
  function popcornLift(t) {
    if (t < POPCORN_START) return 0;
    const u = (t - POPCORN_START) % POPCORN_LOOP;
    if (u < 0.25) return 0;
    if (u < POPCORN_MOUTH) return smooth((u - 0.25) / (POPCORN_MOUTH - 0.25));
    if (u < 1.05) return 1;
    return 1 - smooth((u - 1.05) / 0.35);
  }

  const CAKE_YELL = 1.1, CAKE_SHOCK = 4.9, CAKE_TALK = 7.3;
  const cakeBite = (t) => 0.5 - 0.5 * Math.cos((t * PI * 2) / 0.55);

  /** The pose at t seconds: { part: [pitch, yaw, roll] } in the game's angles, plus drop (pixels down). */
  function pose(id, t) {
    const p = {};
    let drop = 0;
    switch (id) {
      case "wave":
        p.rightArm = [-PI * 0.85, 0, 0.35 + 0.35 * Math.sin(t * 9)];
        break;
      case "clap": {
        const c = 0.5 + 0.5 * Math.sin(t * 13);
        p.rightArm = [-1.35, -0.15 - 0.45 * c, 0];
        p.leftArm = [-1.35, 0.15 + 0.45 * c, 0];
        break;
      }
      case "cheer": {
        const a = Math.abs(Math.sin(t * 7));
        p.rightArm = [-2.8 - 0.2 * a, 0, 0.35];
        p.leftArm = [-2.8 - 0.2 * a, 0, -0.35];
        p.head = [-0.25, 0, 0];
        break;
      }
      case "point":
        p.rightArm = [-1.55, -0.05, 0];
        break;
      case "facepalm":
        p.rightArm = [-2.28, -0.78, 0];
        p.leftArm = [0, 0, -0.08];
        p.head = [0.42, 0.12 * Math.sin(t * 7), 0];
        break;
      case "dab":
        p.rightArm = [-2.09, -1.21, 0];
        p.leftArm = [0, 0, -2.36];
        p.head = [0.6, 0.55, 0];
        break;
      case "sit":
        drop = 10;
        p.rightLeg = [-PI / 2, 0.12, 0];
        p.leftLeg = [-PI / 2, -0.12, 0];
        p.rightArm = [-0.35, 0, 0.12];
        p.leftArm = [-0.35, 0, -0.12];
        break;
      case "tpose":
        p.rightArm = [0, 0, PI / 2];
        p.leftArm = [0, 0, -PI / 2];
        break;
      case "chair":
        drop = 2;
        p.rightLeg = [-1.41 - ((t % 4) > 3 ? 0.08 * Math.abs(Math.sin(t * 18)) : 0), 0.314, 0.07];
        p.leftLeg = [-1.41, -0.314, -0.07];
        p.rightArm = [-0.6, -0.08, 0.05];
        p.leftArm = [-0.6, 0.08, -0.05];
        break;
      case "popcorn": {
        const k = popcornLift(t);
        const u = t < POPCORN_START ? 0 : (t - POPCORN_START) % POPCORN_LOOP;
        const dip = u < 0.25 ? 0.12 * Math.sin((u / 0.25) * PI) : 0;
        const chew = u > POPCORN_MOUTH && u < 1.25 ? 0.035 * Math.sin(t * 34) : 0;
        p.leftArm = [-0.95, 0.35, 0];
        p.rightArm = [lerp(-1.57 + dip, -2.19, k), lerp(-0.76, -0.77, k), 0];
        p.head = [lerp(0.22, 0.02, k) + chew, 0, 0];
        break;
      }
      case "high_five": {
        // the preview slaps an invisible partner now and then
        const h = (t % 3.5) - 1.6;
        let pitch = -2.75, lean = 0;
        if (h > -0.45 && h < -0.15) {
          const k = smooth((h + 0.45) / 0.3);
          pitch = lerp(-2.75, -3.0, k);
          lean = -0.06 * k;
        } else if (h >= -0.15 && h < 0) {
          const k = smooth((h + 0.15) / 0.15);
          pitch = lerp(-3.0, -2.05, k);
          lean = lerp(-0.06, 0.14, k);
        } else if (h >= 0 && h < 0.25) {
          const k = h / 0.25;
          pitch = -2.05 - 0.12 * Math.sin(k * PI * 3) * (1 - k);
          lean = 0.14 * (1 - k);
        } else if (h >= 0.25) {
          pitch = lerp(-2.05, -2.75, smooth((h - 0.25) / 0.8));
        }
        p.rightArm = [pitch, -0.18, 0.05];
        p.body = [lean, 0, 0];
        p.head = [-0.1 + lean * 0.5, 0, 0];
        break;
      }
      case "cake": {
        const shock = smooth((t - CAKE_SHOCK) / 0.25) * (1 - smooth((t - CAKE_TALK) / 0.25));
        const yell = smooth((t - CAKE_YELL) / 0.25) * (1 - shock);
        const eat = 1 - smooth((t - CAKE_YELL) / 0.25);
        const k = cakeBite(t);
        const wave = 0.14 * Math.sin(t * 9);
        p.rightArm = [eat * lerp(-1.3, -2.3, k) + yell * (-1.05 + wave) + shock * -2.75, eat * lerp(-0.45, -0.78, k) + yell * 0.35,
          yell * 0.35 + shock * -0.5];
        p.leftArm = [lerp(-PI / 2, -2.75, shock), 0, 0.5 * shock];
        const chew = eat * (k > 0.6 ? 0.04 * Math.sin(t * 30) : 0);
        p.head = [eat * lerp(0.4, 0.08, k) + yell * -0.12 + shock * -0.22 + chew, yell * 0.12 * Math.sin(t * 22) + shock * 0.22 * Math.sin(t * 4.5), 0];
        p.body = [shock * -0.06, 0, 0];
        break;
      }
      default:
        // flex emotes (props, cars, cash): one hand up showing it off
        p.rightArm = [-1.35 + 0.08 * Math.sin(t * 3), -0.35, 0];
        p.leftArm = [-0.25, 0, -0.15];
        p.head = [0.12, 0.1 * Math.sin(t * 1.3), 0];
    }
    return { parts: p, drop };
  }

  /** three.js classes taken from the player model itself (the viewer bundle doesn't export THREE). */
  function threeFrom(pl) {
    let mesh = null;
    pl.traverse((o) => {
      if (!mesh && o.isMesh && o.geometry && o.material && !Array.isArray(o.material)) mesh = o;
    });
    if (!mesh) return null;
    const Mesh = mesh.constructor;
    return {
      Group: function Group() { return new Mesh(); },
      Mesh,
      BoxGeometry: mesh.geometry.constructor,
      MeshStandardMaterial: mesh.material.constructor,
    };
  }

  // ---- props (three.js boxes; the game's model pixels: x, y down from the neck, z = -forward)
  function boxes(THREE, list) {
    const g = new THREE.Group();
    for (const [x0, y0, z0, x1, y1, z1, rgb] of list) {
      const mat = new THREE.MeshStandardMaterial({ color: rgb });
      if ("roughness" in mat) mat.roughness = 0.85;
      if (mat.map !== undefined) mat.map = null;
      mat.transparent = false;
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
      // to the viewer's space: y up with the neck 8 above the middle, z forward
      m.position.set((x0 + x1) / 2, 8 - (y0 + y1) / 2, -(z0 + z1) / 2);
      g.add(m);
    }
    return g;
  }
  function chairProp(THREE) {
    const wood = 0x8b5a33, dark = 0x6a4224, seat = 0x9c6a3e, cushion = 0x3a3a44, top = 16;
    const l = [[-6, top + 0.6, -6, 6, top + 1.8, 3.6, seat], [-5.4, top, -5.6, 5.4, top + 0.6, 2.2, cushion],
      [-5, 21.5, -5.4, 5, 22.3, -4.8, dark], [-5, 21.5, 2.6, 5, 22.3, 3.2, dark],
      [-5.6, 6.5, 2.2, -4.2, top + 0.6, 3.6, wood], [4.2, 6.5, 2.2, 5.6, top + 0.6, 3.6, wood], [-5.8, 5.6, 2, 5.8, 7.4, 3.8, dark]];
    for (const x of [-5.3, 3.9]) l.push([x, top + 1.8, -5.8, x + 1.4, 24, -4.4, wood], [x, top + 1.8, 2.2, x + 1.4, 24, 3.6, wood]);
    for (const y of [9.5, 13]) l.push([-4.2, y, 2.5, 4.2, y + 1.6, 3.3, wood]);
    return boxes(THREE, l);
  }
  function popcornProp(THREE) {
    // in front of the left hand (where the arm holds it in the pose), stripes and a heap
    const cx = 2.6, cy = 7.6, cz = -8, r = 3.1, l = [];
    for (let i = 0; i < 4; i++) {
      const a0 = -r + (i * r * 2) / 4, a1 = a0 + (r * 2) / 4, c = i % 2 ? 0xf4f1ea : 0xd8262e;
      l.push([cx + a0, cy - 7.2, cz - r, cx + a1, cy + 0.6, cz - r + 0.6, c], [cx + a0, cy - 7.2, cz + r - 0.6, cx + a1, cy + 0.6, cz + r, c],
        [cx - r, cy - 7.2, cz + a0, cx - r + 0.6, cy + 0.6, cz + a1, c], [cx + r - 0.6, cy - 7.2, cz + a0, cx + r, cy + 0.6, cz + a1, c]);
    }
    l.push([cx - r + 0.5, cy - 7.6, cz - r + 0.5, cx + r - 0.5, cy - 7.2, cz + r - 0.5, 0xffe9a8]);
    const k = [[-1.8, -1.6], [0.2, -2], [1.7, -1.2], [-1, 0.3], [1.1, 0.9], [-2, 1.6], [0.4, 1.9], [1.9, 1.8]];
    k.forEach(([x, z], i) => {
      const h = cy - 7.6 - (i % 3) * 0.55;
      l.push([cx + x - 0.75, h - 1.3, cz + z - 0.75, cx + x + 0.75, h, cz + z + 0.75, [0xfff6dc, 0xffe9a8, 0xffffff, 0xf7d77a][i % 4]]);
    });
    return boxes(THREE, l);
  }

  /** An animation for skinview3d's SkinViewer.animation. */
  function animation(id, THREE) {
    let prop = null;
    let player = null;
    let baseY = 0;
    let capeY = 0;
    let capeRot = 0;
    const anim = {
      progress: 0,
      paused: false,
      speed: 1,
      update(pl, dt) {
        if (this.paused) return;
        if (!player) {
          player = pl;
          baseY = pl.skin.position.y;
          if (pl.cape) {
            capeY = pl.cape.position.y;
            capeRot = pl.cape.rotation.x;
          }
          const T = THREE || threeFrom(pl);
          try {
            if (T && id === "chair") pl.add((prop = chairProp(T)));
            if (T && id === "popcorn") pl.add((prop = popcornProp(T)));
          } catch (e) {
            prop = null; // a picture without the prop rather than none
          }
        }
        this.progress += dt * this.speed;
        const len = LOOP[id] || 4;
        const t = this.progress % (len + 0.6);
        // ease in at the start of each round, out at its end, like in game
        const b = smooth(t / 0.25) * smooth((len + 0.6 - t) / 0.4);
        const { parts, drop } = pose(id, t);
        const skin = pl.skin;
        for (const name of ["head", "body", "rightArm", "leftArm", "rightLeg", "leftLeg"]) {
          const v = parts[name] || [0, 0, 0];
          skin[name].rotation.set(v[0] * b, -v[1] * b, -v[2] * b);
        }
        skin.position.y = baseY - drop * b;
        if (pl.cape) {
          // the cape moves down with the body; on the chair it lies back over the backrest
          pl.cape.position.y = capeY - drop * b;
          pl.cape.rotation.x = capeRot + (id === "chair" ? (0.72 - capeRot) * b : 0);
        }
        if (prop) prop.scale.setScalar(Math.max(0.001, b));
      },
      dispose() {
        if (prop && player) player.remove(prop);
        if (player) player.skin.position.y = baseY;
        if (player && player.cape) {
          player.cape.position.y = capeY;
          player.cape.rotation.x = capeRot;
        }
        prop = null;
      },
    };
    return anim;
  }

  // for the launcher's own player (website-src/emotes.js): the bare poses and their props
  const prop = (id, THREE) => (id === "chair" ? chairProp(THREE) : id === "popcorn" ? popcornProp(THREE) : null);
  window.CCEmotes = { animation, posed: (id) => POSED.has(id), pose, prop, loop: (id) => LOOP[id] || 4 };
})();
