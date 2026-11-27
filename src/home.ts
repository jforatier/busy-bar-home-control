// The home and the navigation through it, as pure functions (tested in scripts/home.test.mjs).
// Scope (Home, rooms) -> function (Lights, Shutters...) -> target (All, groups, devices) -> setting (specs/01).

export type Kind = "light" | "cover" | "climate" | "media" | "switch" | "scene" | "opening";
/** Function order, fixed: the same place in every scope. */
export const KINDS: Kind[] = ["light", "cover", "climate", "media", "switch", "scene", "opening"];

export type Device = {
  id: string;
  kind: Kind;
  name: string;
  /** Area id, or "" when the device has none (it then shows in Home only). */
  area: string;
  /** Light on, cover not fully closed, media playing, opening open. */
  on: boolean;
  /** Light brightness or cover position 0..100, climate target in degrees, media volume 0..100. */
  value?: number;
  /** Climate: the room temperature it reads. */
  current?: number;
  /** A group the user made: the ids of its members. */
  members?: string[];
  /** A cover on its way: Start stops it, and its icon shows the way it goes. */
  moving?: "opening" | "closing";
  /** A thermostat heating now (its room's radiator warms on the room's scene). */
  heating?: boolean;
};
export type Area = { id: string; name: string; temp?: number };
/** A state that lasts and needs attention. `since` in seconds. */
export type AlertKind = "alarm" | "smoke" | "garage" | "leak" | "battery";
export type Alert = { id: string; kind: AlertKind; name: string; area: string; since: number };
/** Something that happened once: a doorbell press, an automation the user follows. `at` changes each time. */
export type HomeEvent = { id: string; name: string; at: string; doorbell: boolean };

/** `rev` changes whenever the home changes: derived lists are cached per revision (the bar's engine is slow). */
/** Outside, from Home Assistant's default weather entity: its condition (sunny, rainy, clear-night...) and temperature. */
export type Weather = { state: string; temp?: number };
/** The sun: local times as Home Assistant formats them, and the same moments as absolute times (ms) to count down. */
export type Sun = { up: boolean; set: string; setAt: number; rise: string; riseAt: number };

export type Home = {
  areas: Area[];
  devices: Device[];
  alerts?: Alert[];
  events?: HomeEvent[];
  armed?: boolean;
  weather?: Weather;
  sun?: Sun;
  /** The home's inside temperature when the user chose a sensor for it (labelled in Home Assistant). */
  inside?: number;
  /** A thermostat is heating now. */
  heating?: boolean;
  /** The home's name in Home Assistant (zone.home). */
  name?: string;
  rev?: number;
};

/** Urgent alerts keep the screen until a press; warnings take it for a moment, then live in Home's facts. */
export const URGENT: AlertKind[] = ["alarm", "smoke", "leak"];
export const WARNING_SHOW_MS = 6000;

/** Alert order, most urgent first (specs/00). */
export const ALERT_ORDER: AlertKind[] = ["alarm", "smoke", "garage", "leak", "battery"];
/** A garage door open this long becomes a warning; at once when the alarm is armed. */
export const GARAGE_AFTER_S = 15 * 60;

/** The alerts worth the screen, most urgent first. */
export function alertsOf(home: Home): Alert[] {
  return (home.alerts ?? [])
    .filter((a) => a.kind !== "garage" || home.armed || a.since >= GARAGE_AFTER_S)
    .sort((a, b) => ALERT_ORDER.indexOf(a.kind) - ALERT_ORDER.indexOf(b.kind));
}

/** The events that happened since the last look: a changed time on an event already seen (the first look only learns). */
export function freshEvents(seen: Record<string, string> | null, events: HomeEvent[] | undefined): HomeEvent[] {
  if (!seen) return [];
  return (events ?? []).filter((e) => e.at && seen[e.id] !== undefined && seen[e.id] !== e.at);
}

/** Red for what is urgent; amber for what can wait (a battery, a garage left open while nobody is away). */
export function isWarning(a: Alert, armed: boolean | undefined): boolean {
  return a.kind === "battery" || (a.kind === "garage" && !armed);
}

