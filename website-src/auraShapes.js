// Made from the mod's AuraShapes.java by tools/emotes/aurashapes.py: the same shapes, point for point. Don't edit here.
const TINTED = new Set(["ki_burst", "rune_ring", "heartbeat", "twin_stars", "light_crown", "halo_rings", "pixel_cubes"]);
// trails that stay longer on the ground
export const LONG_TRAILS = new Set(["trail_paws", "trail_blooms"]);
export const SHAPE_AURAS = new Set(["ice_butterflies", "first_snow", "golden_hearts", "moonlit_hearts", "sakura_swirl", "ki_burst", "inferno_rings", "storm_crackle", "rune_ring", "heartbeat", "firefly_night", "twin_stars", "galaxy_disc", "rain_shower", "light_crown", "autumn_whirl", "halo_rings", "aurora_veil", "pixel_cubes", "little_planets"]);
export const SHAPE_TRAILS = new Set(["trail_comet", "trail_ink", "trail_paws", "trail_confetti", "trail_blooms", "trail_pixel_fire", "trail_wisps", "trail_piano", "trail_sleigh", "trail_ripples"]);
export const tinted = (id) => TINTED.has(id);
function hash(i) {
    let x = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
    return x - Math.floor(x);
}

function clamp(x) {
    return Math.max(0, Math.min(1, x));
}

function ease(x) {
    let c = clamp(x);
    return c * c * (3 - 2 * c);
}

function mix(a, b, k) {
    let t = clamp(k);
    let r = Math.floor((a >> 16 & 255) + ((b >> 16 & 255) - (a >> 16 & 255)) * t);
    let g = Math.floor((a >> 8 & 255) + ((b >> 8 & 255) - (a >> 8 & 255)) * t);
    let l = Math.floor((a & 255) + ((b & 255) - (a & 255)) * t);
    return r << 16 | g << 8 | l;
}

function channel(h) {
    let x = h - Math.floor(h);
    return Math.floor(90 + 165 * clamp(Math.abs(x * 6 - 3) - 1));
}

function hue(h) {
    return channel(h) << 16 | channel(h + 2 / 3.0) << 8 | channel(h + 1 / 3.0);
}

/** The colour of a point; chosen = the player's aura colour at this point (rainbow already worked out). */
export function shapeColor(id, t, time, chosen) {
    if (id === "ice_butterflies") {
        return t < 0.5 ? 0x8FDCFF : t < 0.9 ? 0xC6F1FF : 0xFFFFFF;
    } else if (id === "first_snow") {
        return t < 0.5 ? 0xF4FAFF : 0xCFE6FF;
    } else if (id === "golden_hearts") {
        return t < 0.5 ? 0xFFB51F : t < 0.9 ? 0xFFD15C : 0xFFFBE6;
    } else if (id === "moonlit_hearts") {
        return t < 0.3 ? 0xFFF3C4 : t < 0.7 ? 0xA9B8FF : 0xD9C8FF;
    } else if (id === "sakura_swirl") {
        return t < 0.4 ? 0xFF9CC2 : t < 0.8 ? 0xFFC4DB : 0xFFEAF2;
    } else if (id === "inferno_rings") {
        return t < 0.5 ? mix(0xFFF0A0, 0xFF9A2B, t * 2) : mix(0xFF9A2B, 0xE62A12, t * 2 - 1);
    } else if (id === "storm_crackle") {
        return t < 0.3 ? 0xF2FBFF : t < 0.7 ? 0x7CC4FF : 0x6A78B8;
    } else if (id === "firefly_night") {
        return t < 0.5 ? 0xD6FF62 : 0xFFE36E;
    } else if (id === "galaxy_disc") {
        return t > 0.97 ? 0xFFFFFF : t < 0.5 ? mix(0xFFE9C7, 0xE07BFF, t * 2) : mix(0xE07BFF, 0x4F6BFF, t * 2 - 1);
    } else if (id === "rain_shower") {
        return t < 0.5 ? 0x7DB9FF : 0xD2EBFF;
    } else if (id === "autumn_whirl") {
        return t < 0.3 ? 0xE8762B : t < 0.55 ? 0xC23A22 : t < 0.8 ? 0xF2B33D : 0x9C5A2C;
    } else if (id === "aurora_veil") {
        return t < 0.5 ? mix(0x3BFFB0, 0x4FC8FF, t * 2) : mix(0x4FC8FF, 0xB06BFF, t * 2 - 1);
    } else if (id === "little_planets") {
        return t < 0.1 ? 0x5B6A94 : t < 0.3 ? 0xFF8A4C : t < 0.5 ? 0x5FD0FF : t < 0.7 ? 0xF1D08A : t < 0.9 ? 0xC79BFF : 0xFFFFFF;
    } else if (id === "trail_comet") {
        return t < 0.25 ? mix(0xFFFFFF, 0xA8F0FF, t * 4) : mix(0xA8F0FF, 0x3F6BFF, (t - 0.25) / 0.6);
    } else if (id === "trail_ink") {
        return t < 0.5 ? 0x3D4DFF : 0x7A46FF;
    } else if (id === "trail_paws") {
        return t < 0.5 ? 0xFFB57A : 0xFFD9B8;
    } else if (id === "trail_confetti") {
        return hue(Math.floor(t * 7) / 7.0);
    } else if (id === "trail_blooms") {
        return t > 0.9 ? 0xFFE066 : t > 0.8 ? 0x6FD66F : t < 0.3 ? 0xFF7FB0 : t < 0.55 ? 0xB79BFF : 0xFFFFFF;
    } else if (id === "trail_pixel_fire") {
        return t < 0.3 ? 0xFFF0A0 : t < 0.6 ? 0xFFA62B : t < 0.85 ? 0xFF5A1F : 0xB3261E;
    } else if (id === "trail_wisps") {
        return t < 0.5 ? 0xD8FFF1 : 0x8FE8D2;
    } else if (id === "trail_piano") {
        return t < 0.4 ? 0xFFFFFF : t < 0.5 ? 0x8C7BFF : hue(t * 2 + time * 0.1);
    } else if (id === "trail_sleigh") {
        return t < 0.5 ? 0xDDF1FF : 0xFFE9A8;
    } else if (id === "trail_ripples") {
        return t < 0.5 ? 0x7FE0FF : 0x4F9BFF;
    }
    return t > 0.985 ? mix(chosen, 0xFFFFFF, 0.65) : chosen;
}

