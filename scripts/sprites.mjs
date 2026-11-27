// Generates the app's art at build time (specs/02-design.md):
// - src/images/*.png: 16x16 icons in full colour (drawn in scripts/art.mjs), 72x16 backgrounds per context and
//   intensity, choice pills, a badge;
// - src/animations/*.anim: the looping icons and ambient loops, played by the firmware (smooth, no cost for the app),
//   and the screen transitions;
// - src/sprites.gen.ts: 8x8 icons for the back display (XPM in 16 greys, what it shows) and the font widths.
// Runs inside `busy-cli build` (vite.config.mjs) and before tests and typecheck, so a clean clone builds offline.
// Nothing is computed pixel by pixel on the bar: that stalls its engine.
import { mkdirSync, writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { registerFontMaps, textWidth } from "@busy-app/busy-lib";
import { bold, small } from "@busy-app/busy-lib/fonts";

import { blank, hex, mix, toHex, front, mini, grey16, MINI8, stills, loops, ambients, living, landscapes, rooms } from "./art.mjs";

const RED = ["#A01028", "#FF3030", "#FFA0A0"];
const set = (g, x, y, c) => { if (y >= 0 && y < g.length && x >= 0 && x < g[0].length) g[y][x] = c; };

/** XPM2 text as the bar's `xpmbitmap` element takes it (≤ 32 colours, `.` transparent). */
export function xpm(g) {
  const cols = [...new Set(g.flat().filter(Boolean))].sort();
  const keys = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef";
  if (cols.length > 32) throw new Error(`xpm: ${cols.length} colours`);
  const rows = g.map((r) => r.map((c) => (c ? keys[cols.indexOf(c)] : ".")).join(""));
  return `! XPM2\n${g[0].length} ${g.length} ${cols.length + 1} 1\n. c None\n` + cols.map((c, i) => `${keys[i]} c ${c}\n`).join("") + rows.join("\n");
}

/** RGBA bytes of a grid of "#RRGGBB" (opaque) | "#RRGGBBAA" (the bar blends partial alpha in an .anim) | null. */
function rgba(g) {
  const w = g[0].length, h = g.length, px = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = g[y][x];
      if (!c) continue;
      const [r, gg, b] = hex(c);
      px.set([r, gg, b, c.length === 9 ? parseInt(c.slice(7, 9), 16) : 255], (y * w + x) * 4);
    }
  return px;
}

/** A PNG file (RGBA, 8 bits) from a grid. */
export function png(g) {
  const w = g[0].length, h = g.length, px = rgba(g);
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) px.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

/**
 * A BUSY Bar .anim (format "bicycle1" of the firmware's scripts/seq2anim.py), argb8888, with a section "loop" over all
 * frames. Every frame is a key frame with raw pixels and a full mask: simple, and still small at 16x16 (1 KB a frame).
 */
export function anim(frames, fps, names = ["loop"]) {
  const w = frames[0][0].length, h = frames[0].length, n = frames.length;
  const HEADER = 34; // struct "<8s BBBB HHBB II II"
  const section = (name) => Buffer.concat([Buffer.alloc(12), Buffer.from(name + "\0", "utf8")]);
  const sections = [section("default"), ...names.map(section)];
  const sectionsLen = sections.reduce((a, b) => a + b.length, 0);
  for (const sec of sections) {
    sec.writeUInt32LE(0, 0); // first frame
    sec.writeUInt32LE(n - 1, 4); // last frame
    sec.writeUInt32LE(HEADER + sectionsLen, 8); // file offset of the first frame
  }
  const body = frames.map((g) => {
    const px = rgba(g);
    for (let i = 0; i < px.length; i += 4) { const r = px[i]; px[i] = px[i + 2]; px[i + 2] = r; } // stored as BGRA
    const head = Buffer.alloc(5);
    head.writeUInt8(0 | (1 << 4), 0); // pixels raw (0), mask "fully white" (1): every pixel is given
    head.writeUInt16LE(0, 1); // mask bits
    head.writeUInt16LE(px.length, 3);
    return Buffer.concat([head, px]);
  });
  const hdr = Buffer.alloc(HEADER);
  hdr.write("bicycle1", 0, "latin1");
  hdr.set([0, w, h, 2], 8); // flags, width, height, colour mode (2 = argb8888)
  hdr.writeUInt16LE(0, 12); // longest mask
  hdr.writeUInt16LE(w * h * 4, 14); // longest pixel block
  hdr.set([fps, 0], 16);
  hdr.writeUInt32LE(sectionsLen, 18);
  hdr.writeUInt32LE(body.reduce((a, b) => a + b.length, 0), 22);
  hdr.writeUInt32LE(sections.length, 26);
  hdr.writeUInt32LE(n, 30);
  return Buffer.concat([hdr, ...sections, ...body]);
}

