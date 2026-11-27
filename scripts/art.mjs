// The app's pixel art, drawn in code at build time (scripts/sprites.mjs writes it as PNG and .anim files).
// Grids are 16x16 arrays of "#RRGGBB" (opaque), "#RRGGBBAA" (partial alpha, blended by the bar) or null.
// Rules every icon follows (specs/02-design.md):
// - a filled object using its canvas; space only where readability needs it (text against art, text or the screen's edge);
// - continuous ramps through hue-shifted stops (shadows cool, highlights warm), light from the top right;
// - real materials (terracotta, oak, brass, off-white plastic, glass), off states as the same object in cool grey;
// - motion as calm loops (4-8 fps, eased, seamless) played by the firmware; no outline except a dark one on the
//   shadow side over a vivid background.

// ---------- Helpers ----------
export const blank = (w = 16, h = w) => Array.from({ length: h }, () => Array(w).fill(null));
export const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const toHex = (rgb) => "#" + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0").toUpperCase()).join("");
export const mix = (a, b, t) => toHex(hex(a).map((x, i) => x + (hex(b)[i] - x) * t));
const set = (g, x, y, c) => { if (y >= 0 && y < g.length && x >= 0 && x < g[0].length) g[y][x] = c; };
const range = (n, f) => Array.from({ length: n }, (_, t) => f(t));
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** A continuous ramp through stops (t 0 = shadow, 1 = light). */
const ramp = (stops, t) => {
  const s = clamp(t) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(s));
  return mix(stops[i], stops[i + 1], s - i);
};
/** Light from the top right: -1 (bottom-left) .. 1 (top-right) for a pixel around a centre. */
const lightK = (x, y, cx, cy, r) => clamp((x - cx - (y - cy)) / (2 * r), -1, 1);
const alphaHex = (a) => Math.round(clamp(a) * 255).toString(16).padStart(2, "0").toUpperCase();
/** Breathing: 0..1..0 over a loop, sine eased (no pop at the ends). */
const breath = (t, n) => 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / n);
const sweep = (n) => range(n, (t) => breath(t, n));
/** A colour at partial strength: mixed into an opaque pixel already there, or alone with alpha on an empty one. */
function soft(g, x, y, c, a) {
  if (a <= 0.03 || x < 1 || x > 14 || y < 1 || y > 14) return;
  const under = g[y][x];
  g[y][x] = under && under.length === 7 ? mix(under, c.slice(0, 7), clamp(a)) : c.slice(0, 7) + alphaHex(a);
}
/** A three-tone disc (the bulb's glass). */
function disc(g, cx, cy, r, tones) {
  for (let y = 0; y < g.length; y++)
    for (let x = 0; x < g[0].length; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > r) continue;
      const k = (x - cx - (y - cy)) / (2 * r);
      let c = k > 0.28 && d < r - 0.6 ? tones[2] : k < -0.3 ? tones[0] : tones[1];
      if (d > r - 0.9) c = k < 0.1 ? tones[0] : tones[1];
      g[y][x] = c;
    }
}
/** A smooth lit sphere through a ramp, with an optional specular. */
function ball(g, cx, cy, r, stops, { spec = true } = {}) {
  for (let y = 1; y <= 14; y++)
    for (let x = 1; x <= 14; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > r) continue;
      g[y][x] = ramp(stops, 0.5 + 0.55 * lightK(x, y, cx, cy, r) - (d > r - 0.9 ? 0.12 : 0));
    }
  if (spec) set(g, Math.round(cx + r * 0.45), Math.round(cy - r * 0.5), stops[stops.length - 1]);
}

// ---------- Materials ----------
const AMBER = ["#E07018", "#FFC020", "#FFF6B0"];
const RAY = "#FFE680";
const STEEL = ["#5A6478", "#9AA4B8", "#D8E0EC"];
const OFF = ["#343A48", "#4A5264", "#6A7488"];
const RED = ["#A01028", "#FF3030", "#FFA0A0"];
const TERRA = ["#7A2820", "#C04830", "#F07848"];
const CREAM = ["#B8A890", "#F0E6D0"];
const DETECTOR = ["#6E6860", "#B8B0A4", "#F0ECE4"];
const WATER = ["#0C2E7A", "#1A62B8", "#2A9CF0", "#5CD4FF", "#C8F4FF"];
const GOLD = ["#B04A10", "#E88A18", "#FFC830", "#FFE68A", "#FFFBE0"];
const BRASS = ["#7A3A10", "#C06A18", "#F0A428", "#FFD860", "#FFF6C8"];
const MERC = ["#7A1414", "#C8301C", "#FF6A1A", "#FFA050", "#FFE0B0"];
const GLASS = ["#5A6888", "#8A9AB8", "#C0CEE0", "#E8F0F8"];
const OAK = ["#4A2416", "#7A4A28", "#A86A38", "#D09858", "#F0C890"];
const LIGHT_IN = ["#E07018", "#FFB030", "#FFE070", "#FFF8D0"];
const CHALK = ["#5E5850", "#8E877C", "#B8B0A4", "#E0DAD0", "#FAF8F2"]; // a detector's off-white plastic
const SMOKE = ["#5A6078", "#8890A8", "#B4BACC", "#DCE0EA", "#F6F7FA"];
const SIREN = ["#5A0614", "#A01028", "#E02030", "#FF5A50", "#FFD0C8"];
const STEEL5 = ["#3E4658", "#5A6478", "#9AA4B8", "#C4CCDA", "#EEF2F8"];
const OFF5 = ["#262C3A", "#343A4A", "#465062", "#5C667A", "#7C869A"]; // switched off: cool, desaturated, never black
const SUNR = ["#D05A10", "#F09020", "#FFC830", "#FFE88A", "#FFFCE0"];
const STORM5 = ["#3E4A78", "#5A6A98", "#8494C0", "#B0BEE0", "#D8E2F6"];
const MOON5 = ["#7A6438", "#B89C58", "#E0C878", "#F4E2A0", "#FFF8D8"];

// ---------- Devices ----------

/** Light bulb: the glow as a level 0..1 (a loop breathes it; on = 1). */
function bulb(a) {
  const g = blank();
  disc(g, 7.5, 6.5, 4.2, [AMBER[0], mix(AMBER[1], "#FFD860", a), mix(AMBER[2], "#FFFFFF", a * 0.6)]);
  for (let x = 5; x <= 10; x++) g[11][x] = AMBER[0];
  for (const y of [12, 13]) for (let x = 5; x <= 10; x++) g[y][x] = (x + y) % 2 ? STEEL[1] : STEEL[2];
  for (let x = 6; x <= 9; x++) g[14][x] = STEEL[0];
  const ray = mix(AMBER[0], RAY, 0.35 + 0.65 * a);
  for (const [x, y] of [[1, 6], [2, 6], [13, 6], [14, 6], [2, 1], [3, 2], [13, 1], [12, 2]]) g[y][x] = ray;
  for (const [x, y] of [[6, 4], [7, 4], [6, 5]]) g[y][x] = mix(AMBER[2], "#FFFFFF", a);
  return g;
}

/** The bulb switched off: cool grey glass that still reflects (glass, not a ball), no rays. */
function bulbOff() {
  const g = blank();
  for (let y = 1; y <= 14; y++) for (let x = 1; x <= 14; x++) if (Math.hypot(x - 7.5, y - 6.5) <= 4.2) g[y][x] = ramp(OFF5, 0.45 + 0.55 * lightK(x, y, 7.5, 6.5, 4.2));
  for (const [x, y] of [[9, 4], [10, 5]]) g[y][x] = "#9AA6BE";
  for (let x = 5; x <= 10; x++) g[11][x] = OFF5[1];
  for (const y of [12, 13]) for (let x = 5; x <= 10; x++) g[y][x] = (x + y) % 2 ? STEEL5[1] : STEEL5[2];
  for (let x = 6; x <= 9; x++) g[14][x] = STEEL5[0];
  return g;
}

/** Plug seen from the side, prongs up: off-white plastic, its green LED at level a (it lights the casing around it). */
function plug(a) {
  const g = blank();
  const t = DETECTOR;
  for (const x of [5, 10]) for (let y = 1; y <= 4; y++) g[y][x] = y === 1 ? STEEL[2] : STEEL[1];
  for (let y = 5; y <= 10; y++)
    for (let x = 3; x <= 12; x++) {
      if ((x === 3 || x === 12) && (y === 5 || y === 10)) continue;
      g[y][x] = y === 5 || x === 12 ? t[2] : y === 10 || x === 3 ? t[0] : t[1];
    }
  for (let y = 11; y <= 12; y++) for (let x = 6; x <= 9; x++) g[y][x] = x === 6 ? t[0] : t[1];
  for (let y = 13; y <= 14; y++) for (const x of [7, 8]) g[y][x] = OFF[0];
  g[7][7] = mix("#1E7A3C", "#40E070", a); g[7][8] = mix("#2E9A50", "#C0FFD0", a);
  for (const [x, y] of [[6, 7], [9, 7], [7, 6], [8, 6], [7, 8], [8, 8]]) g[y][x] = mix(t[1], "#A0E8B0", 0.45 * a);
  return g;
}

/** The plug switched off: the same silhouette in cool grey, the LED dark. */
function plugOff() {
  const g = plug(0);
  for (let y = 5; y <= 12; y++)
    for (let x = 3; x <= 12; x++) {
      if (!g[y][x]) continue;
      g[y][x] = y === 5 || x === 12 ? OFF5[4] : y === 10 || x === 3 || x === 6 ? OFF5[1] : OFF5[2];
    }
  g[7][7] = "#1E2A26"; g[7][8] = "#2A3A34";
  return g;
}

/** Shutter, p = how closed (0 open .. 1 closed): a window (sky gradient, a glint), slats with a lit ridge and a
 *  groove, the bottom rail with its handle. */
function shutter(p) {
  const g = blank();
  for (let x = 1; x <= 14; x++) { g[1][x] = ramp(STEEL5, 0.8 + x / 70); g[2][x] = ramp(STEEL5, 0.5 + x / 60); g[3][x] = STEEL5[0]; }
  for (let y = 4; y <= 14; y++) {
    g[y][1] = STEEL5[2]; g[y][14] = STEEL5[1];
    for (let x = 2; x <= 13; x++) g[y][x] = ramp(WATER, 0.95 - (y - 4) / 13 + (x - 2) / 40);
  }
  for (const [x, y] of [[11, 5], [12, 5], [10, 6], [11, 6], [9, 7]]) g[y][x] = "#E8F8FF";
  const rows = Math.round(p * 11);
  for (let i = 0; i < rows; i++) for (let x = 2; x <= 13; x++) g[4 + i][x] = ramp(STEEL5, (i % 2 ? 0.3 : 0.82) + (x - 2) / 40);
  if (rows > 0 && rows < 11) for (let x = 2; x <= 13; x++) g[4 + rows][x] = x === 7 || x === 8 ? STEEL5[4] : STEEL5[1];
  return g;
}