/** A heart outline standing upright, facing away from the player at angle a. */
function heart(out, x, y, z, a, size, bright, t, n) {
    let sx = -Math.sin(a), sz = Math.cos(a);
    for (let k = 0; k < n; k++) {
        let b = (k + 0.5) * Math.PI * 2 / n;
        let hx = Math.pow(Math.sin(b), 3) * 0.94 * size;
        let hy = (13 * Math.cos(b) - 5 * Math.cos(2 * b) - 2 * Math.cos(3 * b) - Math.cos(4 * b)) / 17.0 * size;
        out(x + sx * hx, y + hy, z + sz * hx, 0.034, bright, t);
    }
}

const RUNES = [
        [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3], [2, 2], [1, 1.5]], [[1, 0], [1, 1], [1, 2], [1, 3], [0, 2.2], [2, 2.2]],
        [[0, 0], [0.5, 1], [1, 2], [1.5, 3], [1.5, 1], [2, 0]], [[0, 0], [0, 1.5], [0, 3], [1, 2.2], [2, 3], [2, 1.5], [2, 0]],
        [[0, 3], [1, 3], [2, 3], [1, 2], [1, 1], [0, 0], [2, 0]], [[1, 3], [0, 2], [1, 1], [2, 2], [1, 0]],
        [[0, 0], [0, 1], [1, 1.5], [2, 2], [2, 3], [0, 3]], [[0, 1.5], [1, 1.5], [2, 1.5], [1, 3], [1, 0], [0, 3]]];