// ---------- Backgrounds, pills, badge ----------

/** Context tints at intensity 1 (left, right, glow behind the icon); intensities 2 and 3 multiply the tint by 1.8 and 2.8. */
export const CONTEXTS = {
  day: [[10, 30, 70], [14, 12, 46], [34, 30, 8]],
  night: [[14, 12, 42], [2, 4, 14], [14, 14, 30]],
  dusk: [[52, 16, 30], [10, 8, 36], [52, 26, 4]],
  heat: [[74, 20, 4], [34, 6, 10], [60, 34, 0]],
  warm: [[60, 30, 6], [18, 8, 14], [52, 34, 6]],
  media: [[34, 10, 62], [10, 6, 30], [30, 12, 44]],
  cover: [[6, 34, 48], [6, 10, 30], [10, 30, 40]],
  house: [[8, 36, 30], [6, 12, 26], [10, 32, 24]],
  alert: [[72, 6, 8], [26, 2, 10], [60, 8, 4]],
  warning: [[64, 40, 0], [20, 10, 4], [50, 32, 0]],
  bell: [[54, 10, 46], [14, 6, 30], [44, 12, 30]],
  setup: [[20, 26, 38], [8, 8, 18], [18, 20, 30]],
};
const LEVELS = [1, 1.8, 2.8];

function background(name, level) {
  const [l, r, gl] = CONTEXTS[name];
  const m = LEVELS[level - 1];
  let left = l.map((v) => v * m);
  if (name === "alert") left = left.map((v, i) => Math.min(v, [150, 10, 20][i])); // saturated red blooms on the LEDs
  const right = r.map((v, i) => Math.max(v * m, [6, 6, 16][i])); // a floor: near-black steps visibly
  const glow = gl.map((v) => v * Math.sqrt(m)); // the icon stays the brightest thing on screen
  const g = Array.from({ length: 16 }, () => Array(72).fill(null));
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 72; x++) {
      const t = (x / 71) ** 1.2; // darker under the text
      const a = Math.max(0, 1 - Math.hypot((x - 9) / 13, (y - 7.5) / 10)); // the glow centred on the icon (x 1..16)
      const v = 1 - 0.28 * (Math.abs(y - 7.5) / 7.5) ** 2;
      g[y][x] = toHex(left.map((c, i) => (c + (right[i] - c) * t + glow[i] * a * a) * v));
    }
  return g;
}

/** Pill colours per context: the selected answer of a question sits on one. */
export const PILLS = { cover: "#50D2FF", warm: "#FFBE28", media: "#B48CFF" };
const PILL_WORDS = ["Yes", "No", "Demo"];

function pill(word, base) {
  const w = textWidth(word, "small") + 6;
  const g = Array.from({ length: 7 }, () => Array(w).fill(null));
  for (let y = 0; y < 7; y++)
    for (let x = 0; x < w; x++) {
      if ((x === 0 || x === w - 1) && (y === 0 || y === 6)) continue;
      const c = y === 0 ? mix(base, "#FFFFFF", 0.2) : y === 6 ? mix(base, "#000000", 0.45) : base;
      g[y][x] = mix(c, x / (w - 1) > 0.5 ? "#FFFFFF" : "#000000", Math.abs(x / (w - 1) - 0.5) * 0.12);
    }
  return g;
}

