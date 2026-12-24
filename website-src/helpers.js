import * as THREE from "three";
import { buildPart, loadTex, modelAndTex } from "./pets.js";
import { animateParts } from "./wear.js";
import { SHAPE_AURAS, SHAPE_TRAILS, shapeColor, shapePoints, shapeTrail, tinted } from "./auraShapes.js";
import { fireHorns } from "./horns.js";

// hats made of voxels (voxels.py): the same models and textures as the mod, loaded from HAT_BASE
const VOXEL_HATS = new Set(["bunny_hat", "axolotl_hat", "frog_hat", "fire_horns", "headband_com", "headband_gg", "headband_pvp", "headband_ez", "headband_mvp", "headband_rainbow", "headband_ninja", "bow_white", "bow_pink", "bow_black", "bow_red", "bow_blue", "bow_purple", "double_bow_white", "double_bow_pink", "double_bow_black", "double_bow_red", "double_bow_blue", "double_bow_purple", "koala_hat", "bandana_fire_white", "bandana_fire_black", "bandana_fire_red", "bandana_fire_blue", "bandana_fire_toxic", "bandana_fire_purple", "bandana_galaxy", "bandana_stars", "bandana_aurora", "bandana_lava", "bandana_ocean", "bandana_lightning", "bandana_matrix", "bandana_neon", "bandana_sakura", "bandana_frost", "bandana_gg", "bandana_ez", "bandana_pvp", "bandana_mvp", "bandana_toxic", "bandana_king", "bandana_glitch", "bandana_noob", "bandana_rainbow", "bandana_camo", "bandana_ice", "bandana_sunset", "bandana_ender", "bandana_candy", "bandana_gold", "bandana_hearts", "bow_green", "double_bow_green", "bow_yellow", "double_bow_yellow", "bow_orange", "double_bow_orange", "bow_cyan", "double_bow_cyan", "bandana_checker", "bandana_zebra", "bandana_aqua", "bandana_snow", "bow_gold", "double_bow_gold", "bow_lavender", "double_bow_lavender", "bow_mint", "double_bow_mint", "bow_brown", "double_bow_brown", "top_hat", "witch_hat", "viking_helmet", "chef_hat", "propeller_cap", "party_hat", "headphones", "flower_crown", "cowboy_hat", "grad_cap", "mushroom_cap", "antennae", "star_orbit", "elf_hat", "tree_hat", "present_hat", "winter_beanie", "earmuffs", "holly_headband", "candle_crown", "bandana_xmas", "bandana_lights", "wizard_hat", "pirate_hat", "neon_visor", "beret", "floating_candle", "dino_hood", "ice_crown", "fox_ears", "bunny_ears", "elf_ears", "demon_ears", "backpack", "bell_collar", "cat_headphones", "detective_hat", "diamond_chain", "dog_tag", "eye_patch", "ghost_balloon", "glasses_3d", "gold_chain", "guitar", "heart_balloon", "heart_glasses", "jester_hat", "jetpack", "katana", "kitsune_mask", "laurel_wreath", "magic_staff", "medal", "monocle", "ninja_mask", "oni_mask", "pendant", "pixel_shades", "quiver", "ram_horns", "red_scarf", "rubber_duck", "samurai_helmet", "scythe", "shadow_shards", "shark_hat", "ski_goggles", "skull_mask", "sombrero", "star_balloon", "star_glasses", "sunglasses", "surfboard", "teddy_backpack", "twin_swords", "ufo_balloon", "unicorn_horn", "vr_headset", "windup_key", "mini_you_head", "moose_antlers", "snow_cloud_hat", "twin_pom_beanie", "bear_beanie", "beanie_headphones", "trapper_hat", "daisy_bucket_hat", "backwards_cap", "cherry_straw_hat", "pancake_stack", "sleepy_cap", "fried_egg_hat", "bubble_tea_hat", "sunflower_wreath", "amethyst_horns", "shattered_horns", "candle_ring", "obsidian_halo", "nordic_beanie", "zigzag_beanie", "velvet_santa", "snowstorm_crown", "snow_globe_hat", "gingerbread_hat", "traffic_cone", "paper_boat", "knight_helm", "astronaut_helmet", "snail_hat", "feather_fedora", "aviator_cap", "cactus_hat", "glowing_red_nose", "curly_santa_beard", "star_plaster", "googly_glasses", "heart_eyes", "reading_glasses", "chrome_visor", "eye_flower", "handlebar_moustache", "cheek_bow", "heart_bubble_glasses", "snorkel_mask", "kitten_whiskers", "bubblegum_bubble", "fish_tank_pack", "grand_back_bow", "bamboo_pack", "frost_greatsword", "butterfly_net", "cello_back", "retro_rocket_pack", "rainbow_cloud_pack", "honey_pot_pack", "peak_snowboard", "shoulder_cat", "sunflower_back", "mini_you_charm", "snowflake_scarf", "sunset_scarf", "pearl_necklace", "dawn_crystal", "paisley_bandana", "neck_headphones", "flower_lei", "coach_whistle", "fairy_light_garland", "polka_bowtie", "midnight_top_hat", "glasses_2027"]);
let HAT_BASE = "/assets/cosmetics/hats";
let hatModels = null;
function setHatBase(b) {
  HAT_BASE = b;
  hatModels = null;
}
function voxelHat(style, g) {
  hatModels ||= fetch(`${HAT_BASE}/models.json`).then((r) => r.json());
  const show = async (ms, id) => {
    const [m, tex] = await modelAndTex(ms, id, HAT_BASE);
    if (!m || !tex) return null;
    const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.1, side: THREE.DoubleSide });
    const flip = new THREE.Group(); // the game's model space (+y down, front at -z) -> three.js
    flip.rotation.x = Math.PI;
    const parts = {};
    flip.add(buildPart(m.root, m.w, m.h, mat, parts));
    g.add(flip);
    return [m, parts];
  };
  hatModels
    .then(async (ms) => {
      const got = await show(ms, style);
      if (!got) return;
      if (got[0].with) await show(ms, got[0].with); // a second model with it (the chain of the Mini You charm)
      const parts = got[1];
      // animated ones (like the game's VoxelModels.animate): frames, swaying ribbons, ears ...
      if (Object.keys(parts).length > 1) g.userData.tick = (now) => animateParts(parts, now / 50);
    })
    .catch(() => {});
}
/** 0xRRGGBB, or a rainbow when -1. */
function colourAt(c, t, now) {
  if (c === -1) return new THREE.Color().setHSL((t * 0.6 + now / 4000) % 1, 0.75, 0.62);
  return new THREE.Color(c & 0xffffff);
}