/** Thermometer: a 6 px glass tube, a round bulb, mercury up to row `level`. */
function thermo(level = 4) {
  const g = blank();
  const inTube = (x, y) => x >= 5 && x <= 10 && y >= 1 && y <= 10 && !((x === 5 || x === 10) && y === 1);
  const inBulb = (x, y) => Math.hypot(x - 7.5, y - 10.6) <= 3.9;
  for (let y = 1; y <= 14; y++)
    for (let x = 1; x <= 14; x++) if (inTube(x, y) || inBulb(x, y)) g[y][x] = ramp(GLASS, 0.5 + 0.6 * lightK(x, y, 7.5, 7.5, 6));
  for (let y = 2; y <= 10; y++) for (const x of [6, 7, 8, 9]) g[y][x] = "#1C2234";
  for (let y = level; y <= 10; y++) for (const x of [7, 8]) g[y][x] = ramp(MERC, x === 8 ? 0.75 : 0.5);
  g[level][7] = MERC[3]; g[level][8] = MERC[4]; // the meniscus catches the light
  for (let y = 8; y <= 14; y++)
    for (let x = 4; x <= 11; x++) if (Math.hypot(x - 7.5, y - 10.6) <= 2.9) g[y][x] = ramp(MERC, 0.45 + 0.55 * lightK(x, y, 7.5, 10.6, 2.9));
  g[9][9] = g[10][9] = MERC[4];
  for (const y of [2, 4, 6, 8]) { g[y][12] = STEEL[2]; if (y % 4 === 0) g[y][13] = STEEL[1]; }
  return g;
}

/** The thermometer's loop: the mercury breathes 1 px (level 4..5), the in-between as a mixed top pixel; calm, since
 *  the climate screen is read, not watched. */
function thermoBreath(level) {
  const g = thermo(5);
  const f = 5 - level; // how much of row 4 is mercury
  g[5][7] = ramp(MERC, 0.5); g[5][8] = ramp(MERC, 0.75);
  g[4][7] = mix("#1C2234", MERC[3], f); g[4][8] = mix("#1C2234", MERC[4], f);
  if (f < 0.5) { g[5][7] = mix(ramp(MERC, 0.5), MERC[3], 1 - 2 * f); g[5][8] = mix(ramp(MERC, 0.75), MERC[4], 1 - 2 * f); } // the light stays on top
  return g;
}

/** Door in a cream jamb: closed = oak with two raised panels and a brass knob; open = the leaf edge-on, the doorway
 *  full of warm light (level `glow`) spilling on the sill. */
function door(open, glow = 0.5) {
  const g = blank();
  for (let x = 2; x <= 13; x++) g[1][x] = x >= 8 ? CREAM[1] : mix(CREAM[0], CREAM[1], 0.5);
  for (let y = 2; y <= 14; y++) { g[y][2] = CREAM[0]; g[y][13] = CREAM[1]; }
  if (!open) {
    for (let y = 2; y <= 14; y++) for (let x = 3; x <= 12; x++) g[y][x] = ramp(OAK, 0.3 + (x - 3) / 14 - (y - 2) / 40);
    for (const [y0, y1] of [[3, 7], [9, 13]])
      for (let y = y0; y <= y1; y++)
        for (let x = 4; x <= 10; x++) {
          const edgeL = x === 4 || y === y1, edgeH = x === 10 || y === y0;
          g[y][x] = edgeH && !edgeL ? OAK[4] : edgeL ? OAK[1] : ramp(OAK, 0.62 + (x - 4) / 30);
        }
    g[8][11] = BRASS[2]; g[8][12] = BRASS[4]; g[9][11] = BRASS[0];
    return g;
  }
  for (let y = 2; y <= 14; y++)
    for (let x = 3; x <= 12; x++) g[y][x] = ramp(LIGHT_IN, 0.35 + 0.35 * glow + (x - 3) / 30 - (y - 2) / 22);
  for (let y = 2; y <= 14; y++) { g[y][3] = OAK[1]; g[y][4] = OAK[2]; if (y >= 3 && y <= 13) g[y][5] = OAK[3]; }
  g[8][5] = BRASS[3];
  for (let x = 6; x <= 12; x++) g[14][x] = mix(LIGHT_IN[1], LIGHT_IN[3], glow * 0.6 + (x - 6) / 20);
  return g;
}

/** Home: a tiled terracotta roof, a cream wall shaded under the eave, an oak door, a lit window breathing (`glow`). */
function house(glow = 0.5) {
  const g = blank();
  const top = (x) => 1 + Math.round(Math.abs(x - 7.5) - 0.5);
  for (let x = 1; x <= 14; x++)
    for (let y = Math.max(1, top(x)); y <= 8; y++) {
      const k = (x >= 8 ? 0.65 : 0.35) + (y % 2 ? -0.08 : 0.08); // tile rows, the right slope lit
      g[y][x] = y === top(x) ? (x >= 8 ? "#FFA070" : TERRA[0]) : ramp(TERRA, k);
    }
  for (let x = 1; x <= 14; x++) g[8][x] = x >= 8 ? TERRA[1] : TERRA[0];
  for (let y = 9; y <= 14; y++)
    for (let x = 2; x <= 13; x++) g[y][x] = mix(CREAM[0], CREAM[1], clamp((x - 2) / 11 + (y === 9 ? -0.5 : 0)));
  for (let y = 10; y <= 14; y++) { g[y][4] = OAK[1]; g[y][5] = OAK[2]; }
  g[12][5] = BRASS[3];
  for (let y = 10; y <= 12; y++) for (let x = 9; x <= 11; x++) g[y][x] = ramp(LIGHT_IN, 0.25 + 0.45 * glow + (x - 9) / 8 - (y - 10) / 8);
  g[10][11] = mix("#FFF6B0", "#FFFFFF", glow);
  for (let x = 8; x <= 12; x++) g[13][x] = x >= 10 ? OAK[3] : OAK[2];
  return g;
}

/** Speaker: magnet and cone shaded through a ramp; when on, three waves light one after the other (the sound travels). */
function speaker(on, t = 0, n = 12) {
  const g = blank();
  const S = on ? STEEL5 : OFF5;
  for (let y = 6; y <= 9; y++) for (let x = 1; x <= 3; x++) g[y][x] = ramp(S, 0.35 + 0.12 * (x - 1) - (y - 6) * 0.1 + (y === 6 ? 0.3 : 0));
  for (let x = 4; x <= 8; x++) {
    const h = x - 4;
    for (let y = 6 - h; y <= 9 + h; y++) g[y][x] = ramp(S, 0.5 + 0.45 * lightK(x, y, 6, 7.5, 4.5) + (y === 6 - h ? 0.2 : 0));
  }
  if (on)
    [3.4, 5.6, 7.8].forEach((r, i) => {
      const c = ramp(WATER, 0.95 - i * 0.2) + alphaHex(0.3 + 0.7 * breath(t - i * 2, n));
      for (let y = 1; y <= 14; y++) for (let x = 10; x <= 14; x++) if (Math.abs(Math.hypot(x - 7.5, y - 7.5) - r) < 0.55) g[y][x] = c;
    });
  return g;
}

/** Scene and automation: a gold four-point sparkle (gold, the complement of the violet backgrounds it sits on);
 *  two small sparkles in the empty corners breathe in turn (tw 0..1). */
function sparkle(tw = 0) {
  const g = blank();
  const cx = 7.5, cy = 7.5, R = 7.2;
  for (let y = 1; y <= 14; y++)
    for (let x = 1; x <= 14; x++) {
      if ((Math.abs(x - cx) / R) ** 0.62 + (Math.abs(y - cy) / R) ** 0.62 > 1) continue;
      g[y][x] = ramp(GOLD, 1.05 - (Math.hypot(x - cx, y - cy) / R) * 1.1 + 0.3 * lightK(x, y, cx, cy, R));
    }
  g[7][7] = g[7][8] = g[8][7] = g[8][8] = "#FFFFFF";
  const small = (sx, sy, a) => {
    if (a <= 0.15) return;
    set(g, sx, sy, mix(GOLD[1], "#FFFFFF", a));
    if (a > 0.55) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(g, sx + dx, sy + dy, mix(GOLD[0], GOLD[2], a));
  };
  small(12, 3, tw);
  small(3, 12, 1 - tw);
  return g;
}

// ---------- Alerts and notifications ----------

/** Water leak: a steel pipe; a drop forms under it and falls (phase 0..6), splashes on the puddle, ripples (7..11). */
function leak(t) {
  const g = blank();
  const phase = t % 12;
  if (phase < 7) {
    const cy = 5 + phase * 1.2, r = 1.4 + Math.min(phase, 2) * 0.3; // it swells while it forms
    for (let y = 2; y <= 14; y++)
      for (let x = 1; x <= 14; x++) {
        const dx = Math.abs(x - 7.5);
        const inside = y >= cy ? Math.hypot(dx, y - cy) <= r : y >= cy - r * 1.9 && dx <= r * ((y - (cy - r * 1.9)) / (r * 1.9)) ** 0.9 + 0.1;
        if (inside) g[y][x] = ramp(WATER, 0.55 + 0.5 * lightK(x, y, 7.5, cy, r + 0.5));
      }
    const sy = Math.round(cy - r * 0.4);
    if (sy <= 14 && g[sy][8]) g[sy][8] = WATER[4];
  }
  for (let x = 2; x <= 13; x++) { g[1][x] = ramp(STEEL5, 0.85 + (x - 2) / 60); g[2][x] = ramp(STEEL5, 0.35 + (x - 2) / 40); }
  g[3][7] = STEEL5[2]; g[3][8] = STEEL5[3];
  for (let x = 3; x <= 12; x++) g[14][x] = ramp(WATER, 0.15 + (x - 3) / 18);
  for (let x = 5; x <= 10; x++) g[13][x] = ramp(WATER, 0.35 + (x - 5) / 14);
  if (phase >= 7) {
    const rr = (phase - 6) * 1.2;
    for (let x = 1; x <= 14; x++) {
      const dx = Math.abs(x - 7.5);
      if (Math.abs(dx - rr) < 0.8 && x >= 3 && x <= 12) g[14][x] = WATER[3];
      if (Math.abs(dx - rr * 0.6) < 0.8 && x >= 5 && x <= 10) g[13][x] = WATER[4];
    }
    if (phase <= 8) for (const x of [5, 10]) soft(g, x, phase === 7 ? 11 : 10, WATER[4], phase === 7 ? 1 : 0.5);
  }
  return g;
}