let cachedHome: Home | null = null;
let cachedRev = -1;
let cache: Record<string, unknown> = {};
/** Computes once per home revision: rebuilding these lists on every frame cost ~300 ms on the bar. */
function memo<T>(home: Home, key: string, make: () => T): T {
  if (home !== cachedHome || (home.rev ?? 0) !== cachedRev) {
    cachedHome = home;
    cachedRev = home.rev ?? 0;
    cache = {};
  }
  if (key in cache) return cache[key] as T;
  const v = make();
  cache[key] = v;
  return v;
}

/** Marks the home as changed. */
export function touch(home: Home): void {
  home.rev = (home.rev ?? 0) + 1;
}

/** null = the whole home. */
export type Scope = { area: string | null; name: string };
export type Target = { name: string; ids: string[]; all?: boolean };

/** What the app asks the home to do. */
export type Command =
  | { type: "power"; kind: Kind; ids: string[]; on: boolean }
  | { type: "set"; kind: Kind; ids: string[]; value: number }
  | { type: "scene"; ids: string[] }
  | { type: "stop"; ids: string[] };

const leaves = (devs: Device[]) => devs.filter((d) => !d.members);

export function scopes(home: Home): Scope[] {
  return memo(home, "scopes", () => {
    const used: Record<string, true> = {};
    for (const d of home.devices) used[d.area] = true;
    return [{ area: null, name: "Home" }, ...home.areas.filter((a) => used[a.id]).map((a) => ({ area: a.id, name: a.name }))];
  });
}

export function devicesIn(home: Home, scope: Scope): Device[] {
  if (scope.area === null) return home.devices;
  return memo(home, `in|${scope.area}`, () => home.devices.filter((d) => d.area === scope.area));
}

export function functionsIn(home: Home, scope: Scope): Kind[] {
  return memo(home, `fn|${scope.area}`, () => {
    const devs = devicesIn(home, scope);
    return KINDS.filter((k) => devs.some((d) => d.kind === k));
  });
}

/** The devices of a kind in a scope, groups left out. */
export function leavesOf(home: Home, scope: Scope, kind: Kind): Device[] {
  return memo(home, `lv|${scope.area}|${kind}`, () => devicesIn(home, scope).filter((d) => d.kind === kind && !d.members));
}

/** Home acts on the whole house: one target. A room lists All (when it has several), the user's groups, then each device. */
export function targetsOf(home: Home, scope: Scope, kind: Kind): Target[] {
  return memo(home, `tg|${scope.area}|${kind}`, () => targetsNow(home, scope, kind));
}

function targetsNow(home: Home, scope: Scope, kind: Kind): Target[] {
  const devs = devicesIn(home, scope).filter((d) => d.kind === kind);
  const single = leaves(devs);
  if (kind === "scene" || kind === "opening") return single.map((d) => ({ name: d.name, ids: [d.id] }));
  const all: Target = { name: `All ${single.length}`, ids: single.map((d) => d.id), all: true };
  if (scope.area === null) return [all];
  const groups = devs.filter((d) => d.members).map((d) => ({ name: d.name, ids: d.members!.filter((id) => single.some((s) => s.id === id)) }));
  // A group that covers the whole room is the same as All: shown once.
  return [...(single.length > 1 ? [all] : []), ...groups.filter((g) => g.ids.length > 0 && g.ids.length < single.length), ...single.map((d) => ({ name: d.name, ids: [d.id] }))];
}

/** A target's state: on when any of its devices is; value = the mean a user sees (lit lights only, every cover). */
export function stateOf(home: Home, ids: string[]): { on: number; count: number; value?: number; moving?: Device["moving"] } {
  return memo(home, `st|${ids.join(",")}`, () => stateNow(home, ids));
}

function stateNow(home: Home, ids: string[]): { on: number; count: number; value?: number; moving?: Device["moving"] } {
  const byId = memo(home, "byId", () => {
    const m: Record<string, Device> = {};
    for (const d of home.devices) m[d.id] = d;
    return m;
  });
  const devs = ids.map((id) => byId[id]).filter((d): d is Device => !!d);
  const lit = devs.filter((d) => d.on);
  const vals = (devs[0]?.kind === "light" && lit.length ? lit : devs).map((d) => d.value).filter((v): v is number => v !== undefined);
  return { on: devs.filter((d) => d.on).length, count: devs.length, moving: devs.find((d) => d.moving)?.moving, value: vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : undefined };
}