const hueRgb = (h) => {
  const c = new THREE.Color().setHSL(((h % 1) + 1) % 1, 0.75, 0.62);
  return (Math.round(c.r * 255) << 16) | (Math.round(c.g * 255) << 8) | Math.round(c.b * 255);
};
const trailMix = (a, b, t) => {
  const ch = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** Trail colors (Auras.java trailColor), 0xRRGGBB. c = the aura color (-1 rainbow). */
function trailRgb(style, c, t, now) {
  if (SHAPE_TRAILS.has(style)) return shapeColor(style, t, now / 1000, 0xffffff);
  switch (style) {
    case "trail_snow": return 0xeef6ff;
    case "trail_hearts": return t < 0.5 ? 0xff4f86 : 0xff8fb0;
    case "trail_petals": return c === -1 ? hueRgb(t * 0.6 + now / 4000) : t < 0.5 ? c & 0xffffff : 0xffc2d6;
    case "trail_frost": return t < 0.5 ? 0xbfefff : 0xffffff;
    case "trail_embers": return trailMix(0xffe27a, 0xff3b1f, Math.max(0, Math.min(1, t)));
    case "trail_pixel_hearts": return t < 0.33 ? 0xff3b6b : t < 0.66 ? 0xff7fa8 : 0xffb3cf;
    case "trail_stardust": return hueRgb(t + now / 6000);
    case "trail_rainbow": return hueRgb(t);
    case "trail_fireworks": return t > 0.98 ? 0xfff4c2 : Math.floor(t * 5) % 3 === 0 ? 0xffd54a : hueRgb(t * 2);
    case "trail_love": return t < 0.5 ? 0xff2e63 : 0xff8fb0;
    case "trail_lightning": return t < 0.5 ? 0xbff4ff : 0x5fb8ff;
    case "trail_bubbles": return t < 0.5 ? 0xbff0ff : 0x8fd8ff;
    case "trail_notes": return hueRgb(t * 0.8 + now / 5000);
    case "trail_leaves": return t < 0.33 ? 0xe8762b : t < 0.66 ? 0xc0392b : 0xf2b33d;
    case "trail_void": return trailMix(0xb070ff, 0x2a0a4a, Math.max(0, Math.min(1, t)));
    case "trail_coins": return t < 0.5 ? 0xf2c230 : 0xfff4b0;
    case "trail_fire": return trailMix(0xffe27a, 0xff3b1f, Math.max(0, Math.min(1, t)));
    case "trail_ice": return t < 0.5 ? 0xbfefff : 0x6fb8ff;
    default: return c === -1 ? hueRgb(t * 0.6 + now / 4000) : c & 0xffffff;
  }
}

/** True if this aura always has its own colors (no color to choose). */
const ownColour = (style) => style === "snow" || (SHAPE_AURAS.has(style) && !tinted(style));
/** 0xRRGGBB of an aura or trail point (c = the chosen color, -1 rainbow). */
function auraRgb(style, c, t, now) {
  if (style === "snow") return 0xeef6ff;
  if (style && style.startsWith("trail_")) return trailRgb(style, c, t, now);
  const chosen = c === -1 ? hueRgb(t * 0.6 + now / 4000) : c & 0xffffff;
  return SHAPE_AURAS.has(style) ? shapeColor(style, t, now / 1000, chosen) : chosen;
}

/** The color of an aura point: snow is always snow-white, trails have their own, the rest use the chosen color. */
function auraColour(style, c, t, now) {
  if (style === "snow") return new THREE.Color(0xeef6ff);
  if (SHAPE_AURAS.has(style)) return new THREE.Color(auraRgb(style, c, t, now));
  if (style && style.startsWith("trail_")) return new THREE.Color(trailRgb(style, c, t, now));
  return colourAt(c, t, now);
}

const hash01 = (i) => {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

function heartPts(out, x, y, z, size, bright, t, dots) {
  for (let k = 0; k < dots; k++) {
    const a = (k * Math.PI * 2) / dots;
    const hx = (16 * Math.pow(Math.sin(a), 3)) / 17;
    const hy = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17;
    out(x + hx * size, y + hy * size, z, 0.035, bright, t);
  }
}

/** Trails (Auras.java trailPoint): in previews the trail sweeps behind you as if you walked in a slow circle. */
function trailPoints(style, time, out) {
  for (let i = 0; i < 24; i++) {
    const age = i / 24;
    const a = -age * 2.2 + time * 0.6;
    const x = Math.cos(a) * 0.7 - 0.7 * Math.cos(time * 0.6);
    const z = Math.sin(a) * 0.7 - 0.7 * Math.sin(time * 0.6);
    const y = 0.15 + age * 0.1;
    const fade = Math.pow(1 - age, 1.4);
    const h = hash01(i);
    const px = -Math.cos(a), pz = -Math.sin(a); // sideways, for footprints
    if (SHAPE_TRAILS.has(style)) {
      shapeTrail(style, x, -0.15, z, age, i, time, px, pz, out); // on the ground, like in game
      continue;
    }
    if (style === "trail_stars") out(x + (h - 0.5) * 0.25, y + 0.2 + h * 0.6, z + (hash01(i + 7) - 0.5) * 0.25, 0.05 + h * 0.04, fade * (0.6 + 0.4 * Math.sin(time * 9 + i * 1.7)), h);
    else if (style === "trail_petals") out(x + (h - 0.5) * 0.3, y + 0.6 + h * 0.8 - age * 0.9, z + (hash01(i + 3) - 0.5) * 0.3, 0.05, fade, h);
    else if (style === "trail_snow") out(x + (h - 0.5) * 0.35, y + 0.3 + h * 1.2 - age * 0.6, z + (hash01(i + 5) - 0.5) * 0.35, i % 4 === 0 ? 0.055 : 0.04, fade, h);
    else if (style === "trail_hearts") out(x + (h - 0.5) * 0.3, y + 0.5 + h * 0.6 + age * 0.8, z + (hash01(i + 9) - 0.5) * 0.3, 0.07 * (1 - age * 0.4), fade, h);
    else if (style === "trail_footprints") {
      if (i % 4 !== 0) continue;
      const side = (i / 4) % 2 === 0 ? 0.13 : -0.13;
      const fx = x + px * side, fz = z + pz * side;
      out(fx, y + 0.17, fz, 0.07, fade, 0.2);
      out(fx - pz * 0.11, y + 0.17, fz + px * 0.11, 0.05, fade, 0.6);
    } else if (style === "trail_frost") {
      const gx = x + (h - 0.5) * 0.45, gz = z + (hash01(i + 13) - 0.5) * 0.45;
      const glint = Math.max(0, Math.sin(time * 5 + i * 2.3));
      out(gx, y + 0.16, gz, i % 3 === 0 ? 0.06 : 0.04, fade * (0.55 + 0.45 * glint), h);
    } else if (style === "trail_embers") {
      const drift = Math.sin(time * 2.5 + i) * 0.12 * age;
      out(x + (h - 0.5) * 0.3 + drift, y + 0.25 + age * (0.6 + h * 0.6), z + (hash01(i + 21) - 0.5) * 0.3 - drift, 0.05 * (1 - age * 0.5), fade * (0.7 + 0.3 * Math.sin(time * 14 + i)), age);
    } else if (style === "trail_pixel_hearts") {
      if (i % 5 !== 0) continue;
      const cx = x + (h - 0.5) * 0.4, cz = z + (hash01(i + 4) - 0.5) * 0.4, cy = y + 0.7 + age * 0.9;
      const px2 = [[-2, 1], [-1, 2], [1, 2], [2, 1], [-2, 0], [-1, 1], [0, 1], [1, 1], [2, 0], [-1, 0], [0, 0], [1, 0], [-1, -1], [0, -1], [1, -1], [0, -2]];
      for (const q of px2) out(cx + q[0] * 0.045, cy + q[1] * 0.045, cz, 0.032, fade, h);
    } else if (style === "trail_stardust") {
      for (let k = 0; k < 2; k++) {
        const hk = hash01(i * 3 + k);
        const tw = Math.max(0.2, Math.sin(time * 10 + i * 1.3 + k * 2));
        out(x + (hk - 0.5) * 0.5, y + 0.3 + hk * 1.4 + age * 0.15, z + (hash01(i * 3 + k + 1) - 0.5) * 0.5, 0.03, fade * tw, hk);
      }
    } else if (style === "trail_rainbow") {
      for (let k = 0; k < 3; k++) out(x, y + 0.75 + k * 0.07, z, 0.06, fade * 0.85, (age * 0.8 + k * 0.05 + time * 0.15) % 1);
    } else if (style === "trail_fireworks") {
      if (i % 7 !== 0) continue;
      const r = 0.12 + age * 0.55, cy = y + 1.0 + h * 0.6;
      for (let k = 0; k < 10; k++) {
        const b = (k * Math.PI * 2) / 10 + h * 3;
        out(x + Math.cos(b) * r, cy + Math.sin(b) * r - age * age * 0.35, z + Math.sin(b + 1) * r * 0.4, 0.045, fade, (h + k * 0.07) % 1);
      }
    } else if (style === "trail_love") {
      if (i % 3 !== 0) continue;
      heartPts(out, x + (h - 0.5) * 0.3, y + 0.6 + age, z + (hash01(i + 2) - 0.5) * 0.3, 0.09 * (1 - age * 0.3), fade, h, 12);
    } else if (style === "trail_lightning") {
      if (i % 2 !== 0) continue;
      const flick = Math.sin(time * 30 + i * 3.1) > 0.2 ? 1 : 0.25;
      const zx = x + (h - 0.5) * 0.3, zz = z + (hash01(i + 31) - 0.5) * 0.3, zy = y + 0.3 + hash01(i + 32) * 0.9;
      for (let k = 0; k < 4; k++) out(zx + (k % 2 === 0 ? 0.05 : -0.05), zy + k * 0.07, zz, 0.03, fade * flick, k / 4);
    } else if (style === "trail_bubbles") {
      const pop = age > 0.85 ? (1 - age) / 0.15 : 1;
      out(x + (h - 0.5) * 0.4 + Math.sin(time * 4 + i) * 0.05, y + 0.2 + h * 0.4 + age * 1.1, z + (hash01(i + 41) - 0.5) * 0.4, 0.045 + h * 0.03, fade * 0.8 * pop, h);
    } else if (style === "trail_notes") {
      if (i % 4 !== 0) continue;
      const nx = x + (h - 0.5) * 0.4, nz = z + (hash01(i + 51) - 0.5) * 0.4, ny = y + 0.6 + age * 0.9;
      out(nx, ny, nz, 0.05, fade, h);
      for (let k = 1; k <= 3; k++) out(nx + 0.045, ny + k * 0.05, nz, 0.02, fade, h);
      out(nx + 0.075, ny + 0.15, nz, 0.022, fade, h);
    } else if (style === "trail_leaves") {
      const sway = Math.sin(time * 2.2 + i * 1.3) * 0.18 * age;
      out(x + (h - 0.5) * 0.35 + sway, y + 1.1 + h * 0.5 - age, z + (hash01(i + 61) - 0.5) * 0.35 + sway * 0.5, 0.045, fade, h);
    } else if (style === "trail_void") {
      const b = time * 3 + i, r = 0.3 * (1 - age);
      out(x + Math.cos(b) * r, y + 0.2 + age * 0.3, z + Math.sin(b) * r, 0.045, fade, age);
    } else if (style === "trail_coins") {
      if (i % 3 !== 0) continue;
      const hop = Math.abs(Math.sin(age * Math.PI * 1.6)) * 0.45 * (1 - age);
      const spin = Math.abs(Math.cos(time * 6 + i));
      out(x + (h - 0.5) * 0.5, y + 0.2 + hop, z + (hash01(i + 71) - 0.5) * 0.5, 0.05 * (0.35 + 0.65 * spin), fade, 0.3);
    } else if (style === "trail_fire") {
      out(x + (h - 0.5) * 0.3, y + 0.2 + age * (0.5 + h * 0.5), z + (hash01(i + 81) - 0.5) * 0.3, 0.06 * (1 - age * 0.5), fade, age);
    } else if (style === "trail_ice") {
      out(x + (h - 0.5) * 0.35, y + 0.9 + h * 0.6 - age * 0.3, z + (hash01(i + 91) - 0.5) * 0.35, i % 3 === 0 ? 0.055 : 0.035, fade, h);
    } else out(x + (h - 0.5) * 0.3, y + 0.3 + h * 1.1, z + (hash01(i + 11) - 0.5) * 0.3, 0.05, fade, h);
  }
}

/** The same aura shapes as the mod (Auras.java), in blocks around the feet. */
function auraPoints(style, now, out) {
  const time = now / 1000;
  if (style && style.startsWith("trail_")) return trailPoints(style, time, out);
  if (SHAPE_AURAS.has(style)) return shapePoints(style, time, out);
  if (style === "sparkles") {
    for (let ring = 0; ring < 3; ring++) {
      const h = 0.45 + ring * 0.5;
      const r = 0.62 - ring * 0.06;
      const tilt = (ring - 1) * 0.35;
      const speed = (ring % 2 === 0 ? 1 : -1) * (1.1 + ring * 0.25);
      for (let k = 0; k < 4; k++) {
        const a = time * speed + (k * Math.PI) / 2 + ring;
        const tw = 0.65 + 0.35 * Math.sin(time * 6 + k * 2.1 + ring);
        out(Math.cos(a) * r, h + Math.sin(a) * r * tilt, Math.sin(a) * r, 0.07, tw, (ring * 4 + k) / 12);
        for (let s = 1; s <= 3; s++) {
          const b = a - speed * 0.06 * s;
          out(Math.cos(b) * r, h + Math.sin(b) * r * tilt, Math.sin(b) * r, 0.05 - s * 0.01, tw * (0.55 - s * 0.15), (ring * 4 + k) / 12);
        }
      }
    }
  } else if (style === "embers") {
    for (let i = 0; i < 22; i++) {
      const life = 2.2 + (i % 5) * 0.25;
      const cycle = (time + i * 0.61803 * life) / life;
      const phase = cycle % 1;
      const angle = i * 2.39996 + Math.floor(cycle) * 1.3;
      const r = 0.35 + (((i * 37) % 10) / 10) * 0.3;
      const sway = Math.sin(time * 1.7 + i) * 0.08;
      out(Math.cos(angle) * r + sway, 0.05 + phase * 2.1, Math.sin(angle) * r - sway, 0.06 * (1 - phase * 0.5), Math.sin(Math.PI * phase) * 0.9, phase);
    }
  } else if (style === "snow") {
    // flakes drifting down around the player, swaying, fading in at the top and out at the feet
    for (let i = 0; i < 26; i++) {
      const life = 3.2 + (i % 4) * 0.4;
      const cyc = (time + i * 0.61803 * life) / life;
      const phase = cyc % 1;
      const angle = i * 2.39996 + Math.floor(cyc) * 1.7;
      const r = 0.45 + (((i * 53) % 10) / 10) * 0.4;
      const sway = Math.sin(time * 1.3 + i * 1.7) * 0.12;
      const fade = Math.min(1, Math.min(phase * 5, (1 - phase) * 4));
      out(Math.cos(angle) * r + sway, 2.35 - phase * 2.3, Math.sin(angle) * r + sway * 0.5, i % 5 === 0 ? 0.06 : 0.04, fade * 0.95, phase);
    }
  } else if (style === "bubbles") {
    // bubbles float up, wobble, grow a little and pop near the top (Auras.java)
    for (let i = 0; i < 14; i++) {
      const life = 2.6 + (i % 4) * 0.35;
      const cyc = (time + i * 0.61803 * life) / life;
      const phase = cyc % 1;
      const angle = i * 2.39996 + Math.floor(cyc) * 1.9;
      const r = 0.4 + (((i * 41) % 10) / 10) * 0.35;
      const x = Math.cos(angle) * r + Math.sin(time * 2.1 + i) * 0.05;
      const z = Math.sin(angle) * r + Math.cos(time * 1.7 + i) * 0.05;
      const y = 0.1 + phase * 2.1;
      if (phase < 0.88) {
        const size = 0.05 + phase * 0.06 + (i % 3) * 0.01;
        const fade = Math.min(1, phase * 6);
        out(x, y, z, size, 0.45 * fade, phase);
        out(x - size * 0.35, y + size * 0.35, z, size * 0.3, 0.9 * fade, phase);
      } else {
        const k = (phase - 0.88) / 0.12;
        for (let d = 0; d < 5; d++) {
          const da = (d * Math.PI * 2) / 5 + i;
          out(x + Math.cos(da) * k * 0.18, y + Math.sin(da) * k * 0.12, z + Math.sin(da) * k * 0.18, 0.025, 0.8 * (1 - k), 1);
        }
      }
    }
  } else if (style === "helix") {
    const n = 26;
    for (let strand = 0; strand < 2; strand++) {
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const a = t * Math.PI * 4 + time * 2.2 + strand * Math.PI;
        const edge = Math.min(1, Math.min(t, 1 - t) * 6 + 0.15);
        out(Math.cos(a) * 0.58, 0.05 + t * 2.0, Math.sin(a) * 0.58, 0.05, 0.85 * edge, t);
      }
    }
  }
}

const glow = (color, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.2 }));
  m.position.set(x, y, z);
  return m;
}