/** Alarm: a red glass dome, its beam sweeping left to right, short straight rays flashing on alternate sides. */
function siren(t) {
  const g = blank();
  const cx = 7.5, cy = 11, R = 4.6;
  const beam = 3 + (t % 8) * 10 / 7;
  for (let y = 6; y <= 11; y++)
    for (let x = 3; x <= 12; x++) {
      if (Math.hypot(x - cx, (y - cy) * 1.05) > R) continue;
      g[y][x] = ramp(SIREN, 0.4 + 0.45 * lightK(x, y, cx, cy, R) + 0.55 * clamp(1 - Math.abs(x - beam) / 2.2));
    }
  g[8][10] = SIREN[4];
  for (let x = 2; x <= 13; x++) { g[12][x] = ramp(STEEL5, 0.55 + (x - 2) / 25); g[13][x] = ramp(STEEL5, 0.3 + (x - 2) / 25); g[14][x] = ramp(STEEL5, 0.1 + (x - 2) / 40); }
  g[12][13] = STEEL5[4];
  const side = t % 8 < 4 ? [[2, 5], [1, 4], [1, 9], [1, 10]] : [[13, 5], [14, 4], [14, 9], [14, 10]];
  for (const [x, y] of side) g[y][x] = SIREN[4];
  return g;
}

/** Smoke: a ceiling detector, its LED blinking; three round puffs rise to it, growing, drifting, thinning at the top. */
function smoke(t) {
  const g = blank();
  const puffs = [0, 1, 2].map((i) => {
    const age = ((t + i * 4) % 12) / 12;
    return { age, r: 1.4 + age * 1.4, cx: [4.5, 10.5, 7.5][i] + Math.sin(age * 5 + i * 2) * 0.9, cy: 14 - age * 8 };
  }).sort((a, b) => b.age - a.age); // the younger, lower puffs pass in front
  for (const { age, r, cx, cy } of puffs) {
    const fade = clamp((1 - age) * 3);
    for (let y = 5; y <= 14; y++)
      for (let x = 1; x <= 14; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > r + 0.5) continue;
        const c = ramp(SMOKE, 0.45 + 0.55 * lightK(x, y, cx, cy, r));
        const a = fade * (d > r - 0.5 ? 0.55 : 1);
        if (a >= 0.98) g[y][x] = c; else soft(g, x, y, c, a);
      }
  }
  for (let x = 5; x <= 10; x++) g[1][x] = ramp(CHALK, 0.7 + (x - 5) / 18);
  for (let x = 3; x <= 12; x++) { g[2][x] = ramp(CHALK, 0.45 + (x - 3) / 16); g[3][x] = ramp(CHALK, 0.1 + (x - 3) / 30); }
  g[1][10] = CHALK[4];
  const on = t % 6 < 3;
  g[2][7] = on ? "#FF4040" : RED[0]; g[2][8] = on ? "#FFB0A0" : "#701020";
  return g;
}

/** Garage: the home's terracotta gable, cream posts, steel panels rolling up (open 0..1) over a dark bay with a car. */
function garage(open) {
  const g = blank();
  for (let x = 1; x <= 14; x++) {
    const top = 1 + Math.floor((Math.abs(x - 7.5) - 0.5) / 2);
    for (let y = top; y <= 4; y++) g[y][x] = y === top ? (x >= 8 ? "#FFA070" : TERRA[0]) : ramp(TERRA, (x >= 8 ? 0.65 : 0.35) + (y % 2 ? -0.08 : 0.08));
  }
  for (let y = 5; y <= 14; y++) for (const x of [1, 2, 13, 14]) g[y][x] = mix(CREAM[0], CREAM[1], x >= 13 ? 0.9 : 0.25);
  for (let x = 3; x <= 12; x++) g[5][x] = mix(CREAM[0], CREAM[1], 0.3 + (x - 3) / 14);
  for (let y = 6; y <= 14; y++) for (let x = 3; x <= 12; x++) g[y][x] = mix("#141020", "#2A2238", (y - 6) / 8);
  for (let x = 5; x <= 10; x++) g[9][x] = ramp(STEEL5, 0.45 + (x - 5) / 14);
  for (let x = 4; x <= 11; x++) { g[10][x] = mix("#3A5A88", "#8CB4E0", (x - 4) / 7); g[11][x] = ramp(STEEL5, 0.4 + (x - 4) / 12); g[12][x] = ramp(STEEL5, 0.25 + (x - 4) / 14); g[13][x] = "#262A38"; }
  g[11][5] = AMBER[1]; g[11][10] = AMBER[2]; // headlights
  const rows = Math.round((1 - open) * 9);
  for (let i = 0; i < rows; i++) for (let x = 3; x <= 12; x++) g[6 + i][x] = ramp(STEEL5, [0.85, 0.55, 0.2][i % 3] + (x - 3) / 40);
  if (rows > 0 && rows < 9) for (let x = 3; x <= 12; x++) g[6 + rows][x] = "#141020";
  return g;
}

/** Low battery: a steel cell, its red level draining (cols 3..1) and breathing (`pulse`). */
function battery(cols = 2, pulse = 1) {
  const g = blank();
  for (let y = 4; y <= 11; y++)
    for (let x = 1; x <= 12; x++) {
      const edge = y === 4 || y === 11 || x === 1 || x === 12;
      g[y][x] = edge ? ramp(GLASS, 0.5 + 0.5 * lightK(x, y, 6.5, 7.5, 6) - (y === 11 || x === 1 ? 0.3 : 0)) : "#1A1E2C";
    }
  for (let y = 6; y <= 9; y++) { g[y][13] = STEEL[1]; g[y][14] = y === 6 ? STEEL[2] : STEEL[0]; }
  for (let i = 0; i < cols; i++)
    for (let y = 6; y <= 9; y++) g[y][3 + i] = mix(RED[0], y === 6 ? RED[2] : RED[1], pulse * (i === cols - 1 ? 1 : 0.85));
  return g;
}

/** Doorbell: a gold bell with volume (a specular band, a dark mouth, a lit clapper), swinging (tilt -1..1). */
function bell(tilt = 0) {
  const g = blank();
  const sh = (y) => (tilt * (y - 1.5)) / 7;
  for (let y = 2; y <= 11; y++) {
    const w = y === 2 ? 1.6 : 2.5 + 3.3 * ((y - 3) / 8) ** 2;
    for (let x = 1; x <= 14; x++) {
      const dx = x - 7.5 - sh(y);
      if (Math.abs(dx) > w) continue;
      const u = dx / w;
      g[y][x] = ramp(GOLD, u > 0.25 && u < 0.62 ? 0.98 : 0.5 + 0.42 * u - (y - 2) / 30);
    }
  }
  for (let x = 2; x <= 13; x++) { const dx = x - 7.5 - sh(11); if (Math.abs(dx) <= 5.6) g[12][x] = ramp(GOLD, 0.2 + 0.4 * ((dx + 5.6) / 11.2)); }
  for (let x = 4; x <= 11; x++) if (Math.abs(x - 7.5 - sh(11)) <= 3.6) g[11][x] = "#5A2A10";
  g[1][7] = g[1][8] = GOLD[2];
  const cxl = Math.round(7.5 + sh(13) * 1.6 - 0.5);
  g[13][cxl] = GOLD[1]; g[13][cxl + 1] = GOLD[3]; g[14][cxl] = GOLD[0]; g[14][cxl + 1] = GOLD[2];
  return g;
}

// ---------- Ambient loops: a quiet second motion beside the value (final pixels, no shading) ----------
// Each lives in a box at a fixed place on the front (src/view.ts places it and checks the text leaves it free).
export const AMBIENT_BOX = { wide: { w: 14, h: 9, x: 56, y: 7 }, mediaTop: { w: 9, h: 7, x: 61, y: 0 } };

/** Soft particles on an alpha buffer: sub-pixel positions spread over 4 pixels, so slow motion stays smooth. */
function particles(box, n, draw, color, peak, { skipTop = false, leftFade = false } = {}) {
  return range(n, (t) => {
    const acc = Array.from({ length: box.h }, () => Array(box.w).fill(0));
    const put = (x, y, a) => {
      const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
      for (const [dx, dy, w] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]])
        if (x0 + dx >= 0 && x0 + dx < box.w && y0 + dy >= (skipTop ? 1 : 0) && y0 + dy < box.h) acc[y0 + dy][x0 + dx] += a * w;
    };
    draw(t, put);
    return acc.map((row, y) => row.map((v, x) => {
      const a = clamp(v) * peak * (leftFade ? clamp((x + 1) / 3) : 1); // no hard start next to the value
      return a < 0.04 ? null : color + alphaHex(a);
    }));
  });
}
/** Fade near the top and bottom of a box: particles appear and vanish, never pop. */
const vfade = (y, h = 9, lo = 1.5) => clamp(Math.min((y - lo + 1) / 2.5, (h - 1 - y) / 2));
const W = AMBIENT_BOX.wide, wide = { skipTop: true, leftFade: true }; // row 0 of the wide box stays free under the label
const NOTE = [[1, 0], [2, 0], [1, 1], [1, 2], [0, 3], [1, 3]]; // a short eighth note, 3x4

const AMBIENTS = {
  warm: [particles(W, 24, (t, put) => {
    for (const [x, ph, a] of [[3, 0, 1], [6, 9, 0.7], [9, 4, 1], [12, 15, 0.8], [5, 19, 0.6]]) {
      const u = ((t + ph) % 24) / 24, y = W.h - 1 - u * 7.5;
      put(x + 0.7 * Math.sin(u * 2 * Math.PI + ph), y, a * vfade(y));
    }
  }, "#FFD27A", 0.75, wide), 6],
  // Two short notes rising above PLAYING (it fills the value row), fading at both ends.
  mediaTop: [particles(AMBIENT_BOX.mediaTop, 24, (t, put) => {
    for (const [x0, ph] of [[1, 0], [5, 12]]) {
      const u = ((t + ph) % 24) / 24, a = clamp(Math.min(u * 4, (1 - u) * 3));
      for (const [dx, dy] of NOTE) put(x0 + dx + Math.sin(u * 2 * Math.PI) * 0.5, 3 - u * 3 + dy, a);
    }
  }, "#D8C0FF", 0.7), 6],
};