/** Kinds with a value the wheel can set, its step and bounds. */
export const SETTABLE: Partial<Record<Kind, { step: number; min: number; max: number }>> = {
  light: { step: 10, min: 0, max: 100 },
  cover: { step: 10, min: 0, max: 100 },
  climate: { step: 0.5, min: 7, max: 30 },
  media: { step: 5, min: 0, max: 100 },
};

// ---------- Navigation ----------

export type Level = "scope" | "function" | "target" | "set";
export type Nav = {
  level: Level;
  scope: number;
  fn: number;
  target: number;
  /** The value being set (level "set"). */
  value: number;
  /** A whole-house action waiting for an answer, until this time. */
  confirmUntil: number;
  /** The answer the wheel has selected: false = Yes (the default, so a second Start runs it), true = No. */
  confirmNo: boolean;
  /** A short message over the screen ("CANCELLED"), until this time. */
  flash: string;
  flashUntil: number;
  /** Last input, for the timeouts. */
  touched: number;
};
export type Input = "cw" | "ccw" | "ok" | "start" | "back";

export const START: Nav = { level: "scope", scope: 0, fn: 0, target: 0, value: 0, confirmUntil: 0, confirmNo: false, flash: "", flashUntil: 0, touched: 0 };
/** Long enough to turn the wheel to the other answer and press. */
export const CONFIRM_MS = 5000;
export const SET_IDLE_MS = 5000;
export const IDLE_MS = 30000;

const wrap = (i: number, n: number) => (n === 0 ? 0 : ((i % n) + n) % n);

/** Where the navigation stands, resolved against the current home (lists can shrink between reads). */
export function where(home: Home, nav: Nav) {
  const ss = scopes(home);
  const scope = ss[wrap(nav.scope, ss.length)];
  const fns = functionsIn(home, scope);
  const kind = fns[wrap(nav.fn, fns.length)] as Kind | undefined;
  const ts = kind ? targetsOf(home, scope, kind) : [];
  const target = ts[wrap(nav.target, ts.length)] as Target | undefined;
  return { scopes: ss, scope, fns, kind, targets: ts, target };
}

/** The action Start runs on what is shown. */
function act(home: Home, kind: Kind | undefined, ids: string[]): Command | undefined {
  if (!kind || ids.length === 0 || kind === "opening") return undefined;
  if (kind === "scene") return { type: "scene", ids };
  if (kind === "cover" && home.devices.some((d) => d.moving && ids.includes(d.id))) return { type: "stop", ids };
  const s = stateOf(home, ids);
  return { type: "power", kind, ids, on: s.on === 0 };
}