/** Halo above the head (head space: 1 unit = 1 skin pixel, top of the head at y = 8). */
function makeHalo(style, color) {
  const g = new THREE.Group();
  const ring = (r, tiltX = 0, tiltZ = 0) => {
    const outer = new THREE.Mesh(new THREE.TorusGeometry(r, 0.9, 10, 48), glow(color, 0.35));
    const core = new THREE.Mesh(new THREE.TorusGeometry(r, 0.3, 8, 48), glow(new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.55).getHex(), 0.95));
    const holder = new THREE.Group();
    holder.add(outer, core);
    holder.rotation.set(Math.PI / 2 + tiltX, 0, tiltZ);
    g.add(holder);
    return holder;
  };
  if (style === "double") {
    ring(4.3, 0.3, 0);
    ring(5, 0, -0.3);
  } else if (style === "crown") {
    ring(4.5);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const h = i % 2 === 0 ? 2.1 : 1.3;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.55, h, 6), glow(color, 0.9));
      spike.position.set(Math.cos(a) * 4.5, h / 2, Math.sin(a) * 4.5);
      g.add(spike);
    }
  } else if (style === "wreath") {
    // holly wreath: a ring of leafy blocks with red berries and a little gold bell (WingsFeature.wreath)
    const n = 18, r = 4.6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = -((i % 3) - 1) * 0.25;
      g.add(box(1.8, 1.2, 1.8, i % 2 === 0 ? 0x1e7a3a : 0x2e9a4a, x, y, -z));
      if (i % 3 === 0) g.add(box(0.8, 0.6, 0.8, 0xe0262e, Math.cos(a) * (r + 0.4), y + 0.7, -Math.sin(a) * (r + 0.4)));
    }
    g.add(box(1.2, 1.2, 0.9, 0xf2c230, 0, -0.2, r + 0.75));
    g.userData.spin = true;
  } else if (style === "thorns") {
    // thorn ring: a twisted dark vine with thorns sticking out and up (WingsFeature.thorns)
    const n = 24, r = 4.5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = -Math.sin(a * 3) * 0.35;
      g.add(box(1.2, 0.9, 1.2, [0x3a2a1c, 0x4c3a22, 0x56482a][i % 3], x, y, -z));
      if (i % 2 === 0) {
        if (i % 4 === 0) g.add(box(0.36, 0.35, 0.36, 0x2a1e14, Math.cos(a) * (r + 0.9), y, -Math.sin(a) * (r + 0.9)));
        else g.add(box(0.4, 1.05, 0.4, 0x2a1e14, x, y + 0.97, -z));
      }
    }
    g.userData.spin = true;
  } else if (style === "smoke") {
    // smoke ring: soft puffs that widen and fade, the next ring already forming
    const smoke = new THREE.Color(color).lerp(new THREE.Color(0xc4c8d0), 0.6).getHex();
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < 16; i++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 10), glow(smoke, 0.5));
        s.userData.smoke = [k, i];
        g.add(s);
      }
    }
    g.userData.tick = (now) => {
      const age = now / 50;
      for (const s of g.children) {
        const [k, i] = s.userData.smoke ?? [];
        if (k === undefined) continue;
        const ph = (age / 46 + k * 0.5) % 1;
        const rad = (0.22 + ph * 0.13) * 16;
        const an = (i / 16) * Math.PI * 2 + age * 0.01 + k;
        s.position.set(Math.cos(an) * rad, ph * 0.8, Math.sin(an) * rad);
        s.scale.setScalar((0.06 + ph * 0.06) * 16 * 0.5);
        s.material.opacity = Math.sin(ph * Math.PI) * 0.6;
      }
    };
  } else if (style === "orbit") {
    ring(4.6).children.forEach((c) => (c.material.opacity *= 0.45));
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 10), glow(0xffffff, 0.95));
      s.userData.orbit = i;
      g.add(s);
    }
  } else {
    ring(4.5);
  }
  g.position.y = 11;
  g.userData.kind = "halo";
  return g;
}