/** A red cross for "no connection", with a dark selective outline, attached to an icon's bottom-right corner. */
function badgeX() {
  const g = blank(6);
  const cross = [];
  for (let i = 1; i < 6; i++) cross.push([i, i], [6 - i, i]);
  for (const [x, y] of cross) g[y][x] = RED[1];
  for (const [x, y] of cross)
    for (const [dx, dy] of [[-1, 0], [0, 1], [-1, 1]]) if (!cross.some(([a, b]) => a === x + dx && b === y + dy)) set(g, x + dx, y + dy, "#280008");
  return g;
}

/**
 * One-shot transitions over the whole front, played by the firmware with the new screen under them. The bar blends
 * partial alpha, so nothing goes black: a slide is a light shadow with a soft edge, a change of fact is the old
 * background fading out (a cross-fade). Eased: a sine for fades, a cubic ease-out for slides (fast, then landing
 * gently); fade alpha follows (1 - e) ^ 1.8, since a straight ramp on LEDs seems to pop at the end. Last frames are
 * fully transparent: nothing is left behind.
 */
const easeSine = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);
const easeOut = (t) => 1 - (1 - t) ** 3;
const alphaHex = (a) => Math.max(0, Math.min(255, Math.round(a))).toString(16).padStart(2, "0").toUpperCase();
const TW = 72, TH = 16;
const frames = (n, f) => Array.from({ length: n }, (_, i) => Array.from({ length: TH }, (_, y) => Array.from({ length: TW }, (_, x) => f(i / (n - 1), x, y))));

/** Backgrounds a cross-fade starts from: those shown on Home (the facts) and the alerts and notifications that end. */
export const FADE_FROM = ["alert2", "alert3", "warning2", "bell2", "bell3", "day1", "day2", "night1", "night2", "heat3", "house1", "house2", "warm2", "media2", "cover2", "dusk2"];

function transitions() {
  const shade = (a) => (a <= 0 ? null : `#000000${alphaHex(a)}`);
  const out = {
    // OK: the new screen comes in from the right, under a soft 16 px shadow edge travelling from x 72 to x -16.
    in: frames(8, (t, x) => { const e = 72 - easeOut(t) * 88; return x < e ? shade(150) : x < e + 16 ? shade(150 * (1 - (x - e) / 16)) : null; }),
    // Back: the mirror, from the left.
    out: frames(8, (t, x) => { const e = -16 + easeOut(t) * 104; return x > e ? shade(150) : x > e - 16 ? shade(150 * (1 - (e - x) / 16)) : null; }),
    // An alert: a round reveal from the icon, its soft ring tinted red.
    iris: frames(10, (t, x, y) => {
      const r = easeOut(t) * 80, d = Math.hypot(x - 9, y - 7.5);
      if (d < r) return null;
      if (d < r + 10) { const k = (d - r) / 10; return mix("#FF3030", "#000000", k) + alphaHex(120 + 80 * k); }
      return shade(200);
    }),
  };
  for (const bg of FADE_FROM) {
    const [name, lvl] = [bg.slice(0, -1), Number(bg.slice(-1))];
    const g = background(name, lvl);
    const long = name === "alert" || name === "bell" || bg === "warning2"; // a vivid colour has more to drop: a little longer
    out[`fade_${bg}`] = frames(long ? 6 : 5, (t, x, y) => { const a = 255 * (1 - easeSine(t)) ** 1.8; return a < 1 ? null : g[y][x] + alphaHex(a); });
  }
  return out;
}

/** Per-character widths (they add up: textWidth("AB") = textWidth("A") + textWidth("B")). */
function widths(font) {
  registerFontMaps(font === "bold" ? bold : small);
  let s = "";
  for (let c = 32; c < 127; c++) s += String.fromCharCode(48 + textWidth(String.fromCharCode(c), font));
  return s;
}