// ---------- Home's living house: a full-bleed scene in layers, driven by the home (src/view.ts stacks them) ----------
// A landscape, not an object: the sky starts at row 0, the lawn reaches row 15, the tree is cut by the left edge. The
// scene is 32x16 at x 0 and fades over x 25..31 into the background under the text (so a sliding name passes under it
// softly). Layers, bottom to top: background, sky, sun or moon, ground (the low sun sets behind the tree, the house and
// the bush), house, then the windows, the door and the smoke.
const LEAF = ["#163A26", "#246A34", "#3E9440", "#78C060", "#B8E890"];
const GRASS = ["#1C4A22", "#2E6A2A", "#4A8A34", "#6AAA44"];
const NIGHT_TINT = "#141C3A";
const SKY_DAY = ["#1C4A9A", "#3A78C8", "#7AB4E8"]; // zenith -> horizon
const SKY_DUSK = ["#22225A", "#7A3C78", "#E87860", "#FFB070"];
const SKY_NIGHT = ["#060A22", "#10183C", "#24305E"];
/** Window panes and the open door, on the 72x16 front (src/view.ts places them). */
export const LIVING_AT = { win: [{ x: 9, y: 10 }, { x: 20, y: 10 }], door: { x: 14, y: 11 }, smoke: { x: 19, y: 0 } };
const fadeX = (x) => clamp((31.5 - x) / 7); // 1 up to x 24, 0 at x 32
const night = (g) => g.map((r) => r.map((c) => (c ? mix(c.slice(0, 7), NIGHT_TINT, 0.4) + c.slice(7) : null)));

/** A lit sphere through a ramp on any canvas. */
function ballOn(g, cx, cy, r, stops) {
  for (let y = 0; y < g.length; y++)
    for (let x = 0; x < g[0].length; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d <= r) g[y][x] = ramp(stops, 0.5 + 0.55 * lightK(x, y, cx, cy, r) - (d > r - 0.9 ? 0.12 : 0));
    }
}
function sky(stops) {
  const g = blank(32, 16);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) g[y][x] = ramp(stops, y / 13) + alphaHex(fadeX(x));
  return g;
}
/** One small cloud on the right, drifting 1 px over the loop. */
function cloudOn(g, cx, tint = (c) => c) {
  for (const [x, y, c] of [[cx, 3, CREAM[1]], [cx + 1, 2, "#FFFFFF"], [cx + 2, 2, "#FFFFFF"], [cx + 1, 3, "#E8F0FA"], [cx + 2, 3, "#E8F0FA"], [cx + 3, 3, "#C8D6F0"], [cx - 1, 4, "#C8D6F0"], [cx, 4, "#B0C4E8"], [cx + 1, 4, "#B0C4E8"], [cx + 2, 4, "#B0C4E8"], [cx + 3, 4, "#9CB0DC"]])
    if (x >= 0 && x < 32 && fadeX(x) > 0) g[y][x] = mix(g[y][x].slice(0, 7), tint(c), fadeX(x)) + alphaHex(fadeX(x));
  return g;
}
const sway = (t) => Math.round(Math.sin((t / 16) * 2 * Math.PI));
function nightSky(t) {
  const g = sky(SKY_NIGHT);
  for (const [x, y, ph] of [[11, 1, 0], [2, 7, 6], [27, 2, 3], [24, 5, 10], [6, 1, 13], [30, 7, 8]])
    g[y][x] = mix(g[y][x].slice(0, 7), "#FFFFFF", (0.35 + 0.65 * breath(t + ph, 16)) * fadeX(x)) + alphaHex(fadeX(x));
  return g;
}
/** The tree cut by the left edge, a bush at the right, the lawn to row 15 (rising beside the house). */
function ground(isNight) {
  const g = blank(32, 16), k = isNight ? 0.5 : 0;
  const lawn = (x, y) => mix(ramp(GRASS, 0.75 - (y - 13) * 0.3 + x / 90), NIGHT_TINT, k) + alphaHex(fadeX(x));
  for (let x = 0; x < 32; x++) for (let y = 14; y <= 15; y++) g[y][x] = lawn(x, y);
  for (let x = 0; x < 32; x++) if (x < 6 || x > 25) g[13][x] = lawn(x, 13);
  const t = blank(32, 16);
  ballOn(t, 1.6, 9.6, 3.4, LEAF);
  ballOn(t, 28.5, 12.4, 1.9, LEAF);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) if (t[y][x]) g[y][x] = mix(t[y][x], NIGHT_TINT, k) + alphaHex(fadeX(x));
  g[7][3] = mix(LEAF[4], NIGHT_TINT, k);
  for (const y of [12, 13]) g[y][1] = mix(OAK[1], NIGHT_TINT, k);
  return g;
}
/** The sun, 8x8, its halo breathing in partial alpha. */
function sunSprite(t) {
  const g = blank(8, 8), a = breath(t, 16);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const d = Math.hypot(x - 3.5, y - 3.5);
    if (d > 2.3 && d <= 3.9) g[y][x] = "#FFE08A" + alphaHex((0.2 + 0.35 * a) * (1 - (d - 2.3) / 1.6));
  }
  ballOn(g, 3.5, 3.5, 2.3, SUNR);
  return g;
}
/** The moon, 6x6: a cream crescent with a crater. */
function moonSprite() {
  const g = blank(6, 6);
  ballOn(g, 2.6, 2.6, 2.6, MOON5);
  for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if (g[y][x] && Math.hypot(x - 4.4, y - 1.2) < 2.2) g[y][x] = null;
  g[3][1] = MOON5[1];
  return g;
}
/** The house alone: a 2:1 tiled roof with a chimney (x 20-21, its top at row 3: rows 0-2 hold the smoke), cream walls, an oak
 *  door, two window frames whose panes are layers. */
function livingHouse() {
  const g = blank(32, 16);
  for (let y = 3; y <= 5; y++) { g[y][20] = TERRA[1]; g[y][21] = TERRA[2]; }
  g[3][20] = TERRA[0]; g[3][21] = TERRA[1];
  for (let x = 4; x <= 27; x++) {
    const top = 3 + Math.floor((Math.abs(x - 15.5) - 0.5) / 2);
    for (let y = top; y <= 8; y++) g[y][x] = y === top ? (x >= 16 ? "#FFA070" : TERRA[0]) : ramp(TERRA, (x >= 16 ? 0.62 : 0.36) + (y % 2 ? -0.08 : 0.08));
  }
  for (let x = 4; x <= 27; x++) g[8][x] = x >= 16 ? TERRA[1] : TERRA[0];
  for (let y = 9; y <= 14; y++) for (let x = 6; x <= 25; x++) g[y][x] = mix(CREAM[0], CREAM[1], clamp((x - 6) / 19 + (y === 9 ? -0.45 : 0)));
  for (let y = 11; y <= 14; y++) { g[y][14] = OAK[1]; g[y][15] = OAK[2]; g[y][16] = OAK[2]; g[y][17] = OAK[3]; }
  g[11][15] = g[11][16] = OAK[3]; g[13][17] = BRASS[3];
  for (const { x, y } of LIVING_AT.win) {
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) g[y + j][x + i] = null;
    for (let i = -1; i <= 3; i++) g[y + 3][x + i] = OAK[2]; // the sill
  }
  return g;
}
const paneDark = () => [0, 1, 2].map((j) => [0, 1, 2].map((i) => (i === 2 && j === 0 ? "#8AA0C8" : mix("#1E2840", "#3A4A6A", (i + (2 - j)) / 4))));
const paneLit = (a) => [0, 1, 2].map((j) => [0, 1, 2].map((i) => ramp(LIGHT_IN, 0.35 + 0.4 * a + i / 6 - j / 6)));
/** A shutter down (steel slats); lit = the light through the gap (lights on behind closed shutters). */
const paneShut = (lit) => [0, 1, 2].map((j) => [0, 1, 2].map((i) => (j === 1 ? (lit ? LIGHT_IN[1] : "#3A4256") : ramp(STEEL5, 0.55 + i / 8))));
const doorOpen = () => [0, 1, 2, 3].map((j) => [OAK[2], ramp(LIGHT_IN, 0.8 - j / 8), ramp(LIGHT_IN, 0.9 - j / 8), ramp(LIGHT_IN, 0.98 - j / 8)]);
/** Chimney smoke while a thermostat heats: three soft puffs rising and drifting right, thinning. */
function chimneySmoke(t) {
  const g = blank(9, 4);
  for (let i = 0; i < 3; i++) {
    const u = ((t + (i * 16) / 3) % 16) / 16;
    // Born over the flue's axis (x 20.5), rising straight first, then drifting right (ease-in), visible at once.
    const x = 1.5 + 6 * u * u, y = 2.4 - 2.8 * u, r = 0.7 + u * 0.9, a = clamp(Math.min(u * 12, (1 - u) * 1.6)) * 0.75;
    for (let py = 0; py < 4; py++) for (let px = 0; px < 9; px++) {
      const d = Math.hypot(px - x, py - y);
      if (d > r + 0.5) continue;
      const prev = g[py][px] ? parseInt(g[py][px].slice(7), 16) / 255 : 0;
      const v = a * clamp(r + 0.5 - d);
      if (prev + v > 0.04) g[py][px] = ramp(["#8890A8", "#B4BACC", "#DCE0EA", "#F6F7FA"], 0.5 + 0.5 * lightK(px, py, x, y, r + 0.5)) + alphaHex(Math.min(0.85, prev + v));
    }
  }
  return g;
}
/** Status pictos, 7x6, for what the house drawing cannot show: music playing, a switch on, the alarm armed. */
function picto(draw) { const g = blank(7, 6); draw(g); return shade(g); }
const PICTOS = {
  media: picto((g) => { for (let y = 2; y <= 3; y++) g[y][0] = STEEL5[2]; for (let x = 1; x <= 3; x++) for (let y = 2 - x + 1; y <= 3 + x - 1; y++) set(g, x, y, ramp(STEEL5, 0.5 + 0.4 * lightK(x, y, 2, 2.5, 3))); for (const y of [0, 1, 2, 3, 4, 5]) g[y][y === 0 || y === 5 ? 5 : 6] = WATER[3]; }),
  switch: picto((g) => { g[0][2] = g[0][4] = STEEL5[2]; for (let y = 1; y <= 4; y++) for (let x = 1; x <= 5; x++) g[y][x] = ramp(CHALK, 0.35 + x / 10 - (y - 1) / 10); g[5][3] = CHALK[1]; g[2][3] = "#40E070"; }),
  armed: picto((g) => { for (const [x, y] of [[2, 0], [3, 0], [4, 0], [1, 1], [5, 1]]) g[y][x] = STEEL5[3]; for (let y = 2; y <= 5; y++) for (let x = 0; x <= 6; x++) g[y][x] = ramp(BRASS, 0.3 + x / 10 - (y - 2) / 10); g[3][3] = g[4][3] = BRASS[0]; }),
};