// Ears in the skin's own pixel style, the same as the mod (WingsFeature.Ear): a flat pixel-art piece standing on the
// head and leaning outward. rows: top first, columns from the middle of the head outward. B base, L light, D dark,
// P pink (front only), . empty. x/y/z: where the bottom middle sits (mod pixels: -y up, -z front); out/back: degrees.
const EARS = {
  dog_ears: { rows: [".BB.", "BPPL", "BPPB", "DPPD", "DBBD"], thick: 1, x: 2.4, y: -7.6, z: 0.6, out: 30, back: 6, fallback: 0x7a4a2a },
  cat_ears: { rows: ["LLB", "LBB", "LBD", "BBD"], thick: 1.6, x: 2.6, y: -7.9, z: 0.4, out: 22, back: 12, fallback: 0xededed },
  antlers: { rows: ["..L.L", "L.B.B", "BBBB.", ".BB..", ".B...", ".D..."], thick: 1, x: 3.0, y: -7.7, z: 0.6, out: 34, back: 8, fallback: 0x6e4a2c, fixed: true },
};

const mixRgb = (a, b, t) => {
  const ch = (s) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** base, light, dark, pink. Ears in the default white are their natural color; antlers are always antler brown. */
function earPalette(ear, color) {
  const c = ear.fixed || (color & 0xffffff) === 0xededed ? ear.fallback : color & 0xffffff;
  return [c, mixRgb(c, 0xffffff, 0.28), mixRgb(c, 0x000000, 0.25), 0xf6a9bd];
}

function makeEar(ear, pal, side) {
  const g = new THREE.Group();
  const n = ear.rows.length, w = ear.rows[0].length, half = w / 2;
  const col = (ch, front) => (ch === "L" ? pal[1] : ch === "D" ? pal[2] : ch === "P" ? (front ? pal[3] : pal[0]) : pal[0]);
  for (let r = 0; r < n; r++) {
    const row = ear.rows[r];
    // mod y runs from -(n - r) to -(n - r) + 1; three.js has +y up
    const yMid = n - r - 0.5;
    for (let c = 0; c < w; c++) {
      const ch = row[c];
      if (ch === ".") continue;
      const x = side * (c + 0.5 - half);
      g.add(box(1, 1, ear.thick, col(ch, false), x, yMid, 0));
      if (ch === "P" || ch === "L" || ch === "D") g.add(box(1, 1, 0.04, col(ch, true), x, yMid, ear.thick / 2 + 0.03)); // the front (+z: the face's side)
    }
  }
  // place and lean it like the mod: translate, then roll outward (Z), then tip back (X); mod -> three.js flips y and z
  g.position.set(side * ear.x, -ear.y, -ear.z);
  g.rotation.order = "ZYX";
  g.rotation.set((-ear.back * Math.PI) / 180, 0, -((side * ear.out * Math.PI) / 180));
  return g;
}

// Santa hat (WingsFeature.SANTA): white fur brim, a red cone in steps that bends back and to the side, white pom-pom
const SANTA = [
  [-4.7, -9.4, -4.7, 4.7, -7.4, 4.7, 0],
  [-4.1, -11.2, -4.0, 4.1, -9.4, 4.2, 1],
  [-3.3, -12.9, -2.8, 3.5, -11.2, 4.0, 2],
  [-2.2, -14.3, -1.2, 3.0, -12.9, 3.8, 1],
  [-0.6, -15.3, 0.6, 3.4, -14.3, 3.6, 2],
  [1.6, -15.6, 1.4, 4.6, -14.6, 3.2, 1],
  [3.8, -15.4, 1.0, 6.4, -12.8, 3.6, 0],
];

/** A box given in mod pixels (x0..x1, y0..y1 with -y up, z0..z1 with -z front), placed in three.js head space. */
const modBox = (x0, y0, z0, x1, y1, z1, color) => box(x1 - x0, y1 - y0, z1 - z0, color, (x0 + x1) / 2, -(y0 + y1) / 2, -(z0 + z1) / 2);

/** A face item (on the head) or back item (on the body): a voxel model from the hats file. onBody: put it in the
 * body's space (skinview3d's body group sits at the middle of the body; the game's body space starts at the neck). */
function makeVoxel(id, onBody) {
  const g = new THREE.Group();
  voxelHat(id, g);
  if (onBody) g.position.y = 6;
  return g;
}

/** Moves a face item to where it was fitted in game (Locker > Fit): faceX + = the player's left, faceY + = down (in
 * pixels, like WingsFeature), faceFlip mirrors it onto the other eye. */
function fitFace(g, look) {
  if (!g) return g;
  const x = Number(look?.faceX) || 0, y = Number(look?.faceY) || 0;
  g.position.x = x;
  g.position.y = -y;
  g.scale.x = look?.faceFlip ? -1 : 1;
  return g;
}

/** Blocky hats, like the mod's. */
function makeHat(style, color) {
  const g = new THREE.Group();
  if (style === "fire_horns") {
    fireHorns(g, HAT_BASE, color); // the real horn mesh and its fire, like in game
  } else if (VOXEL_HATS.has(style)) {
    voxelHat(style, g);
  } else if (style === "crown") {
    const gold = 0xf2c230;
    const o = 4.6;
    g.add(box(o * 2, 2, 0.6, gold, 0, 9.6, -o + 0.3));
    g.add(box(o * 2, 2, 0.6, gold, 0, 9.6, o - 0.3));
    g.add(box(0.6, 2, o * 2, gold, -o + 0.3, 9.6, 0));
    g.add(box(0.6, 2, o * 2, gold, o - 0.3, 9.6, 0));
    for (const [x, z] of [[-3.5, -o], [0, -o], [3.5, -o], [-3.5, o], [0, o], [3.5, o], [-o, 0], [o, 0]]) {
      const p = box(1, 1.6, 1, gold);
      p.position.set(x, 11.2, z);
      g.add(p);
    }
    const ruby = box(1, 1, 0.4, 0xe0304a);
    ruby.position.set(0, 9.6, -o - 0.1);
    g.add(ruby);
  } else if (EARS[style]) {
    const ear = EARS[style];
    const pal = earPalette(ear, color);
    for (const side of [-1, 1]) g.add(makeEar(ear, pal, side));
  } else if (style === "santa") {
    for (const [x0, y0, z0, x1, y1, z1, c] of SANTA) g.add(modBox(x0, y0, z0, x1, y1, z1, c === 0 ? 0xf4f4f2 : c === 1 ? 0xd42a2a : 0xb01e22));
    for (let i = 0; i < 6; i++) {
      const x = -4.2 + i * 1.6;
      g.add(modBox(x, -8.8, -4.78, x + 0.8, -8.0, -4.7, 0xd8d8d6));
    }
  }
  g.userData.kind = "hat";
  return g;
}


// Com Client's own capes (CustomCapes.java): an animated strip of 128x64 frames, top to bottom. [frames, ms per frame]
const CUSTOM_CAPES = {
  cc_northpole: [12, 150], cc_snowfall: [12, 140], cc_lights: [8, 260], cc_candy_cane: [16, 90], cc_frostbite: [12, 130],
  cc_prism: [16, 110],
  cc_rose_red: [16, 120], cc_rose_white: [16, 120], cc_sun: [16, 150], cc_moon: [16, 150],
  cc_heart_left: [16, 90], cc_heart_right: [16, 90], cc_yin: [16, 180], cc_yang: [16, 180],
  cc_mono_black: [20, 250], cc_mono_white: [20, 250], cc_gg: [24, 250], cc_crystal_pvp: [44, 120],
  cc_aurora: [16, 110], cc_galaxy: [16, 130], cc_nebula: [16, 140], cc_lava: [16, 100],
  cc_storm: [16, 100], cc_waves: [16, 110], cc_fireflies: [24, 110],
  cc_hearts: [12, 120],
  cc_sunset: [16, 140], cc_sakura: [24, 110],
  cc_honeycomb: [1, 1000],
  cc_synthwave: [16, 110], cc_event_horizon: [16, 110], cc_koi: [16, 140],
  cc_petal_storm: [16, 120], cc_waterfall: [16, 100],
  cc_starfield: [24, 110], cc_ember: [24, 80], cc_midnight: [24, 130], cc_cherry: [24, 110], cc_deep_sea: [24, 110], cc_purple_storm: [24, 90],
  cc_rain: [24, 80], cc_comet: [32, 90], cc_bubbles: [24, 100], cc_lava_lamp: [16, 130],
  cc_fireworks: [32, 90], cc_equalizer: [16, 90], cc_clouds: [16, 140], cc_fish_tank: [16, 120], cc_spiral: [16, 110], cc_hourglass: [32, 150],
  cc_xmas_tree: [16, 140], cc_snow_village: [16, 140], cc_gingerbread: [24, 120], cc_sleigh_ride: [16, 160], cc_fireplace: [16, 100], cc_ugly_sweater: [16, 120],
  cc_neon_rain: [16, 90], cc_plasma: [16, 90], cc_portal: [16, 90], cc_heartbeat: [24, 70], cc_meteor_shower: [24, 90], cc_jellyfish: [16, 120], cc_butterflies: [24, 100], cc_new_year: [24, 100], cc_valentine: [24, 100],
  cc_dragon_flight: [16, 100], cc_wolf_moon: [16, 140], cc_lighthouse: [24, 110], cc_castle: [16, 140], cc_balloons: [24, 130], cc_autumn: [16, 120], cc_vinyl: [16, 90], cc_clockwork: [16, 110], cc_phoenix_rise: [16, 100], cc_mushroom_glade: [16, 130], cc_cozy_cat: [16, 130], cc_pixel_run: [16, 110], cc_oni_mask: [16, 100], cc_katanas: [16, 90], cc_storm_kanji: [16, 90], cc_flame_kanji: [16, 90], cc_soul_skull: [16, 90], cc_watcher_eyes: [24, 100], cc_red_strike: [16, 80], cc_eclipse: [16, 120], cc_blood_moon: [16, 120], cc_reaper: [16, 120], cc_energy_core: [16, 80], cc_neon_serpent: [24, 80], cc_infinity_flow: [16, 90], cc_shadow_cat: [24, 110],
  cc_glass_voyage: [20, 110], cc_storm_dragon: [20, 90], cc_bamboo_moon: [16, 120], cc_sunken_temple: [20, 110], cc_ink_crane: [20, 100], cc_lost_ruins: [16, 90], cc_winter_cabin: [20, 110], cc_reindeer_ridge: [20, 110], cc_gold_cracks: [16, 120], cc_neon_alley: [20, 90], cc_cherry_bridge: [20, 110], cc_volcano_eye: [20, 90], cc_melting_chess: [20, 110], cc_frozen_lake: [20, 110], cc_night_train: [20, 80], cc_snowstorm: [20, 80],
};

/** Cuts a cape strip into one canvas per frame. */
function capeFrames(img, n) {
  const h = Math.floor(img.height / n);
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = h;
    c.getContext("2d").drawImage(img, 0, i * h, img.width, h, 0, 0, img.width, h);
    out.push(c);
  }
  return out;
}

