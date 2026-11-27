// What the bar shows for a home and a navigation state: pure, so it can be tested and replayed off the bar.
// Front 72x16: one icon, a small line (where you are), a bold line (the one thing that matters).
// Back 160x80: the map, the list of the current level with the current line lit (specs/00).
import { SETTABLE, devicesIn, isWarning, leavesOf, question, stateOf, where, type Alert, type Device, type Home, type HomeEvent, type Kind, type Nav } from "./home.ts";
import { FADE_FROM, LOOPS, PILL_W, SPRITES, WIDTHS, type SpriteName } from "./sprites.gen.ts";

export type El = { id: string; [key: string]: unknown };

const W = "#FFFFFFFF", DIM = "#FFFFFF90", FAINT = "#FFFFFF50";

/** The front's background says the context; its intensity (1 calm, 2 active, 3 a strong moment) says how much it matters. */
export type Ctx = "day" | "night" | "dusk" | "heat" | "warm" | "media" | "cover" | "house" | "alert" | "warning" | "bell" | "setup";
export type Level = 1 | 2 | 3;
/** The label's colour: a light, saturated tone of the context's hue (pastels read grey on the LEDs). Values stay white. */
const ACCENT: Record<Ctx, string> = {
  day: "#7CC4FFFF", night: "#B0A8FFFF", dusk: "#FFB880FF", heat: "#FFC890FF", warm: "#FFB040FF", media: "#C89CFFFF",
  cover: "#70D8FFFF", house: "#6EE8C0FF", alert: "#FF9898FF", warning: "#FFD040FF", bell: "#E8B0FFFF", setup: "#C8D0E0FF",
};
/** On a vivid background the label goes white: a tinted label loses its contrast there. */
const label = (c: Ctx, l: Level) => (l === 3 ? W : ACCENT[c]);
const CTX: Record<Kind, Ctx> = { light: "warm", cover: "cover", climate: "heat", media: "media", switch: "house", scene: "media", opening: "house" };
/** The fill of a setting, dark to mid tone of the kind's hue: white text stays readable on it. */
const FILL: Record<Kind, [string, string]> = {
  light: ["#3A1E00FF", "#9A5A0CFF"], cover: ["#06263AFF", "#1A6AA8FF"], climate: ["#3A1006FF", "#B83818FF"],
  media: ["#1E1040FF", "#5A3AA8FF"], switch: ["#06261EFF", "#1A7A5AFF"], scene: ["#1E1040FF", "#5A3AA8FF"], opening: ["#3A1E00FF", "#9A5A0CFF"],
};
/** The pill colour of a question about a kind (src/images/pill_<ctx>_<word>.png). */
const PILL: Record<Kind, string> = { light: "warm", cover: "cover", climate: "warm", media: "media", switch: "warm", scene: "media", opening: "warm" };

/** Text width in px, from the generated per-character table. */
export function width(s: string, font: "bold" | "small"): number {
  let w = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    // Outside ASCII only the degree sign is drawn (bold, 5 px: "-12°" = 23); the fonts box anything else.
    w += c >= 32 && c < 127 ? WIDTHS[font].charCodeAt(c - 32) - 48 : c === 0xb0 ? 5 : 6;
  }
  return w;
}

/** Cuts a text to fit `max` px; the bar's fonts lack accents, so names are folded to ASCII first. */
export function fit(s: string, font: "bold" | "small", max: number): string {
  let t = ascii(s);
  if (width(t, font) <= max) return t;
  while (t.length > 1 && width(t + ".", font) > max) t = t.slice(0, -1);
  return t.trimEnd() + ".";
}

// The bar's engine (JerryScript) has no String.prototype.normalize, and its toUpperCase leaves accented letters
// as they are: both cases are written out.
const FOLD: Record<string, string> = {};
for (const [plain, accented] of [
  ["a", "àâäáãå"], ["A", "ÀÂÄÁÃÅ"], ["c", "ç"], ["C", "Ç"], ["e", "éèêë"], ["E", "ÉÈÊË"], ["i", "îïíì"], ["I", "ÎÏÍÌ"],
  ["o", "ôöóòõ"], ["O", "ÔÖÓÒÕ"], ["u", "ùûüú"], ["U", "ÙÛÜÚ"], ["y", "ÿý"], ["Y", "ŸÝ"], ["n", "ñ"], ["N", "Ñ"],
  ["oe", "œ"], ["OE", "Œ"], ["ae", "æ"], ["AE", "Æ"],
])
  for (const ch of accented) FOLD[ch] = plain;

export function ascii(s: string): string {
  let out = "";
  for (const ch of s) out += FOLD[ch] ?? (ch === "°" || (ch >= " " && ch <= "~") ? ch : "");
  return out;
}

type Display = "front" | "back";

/**
 * Element factories return the same object for the same arguments: the display sender skips an object it already
 * sent without serializing it again. Rebuilding ~30 elements (icons are ~500-char XPM strings) and serializing them
 * on every frame took 330-440 ms on the bar's engine.
 */
const memo: Record<string, El> = {};
let memoSize = 0;
function cached(key: string, make: () => El): El {
  const hit = memo[key];
  if (hit) return hit;
  if (++memoSize > 600) {
    for (const k in memo) delete memo[k];
    memoSize = 1;
  }
  return (memo[key] = make());
}

const text = (d: Display, id: string, s: string, x: number, y: number, font: string, color: string, align = "top_left", z = 1): El =>
  cached(`t${d}${id}|${s}|${x}|${y}|${font}|${color}|${align}|${z}`, () => ({ id, type: "text", text: s, x, y, font, color, align, z_index: z, display: d }));
const icon = (d: Display, id: string, name: SpriteName, x: number, y: number, z = 1): El =>
  cached(`i${d}${id}|${name}|${x}|${y}|${z}`, () => ({ id, type: "xpmbitmap", data: SPRITES[name], x, y, align: "top_left", z_index: z, display: d }));
const rect = (d: Display, id: string, x: number, y: number, w: number, h: number, color: string, z = 0, to?: string): El => {
  const width = Math.max(1, Math.round(w));
  return cached(`r${d}${id}|${x}|${y}|${width}|${h}|${color}|${to}|${z}`, () => ({
    id, type: "rectangle", x, y, width, height: h, fill: to ? "gradient_h" : "solid", fill_colors: to ? [color, to] : [color], border_width: 0,
    align: "top_left", z_index: z, display: d,
  }));
};
const image = (id: string, path: string, x: number, y: number, z: number): El =>
  cached(`m${id}|${path}|${x}|${y}|${z}`, () => ({ id, type: "image", path, x, y, align: "top_left", z_index: z, display: "front" }));