/** The living house's layers, final pixels: name -> grid (an image) or [frames, fps] (a loop). */
export function living() {
  const out = {
    lv_sky_day: [range(16, (t) => cloudOn(sky(SKY_DAY), 25 + sway(t))), 4],
    lv_sky_dusk: [range(16, (t) => cloudOn(sky(SKY_DUSK), 25 + sway(t), (c) => mix(c, "#FF9A8A", 0.45))), 4],
    lv_sky_night: [range(16, nightSky), 4],
    lv_ground_day: ground(false), lv_ground_night: ground(true),
    lv_sun: [range(16, sunSprite), 4], lv_moon: moonSprite(),
    lv_house_day: livingHouse(), lv_house_night: night(livingHouse()),
    lv_win_dark: paneDark(), lv_win_dark_night: night(paneDark()),
    lv_win_lit: [range(16, (t) => paneLit(breath(t, 16))), 6], // light reads the same by day and by night
    lv_win_shut: paneShut(false), lv_win_shut_night: night(paneShut(false)), lv_win_shut_lit: paneShut(true),
    lv_door_open: doorOpen(),
    lv_smoke: [range(16, chimneySmoke), 4],
  };
  for (const [k, g] of Object.entries(PICTOS)) out[`p_${k}`] = g;
  return out;
}

// ---------- Home's other scenes: the garden of the house under the weather, and under the sun's path ----------
// The weather and sun facts follow the living house in the rotation, in its language: the same garden (tree cut by the
// left edge, bush, lawn to row 15), the same 32x16 scene fading over x 25..31, the text at x 34. Only the sky changes, so
// the cross-fade between facts keeps the garden in place. Each weather scene is one loop (16 frames, 5 fps); the sun
// fact stacks a sky loop, the dotted path (still), the sun or the moon (src/view.ts sunXY) and the ground.
export function landscapes() {
  const N = 16;
  const CLOUDS = ["#5A6890", "#8A9CC4", "#C4D2EC", "#EEF4FC", "#FFFFFF"];
  const STORM = ["#343C54", "#525C76", "#7C86A0", "#A8B2C8", "#DCE2EE"];
  const DARK = "#060A22"; // a covered sky at night: the day scene sunk into it
  const SKIES = {
    day: SKY_DAY, night: SKY_NIGHT, dusk: SKY_DUSK,
    late: ["#1C3E8A", "#4A68B0", "#C88A80", "#FFB878"], // the afternoon: still blue above, the horizon warming
    rain: ["#1E2840", "#34405A", "#56647E"], // overcast slate
    grey: ["#2A3654", "#4A5878", "#7A8AA8"], // overcast, dry
    heat: ["#B02C10", "#E05A18", "#FF9A30", "#FFD070"], // the vivid level-3 moment
  };
  // The lawn of the house, wet in the rain, white under snow, parched in a heatwave.
  const GROUNDS = {
    day: { grass: GRASS, leaf: LEAF },
    rain: { grass: ["#143A2C", "#1E5232", "#326E3E", "#4A8650"], leaf: ["#0E2A22", "#1A4A30", "#2C6A3C", "#4E8E58", "#7EB488"], tint: ["#1E2840", 0.25] },
    snow: { grass: ["#8A9AB8", "#B8C6DC", "#DCE6F2", "#F4F8FC"], leaf: ["#163A30", "#24503C", "#4E7A66", "#B8CCD8", "#F0F6FA"] },
    heat: { grass: ["#5A4418", "#86682A", "#B08E3A", "#D4B254"], leaf: ["#3A3A14", "#5A6A20", "#7E8E2C", "#A8B048", "#D8D880"] },
    night: { grass: GRASS, leaf: LEAF, tint: [NIGHT_TINT, 0.5] },
  };
  /** A colour at alpha `a` over what is there, the scene fading to the right. */
  const put = (g, x, y, c, a = 1) => {
    if (y < 0 || y >= 16 || x < 0 || x >= 32 || a <= 0.02) return;
    const f = fadeX(x), under = g[y][x];
    if (under) g[y][x] = mix(under.slice(0, 7), c.slice(0, 7), clamp(a)) + alphaHex(Math.max(under.length > 7 ? parseInt(under.slice(7), 16) / 255 : 1, a * f));
    else g[y][x] = c.slice(0, 7) + alphaHex(a * f);
  };
  const skyOf = (stops) => {
    const g = blank(32, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) g[y][x] = ramp(stops, y / 13) + alphaHex(fadeX(x));
    return g;
  };
  const ball = (g, cx, cy, r, stops, a = 1) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d <= r) put(g, x, y, ramp(stops, 0.5 + 0.55 * lightK(x, y, cx, cy, r) - (d > r - 0.9 ? 0.12 : 0)), a);
    }
  };
  const halo = (g, cx, cy, r0, r1, c, a) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > r0 && d <= r1) put(g, x, y, c, a * (1 - (d - r0) / (r1 - r0)));
    }
  };
  /** Eight straight rays 1 px clear of the body, their light turning slowly. */
  const raysOn = (g, cx, cy, r, t, len) => [[1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1]].forEach(([dx, dy], k) => {
    const a = 0.55 + 0.45 * Math.cos((2 * Math.PI * t) / N - (k * Math.PI) / 4);
    const start = dx && dy ? Math.ceil((r + 1.2) / Math.SQRT2) : Math.ceil(r + 1.5);
    for (let j = 0; j < len; j++) put(g, Math.round(cx + dx * (start + j)), Math.round(cy + dy * (start + j)), j ? "#FFD860" : "#FFF0A0", a * (j ? 0.7 : 1));
  });
  /** A cloud as one shape (puffs on a flat base), lit from the top right, blue in its belly. */
  const cloud = (g, ox, oy, scale, stops, a = 1) => {
    const puffs = [[3.5, 2.6, 2.4], [7, 1.3, 3], [10, 2.9, 2.2]].map(([x, y, r]) => [ox + x * scale, oy + y * scale, r * scale]);
    const inC = (x, y) => puffs.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) <= r) || (y >= oy + 3 * scale && y <= oy + 4.9 * scale && x >= ox + 1.5 * scale && x <= ox + 11.5 * scale);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
      if (!inC(x, y)) continue;
      const [cx, cy, r] = puffs.reduce((b, q) => (Math.hypot(x - q[0], y - q[1]) - q[2] < Math.hypot(x - b[0], y - b[1]) - b[2] ? q : b));
      put(g, x, y, ramp(stops, 0.95 - (y - oy) / (6.5 * scale) + 0.25 * lightK(x, y, cx, cy, r) + (!inC(x, y - 1) || !inC(x + 1, y) ? 0.15 : 0)), a);
    }
  };
  const garden = (g, kind) => {
    const { grass, leaf, tint } = GROUNDS[kind];
    const tn = (c) => (tint ? mix(c, tint[0], tint[1]) : c);
    for (let x = 0; x < 32; x++) for (let y = 14; y <= 15; y++) put(g, x, y, tn(ramp(grass, 0.75 - (y - 13) * 0.3 + x / 90)));
    for (let x = 0; x < 32; x++) if (x < 6 || x > 25) put(g, x, 13, tn(ramp(grass, 0.75 + x / 90)));
    const t = blank(32, 16);
    const leaves = (cx, cy, r) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) { const d = Math.hypot(x - cx, y - cy); if (d <= r) t[y][x] = ramp(leaf, 0.5 + 0.55 * lightK(x, y, cx, cy, r) - (d > r - 0.9 ? 0.12 : 0)); } };
    leaves(1.6, 9.6, 3.4); leaves(28.5, 12.4, 1.9);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) if (t[y][x]) put(g, x, y, tn(t[y][x]));
    put(g, 3, 7, tn(leaf[4]));
    for (const y of [12, 13]) put(g, 1, y, tn(OAK[1]));
    return g;
  };
  const sway = (t) => Math.sin((t / N) * 2 * Math.PI);
  const sunAt = (g, t, sx, sy, sr) => {
    halo(g, sx, sy, sr, sr + 1.8, "#FFE08A", 0.2 + 0.3 * breath(t, N));
    ball(g, sx, sy, sr, SUNR);
    put(g, Math.round(sx + sr * 0.45), Math.round(sy - sr * 0.5), SUNR[4]);
  };
  /** Drops (or flakes, swaying) falling from under the clouds to the lawn, faded at birth and landing. */
  const falling = (g, t, flakes) => [1, 4, 6, 9, 12, 14, 17, 20, 22, 25, 28].forEach((x0, i) => {
    if (flakes && i % 2) return; // a light snowfall
    const u = ((t + ((i * 11) % N)) % N) / N, y = 4.5 + u * 9.1, edge = clamp(Math.min((y - 4.5) / 1.5, (13.6 - y) / 1.2));
    const y0 = Math.floor(y), f = y - y0;
    if (flakes) { put(g, Math.round(x0 + 0.8 * Math.sin(u * 2 * Math.PI + i)), y0, "#FFFFFF", 0.9 * edge); return; }
    put(g, x0, y0, WATER[4], 0.85 * (1 - f) * edge); put(g, x0, y0 + 1, WATER[4], 0.85 * f * edge);
    put(g, x0, y0 - 1, WATER[3], 0.6 * edge); put(g, x0, y0 - 2, WATER[2], 0.25 * edge);
    if (u > 0.9) { put(g, x0 - 1, 13, WATER[4], 0.4); put(g, x0 + 1, 13, WATER[4], 0.4); } // a splash on the lawn
  });
  const bank = (g, t, stops) => {
    cloud(g, -3 + 0.6 * sway(t), -0.6, 1.1, stops);
    cloud(g, 19 + 0.5 * sway(t + 5), -0.2, 0.95, stops);
    cloud(g, 8 - 0.6 * sway(t), 0.4, 1.05, stops); // the front one, lowest
  };
  const stars = (g, t, list) => { for (const [x, y, ph] of list) put(g, x, y, "#FFFFFF", 0.3 + 0.7 * breath(t + ph, N)); };
  const WEATHER = {
    sunny: (t) => { const g = skyOf(SKIES.day); sunAt(g, t, 16.5, 4.5, 2.8); raysOn(g, 16.5, 4.5, 2.8, t, 1); cloud(g, 23 + 0.6 * sway(t + 4), 1, 0.55, CLOUDS, 0.9); return garden(g, "day"); },
    partly: (t) => { const g = skyOf(SKIES.day); sunAt(g, t, 18.5, 4, 2.8); cloud(g, 22.5 + 0.6 * sway(t + 4), 1, 0.55, CLOUDS, 0.9); cloud(g, 8.5 + 1.2 * sway(t), 4.5, 1, CLOUDS); return garden(g, "day"); },
    cloudy: (t) => { const g = skyOf(SKIES.grey); bank(g, t, CLOUDS); return garden(g, "day"); },
    rain: (t) => { const g = skyOf(SKIES.rain); falling(g, t, false); bank(g, t, STORM); return garden(g, "rain"); },
    snow: (t) => { const g = skyOf(SKIES.grey); falling(g, t, true); bank(g, t, CLOUDS); return garden(g, "snow"); },
    night: (t) => {
      const g = skyOf(SKIES.night);
      stars(g, t, [[3, 2, 0], [11, 1, 6], [27, 2, 3], [24, 6, 10], [8, 5, 13], [14, 8, 4]]);
      const [mx, my, mr] = [17.5, 4.5, 3.6], m = blank(32, 16);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
        const d = Math.hypot(x - mx, y - my);
        if (d <= mr && Math.hypot(x - (mx + mr * 0.65), y - (my - mr * 0.45)) >= mr * 0.85) m[y][x] = ramp(MOON5, 0.5 + 0.55 * lightK(x, y, mx, my, mr) - (d > mr - 0.9 ? 0.12 : 0));
      }
      // The glow hugs the crescent (a ring around the whole disc would draw its dark side as a dark circle).
      const lit = []; for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) if (m[y][x]) lit.push([x, y]);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) {
        if (m[y][x]) continue;
        const d = Math.min(...lit.map(([a, b]) => Math.hypot(x - a, y - b)));
        if (d <= 2) put(g, x, y, "#F4E2A0", (0.14 + 0.12 * breath(t, N)) * (1 - (d - 1) / 1.5));
      }
      for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) if (m[y][x]) put(g, x, y, m[y][x]);
      put(g, Math.round(mx - mr * 0.5), Math.round(my + mr * 0.2), MOON5[1]); // a crater
      return garden(g, "night");
    },
    heat: (t) => {
      const g = skyOf(SKIES.heat);
      halo(g, 16.5, 4.5, 3, 6, "#FFF0A0", 0.25 + 0.3 * breath(t, N));
      raysOn(g, 16.5, 4.5, 3, t, 2);
      ball(g, 16.5, 4.5, 3, ["#E07018", ...SUNR.slice(1)]);
      for (let k = 0; k < 2; k++) { // heat shimmer: two faint wavy lines rising over the ground
        const u = ((t + k * 8) % N) / N, y = 13 - u * 4;
        for (let x = 2; x < 30; x++) put(g, x, Math.round(y + 0.6 * Math.sin(x * 0.9 + t * 0.8)), "#FFF4C0", 0.26 * Math.sin(Math.PI * u));
      }
      return garden(g, "heat");
    },
  };
  const sunk = (g) => g.map((r) => r.map((c) => (c ? mix(c.slice(0, 7), DARK, 0.55) + c.slice(7) : null)));
  // The sun's path: dotted, the part still to go gold, the part run faint (src/view.ts sunXY's arc).
  const arcPt = (f) => [15.5 - 12 * Math.cos(Math.PI * f), 13 - 11.2 * Math.sin(Math.PI * f)];
  const path = (frac) => {
    const g = blank(32, 16), seen = new Set();
    for (let i = 0; i <= 400; i++) {
      const f = i / 400, [x, y] = arcPt(f).map(Math.round);
      if (y > 12 || seen.has(`${x},${y}`)) continue;
      seen.add(`${x},${y}`);
      if (seen.size % 2) continue; // every other pixel
      if (f >= frac) put(g, x, y, "#FFD060", 0.85); else put(g, x, y, "#FFFFFF", 0.22);
    }
    return g;
  };
  const sunSky = (kind, t) => {
    const g = skyOf(SKIES[kind]);
    if (kind === "night") {
      stars(g, t, [[11, 1, 0], [6, 4, 6], [27, 2, 3], [22, 5, 10], [17, 2, 13], [30, 7, 8]]);
      halo(g, 0, 14, 0, 13, "#FF9A50", 0.4 + 0.2 * breath(t, N)); // tomorrow's sun, behind the tree
    }
    return g;
  };
  const out = {};
  for (const [k, f] of Object.entries(WEATHER)) out[`wx_${k}`] = [range(N, f), k === "snow" ? 3 : 5]; // snow falls slower
  for (const k of ["cloudy", "rain", "snow"]) out[`wx_${k}_night`] = [out[`wx_${k}`][0].map(sunk), out[`wx_${k}`][1]];
  for (const k of ["late", "dusk", "night"]) out[`sn_sky_${k}`] = [range(N, (t) => sunSky(k, t)), 4];
  for (let i = 0; i <= 16; i++) out[`sn_path_${i}`] = path(i / 16);
  out.sn_ground_dusk = garden(blank(32, 16), "day").map((r) => r.map((c) => (c ? mix(c.slice(0, 7), "#3A1840", 0.3) + c.slice(7) : null)));
  return out;
}