/** Plays an animated cape on a skinview3d viewer (everyone's cape on the same clock, like in game). Returns stop(). */
function playCape(viewer, img, id, backEquipment = "cape") {
  const [n, ms] = CUSTOM_CAPES[id] || [1, 1000];
  const frames = capeFrames(img, n);
  let last = -1;
  const step = () => {
    const f = Math.floor(Date.now() / ms) % frames.length;
    if (f !== last) {
      last = f;
      viewer.loadCape(frames[f], { backEquipment });
    }
  };
  step();
  if (frames.length < 2) return () => {};
  const t = setInterval(step, Math.min(ms, 100));
  return () => clearInterval(t);
}

export { fitFace, makeVoxel, VOXEL_HATS, setHatBase, CUSTOM_CAPES, EARS, earPalette, SANTA, capeFrames, playCape, auraColour, auraPoints, auraRgb, ownColour, trailRgb, colourAt, glow, makeHalo, makeHat };

// ---- shields: the shield cosmetic held in the left hand, its front from the (animated) shield art

let shieldBase = "/assets/cosmetics/shields";
export function setShieldBase(base) {
  shieldBase = base;
}

// shields with a shape of their own: voxel models (models.json and tex/ in the shield folder), like the game's Shields.SHAPED
export const SHAPED_SHIELDS = new Set(["viking", "sun_disc", "knight", "kite", "tower", "hex_core", "crystal", "big_heart", "turtle_shell", "dragon_guard", "crescent", "clockwork", "cookie", "sunflower", "nordic_mitten", "spell_book", "peppermint", "dragon_egg", "pizza_shield", "record_player", "treasure_lid", "royal_mirror", "scallop", "snowflake_shield", "snow_globe_shield"]);
let shieldModels = null;