/** A front icon: a loop played by the firmware when it moves (smooth, free for the app), a still image otherwise.
 *  Two ids, because an element must keep its type on the bar. */
// Icons sit at x 1: 2 px from the bezel, 3 px from the text at x 19 (the icon and its text read as one block).
function art(name: string, x = 1, y = 0, z = 1): El {
  if (LOOPS[name])
    return cached(`a${name}|${x}|${y}|${z}`, () => ({
      id: "f.a", type: "animation", path: `animations/${name}.anim`, section: "loop", loop: true, x, y, align: "top_left", z_index: z, display: "front",
    }));
  return image("f.i", `images/${name}.png`, x, y, z);
}
const backdrop = (c: Ctx, l: Level): El => image("f.bg", `images/bg_${c}${l}.png`, 0, 0, 0);
/** The selected answer on a pill, the other one in grey: the wheel moves between them, OK confirms. */
function choices(pill: string, words: string[], selected: number, x: number): El[] {
  const out: El[] = [];
  words.forEach((word, i) => {
    const w = PILL_W[word] ?? width(word, "small") + 6;
    if (i === selected) out.push(image(`f.p`, `images/pill_${pill}_${word}.png`, x, 8, 2), text("front", `f.c${i}`, word, x + Math.floor(w / 2), 7, "small", "#101820FF", "top_mid", 3));
    else out.push(text("front", `f.c${i}`, word, x + 3, 7, "small", "#B8C0C8FF", "top_left", 3));
    x += w + 4;
  });
  return out;
}

const deg = (v: number | undefined) => (v === undefined ? "" : `${Math.round(v * 10) / 10}°`);

/** The icon of a kind in a given state. */
function spriteFor(kind: Kind, on: number, value?: number, moving?: Device["moving"]): string {
  if (kind === "cover" && moving) return moving === "closing" ? "coverClosing" : "coverOpening";
  switch (kind) {
    case "light": return on ? "lightOn" : "lightOff";
    case "cover": return `cover${Math.round((1 - (on ? value ?? 100 : 0) / 100) * 4)}`;
    case "climate": return "climate";
    case "media": return on ? "mediaOn" : "mediaOff";
    case "switch": return on ? "switchOn" : "switchOff";
    case "scene": return "scene";
    case "opening": return on ? "openingOpen" : "openingClosed";
  }
}

/** A function's state in a word or two ("3 ON", "CLOSED", "19.5°"). */
function summary(kind: Kind, devs: Device[]): string {
  const leaves = devs.filter((d) => !d.members);
  const on = leaves.filter((d) => d.on).length;
  switch (kind) {
    case "light": return on ? `${on} ON` : "ALL OFF";
    case "cover": return on ? `${on} OPEN` : "CLOSED";
    case "climate": return deg(leaves[0]?.current ?? leaves[0]?.value);
    case "media": return on ? "PLAYING" : "OFF";
    case "switch": return on ? `${on} ON` : "ALL OFF";
    case "scene": return `${leaves.length} SCENES`;
    case "opening": return on ? `${on} OPEN` : "CLOSED";
  }
}

/** A target's state on the right ("60%", "OFF", "OPEN"). */
function stateText(kind: Kind, on: number, count: number, value?: number): string {
  if (kind === "climate") return deg(value);
  if (kind === "scene") return "";
  if (!on) return kind === "cover" || kind === "opening" ? "CLOSED" : "OFF";
  if (count > 1) return `${on}/${count} ${kind === "cover" || kind === "opening" ? "OPEN" : "ON"}`;
  if (kind === "opening") return "OPEN";
  if (kind === "media") return "PLAYING";
  return value !== undefined ? `${value}%` : "ON";
}

const NAMES: Record<Kind, string> = { light: "Lights", cover: "Shutters", climate: "Climate", media: "Media", switch: "Switches", scene: "Scenes", opening: "Openings" };

/** What covers the screen above the navigation: the alert to show, a notification. */
export type Overlay = { alert?: Alert; toast?: HomeEvent };

/** True when the last front frame moves on its own (an animated icon, a pulse, a scrolling name): the app redraws it on its tick. */
export let moving = false;

const ALERT_WORD: Record<Alert["kind"], string> = { alarm: "ALARM", smoke: "SMOKE", garage: "GARAGE", leak: "LEAK", battery: "BATTERY" };
/** From this outside temperature, the weather fact says "Heatwave" on a vivid background. */
const HEAT = 30;

// ---------- Home's facts ----------

/** One fact on Home: an icon (a loop when it moves), a title, a value, and its context and intensity; only facts that say something. */
export type Fact = { icon: string; title: string; value: string; ctx: Ctx; level: Level; amb?: string; scene?: Scene; land?: Land };

/** The garden of the house under the weather or the sun's path (specs/02): a sky loop, the dotted path, the sun or the
 *  moon on its arc, the ground. */
export type Land = { sky: string; path?: number; sun?: { up: boolean; frac: number }; ground?: string };

/** Home's living house: what the drawing shows of the home (specs/02). */
export type Scene = { sky: "day" | "dusk" | "night"; up: boolean; frac: number; lights: number; covers: 0 | "some" | "all"; door: boolean; heating: boolean; pictos: string[] };

/** Ambient loops: a quiet second motion beside the value (rain, warm motes, notes), never the focal point. Each has its
 *  box (x, y) and shows only when the text leaves it free: a value ending 2 px before it, or for the notes a title
 *  ending 3 px before them (PLAYING fills the bottom row, so they rise above it). */