// ---------- A room seen from inside: the room tile's scene (src/view.ts stacks the layers) ----------
// The living house's language indoors: 32x16 at x 0, full bleed, fading over x 25..31 into the background under the
// text. One-point perspective, vanishing point (15.5, 6): back wall x 6-25 / y 2-10, ceiling above, oak floor to row 15,
// side walls cut by the edges. On the back wall a window (shutter box on row 2, glass x 12-19 / y 3-6, the garden's
// hedge on row 7, the sill on row 8) over a radiator (rows 9-10), a door at x 7-9; a floor lamp at the right (shade
// x 21-25 / y 3-5). The light is part of the room image, baked per (daylight | dark) x (lamp 0 | 1 | 2): it changes the
// whole room, not an icon. Overlays on top: the sky through the glass (a hole in the room), the sun or the moon in it,
// the shutter, the lamp's halo, the open door, the radiator heating, a speaker playing.
const RN = 16; // every room loop: 16 frames, calm
const SKY = { day: SKY_DAY, dusk: SKY_DUSK, night: SKY_NIGHT };
const WALL = ["#3A2E58", "#6E5A78", "#A8907E", "#D8C0A0", "#F4E4C4"]; // plaster: violet shadow -> warm cream
const CEIL = ["#4A4268", "#86789A", "#C4B6B0", "#ECE0CC", "#FFF8E6"];
const SHADE = ["#7A6A58", "#B0A08A", "#DCD0BA", "#F4ECDA"]; // the lamp's shade, unlit
const WARM = "#FFB458"; // what the lamp adds

const VP = { x: 15.5, y: 6 }, SLOPE = 4 / 9.5;

function region(x, y) {
  if (x >= 6 && x <= 25) return y < 2 ? "ceil" : y <= 10 ? "back" : "floor";
  const d = x < 6 ? 6 - x : x - 25;
  if (y < 2 - d * SLOPE) return "ceil";
  if (y > 10 + d * SLOPE) return "floor";
  return x < 6 ? "left" : "right";
}
const inGlass = (x, y) => x >= 12 && x <= 19 && y >= 3 && y <= 6;
const inDoor = (x, y) => x >= 7 && x <= 9 && y >= 4 && y <= 10;

/** Base material and tone (0 shadow .. 1 light) of a pixel in plain daylight from the window. */
function albedo(x, y) {
  const r = region(x, y);
  if (r === "ceil") return [CEIL, 0.62 + 0.04 * y - (x >= 6 && x <= 25 && y === 1 ? 0.06 : 0)];
  if (r === "left") return [WALL, 0.34 + 0.03 * x];
  if (r === "right") return [WALL, 0.46];
  if (r === "back") return [WALL, 0.56 + (x - 6) / 19 * 0.06 - (x === 6 || x === 25 ? 0.05 : 0) - (y === 2 ? 0.04 : 0)];
  // Oak planks converging to the vanishing point, a contact shadow along the wall, darker toward the viewer.
  const u = (x + 0.5 - VP.x) / (y + 0.5 - VP.y);
  const plank = Math.floor(u * 2.6 + 100) % 2;
  const nearWall = y === 11 || region(x, y - 1) !== "floor" ? -0.1 : 0;
  return [OAK, 0.5 - (y - 11) * 0.035 + (plank ? 0.05 : -0.03) + nearWall];
}

/** The room, 32x16: walls, ceiling, floor, lit by the window (daylight) or not, and by the lamp at `lamp` 0|1|2. */
function roomGrid(daylight, lamp) {
  const g = blank(32, 16);
  const s = [0, 0.62, 1][lamp];
  const L = { x: 23, y: 4.5 };
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 32; x++) {
      if (inGlass(x, y)) continue; // the hole: the sky loop shows through
      const [st, t0] = albedo(x, y), r = region(x, y);
      // Daylight: a pool in front of the window, widening toward the viewer.
      let pool = 0;
      if (r === "floor") { const hw = 4 + (y - 11) * 1.3; pool = Math.abs(x - 15.5) <= hw ? clamp(1 - (y - 11) / 7) * (Math.abs(x - 15.5) > hw - 1 ? 0.5 : 1) : 0; }
      let c;
      if (daylight) c = mix(ramp(st, t0 + 0.2 * pool), "#FFF4DC", 0.12 * pool);
      else c = mix(ramp(st, t0 * 0.6 + 0.05 * pool), NIGHT_TINT, 0.58 - 0.08 * pool);
      // The lamp: warm light falling off from the shade, stronger on the floor below it.
      if (s) {
        const d = Math.hypot(x - L.x, (y - L.y) * 1.25), R = lamp === 2 ? 17 : 12;
        let w = s * clamp(1 - d / R) ** 1.4;
        if (r === "floor") w += s * 0.5 * clamp(1 - Math.hypot(x - 23, (y - 12.5) * 1.8) / 7);
        if (r === "ceil" && x >= 19 && x <= 27) w += s * 0.25; // light thrown up from the open top of the shade
        const lit = mix(ramp(st, t0 + 0.22), WARM, 0.3);
        c = mix(c, lit, clamp(w * (daylight ? 0.7 : 1.25)));
      }
      g[y][x] = c;
    }
  // Ceiling cornice and the wall's corners: a lighter edge where the ceiling meets the back wall.
  for (let x = 6; x <= 25; x++) g[1][x] = mix(g[1][x], "#FFF4DC", daylight ? 0.12 : 0.05);

  const tint = (c, k = 1) => (daylight ? c : mix(c, NIGHT_TINT, 0.5 * k));
  const glow = (c, x, y, k = 1) => { // the lamp's warmth on an object near it
    if (!s) return c;
    const w = s * clamp(1 - Math.hypot(x - L.x, (y - L.y) * 1.25) / 12) * k;
    return mix(c, mix(c, WARM, 0.5), clamp(w * (daylight ? 0.6 : 1.4)));
  };
  // The window: shutter box (row 2), white jambs (x 11, 20), the garden's hedge (row 7) with two bush tops, the sill.
  for (let x = 11; x <= 20; x++) g[2][x] = glow(tint(ramp(STEEL5, 0.62 + (x - 11) / 40)), x, 2);
  for (let y = 3; y <= 7; y++) { g[y][11] = glow(tint(ramp(CHALK, 0.62)), 11, y); g[y][20] = glow(tint(ramp(CHALK, 0.85)), 20, y); }
  for (let x = 12; x <= 19; x++) g[7][x] = mix(ramp(LEAF, 0.45 + (x - 12) / 20 + (x % 2 ? 0.08 : 0)), NIGHT_TINT, daylight ? 0 : 0.55);
  for (const x of [12, 19]) g[6][x] = mix(ramp(LEAF, x === 19 ? 0.7 : 0.5), NIGHT_TINT, daylight ? 0 : 0.55);
  for (let x = 11; x <= 20; x++) g[8][x] = glow(tint(ramp(CHALK, 0.8 + (x - 11) / 50)), x, 8);
  // The radiator: off-white enamel fins, lit top, the gaps in shadow.
  for (let x = 12; x <= 19; x++) for (const y of [9, 10]) g[y][x] = glow(tint(ramp(CHALK, (x % 2 ? 0.42 : 0.78) + (y === 9 ? 0.1 : -0.05) + (x - 12) / 60)), x, y);
  // The door: an oak leaf with two raised panels and a brass knob.
  for (let y = 4; y <= 10; y++) for (let x = 7; x <= 9; x++) g[y][x] = glow(tint(ramp(OAK, 0.42 + (x - 7) * 0.12 + (y === 4 ? 0.12 : 0) + (x === 8 && (y === 6 || y === 9) ? -0.1 : 0))), x, y);
  g[7][9] = tint(BRASS[3]);
  // The floor lamp: a cream shade (lit: glowing amber, its bottom rim brightest), a brass pole, a round foot.
  lampOn(g, (x, y, c) => (g[y][x] = c), lamp ? 1 : 0, daylight);
  for (let y = 6; y <= 11; y++) g[y][23] = glow(tint(ramp(BRASS, 0.55)), 23, y, 0.5);
  for (const x of [22, 23, 24]) g[12][x] = tint(ramp(BRASS, x === 24 ? 0.6 : 0.35));
  // Fade into the background over x 25..31.
  return g.map((row) => row.map((c, x) => (c ? c + (x >= 25 ? alphaHex(fadeX(x)) : "") : null)));
}