/** An aura's points; time in seconds. */
export function shapePoints(id, time, out) {
    let pi = Math.PI;
    if (id === "ice_butterflies") {
        for (let i = 0; i < 6; i++) {
            let dir = i % 2 == 0 ? 1 : -1;
            let a = dir * time * (0.55 + 0.07 * i) + i * pi / 3;
            let r = 0.78 + 0.12 * Math.sin(time * 0.9 + i * 2);
            let x = Math.cos(a) * r, z = Math.sin(a) * r;
            let y = 0.45 + i * 0.27 + 0.13 * Math.sin(time * 1.6 + i * 1.9);
            let fx = -Math.sin(a) * dir, fz = Math.cos(a) * dir;
            let flap = 0.35 + 0.85 * Math.sin(time * 9 + i * 2.3);
            let up = Math.sin(flap), side = Math.cos(flap);
            out(x + fx * 0.035, y, z + fz * 0.035, 0.03, 0.9, 0.95);
            out(x - fx * 0.035, y - 0.01, z - fz * 0.035, 0.026, 0.8, 0.95);
            for (let w = -1; w <= 1; w += 2) {
                let sx = fz * w * side, sz = -fx * w * side;
                out(x + sx * 0.075 + fx * 0.05, y + up * 0.075, z + sz * 0.075 + fz * 0.05, 0.042, 0.85, 0.3);
                out(x + sx * 0.15 + fx * 0.075, y + up * 0.15, z + sz * 0.15 + fz * 0.075, 0.046, 0.8, 0.7);
                out(x + sx * 0.095 - fx * 0.05, y + up * 0.095, z + sz * 0.095 - fz * 0.05, 0.036, 0.7, 0.3);
            }
            // frost glitter sinking from where it flew
            for (let g = 1; g <= 2; g++) {
                let back = (time * 0.8 + i * 0.37 + g * 0.5) % 1.0;
                let b = a - dir * (0.18 + back * 0.55);
                out(Math.cos(b) * r, y - back * 0.4, Math.sin(b) * r, 0.02, (1 - back) * (0.5 + 0.5 * Math.sin(time * 14 + i * 3 + g)), 0.95);
            }
        }
    } else if (id === "first_snow") {
        for (let i = 0; i < 4; i++) {
            let life = 6 + i * 0.7;
            let c = time / life + i * 0.25, p = c - Math.floor(c);
            let a = i * pi / 2 + Math.floor(c) * 1.1 + time * 0.12;
            let r = 0.78 + 0.1 * Math.sin(time * 0.8 + i);
            let x = Math.cos(a) * r, z = Math.sin(a) * r, y = 2.25 - p * 2.1;
            let fade = Math.min(1, Math.min(p * 6, (1 - p) * 5));
            let face = a + time * 0.8 + i, size = 0.22 + (i % 2) * 0.06, spin = time * 0.5 * (i % 2 == 0 ? 1 : -1) + i;
            let tilt = 0.35 * Math.sin(time * 0.9 + i * 1.7);
            out(x, y, z, 0.05, 0.8 * fade, 0.1);
            for (let k = 0; k < 6; k++) {
                let b = spin + k * pi / 3;
                for (let q = 1; q <= 2; q++) {
                    let s = Math.cos(b) * size * q / 2, v = Math.sin(b) * size * q / 2;
                    out(x - Math.sin(face) * s + Math.cos(face) * v * tilt, y + v, z + Math.cos(face) * s + Math.sin(face) * v * tilt,
                            q == 1 ? 0.034 : 0.05, (q == 1 ? 0.75 : 0.9) * fade, q == 1 ? 0.7 : 0.1);
                }
            }
        }
        for (let i = 0; i < 8; i++) {
            let c = time / 4.2 + i * 0.618, p = c - Math.floor(c);
            let a = i * 2.4 + Math.floor(c);
            out(Math.cos(a) * 0.62, 2.2 - p * 2.1, Math.sin(a) * 0.62, 0.022, Math.sin(pi * p) * 0.7, 0.7);
        }
    } else if (id === "golden_hearts") {
        for (let i = 0; i < 4; i++) {
            let c = time / 3.4 + i * 0.25, p = c - Math.floor(c);
            let a = i * 1.7 + Math.floor(c) * 1.9 + Math.sin(time + i) * 0.15;
            let fade = Math.min(1, Math.min(p * 5, (1 - p) * 3));
            let beat = 1 + 0.12 * Math.sin(time * 6 + i);
            let y = 0.25 + p * 1.9, x = Math.cos(a) * 0.72, z = Math.sin(a) * 0.72;
            heart(out, x, y, z, time * 0.9 + i * 0.8, (0.15 + (i % 2) * 0.03) * beat, 0.85 * fade, i % 2 == 0 ? 0.2 : 0.7, 14);
            out(x, y, z, 0.07, 0.3 * fade, 0.2);
        }
    } else if (id === "moonlit_hearts") {
        let my = 2.42 + 0.03 * Math.sin(time * 1.2);
        // a crescent over the head, turning slowly
        let ma = time * 0.35, mx = Math.cos(ma), mz = Math.sin(ma);
        for (let k = 0; k < 9; k++) {
            let b = 0.9 + k * (2 * pi - 1.8) / 8;
            out(mx * Math.cos(b) * 0.17, my + Math.sin(b) * 0.17, mz * Math.cos(b) * 0.17, 0.036, 0.9, 0.1);
        }
        for (let k = 0; k < 7; k++) {
            let b = 1.25 + k * (2 * pi - 2.5) / 6;
            out(mx * (0.055 + Math.cos(b) * 0.13), my + Math.sin(b) * 0.13, mz * (0.055 + Math.cos(b) * 0.13), 0.026, 0.6, 0.1);
        }
        for (let i = 0; i < 3; i++) {
            let a = time * 0.5 + i * 2 * pi / 3;
            let y = 1.05 + 0.4 * Math.sin(time * 0.7 + i * 2.1);
            heart(out, Math.cos(a) * 0.78, y, Math.sin(a) * 0.78, time * 0.7 + i, 0.17, 0.8 + 0.2 * Math.sin(time * 2 + i), i == 1 ? 0.8 : 0.5, 12);
        }
        for (let i = 0; i < 9; i++) {
            let a = i * 2.4 + time * 0.08;
            out(Math.cos(a) * 0.95, 0.3 + hash(i) * 1.8, Math.sin(a) * 0.95, 0.02, Math.max(0, Math.sin(time * 2.2 + i * 2.7)), 0.1);
        }
    } else if (id === "sakura_swirl") {
        for (let i = 0; i < 28; i++) {
            let c = time / 5.5 + i / 28.0, p = c - Math.floor(c);
            let a = p * 7.5 + i * 2.4 + time * 0.25;
            let r = 0.95 - 0.4 * p + 0.06 * Math.sin(time * 2 + i);
            let y = 2.25 - p * 2.2 + 0.05 * Math.sin(time * 3 + i * 1.3);
            let turn = time * 3.2 + i * 1.9, fade = Math.min(1, Math.min(p * 6, (1 - p) * 5));
            let x = Math.cos(a) * r, z = Math.sin(a) * r;
            let ox = Math.cos(turn) * 0.024, oy = Math.sin(turn) * 0.024;
            let t = hash(i);
            out(x - Math.sin(a) * ox, y + oy, z + Math.cos(a) * ox, 0.042, 0.85 * fade, t);
            out(x + Math.sin(a) * ox, y - oy, z - Math.cos(a) * ox, 0.03, 0.7 * fade, t);
        }
    } else if (id === "ki_burst") {
        for (let i = 0; i < 14; i++) {
            let life = 0.7 + hash(i) * 0.5;
            let c = time / life + hash(i + 40), n = Math.floor(c), p = c - n;
            let a = i * 2 * pi / 14 + hash(Math.floor(n % 97) * 14 + i) * 0.4;
            let y = Math.pow(p, 1.35) * 2.3, r = 0.72 - 0.34 * p;
            let fade = Math.sin(pi * p);
            for (let k = 0; k < 3; k++) {
                out(Math.cos(a) * r, y + k * 0.1, Math.sin(a) * r, 0.062 - k * 0.014, fade * (0.95 - k * 0.2), k == 2 ? 0.99 : 0.3);
            }
        }
        let w = time * 1.4 - Math.floor(time * 1.4);
        for (let k = 0; k < 18; k++) {
            let a = k * pi / 9;
            let r = 0.45 + w * 0.6;
            out(Math.cos(a) * r, 0.05, Math.sin(a) * r, 0.045, (1 - w) * 0.8, k / 18.0 * 0.9);
        }
    } else if (id === "inferno_rings") {
        for (let ring = 0; ring < 3; ring++) {
            let tilt = (ring - 1) * 0.3 + 0.12 * Math.sin(time + ring), dir = ring == 1 ? -1 : 1;
            let h = 0.4 + ring * 0.62, r = 0.82 - ring * 0.08;
            for (let k = 0; k < 19; k++) {
                let u = k / 19.0, a = dir * (time * 2.1 + u * 2 * pi) + ring;
                // three flame heads chase each other round every ring
                let head = u * 3 - Math.floor(u * 3);
                let lick = (1 - head) * 0.09 * (0.6 + 0.4 * Math.sin(time * 13 + k * 2 + ring));
                out(Math.cos(a) * r, h + Math.sin(a + ring) * r * tilt + lick, Math.sin(a) * r, 0.035 + 0.04 * (1 - head) * (1 - head) + 0.01 * head,
                        0.95 - 0.55 * head, head * 0.95);
            }
        }
    } else if (id === "storm_crackle") {
        for (let i = 0; i < 12; i++) {
            let a = i * pi / 6 + time * 0.3;
            let r = 0.34 + 0.12 * (i % 3);
            out(Math.cos(a) * r, 2.34 + 0.05 * Math.sin(time * 1.5 + i * 2), Math.sin(a) * r, 0.1, 0.4 + 0.12 * Math.sin(time * 2 + i), 0.9);
        }
        for (let i = 0; i < 3; i++) {
            let c = time * 1.6 + i * 0.36, n = Math.floor(c), p = c - n;
            if (p > 0.62) {
                continue;
            }
            let s = Math.floor(n % 1000) * 7 + i * 131;
            let a = hash(s) * 2 * pi, r = 0.5 + 0.3 * hash(s + 1);
            let flash = p < 0.12 ? 1 : (1 - p / 0.62) * (Math.sin(time * 55 + i) > -0.2 ? 0.8 : 0.25);
            let x = 0, z = 0;
            for (let k = 0; k < 15; k++) {
                let y = 2.25 - k * 0.157;
                let j = Math.floor(k / 3.0);
                let u = (k - j * 3) / 3.0;
                let b = a + ((hash(s + j + 5) - 0.5) * (1 - u) + (hash(s + j + 6) - 0.5) * u) * 1.1;
                x = Math.cos(b) * (r + 0.02 * k);
                z = Math.sin(b) * (r + 0.02 * k);
                out(x, y, z, 0.05 - k * 0.0012, flash, k % 2 == 0 ? 0.1 : 0.5);
            }
            out(x, 0.04, z, 0.09, flash * 0.6, 0.5);
        }
    } else if (id === "rune_ring") {
        for (let i = 0; i < 8; i++) {
            let c = time / 5 + i * 0.375, p = c - Math.floor(c);
            let a = i * pi / 4 + time * 0.4;
            let fade = Math.min(1, Math.min(p * 5, (1 - p) * 4)) * (0.8 + 0.2 * Math.sin(time * 3 + i));
            let g = RUNES[(i + Math.floor(Math.floor(c) % 8)) % 8];
            for (let k = 0; k < g.length; k++) {
                let s = (g[k][0] - 1) * 0.07;
                out(Math.cos(a) * 0.76 - Math.sin(a) * s, 0.1 + p * 1.75 + g[k][1] * 0.08, Math.sin(a) * 0.76 + Math.cos(a) * s, 0.037, fade, i / 8.0);
            }
        }
    } else if (id === "heartbeat") {
        let c = time / 1.15, p = c - Math.floor(c);
        for (let b = 0; b < 2; b++) {
            let q = (p - b * 0.2) / 0.75;
            if (q < 0 || q > 1) {
                continue;
            }
            let r = 0.42 + (0.62 - b * 0.16) * (1 - (1 - q) * (1 - q));
            for (let k = 0; k < 22; k++) {
                let a = k * pi / 11 + b * 0.14;
                out(Math.cos(a) * r, 1.05, Math.sin(a) * r, 0.05 - 0.015 * q, (1 - q) * (b == 0 ? 0.95 : 0.7), k / 22.0 * 0.9);
            }
        }
        let beat = Math.exp(-p * 9) + 0.6 * (p > 0.2 ? Math.exp(-(p - 0.2) * 9) : 0);
        heart(out, 0, 2.38, 0, time * 0.7, 0.13 * (1 + 0.45 * beat), 0.65 + 0.35 * beat, 0.99, 14);
    } else if (id === "firefly_night") {
        for (let i = 0; i < 18; i++) {
            let s = i * 1.37;
            let a = s * 2.4 + 0.7 * Math.sin(time * 0.31 + s) + time * 0.1;
            let r = 0.72 + 0.25 * Math.sin(time * 0.53 + s * 1.7);
            let y = 1.05 + 0.85 * Math.sin(time * 0.37 + s * 2.9);
            let blink = Math.pow(Math.max(0, Math.sin(time * 1.5 + s * 3.1)), 1.5);
            let x = Math.cos(a) * r, z = Math.sin(a) * r;
            out(x, y, z, 0.075, 0.3 * blink, 0.2);
            out(x, y, z, 0.03, 0.12 + 0.88 * blink, i % 3 == 0 ? 0.8 : 0.2);
        }
    } else if (id === "twin_stars") {
        for (let i = 0; i < 2; i++) {
            let sp = 1.5, a = time * sp + i * pi;
            let tilt = i == 0 ? 0.55 : -0.55;
            let x = Math.cos(a) * 0.8, z = Math.sin(a) * 0.8, y = 1.05 + Math.sin(a) * tilt;
            let tw = 0.85 + 0.15 * Math.sin(time * 8 + i * 2), turn = time * 1.3 * (i == 0 ? 1 : -1);
            out(x, y, z, 0.085, tw, 0.99);
            for (let k = 0; k < 4; k++) {
                let b = turn + k * pi / 2;
                for (let q = 1; q <= 2; q++) {
                    let s = Math.cos(b) * 0.075 * q, v = Math.sin(b) * 0.075 * q;
                    out(x - Math.sin(a) * s, y + v, z + Math.cos(a) * s, 0.045 - q * 0.011, tw * (1.05 - q * 0.25), i * 0.5);
                }
            }
            for (let k = 1; k <= 18; k++) {
                let b = a - k * 0.085;
                out(Math.cos(b) * 0.8, 1.05 + Math.sin(b) * tilt, Math.sin(b) * 0.8, 0.045 - k * 0.0018, 0.75 - k * 0.04, i * 0.5);
            }
        }
    } else if (id === "galaxy_disc") {
        let lx = 0.26 * Math.cos(time * 0.2), lz = 0.26 * Math.sin(time * 0.2);
        for (let arm = 0; arm < 2; arm++) {
            for (let k = 0; k < 24; k++) {
                let u = k / 23.0, r = 0.42 + u * 0.75;
                let a = arm * pi + u * 4.2 - time * 0.9;
                let off = (hash(k * 2 + arm) - 0.5) * 0.1;
                let x = Math.cos(a) * (r + off), z = Math.sin(a) * (r + off);
                out(x, 1.0 + x * lx + z * lz + off * 0.3, z, 0.066 - 0.03 * u, 0.9 - 0.45 * u, u * 0.95);
            }
        }
        for (let k = 0; k < 11; k++) {
            let a = k * 2.4 - time * 0.55, r = 0.5 + 0.65 * hash(k + 60);
            let x = Math.cos(a) * r, z = Math.sin(a) * r;
            out(x, 1.0 + x * lx + z * lz, z, 0.024, 0.5 + 0.5 * Math.sin(time * 5 + k * 2), 0.99);
        }
    } else if (id === "rain_shower") {
        for (let i = 0; i < 20; i++) {
            let c = time * (1.5 + 0.4 * hash(i)) + hash(i + 9), n = Math.floor(c), p = c - n;
            let s = Math.floor(n % 500) * 20 + i;
            let a = hash(s) * 2 * pi, r = 0.4 + 0.55 * Math.sqrt(hash(s + 7));
            let x = Math.cos(a) * r, z = Math.sin(a) * r;
            if (p < 0.8) {
                let y = 2.35 - p / 0.8 * 2.3;
                out(x, y, z, 0.036, 0.9, 0.7);
                out(x, y + 0.075, z, 0.027, 0.55, 0.2);
                out(x, y + 0.14, z, 0.016, 0.3, 0.2);
            } else {
                let q = (p - 0.8) / 0.2;
                for (let k = 0; k < 3; k++) {
                    let b = k * 2.1 + i;
                    out(x + Math.cos(b) * q * 0.12, 0.03 + Math.sin(pi * q) * 0.09, z + Math.sin(b) * q * 0.12, 0.022, 1 - q, 0.7);
                }
            }
        }
    } else if (id === "light_crown") {
        let turn = time * 0.5, y = 2.12 + 0.025 * Math.sin(time * 1.7);
        for (let k = 0; k < 24; k++) {
            let a = turn + k * pi / 12;
            let x = Math.cos(a) * 0.33, z = Math.sin(a) * 0.33;
            let run = Math.pow(0.5 + 0.5 * Math.cos(k * pi / 12 - time * 2.4), 6);
            out(x, y, z, 0.036, 0.65 + 0.35 * run, 0.2);
            if (k % 4 == 0) {
                for (let q = 1; q <= 3; q++) {
                    out(x * (1 + q * 0.05), y + q * 0.066, z * (1 + q * 0.05), q == 3 ? 0.044 : 0.032, 0.7 + 0.3 * run, q == 3 ? 0.99 : 0.2);
                }
            } else if (k % 4 == 2) {
                out(x * 1.03, y + 0.06, z * 1.03, 0.03, 0.6 + 0.4 * run, 0.2);
            }
        }
        for (let i = 0; i < 9; i++) {
            let c = time * 0.45 + i * 0.111 * 3.7, p = c - Math.floor(c), a = i * 2.4 + Math.floor(c);
            out(Math.cos(a) * 0.42, 2.1 - p * 1.5, Math.sin(a) * 0.42, 0.02, Math.sin(pi * p) * 0.6, 0.99);
        }
    } else if (id === "autumn_whirl") {
        for (let i = 0; i < 28; i++) {
            let c = time / 3.6 + i / 28.0, p = c - Math.floor(c);
            let a = p * 9 + i * 0.9 + time * 0.6;
            let r = 0.45 + 0.55 * p + 0.05 * Math.sin(time * 3 + i);
            let y = 0.05 + ease(p) * 1.95 + 0.06 * Math.sin(time * 4 + i * 2.1);
            let turn = time * 4.5 + i * 2.7, fade = Math.min(1, Math.min(p * 7, (1 - p) * 4));
            let ox = Math.cos(turn) * 0.03, oy = Math.sin(turn) * 0.03, x = Math.cos(a) * r, z = Math.sin(a) * r;
            let t = hash(i + 3);
            out(x - Math.sin(a) * ox, y + oy, z + Math.cos(a) * ox, 0.044, 0.85 * fade, t);
            out(x + Math.sin(a) * ox, y - oy, z - Math.cos(a) * ox, 0.026, 0.65 * fade, t);
        }
    } else if (id === "halo_rings") {
        for (let b = 0; b < 2; b++) {
            let s = Math.sin(time * 1.1 + b * pi), y = 1.05 + s * 0.95;
            let r = 0.6 + 0.12 * (1 - s * s);
            for (let k = 0; k < 28; k++) {
                let a = k * pi / 14 + time * (b == 0 ? 0.8 : -0.8);
                out(Math.cos(a) * r, y, Math.sin(a) * r, k % 7 == 0 ? 0.06 : 0.036, k % 7 == 0 ? 1 : 0.7, k % 7 == 0 ? 0.99 : k / 28.0 * 0.9);
            }
        }
    } else if (id === "aurora_veil") {
        for (let k = 0; k < 15; k++) {
            let a = k * 2 * pi / 15 + time * 0.16;
            let r = 0.84 + 0.12 * Math.sin(a * 3 + time * 0.9);
            let low = 0.55 + 0.22 * Math.sin(a * 2 - time * 0.7);
            let glow = 0.55 + 0.45 * Math.sin(a * 2 + time * 1.3);
            for (let q = 0; q < 4; q++) {
                out(Math.cos(a) * r, low + q * 0.33, Math.sin(a) * r, 0.125 - q * 0.014, (0.62 - q * 0.12) * (0.35 + 0.65 * glow), q / 3.0 * 0.95);
            }
        }
    } else if (id === "pixel_cubes") {
        for (let i = 0; i < 3; i++) {
            let a = time * 0.7 + i * 2 * pi / 3, x = Math.cos(a) * 0.82, z = Math.sin(a) * 0.82;
            let y = 0.55 + i * 0.5 + 0.12 * Math.sin(time * 1.4 + i * 2), h = 0.1 + 0.015 * Math.sin(time * 3 + i);
            let ca = Math.cos(time * 1.2 + i), sa = Math.sin(time * 1.2 + i), cb = Math.cos(time * 0.8 + i * 2), sb = Math.sin(time * 0.8 + i * 2);
            for (let k = 0; k < 27; k++) {
                let p = k % 3 - 1, q = Math.floor(k / 3) % 3 - 1, r = Math.floor(k / 9) - 1;
                let zero = (p == 0 ? 1 : 0) + (q == 0 ? 1 : 0) + (r == 0 ? 1 : 0);
                if (zero > 1) {
                    continue; // only the edges and corners
                }
                let x1 = p * ca - r * sa, z1 = p * sa + r * ca, y1 = q * cb - z1 * sb, z2 = q * sb + z1 * cb;
                out(x + x1 * h, y + y1 * h, z + z2 * h, zero == 0 ? 0.034 : 0.024, zero == 0 ? 0.95 : 0.65, zero == 0 ? 0.99 : i / 3.0);
            }
        }
    } else if (id === "little_planets") {
        for (let i = 0; i < 4; i++) {
            let r = 0.6 + i * 0.13, tilt = 0.12 * (i - 1.5), a = time * (1.5 - i * 0.27) + i * 1.9, y = 0.75 + i * 0.28;
            for (let k = 0; k < 8; k++) {
                let b = a - 0.35 - k * 0.3;
                out(Math.cos(b) * r, y + Math.sin(b) * tilt, Math.sin(b) * r, 0.018, 0.55 - k * 0.06, 0.05);
            }
            let x = Math.cos(a) * r, z = Math.sin(a) * r, py = y + Math.sin(a) * tilt, t = 0.2 + i * 0.2;
            out(x, py, z, 0.085 - (i % 2) * 0.02, 0.95, t);
            out(x - 0.02, py + 0.025, z, 0.026, 0.7, 0.95);
            if (i == 2) {
                for (let k = 0; k < 12; k++) {
                    let b = k * pi / 6 + time;
                    out(x + Math.cos(b) * 0.155, py + Math.cos(b) * 0.05, z + Math.sin(b) * 0.155, 0.02, 0.8, 0.8);
                }
            } else if (i == 1) {
                out(x + Math.cos(time * 4) * 0.13, py + 0.02, z + Math.sin(time * 4) * 0.13, 0.024, 0.8, 0.95);
            }
        }
    }
}