const AMBIENT: Record<string, [number, number, (title: string, value: string) => boolean]> = {
  mediaTop: [61, 0, (t) => 19 + width(t, "small") + 3 <= 61],
};
const WIDE_AMBIENT: [number, number, (title: string, value: string) => boolean] = [56, 7, (_, v) => 19 + width(v, "bold") + 2 <= 56];
function ambient(name: string | undefined, title: string, value: string): El[] {
  if (!name) return [];
  const [x, y, fits] = AMBIENT[name] ?? WIDE_AMBIENT;
  if (!fits(title, value)) return [];
  return [cached(`am${name}`, () => ({ id: "f.m", type: "animation", path: `animations/ambient_${name}.anim`, section: "loop", loop: true, x, y, align: "top_left", z_index: 1, display: "front" }))];
}
/** Home Assistant weather conditions: the word shown (short enough to sit beside the scene) and the scene. */
const WEATHER: Record<string, [string, string]> = {
  "clear-night": ["Clear night", "night"], cloudy: ["Cloudy", "cloudy"], exceptional: ["Unusual", "cloudy"], fog: ["Fog", "cloudy"],
  hail: ["Hail", "rain"], lightning: ["Storm", "rain"], "lightning-rainy": ["Storm", "rain"], partlycloudy: ["Some sun", "partly"],
  pouring: ["Heavy rain", "rain"], rainy: ["Rain", "rain"], snowy: ["Snow", "snow"], "snowy-rainy": ["Sleet", "snow"],
  sunny: ["Sunny", "sunny"], windy: ["Windy", "cloudy"], "windy-variant": ["Windy", "cloudy"],
};

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** The most rooms seen with a temperature in this run: after a restart of Home Assistant its sensors come back one by
 *  one, and the median of the first two or three (the garden's, say) is not the inside. */
let mostRooms = 0;
/** Inside: the sensor the user chose, else the median of the rooms (a garden or a garage area does not drag it down),
 *  once at least half of the rooms that usually report do. */
export function insideTemp(home: Home): number | undefined {
  if (home.inside !== undefined) return home.inside;
  const t = home.areas.map((a) => a.temp).filter((v): v is number => v !== undefined).sort((a, b) => a - b);
  mostRooms = Math.max(mostRooms, t.length);
  if (!t.length || t.length * 2 < mostRooms) return undefined;
  const m = t.length >> 1;
  return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2;
}

/** What Home tells, in order: alerts still holding, outside, inside, then only what is not the quiet default. */
let factsKey = "";
let factsCache: Fact[] = [];
/** Facts change with the home or the minute: computed once for both, not on every frame of the slide. */
function factsNow(home: Home, now: number, alerts: Alert[], demo: boolean): Fact[] {
  const key = `${home.rev}|${Math.floor(now / 60000)}|${alerts.map((a) => a.id).join(",")}|${demo}`;
  if (key !== factsKey) {
    factsKey = key;
    factsCache = facts(home, now, alerts);
  }
  return factsCache;
}

export function facts(home: Home, now: number, alerts: Alert[]): Fact[] {
  const out: Fact[] = [];
  for (const a of alerts) {
    const area = home.areas.find((x) => x.id === a.area)?.name;
    const warn = isWarning(a, home.armed);
    out.push({ icon: a.kind, title: area ?? a.name, value: a.kind === "garage" ? `OPEN ${Math.round(a.since / 60)}m` : ALERT_WORD[a.kind], ctx: warn ? "warning" : "alert", level: 2 });
  }
  const sun = home.sun;
  const up = sun ? sun.up && now < sun.setAt : true;
  const all = { area: null, name: "Home" };
  const on = (k: Kind) => leavesOf(home, all, k).filter((d) => d.on);
  const lights = on("light");
  // The recap: the house in its sky, as the home is now, its name and the temperature inside.
  const inside = insideTemp(home);
  const scene = sceneOf(home, now, lights.length);
  out.push({ icon: "home", title: home.name ?? "Home", value: deg(inside), ctx: scene.sky, level: 2, scene });
  if (home.weather) {
    const [word, fam] = WEATHER[home.weather.state] ?? [home.weather.state, "cloudy"];
    const t = home.weather.temp;
    const hot = t !== undefined && t >= HEAT;
    // At night a clear sky is the moon whatever the forecast word, and a covered one is the day's scene sunk in the dark.
    const clear = !up && (fam === "sunny" || fam === "partly"); // the moon, and its word: never "Some sun" at night
    const scene = hot ? "heat" : up || fam === "night" ? fam : clear ? "night" : `${fam}_night`;
    out.push({
      icon: "weather", title: hot ? "Heatwave" : clear ? "Clear night" : word, value: t === undefined ? "--" : deg(t), // the scene and the word already say outside
      ctx: hot ? "heat" : up ? "day" : "night", level: hot ? 3 : up && (fam === "sunny" || fam === "partly") ? 2 : 1,
      land: { sky: `wx_${scene}` },
    });
  }
  if (lights.length) out.push({ icon: "lightOn", title: lights.length === 1 ? lights[0].name : "Lights", value: `${lights.length} ON`, ctx: "warm", level: 2, amb: "warm" });
  const doors = on("opening");
  if (doors.length) out.push({ icon: "openingOpen", title: doors.length === 1 ? doors[0].name : "Doors, windows", value: doors.length === 1 ? "OPEN" : `${doors.length} OPEN`, ctx: "house", level: 2 });
  const playing = on("media");
  if (playing.length) out.push({ icon: "mediaOn", title: playing.length === 1 ? playing[0].name : `${playing.length} players`, value: "PLAYING", ctx: "media", level: 2, amb: "mediaTop" });
  // Switches show only when the user labelled them: any one on is worth a glance (a plug, "mail waiting").
  const switches = on("switch");
  if (switches.length) out.push({ icon: "switchOn", title: switches.length === 1 ? switches[0].name : "Switches", value: `${switches.length === 1 ? "" : switches.length + " "}ON`, ctx: "house", level: 2 });
  // Shutters open after sunset are a reminder; open in daylight is just normal.
  const shutters = on("cover");
  if (!up && shutters.length) out.push({ icon: "cover1", title: "After sunset", value: `${shutters.length} OPEN`, ctx: "cover", level: 2 });
  // The sun's path: by day the time to sunset, at night the time to sunrise (a value worth a glance, it moves).
  if (sun) {
    const sk = skyOf(home, now);
    const left = Math.max(0, Math.round(((up ? sun.setAt : sun.riseAt) - now) / 60000));
    const value = left < 60 ? `${left} min` : `${Math.floor(left / 60)}h${String(left % 60).padStart(2, "0")}`;
    const land: Land = up
      ? { sky: `sn_sky_${sk.sky === "dusk" ? "dusk" : "late"}`, path: Math.round(sk.frac * 16), sun: { up, frac: sk.frac }, ground: sk.sky === "dusk" ? "sn_ground_dusk" : "lv_ground_day" }
      : { sky: "sn_sky_night", sun: { up, frac: sk.frac }, ground: "lv_ground_night" };
    out.push({ icon: "sun", title: up ? "Sunset in" : "Sunrise in", value, ctx: up ? "dusk" : "night", level: up && sk.sky === "dusk" ? 2 : 1, land });
  }
  return out;
}

/** Where the sun (or at night the moon) is on its arc, 0 at rise (set) to 1 at set (rise), and whether it is the
 *  golden hour around either: the sky turns warm 45 min each side of sunrise and sunset. */
export function skyOf(home: Home, now: number): { sky: Scene["sky"]; up: boolean; frac: number } {
  const sun = home.sun;
  if (!sun) return { sky: "day", up: true, frac: 0.5 };
  const day = (minutes(sun.set) - minutes(sun.rise) + 1440) % 1440 || 720; // minutes of daylight
  const up = sun.up && now < sun.setAt;
  const toNext = Math.max(0, ((up ? sun.setAt : sun.riseAt) - now) / 60000);
  const len = up ? day : 1440 - day;
  const frac = Math.min(1, Math.max(0, 1 - toNext / len));
  const nearest = Math.min(toNext, len * frac);
  return { sky: nearest < 45 ? "dusk" : up ? "day" : "night", up, frac };
}

function sceneOf(home: Home, now: number, lights: number): Scene {
  const all = { area: null, name: "Home" };
  const covers = leavesOf(home, all, "cover"), closed = covers.filter((d) => !d.on).length;
  const on = (k: Kind) => leavesOf(home, all, k).some((d) => d.on);
  // The drawing shows lights, shutters, the door and the heating; a picto tells what it cannot (at most two).
  const pictos = [on("media") && "media", on("switch") && "switch", home.armed && "armed"].filter((p): p is string => !!p).slice(0, 2);
  return {
    ...skyOf(home, now), lights, door: on("opening"), heating: !!home.heating, pictos,
    covers: closed === 0 ? 0 : closed === covers.length ? "all" : "some",
  };
}

/** The living house's layers (scripts/art.mjs `living`); positions on the front, the sun's arc from rise to set. */
const LIVING = { win: [{ x: 9, y: 10 }, { x: 20, y: 10 }], door: { x: 14, y: 11 }, smoke: { x: 19, y: 0 } };
export function sunXY(frac: number, size: number): { x: number; y: number } {
  const cx = 15.5 - 12 * Math.cos(Math.PI * frac), cy = 13 - 11.2 * Math.sin(Math.PI * frac); // at noon just over the roof
  return { x: Math.round(cx - size / 2), y: Math.round(cy - size / 2) };
}
const loopAt = (id: string, name: string, x: number, y: number, z: number): El =>
  cached(`l${id}|${name}|${x}|${y}|${z}`, () => ({ id, type: "animation", path: `animations/${name}.anim`, section: "loop", loop: true, x, y, align: "top_left", z_index: z, display: "front" }));

/** The recap tile: background, sky, sun or moon, ground, house, windows, door, smoke; the name and the temperature at
 *  x 34. A long name slides under the scene, whose right edge fades into the background: no mask needed. */
function recap(a: Fact, s: Scene, t: number, els: El[]): void {
  const n = s.sky === "night" ? "night" : "day"; // the dusk sky goes with the day house
  const sun = s.up; // after sunset the moon, even while the sky is still warm
  const p = sunXY(s.frac, sun ? 8 : 6);
  els.push(backdrop(a.ctx, a.level), loopAt("f.sky", `lv_sky_${s.sky}`, 0, 0, 2),
    sun ? loopAt("f.sun", "lv_sun", p.x, p.y, 3) : image("f.moon", "images/lv_moon.png", p.x, p.y, 3),
    image("f.gnd", `images/lv_ground_${n}.png`, 0, 0, 4), image("f.house", `images/lv_house_${n}.png`, 0, 0, 5));
  LIVING.win.forEach(({ x, y }, i) => {
    const lit = s.lights >= i + 1, shut = s.covers === "all" || (s.covers === "some" && i === 1);
    if (lit && !shut) els.push(loopAt(`f.w${i}a`, "lv_win_lit", x, y, 6));
    else els.push(image(`f.w${i}i`, `images/${shut ? (lit ? "lv_win_shut_lit" : `lv_win_shut${n === "night" ? "_night" : ""}`) : `lv_win_dark${n === "night" ? "_night" : ""}`}.png`, x, y, 6));
  });
  if (s.door) els.push(image("f.door", "images/lv_door_open.png", LIVING.door.x, LIVING.door.y, 6));
  if (s.heating) els.push(loopAt("f.smk", "lv_smoke", LIVING.smoke.x, LIVING.smoke.y, 6));
  sceneText(a, pictosBeside(a, s.pictos, els) > 1 ? 29 : 37, t, els);
}

/** Pictos at x 65 for what a scene cannot show: beside the value while it leaves them room, and beside the name only
 *  when it fits before them (a sliding name would run under a picto). Returns how many are shown. */
function pictosBeside(a: Fact, list: string[], els: El[]): number {
  const rows = [8, ...(width(ascii(a.title), "small") <= 29 ? [1] : [])];
  const shown = 34 + width(a.value, "bold") + 1 <= 65 ? list.slice(0, rows.length) : [];
  shown.forEach((k, i) => els.push(image(`f.p${i}`, `images/p_${k}.png`, 65, rows[i], 7)));
  return shown.length;
}

/** A room seen from inside: what the drawing shows of the room (specs/02). */
export type Room = {
  sky: Scene["sky"]; up: boolean; frac: number; lights: 0 | 1 | 2; covers: 0 | "some" | "all"; moving?: "opening" | "closing";
  media: boolean; heating: boolean; door: boolean; pictos: string[];
};
let roomKey = "";
let roomCache: Room;
/** The room's state for its scene, once per home revision, room and minute (the frame clock asks every 150 ms). */
export function roomOf(home: Home, scope: { area: string | null; name: string }, now: number): Room {
  const key = `${home.rev}|${scope.area}|${Math.floor(now / 60000)}`;
  if (key === roomKey) return roomCache;
  const of = (k: Kind) => leavesOf(home, scope, k);
  const on = (k: Kind) => of(k).some((d) => d.on);
  const lit = of("light").filter((d) => d.on);
  const bright = lit.reduce((sum, d) => sum + (d.value ?? 100), 0) / (lit.length || 1);
  const covers = of("cover"), closed = covers.filter((d) => !d.on).length;
  const climates = of("climate");
  roomKey = key;
  return (roomCache = {
    ...skyOf(home, now), lights: !lit.length ? 0 : bright >= 50 ? 2 : 1,
    covers: closed === 0 ? 0 : closed === covers.length ? "all" : "some", moving: covers.find((d) => d.moving)?.moving,
    media: on("media"), door: on("opening"),
    // A room without its own thermostat follows the home's: one central thermostat warms every radiator.
    heating: climates.length ? climates.some((d) => d.heating) : !!home.heating,
    pictos: on("switch") ? ["switch"] : [], // a plug would be 1-2 px in the room: it stays aside
  });
}

/** The room's layers (scripts/art.mjs `rooms`): the glass, the lamp's halo, the door, the radiator, the speaker. */
const ROOM = { glass: { x: 12, y: 3 }, lamp: { x: 19, y: 1 }, door: { x: 6, y: 4 }, heat: { x: 12, y: 6 }, speaker: { x: 0, y: 7 } };
/** Where the sun or the moon shows in the window: left at rise, right at set, highest at noon (half under the box). */
export function skyBodyXY(frac: number, size: number): { x: number; y: number } {
  const cx = 12.5 + 6 * frac, cy = 6.6 - 3 * Math.sin(Math.PI * frac);
  return { x: Math.round(cx - (size - 1) / 2), y: Math.round(cy - (size - 1) / 2) };
}

/** The room tile: background, the sky and the sun or moon behind the window, the room lit by daylight or the lamp, then
 *  the shutter, the lamp's halo, the open door, the radiator, the speaker; the name and the temperature at x 34. The
 *  background and the label turn warm while a light is on: the scene says it, no "1 on". */
function roomScene(title: string, temp: string, s: Room, t: number, els: El[]): void {
  const shutAll = s.covers === "all" && !s.moving; // a closed shutter hides the sky: neither the sky nor the sun are sent
  const daylight = s.sky !== "night" && !shutAll;
  const out = s.sky === "night" ? "night" : "day";
  const ctx: Ctx = s.lights ? "warm" : s.sky === "night" ? "night" : s.sky === "dusk" ? "dusk" : "house";
  const a: Fact = { icon: "room", title, value: temp, ctx, level: s.lights === 2 ? 2 : 1 };
  els.push(backdrop(ctx, a.level));
  if (!shutAll) {
    const p = skyBodyXY(s.frac, s.up ? 5 : 4);
    els.push(loopAt("f.sky", `rm_sky_${s.sky}`, ROOM.glass.x, ROOM.glass.y, 2),
      s.up ? loopAt("f.sun", "rm_sun", p.x, p.y, 3) : image("f.moon", "images/rm_moon.png", p.x, p.y, 3));
  }
  els.push(image("f.room", `images/rm_room_${daylight ? "day" : "night"}_${s.lights}.png`, 0, 0, 5));
  if (s.moving) els.push(loopAt("f.shuta", `rm_shut_${s.moving}`, ROOM.glass.x, ROOM.glass.y, 6));
  else if (s.covers) els.push(image("f.shut", `images/rm_shut_${s.covers}_${out}${s.lights ? "_lit" : ""}.png`, ROOM.glass.x, ROOM.glass.y, 6));
  if (s.lights) els.push(loopAt("f.lamp", "rm_lamp", ROOM.lamp.x, ROOM.lamp.y, 6));
  if (s.door) els.push(image("f.door", `images/rm_door_${out}.png`, ROOM.door.x, ROOM.door.y, 6));
  if (s.heating) els.push(loopAt("f.heat", "rm_heat", ROOM.heat.x, ROOM.heat.y, 6));
  if (s.media) els.push(loopAt("f.spk", daylight || s.lights ? "rm_spk" : "rm_spk_dark", ROOM.speaker.x, ROOM.speaker.y, 7));
  sceneText(a, pictosBeside(a, s.pictos, els) > 1 ? 29 : 37, t, els);
}

/** The name and the value beside a scene, at x 34; a long name slides under the scene, whose soft edge hides it. */
function sceneText(a: Fact, box: number, t: number, els: El[]): void {
  const name = ascii(a.title), w = width(name, "small");
  if (w > box) moving = true;
  els.push(text("front", "f.s", name, 34 - (w > box ? marquee(w, box, t) : 0), -1, "small", label(a.ctx, a.level), "top_left", 1),
    text("front", "f.b", a.value, 34, 5, "bold", W, "top_left", 7));
}

/** The garden under the weather or the sun's path: background, sky, the path, the sun or the moon, the ground. */
function landscape(a: Fact, l: Land, t: number, els: El[]): void {
  els.push(backdrop(a.ctx, a.level), loopAt("f.sky", l.sky, 0, 0, 2));
  if (l.path !== undefined) els.push(image("f.path", `images/sn_path_${l.path}.png`, 0, 0, 3));
  if (l.sun) {
    const p = sunXY(l.sun.frac, l.sun.up ? 8 : 6);
    els.push(l.sun.up ? loopAt("f.sun", "lv_sun", p.x, p.y, 3) : image("f.moon", "images/lv_moon.png", p.x, p.y, 3));
  }
  if (l.ground) els.push(image("f.gnd", `images/${l.ground}.png`, 0, 0, 4));
  sceneText(a, 37, t, els);
}

/** How long each fact stays (a setting, `fact_seconds`). */
let factMs = 15000;
export function setFactSeconds(s: number): void {
  factMs = s * 1000;
}
/** The fact on screen, for the transition to the next one. */
let shownFact = "";

/** Home: the facts one after the other, each shown `fact_seconds` (15 s by default); the next one comes in with a cross-fade from the old background (see `front`). */
function ticker(list: Fact[], now: number, since: number, els: El[]): void {
  if (list.length === 0) return;
  const t = Math.max(0, now - since);
  const i = Math.floor(t / factMs) % list.length;
  const a = list[i];
  shownFact = `${i}|${a.icon}|${a.title}`;
  // Loops play in the firmware: only the change of fact needs a redraw from the app.
  if (list.length > 1) moving = true;
  if (a.scene) return recap(a, a.scene, t % factMs, els);
  if (a.land) return landscape(a, a.land, t % factMs, els);
  const slides = smallLine(a.title, label(a.ctx, a.level), t % factMs, a.ctx, a.level, els, 19, 53);
  els.push(backdrop(a.ctx, a.level), art(a.icon, 1, 0, slides ? 3 : 1),
    text("front", "f.b", a.value, 19, 5, "bold", W),
    ...ambient(a.amb, a.title, a.value));
}

// ---------- Transitions ----------
// A one-shot animation over the whole front, sent in the same draw as the new screen and played by the firmware
// (smooth, 0.25-0.4 s, eased): an app-driven slide shows as jumps. Nothing goes black: a slide is a light shadow with
// a soft edge, a change of fact is the old background fading out. Each file exists twice: switching file replays it,
// since the bar does not replay an animation whose path stays the same.
type Move = "in" | "out" | "iris" | "fade";
const DEPTH: Record<Nav["level"], number> = { scope: 0, function: 1, target: 2, set: 3 };
let lastScreen = "";
let lastDepth = 0;
let lastKind = "";
let lastBg = "";
let copy = "b";
let transition: El | undefined;

/** The move between two screens: deeper = in, back up = out, an alert appearing = iris, the next fact or the end of an
 *  alert or a notification = a cross-fade from the old background. None on a wheel step (same level): the list must answer at once. */
export function moveBetween(fromKind: string, toKind: string, fromDepth: number, toDepth: number): Move | undefined {
  if (toKind === "alert" && fromKind !== "alert") return "iris";
  if (toKind === "fact" && fromKind === "fact") return "fade";
  if (toKind !== fromKind && (toKind === "toast" || fromKind === "alert" || fromKind === "toast")) return "fade";
  if (toKind === "nav" && fromKind === "fact" && toDepth > 0) return "in";
  if (toKind === "fact" && fromKind === "nav") return fromDepth > 0 ? "out" : undefined;
  if (toKind === "nav" && fromKind === "nav" && toDepth !== fromDepth) return toDepth > fromDepth ? "in" : "out";
  return undefined;
}

function withTransition(els: El[], key: string, kind: string, depth: number): El[] {
  const bgEl = els.find((e) => e.id === "f.bg");
  const bg = bgEl ? String(bgEl.path).slice(10, -4) : ""; // "images/bg_day2.png" -> "day2"
  if (key !== lastScreen) {
    const move = lastScreen ? moveBetween(lastKind, kind, lastDepth, depth) : undefined;
    // A cross-fade needs the old background's file; without one, the screen simply cuts.
    const file = move === "fade" ? (FADE_FROM[lastBg] ? `fade_${lastBg}` : "") : move;
    lastScreen = key;
    lastKind = kind;
    lastDepth = depth;
    if (file) {
      copy = copy === "a" ? "b" : "a";
      transition = { id: "f.t", type: "animation", path: `animations/t_${file}_${copy}.anim`, section: "default", loop: false, x: 0, y: 0, align: "top_left", z_index: 9, display: "front" };
    }
  }
  lastBg = bg;
  // First in the frame: the bar applies a draw's elements in order, so the overlay covers the old screen before the
  // content changes under it. Kept in every frame afterwards (the same object, so never re-sent): parking it would cut it mid-play.
  return transition ? [transition, ...els] : els;
}

/** A name too long for its place slides: rest 1.5 s, slide at 24 px/s, rest 1 s, loop. Returns the offset in px. */
export function marquee(textW: number, box: number, t: number): number {
  const over = textW - box;
  if (over <= 0) return 0;
  const slide = (over / 24) * 1000;
  const cycle = 1500 + slide + 1000;
  const u = t % cycle;
  return u < 1500 ? 0 : u < 1500 + slide ? Math.round(((u - 1500) / slide) * over) : over;
}

/** A bold line in the `box` px right of the icon; a long one slides under a mask cut from the same background,
 *  so the icon's column stays clean. */
function boldLine(name: string, color: string, t: number, c: Ctx, l: Level, els: El[], box = 53): void {
  const s = ascii(name);
  const off = marquee(width(s, "bold"), box, t);
  if (width(s, "bold") > box) {
    moving = true;
    els.push(image("f.mask", `images/bgl_${c}${l}.png`, 0, 0, 2));
  }
  els.push(text("front", "f.b", s, 19 - off, 5, "bold", color));
}

/** The small top line; a long one (a name, as Home Assistant gives it) slides under a mask cut from the background,
 *  at `z`, the mask above it: the caller draws the icon above both (`z + 2`) when it returns true. */
function smallLine(name: string, color: string, t: number, c: Ctx, l: Level, els: El[], x = 19, box = 53, z = 1): boolean {
  const s = ascii(name), w = width(s, "small");
  const slides = w > box;
  if (slides) {
    moving = true;
    els.push(image("f.mask", `images/bgl_${c}${l}.png`, 0, 0, z + 1));
  }
  els.push(text("front", "f.s", s, x - (slides ? marquee(w, box, t) : 0), -1, "small", color, "top_left", z));
  return slides;
}

/** The question of a whole-house Start in words ("CLOSE 4?" -> "Close all 4?"). */
function ask(q: string): string {
  const [verb, n, v] = q.replace("?", "").split(" ");
  const say: Record<string, string> = { CLOSE: `Close all ${n}?`, OPEN: `Open all ${n}?`, ON: `Turn ${n} on?`, OFF: `Turn ${n} off?`, PLAY: `Play all ${n}?`, PAUSE: `Pause all ${n}?`, SET: `All ${n} to ${v}?` };
  return say[verb] ?? q;
}

/** A colour that breathes between 70 % and 100 %, in four steps (each step is a distinct element to cache). */
function pulse(hex: string, now: number): string {
  const k = [1, 0.9, 0.7, 0.9][Math.floor(now / 250) % 4];
  const c = [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
  return `#${c}FF`;
}

/** Both displays at once (tests, replays); the app sends them separately. */
export function frame(home: Home, nav: Nav, now: number, demo: boolean, overlay: Overlay = {}, homeAlerts: Alert[] = []): El[] {
  return [...front(home, nav, now, demo, overlay, homeAlerts), ...back(home, nav, overlay)];
}

export function front(home: Home, nav: Nav, now: number, demo: boolean, overlay: Overlay = {}, homeAlerts: Alert[] = []): El[] {
  const els = screen(home, nav, now, demo, overlay, homeAlerts);
  const home0 = nav.level === "scope" && where(home, nav).scope.area === null;
  const kind = overlay.alert ? "alert" : overlay.toast ? "toast" : nav.confirmUntil > now ? "confirm" : home0 ? "fact" : "nav";
  const key = kind === "alert" ? `a|${overlay.alert!.id}` : kind === "toast" ? `t|${overlay.toast!.id}|${overlay.toast!.at}` : kind === "fact" ? `f|${shownFact}` : `n|${nav.level}|${nav.scope}|${nav.fn}|${nav.target}`;
  return withTransition(els, key, kind, DEPTH[nav.level]);
}

function screen(home: Home, nav: Nav, now: number, demo: boolean, overlay: Overlay, homeAlerts: Alert[]): El[] {
  moving = false;
  const w = where(home, nav);
  const devs = devicesIn(home, w.scope);
  const els: El[] = [];
  const crumb = w.scope.name;

  if (overlay.alert) {
    // The alert takes the screen: its loop, where, and a word that breathes, on red (urgent) or amber (a warning). Any press acknowledges it.
    const a = overlay.alert;
    moving = true;
    const warn = isWarning(a, home.armed);
    const c: Ctx = warn ? "warning" : "alert", l: Level = warn ? 2 : 3;
    const area = home.areas.find((x) => x.id === a.area)?.name;
    const word = a.kind === "garage" ? `OPEN ${Math.round(a.since / 60)}m` : ALERT_WORD[a.kind];
    const out: El[] = [];
    const slides = smallLine(area ?? a.name, label(c, l), now, c, l, out);
    out.push(backdrop(c, l), art(a.kind, 1, 0, slides ? 3 : 1), text("front", "f.b", fit(word, "bold", 53), 19, 5, "bold", pulse("#FFFFFF", now)));
    return out;
  }

  if (overlay.toast) {
    // A notification is a one-time event: the doorbell gets the vivid background, an automation the medium one.
    const e = overlay.toast;
    const l: Level = e.doorbell ? 3 : 2;
    moving = true; // it ends on its own after a few seconds: the app must redraw then, or it stays on screen

    const out: El[] = [backdrop("bell", l), art(e.doorbell ? "doorbell" : "scene"),
      text("front", "f.s", e.doorbell ? "At the door" : "Automation", 19, -1, "small", label("bell", l))];
    boldLine(e.doorbell ? "DOORBELL" : e.name, W, now - nav.touched, "bell", l, out);
    return out;
  }

  if (nav.confirmUntil > now && w.kind) {
    // A whole-house action asks first: the answers on pills, the wheel moves between them, OK or Start confirms.
    const k = w.kind;
    return [backdrop(CTX[k], 2), art(spriteFor(k, 1, 100)),
      text("front", "f.s", fit(ask(question(home, nav)), "small", 53), 19, -1, "small", W),
      ...choices(PILL[k], ["Yes", "No"], nav.confirmNo ? 1 : 0, 19)];
  }

  if (nav.level === "scope" && w.scope.area === null) {
    // Home at rest: the facts, one after the other.
    ticker(factsNow(home, now, homeAlerts, demo), now, nav.touched, els);
  } else if (nav.level === "scope") {
    // A room: the room seen from inside, as it is now.
    const area = home.areas.find((a) => a.id === w.scope.area);
    roomScene(crumb, deg(area?.temp), roomOf(home, w.scope, now), now - nav.touched, els);
  } else if (nav.level === "function" && w.kind) {
    const k = w.kind;
    const s = stateOf(home, leavesOf(home, w.scope, k).map((d) => d.id));
    const l: Level = s.on ? 2 : 1;
    const sum = fit(summary(k, devs.filter((d) => d.kind === k)), "bold", 53);
    // The lights and the music keep their ambient one level down, on their function screen, while something is on.
    const amb = !s.on ? undefined : k === "light" ? "warm" : k === "media" ? "mediaTop" : undefined;
    els.push(backdrop(CTX[k], l), art(spriteFor(k, s.on, s.value, s.moving)), text("front", "f.s", NAMES[k], 19, -1, "small", label(CTX[k], l)),
      text("front", "f.b", sum, 19, 5, "bold", W), ...ambient(amb, NAMES[k], sum));
  } else if (nav.level === "target" && w.kind && w.target) {
    const k = w.kind;
    const s = stateOf(home, w.target.ids);
    const st = stateText(k, s.on, s.count, s.value);
    const l: Level = s.on ? 2 : 1;
    // The state sits at the right of the place, with a clear gap: the two must not read as one word.
    els.push(backdrop(CTX[k], l), art(spriteFor(k, s.on, s.value, s.moving), 1, 0, 3), text("front", "f.r", st, 71, -1, "small", s.on ? W : DIM, "top_right"),
      text("front", "f.s", fit(crumb, "small", 48 - width(st, "small")), 19, -1, "small", label(CTX[k], l)));
    boldLine(w.target.name, s.on || k === "scene" ? W : DIM, now - nav.touched, CTX[k], l, els);
  } else if (nav.level === "set" && w.kind && w.target) {
    const k = w.kind, range = SETTABLE[k]!;
    const s = stateOf(home, w.target.ids);
    const frac = (v: number) => (v - range.min) / (range.max - range.min);
    const cur = s.value ?? 0;
    const mark = Math.round(71 * frac(cur));
    // The screen fills behind the text up to the value; two ticks show where the device really is.
    els.push(backdrop(CTX[k], 1), rect("front", "f.fill", 0, 0, 72 * frac(nav.value), 16, FILL[k][0], 1, FILL[k][1]),
      rect("front", "f.m1", mark, 0, 1, 3, "#FFE0A0FF", 2), rect("front", "f.m2", mark, 13, 1, 3, "#FFE0A0FF", 2),
      art(spriteFor(k, nav.value > 0 ? 1 : 0, nav.value), 2, 0, 5),
      text("front", "f.b", k === "climate" ? deg(nav.value) : `${nav.value}%`, 20, 5, "bold", W, "top_left", 3),
      text("front", "f.r", nav.value === cur ? "" : "OK?", 71, 7, "small", W, "top_right", 3));
    // Over the fill: a long name slides under the background's mask (the fill's first 19 px hide while it does).
    smallLine(w.target.name, W, now - nav.touched, CTX[k], 1, els, 20, 52, 3);
  }
  if (nav.flash) {
    // A short message over the screen: the content dimmed under it, the word centred on the whole width (CANCELLED is 60 px).
    els.push(rect("front", "f.fv", 0, 0, 72, 16, "#000000C0", 7), text("front", "f.fl", nav.flash, Math.max(0, Math.round((72 - width(nav.flash, "bold")) / 2)), 5, "bold", W, "top_left", 8));
  }
  return els;
}

/** Before the demo, with no home set up: what to do now on the front, how to set up on the back.
 *  The demo starts by itself after a few seconds (main.ts), so nobody is left on this screen. */
export function welcome(): El[] {
  return [
    backdrop("setup", 1), art("home"),
    text("front", "f.s", "No home set up", 19, -1, "small", ACCENT.setup),
    ...choices("warm", ["Demo"], 0, 19),
    text("front", "f.h", "START", 71, 7, "small", W, "top_right"),
    text("back", "b.t", "Home Control", 2, 0, "bold", W),
    text("back", "b.n0", "Start: try the demo home now", 2, 16, "small", W),
    text("back", "b.n1", "To use your home, in the app settings:", 2, 33, "small", DIM),
    text("back", "b.n2", "Home Assistant address (its IP)", 2, 46, "small", DIM),
    text("back", "b.n3", "and a long-lived access token", 2, 59, "small", DIM),
  ];
}

/** Before the home is shown: connecting, or what to fix (a red cross on the house when the home cannot be reached). */
/** Back display for a failed link: a title and the lines of `linkHelp`. */
export function statusBack(help: string[]): El[] {
  return [text("back", "b.t", "Home Control", 2, 0, "bold", W),
    ...help.map((s, i) => text("back", `b.n${i}`, fit(s, "small", 144), 2, 16 + 13 * i, "small", i === help.length - 1 ? W : DIM))];
}

export function status(title: string, sub: string, failed: boolean): El[] {
  const c: Ctx = failed ? "alert" : "setup";
  const out = [backdrop(c, 1), art("home"), text("front", "f.s", fit(sub, "small", 53), 19, -1, "small", ACCENT[c]), text("front", "f.b", fit(title, "bold", 53), 19, 5, "bold", W)];
  if (failed) out.push(image("f.x", "images/badge_x.png", 12, 10, 2));
  return out;
}

/** Back display: a title and the list of the current level, five lines, the current one lit (16 greys: meaning by brightness). */
export function back(home: Home, nav: Nav, overlay: Overlay = {}): El[] {
  if (overlay.alert) {
    // The back gives the whole story the front has no room for: what, where, since when, and what a press does.
    const a = overlay.alert;
    const area = home.areas.find((x) => x.id === a.area)?.name ?? "";
    const since = a.since >= 86400 ? `${Math.floor(a.since / 86400)} d` : a.since >= 3600 ? `${Math.floor(a.since / 3600)} h` : `${Math.floor(a.since / 60)} min`;
    return [icon("back", "b.ai", `${a.kind}0` as SpriteName, 2, 2), text("back", "b.t", ALERT_WORD[a.kind], 22, 3, "bold", W),
      text("back", "b.n0", fit(a.name, "small", 144), 2, 22, "small", W), text("back", "b.n1", fit(area, "small", 144), 2, 35, "small", DIM),
      text("back", "b.n2", a.since ? `for ${since}` : "", 2, 48, "small", DIM), text("back", "b.h", "Any button: acknowledge", 2, 64, "small", DIM)];
  }
  const w = where(home, nav);
  type Row = { icon: SpriteName; name: string; state: string; on: boolean };
  let title = "Home Control";
  // Rows are built lazily: only the five on screen (a row costs ~10 ms on the bar's engine).
  let rows: (() => Row)[] = [];
  let cur = 0;

  if (nav.level === "scope") {
    rows = w.scopes.map((sc) => () => {
      const on = leavesOf(home, sc, "light").filter((d) => d.on).length;
      const t = sc.area === null ? undefined : home.areas.find((a) => a.id === sc.area)?.temp;
      return { icon: sc.area === null ? "home8" : "room8", name: sc.name, state: [deg(t), on ? `${on} on` : ""].filter(Boolean).join("  "), on: on > 0 };
    });
    cur = nav.scope;
  } else if (nav.level === "function" || nav.confirmUntil) {
    title = w.scope.name;
    rows = w.fns.map((k) => () => {
      const devs = leavesOf(home, w.scope, k);
      const s = stateOf(home, devs.map((d) => d.id));
      return { icon: `${spriteFor(k, s.on, s.value)}8` as SpriteName, name: NAMES[k], state: summary(k, devs), on: s.on > 0 };
    });
    cur = nav.fn;
  } else if (w.kind) {
    title = `${w.scope.name} - ${NAMES[w.kind]}`;
    const k = w.kind;
    rows = w.targets.map((t) => () => {
      const s = stateOf(home, t.ids);
      return { icon: `${spriteFor(k, s.on, s.value)}8` as SpriteName, name: t.name, state: stateText(k, s.on, s.count, s.value), on: s.on > 0 };
    });
    cur = nav.target;
  }
  const n = rows.length;
  cur = n ? ((cur % n) + n) % n : 0;
  const first = Math.max(0, Math.min(cur - 2, n - 5));
  const els: El[] = [text("back", "b.t", fit(title, "bold", 144), 2, 0, "bold", W)];
  if (nav.level === "set" && w.target && w.kind) {
    const r = SETTABLE[w.kind]!;
    const frac = (nav.value - r.min) / (r.max - r.min);
    els.push(text("back", "b.n", fit(w.target.name, "small", 144), 2, 16, "small", W),
      text("back", "b.v", w.kind === "climate" ? deg(nav.value) : `${nav.value}%`, 2, 30, "bold", W),
      rect("back", "b.g0", 2, 48, 142, 8, "#FFFFFF30", 0), rect("back", "b.g1", 2, 48, 142 * frac, 8, W, 1),
      text("back", "b.h", "Wheel: set   OK: send   Back: cancel", 2, 62, "small", DIM));
    return els;
  }
  for (let i = 0; i < Math.min(5, n); i++) {
    const r = rows[first + i]();
    const y = 15 + i * 13;
    const lit = first + i === cur;
    if (lit) els.push(rect("back", "b.hl", 0, y - 1, 147, 12, "#FFFFFF40", 0));
    const sw = width(r.state, "small");
    els.push(icon("back", `b.i${i}`, r.icon, 2, y + 1), text("back", `b.n${i}`, fit(r.name, "small", 128 - sw), 13, y, "small", lit ? W : DIM),
      text("back", `b.s${i}`, r.state, 144, y, "small", r.on ? W : FAINT, "top_right"));
  }
  if (n > 5) els.push(text("back", "b.p", `${cur + 1}/${n}`, 146, 0, "small", FAINT, "top_right"));
  return els;
}