async function shapedShield(id, mat) {
  shieldModels ||= fetch(`${shieldBase}/models.json`).then((r) => r.json());
  const [ms, tex] = await Promise.all([shieldModels, loadTex(`${shieldBase}/tex/${id}.png`)]);
  const m = ms[id];
  if (!m || !tex) return null;
  mat.map = tex;
  const flip = new THREE.Group();
  flip.rotation.x = Math.PI;
  const parts = {};
  flip.add(buildPart(m.root, m.w, m.h, mat, parts));
  return { flip, parts };
}

// The art is square (96 or 192) with the 12 x 22 shield front in it, its corner at a quarter and a 24th; every frame of the
// animated webp, cut out.
async function shieldFrames(id) {
  const url = `${shieldBase}/${id}.webp`;
  const cut = (src) => {
    const c = document.createElement("canvas");
    const k = (src.displayWidth || src.naturalWidth || src.width) / 96;
    c.width = 48 * k;
    c.height = 88 * k;
    c.getContext("2d").drawImage(src, 24 * k, 4 * k, 48 * k, 88 * k, 0, 0, 48 * k, 88 * k);
    return c;
  };
  if (typeof ImageDecoder !== "undefined") {
    try {
      const data = await (await fetch(url)).arrayBuffer();
      const dec = new ImageDecoder({ data, type: "image/webp" });
      await dec.tracks.ready;
      const n = Math.max(1, Math.min(32, dec.tracks.selectedTrack.frameCount));
      const out = [];
      for (let i = 0; i < n; i++) {
        const { image } = await dec.decode({ frameIndex: i });
        out.push(cut(image));
        image.close();
      }
      dec.close();
      return out;
    } catch {
      // fall back to the first frame
    }
  }
  const img = new Image();
  img.src = url;
  await img.decode();
  return [cut(img)];
}