/** The lamp's shade, 5x3 at x 21-25 / y 3-5 (narrow top), through `set(x, y, colour)`; a = glow 0 (off) .. 1. */
function lampOn(g, set, a, daylight) {
  const rows = [[3, 22, 24], [4, 22, 24], [5, 21, 25]];
  for (const [y, x0, x1] of rows)
    for (let x = x0; x <= x1; x++) {
      let c;
      if (a <= 0) { c = ramp(SHADE, 0.35 + (x - 21) / 8 - (y - 3) * 0.08); if (!daylight) c = mix(c, NIGHT_TINT, 0.55); }
      else c = ramp(LIGHT_IN, 0.4 + 0.25 * a + (x - 21) / 10 + (y === 5 ? 0.3 : 0) - (y === 3 ? 0.1 : 0));
      set(x, y, c);
    }
}

/** The sky through the glass, 8x4: the house's skies, a small cloud drifting 1 px by day, stars by night. */
function skyLoop(kind, t) {
  const g = blank(8, 4);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) g[y][x] = ramp(SKY[kind], 0.35 + y * 0.17);
  if (kind !== "night") {
    const cx = 1 + Math.round(Math.sin((t / RN) * 2 * Math.PI));
    const tint = (c) => (kind === "dusk" ? mix(c, "#FF9A8A", 0.45) : c);
    for (const [x, y, c] of [[cx + 1, 0, "#FFFFFF"], [cx, 1, "#E8F0FA"], [cx + 1, 1, "#FFFFFF"], [cx + 2, 1, "#C8D6F0"], [cx - 1, 1, "#B0C4E8"]])
      if (x >= 0 && x < 8) g[y][x] = tint(c);
  } else
    for (const [x, y, ph] of [[1, 0, 0], [6, 1, 6], [3, 2, 11]]) g[y][x] = mix(g[y][x], "#FFFFFF", 0.3 + 0.7 * breath(t + ph, RN));
  return g;
}
/** The sun, 5x5: a round 3 px disc (corners at half alpha) whose core breathes; a halo would mix to grey over the blue. */
function sunLoop(t) {
  const g = blank(5, 5), a = breath(t, RN);
  for (let y = 1; y <= 3; y++) for (let x = 1; x <= 3; x++) {
    const corner = x !== 2 && y !== 2, c = ramp(SUNR, 0.5 + 0.35 * lightK(x, y, 2, 2, 1.5) + (x === 2 && y === 2 ? 0.25 + 0.2 * a : 0));
    g[y][x] = corner ? c + "B0" : c;
  }
  for (const [x, y] of [[2, 0], [4, 2], [2, 4], [0, 2]]) g[y][x] = "#FFE890" + alphaHex(0.2 + 0.35 * a); // four soft points
  return g;
}
/** The moon, 4x4: a cream crescent. */
function moonGrid() {
  const g = blank(4, 4);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    if (Math.hypot(x - 1.5, y - 1.5) > 1.9 || Math.hypot(x - 2.7, y - 0.9) < 1.5) continue;
    g[y][x] = ramp(MOON5, 0.55 + 0.4 * lightK(x, y, 1.5, 1.5, 1.9));
  }
  return g;
}

/** The shutter, 8x5 over the glass and the hedge: `rows` slats down from the box, a rail with a handle under them.
 *  The slits between the slats show what is outside (daylight or night). With the lamp on, the same slats evenly
 *  warmed: a brighter shutter, or a dark one, reads as a window (lit, or open on the night). */
function shutterGrid(rows, outside, lit, gap = 0) {
  const g = blank(8, 5);
  const slat = (x, i) => {
    const c = mix(ramp(STEEL5, (i % 2 ? 0.42 : 0.72) + x / 40), NIGHT_TINT, outside === "night" ? 0.5 : 0.3); // the room is dim behind a closed shutter
    return lit ? mix(c, WARM, 0.22) : c;
  };
  for (let i = 0; i < rows; i++)
    for (let x = 0; x < 8; x++) {
      const last = i === rows - 1 && rows < 5;
      if (last) g[i][x] = x === 3 || x === 4 ? STEEL5[4] : mix(STEEL5[1], lit ? WARM : STEEL5[1], 0.2); // the bottom rail and its handle
      else if (i % 2 === 1 && outside === "day" && x % 3 !== gap) g[i][x] = mix(slat(x, i), "#D8ECFF", lit ? 0.35 : 0.55); // daylight through the slits
      else g[i][x] = slat(x, i);
    }
  return g;
}
/** The shutter running: the rail rises (opening) or falls (closing) over the loop, the slats rolling with it. */
function shutterMove(dir, t, outside) {
  const u = clamp((t - 1) / (RN - 3)); // a held frame at each end
  const e = 0.5 - 0.5 * Math.cos(Math.PI * u);
  const p = dir === "opening" ? 1 - e : e;
  const rows = Math.round(p * 4) + 1; // 5 rows closed .. 1 (the rail under the box) open
  const g = shutterGrid(Math.min(5, rows), outside, false, t % 3);
  if (rows >= 5) for (let x = 0; x < 8; x++) g[4][x] = x === 3 || x === 4 ? STEEL5[4] : STEEL5[1];
  return g;
}

/** The lamp's loop, 9x8 at (19, 1): the shade breathing gently and a soft halo around it (shade x 21-25 / y 3-5). */
function lampLoop(t) {
  const g = blank(9, 8), a = breath(t, RN);
  const S = { x: 4, y: 3.3 }; // the shade's centre in the loop
  for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) {
    const d = Math.hypot(x - S.x, (y - S.y) * 1.3);
    if (d > 1.8 && d <= 4.2) g[y][x] = mix("#FFD890", "#FFF0C0", a) + alphaHex((0.16 + 0.14 * a) * (1 - (d - 1.8) / 2.4) * fadeX(19 + x));
  }
  lampOn(g, (x, y, c) => (g[y - 1][x - 19] = c), 0.7 + 0.3 * a, true);
  return g;
}

/** The open door, 4x8 at (6, 4): the leaf swung toward the room (x 6, one row longer: nearer), the opening onto the
 *  garden (sky, then lawn), daylight spilt on the floor's first row. */
function doorGrid(outside) {
  const g = blank(4, 8);
  const dark = outside === "night";
  for (let y = 0; y < 7; y++) for (let x = 1; x < 4; x++)
    g[y][x] = y < 4 ? ramp(SKY[dark ? "night" : "day"], 0.45 + y * 0.15) : mix(ramp(["#2E6A2A", "#4A8A34", "#6AAA44"], 0.6 - (y - 4) * 0.25 + x / 10), NIGHT_TINT, dark ? 0.5 : 0);
  if (!dark) g[1][2] = "#E8F0FA";
  for (let y = 0; y < 8; y++) g[y][0] = mix(ramp(OAK, 0.6 - (y === 0 ? -0.15 : 0)), NIGHT_TINT, dark ? 0.45 : 0);
  if (!dark) for (let x = 1; x < 4; x++) g[7][x] = "#FFF4DC" + alphaHex(0.35 - x * 0.06);
  return g;
}

/** Heating, 8x5 at (12, 6): the radiator's fins warm (rows 3-4), warm air rising above it in two faint wavy lines. */
function heatLoop(t) {
  const g = blank(8, 5), a = breath(t, RN);
  for (let x = 0; x < 8; x++) for (const y of [3, 4]) g[y][x] = mix(ramp(CHALK, ((x + 12) % 2 ? 0.42 : 0.78) + (y === 3 ? 0.1 : -0.05)), "#FF9A5A", 0.28 + 0.1 * a + (x % 2 ? 0 : 0.06));
  for (let k = 0; k < 2; k++) {
    const u = ((t + k * 8) % RN) / RN, yy = 2.6 - u * 3;
    for (let x = 0; x < 8; x++) {
      const y = Math.round(yy + 0.6 * Math.sin(x * 1.3 + t * 0.4));
      if (y >= 0 && y <= 2 && !g[y][x]) g[y][x] = "#FFE0B0" + alphaHex(0.3 * Math.sin(Math.PI * u));
    }
  }
  return g;
}

/** A speaker cabinet on the floor, facing the room, its waves travelling to the right (the validated speaker's
 *  language: three arcs lighting in turn), 11x8 at (0, 7). `dark` = in an unlit room. */