export function buildSprites() {
  const src = fileURLToPath(new URL("../src/", import.meta.url));
  mkdirSync(`${src}images`, { recursive: true });
  mkdirSync(`${src}animations`, { recursive: true });
  const back = {};
  for (const [k, g] of Object.entries(stills())) {
    writeFileSync(`${src}images/${k}.png`, png(front(k, g)));
    back[`${k}8`] = xpm(MINI8[k] ?? grey16(mini(front(k, g))));
  }
  const loopNames = {};
  const all = loops();
  for (const [k, [frames, fps]] of Object.entries(all)) {
    writeFileSync(`${src}animations/${k}.anim`, anim(frames.map((g) => front(k, g)), fps));
    loopNames[k] = true;
  }
  // The back shows an alert at 16x16 (its loop's first frame) and in its list at 8x8.
  for (const k of ["smoke", "alarm", "leak", "garage", "battery", "doorbell"]) back[`${k}0`] = xpm(grey16(front(k, all[k][0][0])));
  back.alert8 = xpm(grey16(mini(front("alarm", all.alarm[0][0]))));
  for (const [k, [frames, fps]] of Object.entries(ambients())) writeFileSync(`${src}animations/ambient_${k}.anim`, anim(frames, fps));
  // The back's room is drawn by hand (the front shows a room as a scene, not an icon).
  back.room8 = xpm(MINI8.room);
  // The scenes (Home's living house, its garden under the weather and the sun, a room seen from inside): final pixels,
  // loops as .anim, the rest as images.
  for (const [k, v] of Object.entries({ ...living(), ...landscapes(), ...rooms() }))
    if (Array.isArray(v[0]?.[0])) writeFileSync(`${src}animations/${k}.anim`, anim(v[0], v[1]));
    else writeFileSync(`${src}images/${k}.png`, png(v));
  // Transitions: two copies of each, so the app replays one by switching file (the bar does not replay an animation
  // whose path stays the same, even with another section).
  for (const [k, fr] of Object.entries(transitions()))
    for (const copy of ["a", "b"]) writeFileSync(`${src}animations/t_${k}_${copy}.anim`, anim(fr, k.startsWith("fade_") ? 20 : 25, []));
  for (const name of Object.keys(CONTEXTS))
    for (const lvl of [1, 2, 3]) {
      const g = background(name, lvl);
      writeFileSync(`${src}images/bg_${name}${lvl}.png`, png(g));
      // Its left 19 px: the mask a sliding name passes under, so the icon's column stays clean on any background.
      writeFileSync(`${src}images/bgl_${name}${lvl}.png`, png(g.map((r) => r.slice(0, 19))));
    }
  registerFontMaps(small);
  const pillW = {};
  for (const [ctx, base] of Object.entries(PILLS))
    for (const word of PILL_WORDS) {
      const g = pill(word, base);
      writeFileSync(`${src}images/pill_${ctx}_${word}.png`, png(g));
      pillW[word] = g[0].length;
    }
  writeFileSync(`${src}images/badge_x.png`, png(badgeX()));
  const body = [
    "// Generated by scripts/sprites.mjs: do not edit.",
    `export const SPRITES = ${JSON.stringify(back, null, 0)} as const;`,
    "export type SpriteName = keyof typeof SPRITES;",
    "/** Icons played as firmware loops (src/animations); the others are still images (src/images). */",
    `export const LOOPS: Record<string, true> = ${JSON.stringify(loopNames)};`,
    "/** Width in px of each choice pill (src/images/pill_<context>_<word>.png). */",
    `export const PILL_W: Record<string, number> = ${JSON.stringify(pillW)};`,
    "/** Backgrounds a cross-fade can start from (src/animations/t_fade_<bg>_<a|b>.anim). */",
    `export const FADE_FROM: Record<string, true> = ${JSON.stringify(Object.fromEntries(FADE_FROM.map((b) => [b, true])))};`,
    "/** Width in px of characters 32..126, as char codes offset by 48. */",
    `export const WIDTHS = ${JSON.stringify({ bold: widths("bold"), small: widths("small") })};`,
    "",
  ].join("\n");
  writeFileSync(`${src}sprites.gen.ts`, body);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) buildSprites();