// A Group for the player (add it to playerObject.skin; skinview3d units: 1 = a skin pixel). Held down at the left
// side, and raised to block in front of the body every few seconds, like in game: userData.tick(now, leftArm) moves
// the shield and the left arm.
export function makeShield(id) {
  const g = new THREE.Group();
  let gone = false;
  let frames = [];
  const tex = new THREE.CanvasTexture(document.createElement("canvas"));
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  const front = new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.1 });
  const back = new THREE.MeshLambertMaterial({ color: 0x5b4632 });
  const edge = new THREE.MeshLambertMaterial({ color: 0x6f6f74 });
  // box faces: +x, -x, +y, -y, +z (the front), -z (the back)
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(12, 22, 1), [edge, edge, edge, edge, front, back]);
  mesh.visible = false;
  g.add(mesh);
  g.scale.setScalar(0.8);
  let shape = null;
  const shapeMat = new THREE.MeshLambertMaterial({ alphaTest: 0.1, side: THREE.DoubleSide });
  if (SHAPED_SHIELDS.has(id))
    shapedShield(id, shapeMat)
      .then((x) => {
        if (gone || !x) return;
        shape = x;
        g.add(x.flip);
      })
      .catch(() => {});
  else shieldFrames(id)
    .then((f) => {
      if (gone || !f.length) return;
      frames = f;
      tex.image = f[0];
      tex.needsUpdate = true;
      mesh.visible = true;
    })
    .catch(() => {});
  // the two poses: down at the side (front facing out), and up in front of the body (front facing forward)
  // x: right against the outside of the arm (its outer side is at x ≈ 8.25); tick() moves it out with the arm's idle sway
  const DOWN = { x: 8.75, y: -11, z: 1.5, ry: Math.PI / 2, arm: 0 };
  // z: in front of the raised hand (its tip reaches z ≈ 9.6), so the hand is behind the shield like in game
  const UP = { x: 3, y: -5.5, z: 10.1, ry: -0.2, arm: -0.95 };
  const ease = (t) => t * t * (3 - 2 * t);
  let shown = 0;
  g.userData.tick = (now, arm) => {
    // every 5 s: block for 1.6 s, with 0.25 s to raise and to lower
    const c = now % 5000;
    const k = c < 3150 ? 0 : c < 3400 ? ease((c - 3150) / 250) : c < 4750 ? 1 : ease(1 - (c - 4750) / 250);
    const mix = (a, b) => a + (b - a) * k;
    // follow the arm's sideways sway (skinview3d's idle animation tilts it out a little), so it never pokes through
    // slim (3 px) arms end 1 px further in
    const sway = arm ? (Math.sin(arm.rotation.z) * 10.5 - (arm.parent?.modelType === "slim" ? 1 : 0)) * (1 - k) : 0;
    g.position.set(mix(DOWN.x, UP.x) + sway, mix(DOWN.y, UP.y), mix(DOWN.z, UP.z));
    g.rotation.y = mix(DOWN.ry, UP.ry);
    if (arm) arm.rotation.x = mix(DOWN.arm, UP.arm);
    if (shape) {
      const age = now / 50;
      for (const [n, p] of Object.entries(shape.parts)) {
        const r = p.userData.rest;
        if (n === "wheel") p.rotation.z = r.roll + age * 0.05;
        else if (n === "spin") p.rotation.y = r.yaw + age * 0.12;
        else if (n === "sway") p.rotation.z = r.roll + Math.sin(age * 0.05) * 0.06;
        else if (n === "float") p.position.y = r.y + Math.sin(age * 0.07) * 1.2;
      }
    }
    if (frames.length < 2) return;
    const i = Math.floor(now / 90) % frames.length; // ~11 fps, like the art
    if (i === shown) return;
    shown = i;
    tex.image = frames[i];
    tex.needsUpdate = true;
  };
  g.userData.tick(0, null);
  g.userData.dispose = () => {
    gone = true;
    mesh.geometry.dispose();
    shape?.flip.traverse((o) => o.geometry?.dispose());
    shapeMat.dispose();
    tex.dispose();
    front.dispose();
    back.dispose();
    edge.dispose();
  };
  return g;
}