/**
 * One step of a trail: age 0 = just left, 1 = about to go; i = the step's own number (it keeps it, so nothing
 * jitters); (px, pz) = sideways to the way walked, so (pz, -px) is forwards; y + 0.16 is the ground.
 */
export function shapeTrail(id, x, y, z, age, i, time, px, pz, out) {
    let pi = Math.PI, fade = Math.pow(1 - age, 1.4), h = hash(i), h2 = hash(i + 17), fx = pz, fz = -px, g = y + 0.17;
    if (id === "trail_comet") {
        out(x, y + 1.0, z, 0.13 * (1 - age) + 0.015, fade * 0.95, age);
        out(x, y + 1.0, z, 0.05 * (1 - age), fade, 0);
        if (i % 2 == 0) {
            let s = 0.08 + age * 0.35;
            out(x + (h - 0.5) * s * 2, y + 1.0 + (h2 - 0.5) * s * 2 - age * 0.25, z + (hash(i + 5) - 0.5) * s * 2, 0.025, fade * (0.6 + 0.4 * Math.sin(time * 15 + i)), 0.3);
        }
    } else if (id === "trail_ink") {
        if (i % 3 != 0) {
            return;
        }
        let dx = x + px * (h - 0.5) * 0.5, dz = z + pz * (h - 0.5) * 0.5, t = h2;
        if (age < 0.12) {
            let q = age / 0.12, dy = g + 0.85 * (1 - q * q);
            out(dx, dy, dz, 0.055, 0.9, t);
            out(dx, dy + 0.06, dz, 0.03, 0.7, t);
        } else {
            let q = ease((age - 0.12) / 0.12), r = (0.07 + 0.05 * h) * q, glow = Math.min(1, (1 - age) * 2) * 0.85;
            out(dx, g, dz, 0.05 + 0.045 * q, glow, t);
            for (let k = 0; k < 6; k++) {
                let b = k * pi / 3 + h * 6, l = r * (k % 2 == 0 ? 1.7 : 1.15);
                out(dx + Math.cos(b) * l, g, dz + Math.sin(b) * l, k % 2 == 0 ? 0.026 : 0.042, glow * 0.8, t);
            }
        }
    } else if (id === "trail_paws") {
        if (i % 4 != 0) {
            return;
        }
        let side = Math.floor(i / 4) % 2 == 0 ? 0.14 : -0.14, cx = x + px * side, cz = z + pz * side, glow = Math.min(1, (1 - age) * 1.8) * 0.9;
        out(cx, g, cz, 0.066, glow, 0.2);
        out(cx - fx * 0.045, g, cz - fz * 0.045, 0.045, glow * 0.8, 0.2);
        for (let k = 0; k < 4; k++) {
            let s = (k - 1.5) * 0.062, f = k == 1 || k == 2 ? 0.125 : 0.085;
            out(cx + px * s + fx * f, g, cz + pz * s + fz * f, 0.032, glow, 0.8);
        }
    } else if (id === "trail_confetti") {
        for (let k = 0; k < 2; k++) {
            let q = hash(i * 5 + k), v = hash(i * 5 + k + 31), pop = 1 - Math.pow(1 - Math.min(1, age * 4), 2);
            let fall = Math.max(0, age - 0.2) * 1.5, sway = Math.sin(time * 4 + i + k * 2) * 0.08 * age;
            let flip = Math.abs(Math.cos(time * 9 * (0.6 + q) + i));
            out(x + (q - 0.5) * 0.9 * pop + sway, Math.max(g, y + 0.75 + pop * (0.35 + v * 0.7) - fall), z + (v - 0.5) * 0.9 * pop - sway,
                    0.02 + 0.026 * flip, Math.min(1, (1 - age) * 2.5) * (0.45 + 0.55 * flip), hash(i * 3 + k * 11));
        }
    } else if (id === "trail_blooms") {
        if (i % 5 != 0) {
            return;
        }
        let open = ease(age * 7), glow = Math.min(1, (1 - age) * 2.5), cx = x + px * (h - 0.5) * 0.6, cz = z + pz * (h - 0.5) * 0.6;
        let top = g + 0.14 * open + 0.06 * h, r = 0.085 * open + 0.01, t = h2 * 0.79;
        out(cx, (g + top) / 2, cz, 0.022, glow * 0.6, 0.85);
        for (let k = 0; k < 5; k++) {
            let b = k * 2 * pi / 5 + h * 6 + age * 0.6;
            out(cx + Math.cos(b) * r, top + 0.012 * Math.sin(time * 2 + i), cz + Math.sin(b) * r, 0.02 + 0.03 * open, glow * 0.9, t);
        }
        out(cx, top + 0.015, cz, 0.036, glow, 0.95);
    } else if (id === "trail_pixel_fire") {
        // cells of a coarse grid, stacked and flickering
        let cell = 0.09, bx = Math.floor((x + (h - 0.5) * 0.3) / cell) * cell, bz = Math.floor((z + (h2 - 0.5) * 0.3) / cell) * cell;
        let tall = (1 - age) * (3 + 3 * h);
        let step = Math.floor(time * 9 + h * 10);
        for (let k = 0; k < 4; k++) {
            let f = hash(Math.floor(step % 400) * 5 + i % 100 + k * 9);
            if (k < tall * (0.6 + 0.5 * f)) {
                let shift = k > 1 && f > 0.6 ? cell : 0;
                out(bx + shift, g + 0.02 + k * cell, bz, 0.048, 0.9 - k * 0.12, clamp(k * 0.24 + age * 0.45));
            }
        }
    } else if (id === "trail_wisps") {
        if (i % 7 != 0) {
            return;
        }
        let cx = x + (h - 0.5) * 0.4 + 0.08 * Math.sin(time * 2 + i), cz = z + (h2 - 0.5) * 0.4, cy = y + 0.7 + h * 0.3 + age * 0.55;
        let glow = Math.sin(pi * Math.min(1, age * 1.05 + 0.12)) * 0.75;
        out(cx, cy, cz, 0.105, glow, 0.2);
        out(cx, cy + 0.05, cz, 0.07, glow * 0.8, 0.2);
        out(cx - px * 0.1, cy - 0.03, cz - pz * 0.1, 0.035, glow * 0.8, 0.2);
        out(cx + px * 0.1, cy - 0.03, cz + pz * 0.1, 0.035, glow * 0.8, 0.2);
        for (let k = 1; k <= 5; k++) {
            let w = Math.sin(time * 5 + i - k * 0.9) * 0.022 * k;
            out(cx + px * w - fx * 0.012 * k, cy - 0.06 * k, cz + pz * w - fz * 0.012 * k, 0.08 - k * 0.012, glow * (0.85 - k * 0.13), 0.8);
        }
    } else if (id === "trail_piano") {
        if (i % 2 != 0) {
            return;
        }
        let n = Math.floor(i / 2);
        let black = n % 7 == 1 || n % 7 == 3 || n % 7 == 6;
        let press = Math.exp(-age * 14), glow = Math.min(1, (1 - age) * 2) * (0.6 + 0.4 * press);
        let count = black ? 4 : 7;
        for (let k = 0; k < count; k++) {
            let s = black ? 0.02 + k * 0.065 : (k - 3) * 0.075;
            out(x + px * s, g + (black ? 0.05 : 0) - 0.02 * press, z + pz * s, black ? 0.03 : 0.04, glow * (black ? 1 : 0.8), black ? 0.45 : 0.2);
        }
        if (n % 3 == 0 && age < 0.55) {
            let q = age / 0.55, ny = g + 0.3 + q * 0.8, s = (n % 2 == 0 ? 0.16 : -0.16) + 0.04 * Math.sin(time * 4 + n), a = Math.min(1, (1 - q) * 2), t = 0.5 + hash(n) * 0.49;
            out(x + px * s, ny, z + pz * s, 0.05, a, t);
            for (let k = 1; k <= 3; k++) {
                out(x + px * (s + 0.042), ny + k * 0.055, z + pz * (s + 0.042), 0.021, a, t);
            }
            out(x + px * (s + 0.08), ny + 0.14, z + pz * (s + 0.08), 0.024, a, t);
        }
    } else if (id === "trail_sleigh") {
        let glow = Math.min(1, (1 - age) * 1.8);
        for (let k = -1; k <= 1; k += 2) {
            out(x + px * 0.2 * k, g, z + pz * 0.2 * k, 0.04, glow * 0.8, 0.2);
        }
        if (i % 3 == 0) {
            let q = age * 2.4;
            if (q < 1) {
                out(x + (h - 0.5) * 0.7, g + 0.1 + Math.sin(pi * q) * (0.2 + 0.4 * h2), z + (h2 - 0.5) * 0.7, 0.028, 1 - q, 0.2);
            }
            out(x + (h2 - 0.5) * 0.36, g, z + (h - 0.5) * 0.36, 0.022, glow * Math.max(0, Math.sin(time * 5 + i)), 0.8);
        }
    } else if (id === "trail_ripples") {
        if (i % 6 != 0) {
            return;
        }
        let side = Math.floor(i / 6) % 2 == 0 ? 0.12 : -0.12, cx = x + px * side, cz = z + pz * side;
        for (let b = 0; b < 2; b++) {
            let q = (age - b * 0.22) / 0.78;
            if (q < 0) {
                continue;
            }
            let r = 0.05 + 0.33 * Math.sqrt(q);
            for (let k = 0; k < 14; k++) {
                let a = k * pi / 7 + b * 0.2;
                out(cx + Math.cos(a) * r, g, cz + Math.sin(a) * r, 0.042 - 0.012 * q, (1 - q) * (b == 0 ? 0.95 : 0.7), b == 0 ? 0.2 : 0.8);
            }
        }
        if (age < 0.3) {
            let q = age / 0.3;
            for (let k = 0; k < 3; k++) {
                let a = k * 2.1 + h * 6;
                out(cx + Math.cos(a) * q * 0.14, g + Math.sin(pi * q) * 0.22, cz + Math.sin(a) * q * 0.14, 0.028, 1 - q * 0.6, 0.2);
            }
        }
    }
}