function speakerLoop(t, dark) {
  const g = blank(11, 8);
  const tn = (c) => (dark ? mix(c, NIGHT_TINT, 0.35) : c);
  const C = ["#1E2230", "#2E3444", "#4A5266", "#6E7890", "#A0AABC"];
  for (let y = 2; y <= 7; y++) for (let x = 1; x <= 4; x++) g[y][x] = tn(ramp(C, 0.35 + (x - 1) * 0.12 - (y - 2) * 0.04 + (y === 2 ? 0.25 : 0)));
  g[3][3] = tn(STEEL5[3]); // tweeter
  for (const [x, y] of [[2, 5], [3, 5], [2, 6], [3, 6]]) g[y][x] = tn(ramp(STEEL5, x === 3 && y === 5 ? 0.85 : 0.45)); // woofer
  // Three arcs ")" growing from the woofer (rows 4-5), lighting one after the other: the sound travels.
  const WAVES = [[[6, 4], [6, 5]], [[7, 3], [8, 4], [8, 5], [7, 6]], [[9, 2], [10, 3], [10, 4], [10, 5], [10, 6], [9, 7]]];
  WAVES.forEach((pts, i) => {
    const c = ramp(WATER, 0.95 - i * 0.2) + alphaHex((0.2 + 0.8 * breath(t - i * 2.7, RN)) * (1 - i * 0.15));
    for (const [x, y] of pts) g[y][x] = c;
  });
  return g;
}

export function rooms() {
  const art = {};
  for (const d of ["day", "night"]) for (const l of [0, 1, 2]) art[`rm_room_${d}_${l}`] = roomGrid(d === "day", l);
  for (const k of ["day", "dusk", "night"]) art[`rm_sky_${k}`] = [range(RN, (t) => skyLoop(k, t)), 4];
  art.rm_sun = [range(RN, sunLoop), 4];
  art.rm_moon = moonGrid();
  for (const c of ["all", "some"]) for (const o of ["day", "night"]) for (const lit of [0, 1]) art[`rm_shut_${c}_${o}${lit ? "_lit" : ""}`] = shutterGrid(c === "all" ? 5 : 3, o, !!lit);
  for (const dir of ["opening", "closing"]) art[`rm_shut_${dir}`] = [range(RN, (t) => shutterMove(dir, t, "day")), 4];
  art.rm_lamp = [range(RN, lampLoop), 5];
  art.rm_door_day = doorGrid("day");
  art.rm_door_night = doorGrid("night");
  art.rm_heat = [range(RN, heatLoop), 5];
  art.rm_spk = [range(RN, (t) => speakerLoop(t, false)), 6];
  art.rm_spk_dark = [range(RN, (t) => speakerLoop(t, true)), 6];
  return art;
}

// ---------- From flat drawings to the bar ----------

/** Hue-shifted light over the drawing: shadows lean violet at the bottom left, highlights warm at the top right, a rim
 *  where an edge faces the light. Partial alpha is kept (the bar blends it). */
export function shade(g) {
  const n = g.length;
  return g.map((row, y) => row.map((c, x) => {
    if (!c) return null;
    const k = (x - y) / (n - 1);
    let rgb = hex(c);
    rgb = k < 0 ? rgb.map((v, i) => v + ([40, 24, 96][i] - v) * 0.35 * -k) : rgb.map((v, i) => v + ([255, 248, 210][i] - v) * 0.35 * k);
    if ((y === 0 || !g[y - 1][x]) && (x === n - 1 || !g[y][x + 1])) rgb = rgb.map((v) => v + (255 - v) * 0.25);
    return toHex(rgb) + (c.length === 9 ? c.slice(7) : "");
  }));
}

/** A selective outline: 1 px, dark, on the shadow side only (left, bottom), around opaque pixels (a glow gets none). */
export function selOut(g, color) {
  const n = g.length;
  const out = g.map((r) => r.slice());
  const solid = (x, y) => g[y][x] && g[y][x].length === 7;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (g[y][x]) continue;
      if ((x + 1 < n && solid(x + 1, y)) || (y > 0 && solid(x, y - 1)) || (x + 1 < n && y > 0 && solid(x + 1, y - 1))) out[y][x] = color;
    }
  return out;
}

/** Icons that sit on a vivid background get a selective outline in a dark tone of that background. */
const OUTLINE = { smoke: "#3C0408", alarm: "#3C0408", leak: "#3C0408", garage: "#2E1D00", battery: "#2E1D00", doorbell: "#3C0B34" };
export const front = (name, g) => (OUTLINE[name] ? selOut(shade(g), OUTLINE[name]) : shade(g));

// ---------- The back display (160x80, 16 greys): 8x8 icons ----------

/** 16x16 to 8x8: the brightest of each 2x2 when at least two are set. */
export function mini(g) {
  const out = blank(8);
  const lum = (c) => hex(c).reduce((a, b) => a + b, 0);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const cs = [g[2 * y][2 * x], g[2 * y][2 * x + 1], g[2 * y + 1][2 * x], g[2 * y + 1][2 * x + 1]].filter(Boolean);
      out[y][x] = cs.length >= 2 ? cs.reduce((a, b) => (lum(b) > lum(a) ? b : a)) : null;
    }
  return out;
}

/** To the back's 16 greys (what it shows anyway); it also keeps an XPM under its 32-colour limit. */
export const grey16 = (g) => g.map((r) => r.map((c) => {
  if (!c) return null;
  const [R, G, B] = hex(c), a = c.length === 9 ? parseInt(c.slice(7), 16) / 255 : 1;
  if (a < 0.5) return null;
  const v = Math.round(((0.3 * R + 0.59 * G + 0.11 * B) / 255) * 15) * 17;
  return toHex([v, v, v]);
}));

/** Hand-drawn 8x8 where mini() loses the shape (a sparkle becomes a dot, every other slat vanishes). */
const G8 = { ".": null, a: "#444444", b: "#777777", c: "#AAAAAA", d: "#DDDDDD", e: "#FFFFFF" };
const g8 = (rows) => rows.map((r) => [...r].map((ch) => G8[ch]));
export const MINI8 = {
  scene: g8(["...cd...", "...de...", "..ceed..", "cdeeeeed", "bceeeedc", "..ceed..", "...dc...", "...cb..."]),
  openingOpen: g8(["ccccccdd", "cabeeeed", "cabeeeed", "cabeeeed", "cabeeeed", "cabeeeed", "cabeeeed", "cabddddd"]),
  room: g8(["........", ".dddddd.", ".cccbcc.", ".cccbcc.", "deeeeeed", "cccccccc", "bbbbbbbb", "a......a"]),
  mediaOn: g8(["........", "...d..c.", "..dd...c", "dddd.c.c", "cccc.c.c", "..cc...c", "...c..c.", "........"]),
  mediaOff: g8(["........", "...b....", "..bb....", "bbbb....", "aaaa....", "..aa....", "...a....", "........"]),
};
for (let i = 0; i <= 4; i++) {
  const n = Math.round((i / 4) * 7);
  MINI8[`cover${i}`] = g8(["eeeeeeee", ...Array.from({ length: 7 }, (_, r) =>
    "c" + (r < n ? (r === n - 1 && n < 7 ? "bbeebb" : r % 2 ? "aaaaaa" : "dddddd") : r === 0 ? "bbbbcd" : "bbbbbb") + "b")]);
}

// ---------- Launcher icons: the house of Home ----------
// At 8x8 the house is a symbol: symmetric silhouette and light (the wall centred under the roof, 1 px of eave each
// side, the left slope in shadow and the right one lit in mirror); a darker tile row or a window touching the wall's
// edge reads as a flat band and a crooked house at that size.
const LP = {
  r: "#F07848", R: "#C04830", q: "#7A2820", // terracotta roof: light, base, shadow
  w: "#F0E6D0", W: "#D0C0A0", v: "#9C8C70", // cream wall
  d: "#8A5A30", // wooden door
  y: "#FFF6B0", Y: "#FFC020", // lit window
  g: "#888888", // the back icon's only colour
};
const rowsGrid = (rows) => rows.map((r) => [...r].map((ch) => (ch === "." ? null : LP[ch])));
export const LAUNCHER = {
  front: rowsGrid(["...Rr...", "..qRRr..", ".qRRRRr.", "qRRRRRRr", ".vWWwww.", ".vdWYyw.", ".vdWYYw.", ".vdWwww."]),
  back: rowsGrid([".....g.....", "....ggg....", "...ggggg...", "..ggggggg..", ".ggggggggg.", "ggggggggggg", ".ggggggggg.", ".gg..g..gg.", ".gg..g..gg.", ".gg..ggggg.", ".gg..ggggg."]),
};

// ---------- The set ----------

/** Still icons: front images where nothing moves, and the source of every 8x8 back icon. */
export function stills() {
  const out = {
    lightOn: bulb(1), lightOff: bulbOff(), climate: thermo(4), home: house(0.5),
    openingOpen: door(true), openingClosed: door(false), mediaOn: speaker(true), mediaOff: speaker(false),
    scene: sparkle(1), switchOn: plug(1), switchOff: plugOff(),
  };
  for (let i = 0; i <= 4; i++) out[`cover${i}`] = shutter(i / 4);
  return out;
}

/** Loops played by the firmware: name -> [frames, fps]. A device's loop has its still's name (the front plays the
 *  loop, the back keeps the still); alerts exist only as loops. */
export function loops() {
  const out = {
    lightOn: [sweep(16).map((a) => bulb(0.35 + 0.65 * a)), 8],
    switchOn: [sweep(12).map((a) => plug(0.25 + 0.75 * a)), 6],
    mediaOn: [range(12, (t) => speaker(true, t, 12)), 6],
    home: [sweep(16).map((a) => house(a)), 6],
    openingOpen: [sweep(12).map((a) => door(true, a)), 6],
    scene: [range(12, (t) => sparkle(breath(t, 12))), 6],
    climate: [range(30, (t) => thermoBreath(4.5 - 0.5 * Math.cos((2 * Math.PI * t) / 30))), 6], // a 5 s cycle
    // A cover on its way: the curtain travels the whole way and starts again, while Home Assistant says it moves.
    coverClosing: [range(10, (t) => shutter(Math.min(1, 0.1 + t * 0.12))), 6],
    coverOpening: [range(10, (t) => shutter(Math.max(0, 0.9 - t * 0.12))), 6],
    leak: [range(12, leak), 8], alarm: [range(8, siren), 8], smoke: [range(12, smoke), 8],
    garage: [range(12, (t) => garage(Math.min(1, t / 8))), 6],
    battery: [range(12, (t) => battery(t < 4 ? 3 : t < 8 ? 2 : 1, 0.55 + 0.45 * Math.cos((2 * Math.PI * t) / 4))), 4],
    doorbell: [[0, 0.5, 1, 0.5, 0, -0.5, -1, -0.5].map(bell), 8],
  };
  return out;
}

/** Ambient loops: name -> [frames, fps], each the size of its box. */
export const ambients = () => AMBIENTS;