/** One input: the new navigation, and the command to send if any. */
export function step(home: Home, nav: Nav, input: Input, now: number): { nav: Nav; cmd?: Command; exit?: boolean } {
  const w = where(home, nav);
  const n: Nav = { ...nav, touched: now };
  const turn = input === "cw" ? 1 : input === "ccw" ? -1 : 0;
  const pending = nav.confirmUntil > now;

  const cancelled: Nav = { ...n, confirmUntil: 0, confirmNo: false, flash: "CANCELLED", flashUntil: now + 1200 };
  if (input === "back") {
    if (pending) return { nav: cancelled };
    if (nav.level === "set") return { nav: { ...n, level: w.targets.length === 1 ? "function" : "target" } };
    if (nav.level === "target") return { nav: { ...n, level: "function" } };
    if (nav.level === "function") return { nav: { ...n, level: "scope" } };
    return { nav: n, exit: true };
  }

  if (pending) {
    // A question on screen: the wheel moves between Yes and No; OK or Start confirms the selected answer.
    if (turn) return { nav: { ...n, confirmNo: !nav.confirmNo, confirmUntil: now + CONFIRM_MS } };
    if (nav.confirmNo) return { nav: cancelled };
    // A whole-house setting answered Yes: the value leaves now.
    if (nav.level === "set" && w.target && w.kind) {
      const back = w.targets.length === 1 ? "function" : "target";
      return { nav: { ...n, level: back, confirmUntil: 0, confirmNo: false }, cmd: { type: "set", kind: w.kind, ids: w.target.ids, value: nav.value } };
    }
    input = "start";
  }

  if (turn) {
    if (nav.level === "scope") return { nav: { ...n, scope: wrap(nav.scope + turn, w.scopes.length), fn: 0, target: 0 } };
    if (nav.level === "function") return { nav: { ...n, fn: wrap(nav.fn + turn, w.fns.length), target: 0 } };
    if (nav.level === "target") return { nav: { ...n, target: wrap(nav.target + turn, w.targets.length) } };
    const s = w.kind && SETTABLE[w.kind];
    if (!s) return { nav: n };
    return { nav: { ...n, value: Math.min(s.max, Math.max(s.min, nav.value + turn * s.step)) } };
  }

  // On a place, Start goes in like OK: a place shows no single device, so a press there never moves anything.
  if (input === "ok" || nav.level === "scope") {
    if (nav.level === "scope") return { nav: { ...n, level: "function", fn: 0, target: 0 } };
    if (nav.level === "function") {
      const into: Nav = { ...n, level: "target", target: 0 };
      return w.targets.length === 1 ? step(home, into, "ok", now) : { nav: into };
    }
    if (nav.level === "target") {
      if (!w.target || !w.kind) return { nav: n };
      if (!SETTABLE[w.kind]) return { nav: n, cmd: act(home, w.kind, w.target.ids) };
      const v = stateOf(home, w.target.ids).value ?? 0;
      return { nav: { ...n, level: "set", value: v } };
    }
    // level "set": send the value, back to the target
    if (!w.target || !w.kind) return { nav: n };
    const back = w.targets.length === 1 ? "function" : "target";
    // An unchanged value sends nothing: the shown value of several devices is their mean, and sending it back would
    // switch on every one that was off.
    if (nav.value === (stateOf(home, w.target.ids).value ?? 0)) return { nav: { ...n, level: back } };
    // On Home the value goes to every device of the kind in the house: asked first, like a whole-house Start.
    if (w.scope.area === null) return { nav: { ...n, confirmUntil: now + CONFIRM_MS, confirmNo: false } };
    return { nav: { ...n, level: back }, cmd: { type: "set", kind: w.kind, ids: w.target.ids, value: nav.value } };
  }

  // Start: the immediate action of the function or device shown.
  const ids = nav.level === "function" ? (w.kind ? targetsOf(home, w.scope, w.kind).find((t) => t.all)?.ids ?? w.targets.flatMap((t) => t.ids) : []) : w.target?.ids ?? [];
  const cmd = act(home, w.kind, ids);
  if (!cmd) return { nav: n };
  const wholeHouse = w.scope.area === null && cmd.type === "power";
  if (wholeHouse && !pending) return { nav: { ...n, confirmUntil: now + CONFIRM_MS, confirmNo: false } };
  return { nav: { ...n, confirmUntil: 0, confirmNo: false }, cmd };
}

/** Time passing: a pending confirmation expires, a setting left alone returns, an idle app goes back to Home. */
export function tick(nav: Nav, now: number): Nav {
  if (nav.confirmUntil && nav.confirmUntil <= now) return { ...nav, confirmUntil: 0, confirmNo: false, flash: "CANCELLED", flashUntil: now + 1200 };
  if (nav.level === "set" && now - nav.touched > SET_IDLE_MS) return { ...nav, level: "target" };
  if (nav.level !== "scope" && now - nav.touched > IDLE_MS) return { ...START, touched: now };
  if (nav.flash && nav.flashUntil <= now) return { ...nav, flash: "" };
  return nav;
}

/** What a whole-house Start or setting would do, in words for the screen ("CLOSE 5?", "SET 7 40%?"). */
export function question(home: Home, nav: Nav): string {
  const w = where(home, nav);
  if (!w.kind) return "";
  if (nav.level === "set" && w.target) {
    const unit = w.kind === "climate" ? "°" : "%";
    return `SET ${stateOf(home, w.target.ids).count} ${nav.value}${unit}?`;
  }
  const t = targetsOf(home, w.scope, w.kind)[0];
  const s = stateOf(home, t.ids);
  const on = s.on === 0;
  const verb = w.kind === "cover" ? (on ? "OPEN" : "CLOSE") : w.kind === "media" ? (on ? "PLAY" : "PAUSE") : on ? "ON" : "OFF";
  return `${verb} ${on ? s.count : s.on}?`; // the devices that will really change
}
