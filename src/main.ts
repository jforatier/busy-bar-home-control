// Entry point: the live home from Home Assistant when it is set up, else the demo home (specs/01).
import { device } from "@shared/device";
import manifest from "./appmeta/manifest.json";
import TEMPLATE from "./home.jinja?raw";
import { applyDemo, demoHome, demoTick } from "./demo.ts";
import { factSeconds, fetchWithin, homeFrom, linkFrom, linkHelp, linkLines, servicesFor, settingsFrom, templateRequest, type Link, type Settings } from "./ha.ts";
import { START, URGENT, WARNING_SHOW_MS, alertsOf, freshEvents, step, tick, touch, type Command, type Home, type HomeEvent, type Input, type Nav } from "./home.ts";
import { drawAs, sender } from "./display.ts";
import { back, front, moving, setFactSeconds, status, statusBack, welcome, type Overlay } from "./view.ts";

const APP = manifest.id;
drawAs(APP);
const showFront = sender();
const showBack = sender();
/** The back display follows once the wheel rests: building it costs more than the front, which must answer at once. */
const BACK_DELAY_MS = 120;
const report = (err: unknown) => console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);

/** Home Assistant answers on the local network in tens of ms; past this, it is not there. */
const TIMEOUT_MS = 5000;
const REFRESH_MS = 6000;
/** No re-read while the user is turning and pressing: reading the home blocks the engine for a few hundred ms. */
const QUIET_MS = 2500;
/** After a command, the next read waits for the devices to report their new state. */
const SETTLE_MS = 800;
/** How long a notification stays. */
const TOAST_MS = 3000;
/** With no home set up, the demo starts by itself after this wait (or at once on Start or OK). */
const WELCOME_MS = 8000;
/** After a failed first read, the next attempt comes by itself after this wait. */
const RETRY_MS = 30000;

function inputOf(e: BusyInputEvent): Input | undefined {
  // A clockwise turn (checked by hand) arrives with delta +1: next. A simulated `down` key arrives with delta -1.
  if (e.key === "encoder") return e.delta > 0 ? "cw" : "ccw";
  if (e.action !== "short") return undefined;
  return e.key;
}

/** The front before the home is shown: connecting, or what to fix. */
function message(title: string, sub: string, failed = false): void {
  showFront(() => status(title, sub, failed));
}

/** `load` gives null when Home Assistant's answer is the same as last time: nothing to parse, nothing to redraw. */
type Live = { send(cmd: Command): Promise<void>; load(): Promise<Home | null> };

class HttpError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

/** Runs a home on the bar until Back at the top level. With `live`, commands go to Home Assistant and the home is re-read. */
function run(home: Home, live?: Live): void {
  const started = Date.now();
  let nav: Nav = { ...START, touched: started };
  let reading = false;
  let lastInput = 0;
  let backTimer: ReturnType<typeof setTimeout> | undefined;
  let backKey = "";
  /** Alerts acknowledged by a press, and when each was first seen: urgent ones keep the screen until a press, warnings
   *  take it for a moment; all of them stay among Home's facts until resolved, then are forgotten (a new one shows again). */
  const acked: Record<string, true> = {};
  const firstSeen: Record<string, number> = {};
  /** Notifications waiting, the first one on screen until `toastUntil`. */
  const toasts: HomeEvent[] = [];
  let toastUntil = 0;
  let seen: Record<string, string> | null = null;

  const overlay = (now: number): Overlay => {
    const alerts = alertsOf(home);
    for (const id in acked) if (!alerts.some((x) => x.id === id)) delete acked[id];
    for (const id in firstSeen) if (!alerts.some((x) => x.id === id)) delete firstSeen[id];
    for (const x of alerts) firstSeen[x.id] ??= now;
    if (toasts.length && toastUntil <= now) {
      if (toastUntil) toasts.shift();
      toastUntil = toasts.length ? now + TOAST_MS : 0;
    }
    const shown = alerts.find((x) => !acked[x.id] && (URGENT.includes(x.kind) || now - firstSeen[x.id] < WARNING_SHOW_MS));
    return { alert: shown, toast: toastUntil > now ? toasts[0] : undefined };
  };
  /** New doorbell presses and followed automations become notifications. */
  const watch = () => {
    toasts.push(...freshEvents(seen, home.events));
    seen = {};
    for (const e of home.events ?? []) seen[e.id] = e.at;
  };

  const draw = () => {
    showFront(() => {
      const now = Date.now();
      return front(home, nav, now, !live, overlay(now), alertsOf(home));
    });
    // The back is redrawn when what it shows changes, not on every front frame (Home's facts move all the time).
    const o = overlay(Date.now());
    const key = `${home.rev}|${nav.level}|${nav.scope}|${nav.fn}|${nav.target}|${nav.value}|${nav.confirmUntil > 0}|${o.alert?.id ?? ""}`;
    if (key === backKey) return;
    backKey = key;
    // Cleared only while pending: clearing a timer that already fired logs an error in the bar's system log.
    if (backTimer !== undefined) clearTimeout(backTimer);
    backTimer = setTimeout(() => {
      backTimer = undefined;
      showBack(() => back(home, nav, overlay(Date.now())));
    }, BACK_DELAY_MS);
  };
  const flash = (text: string) => {
    nav = { ...nav, flash: text, flashUntil: Date.now() + 2000 };
    draw();
  };

  const refresh = (force = false) => {
    if (!live || reading || (!force && Date.now() - lastInput < QUIET_MS)) return;
    reading = true;
    live.load()
      .then((h) => {
        if (!h) return;
        home.areas = h.areas;
        home.devices = h.devices;
        home.alerts = h.alerts;
        home.events = h.events;
        home.armed = h.armed;
        touch(home);
        watch();
        draw();
      })
      .catch(() => flash("OFFLINE"))
      .then(() => {
        reading = false;
      });
  };

  watch();
  draw();
  let stopped = false;
  /** The clock: every 150 ms, time-driven changes are drawn (one draw stays in flight, the latest frame waits). */
  const beat = () => {
    if (stopped) return;
    const now = Date.now();
    if (!live) {
      const rev = home.rev;
      demoTick(home, now - started);
      if (home.rev !== rev) watch();
    }
    const next = tick(nav, now);
    const o = overlay(now);
    // Redraw when time changed the state, or when the screen moves on its own (alert, notification, Home's facts, a name).
    if (next !== nav || nav.confirmUntil > now || moving || o.alert || o.toast || home.rev !== drawnRev) {
      nav = next;
      drawnRev = home.rev;
      draw();
    }
    setTimeout(beat, 150);
  };
  setTimeout(beat, 150);
  const timers = [setInterval(() => refresh(), REFRESH_MS)];
  let drawnRev = home.rev;
  const unbind = listen("input", (e) => {
    const input = inputOf(e);
    if (!input) return;
    const now = Date.now();
    lastInput = now;
    const o = overlay(now);
    // An alert or a notification on screen takes the first press: it is acknowledged, nothing else happens.
    if (o.alert) {
      acked[o.alert.id] = true;
      draw();
      return;
    }
    if (o.toast) {
      toastUntil = now;
      draw();
      return;
    }
    const r = step(home, nav, input, now);
    nav = r.nav;
    if (r.cmd) {
      // Feedback before the answer: the screen shows the new state at once, the next read confirms or corrects it.
      applyDemo(home, r.cmd);
      if (live) live.send(r.cmd).catch(() => flash("FAILED")).then(() => setTimeout(() => refresh(true), SETTLE_MS));
    }
    if (r.exit) {
      stopped = true;
      for (const t of timers) clearInterval(t);
      // Not detached from inside the handler itself: the app would stop while this handler still runs.
      setTimeout(unbind, 0);
      return;
    }
    draw();
  });
}

/** No home set up: say so, offer the demo, and start it by itself so nobody is left on a setup screen. */
function offerDemo(): void {
  const until = Date.now() + WELCOME_MS;
  let done = false;
  const draw = () => {
    const els = welcome();
    showFront(() => els.filter((e) => e.display === "front"));
    showBack(() => els.filter((e) => e.display === "back"));
  };
  const go = () => {
    if (done) return;
    done = true;
    clearInterval(timer);
    // Detached outside the handler, then the demo attaches its own: one input handler at a time.
    setTimeout(() => {
      unbind();
      run(demoHome());
    }, 0);
  };
  const timer = setInterval(() => (Date.now() >= until ? go() : draw()), 150);
  const unbind = listen("input", (e) => {
    if (e.key === "back" && e.action === "short") {
      done = true;
      clearInterval(timer);
      setTimeout(unbind, 0);
    } else if ((e.key === "start" || e.key === "ok") && e.action === "short") go();
  });
  draw();
}

/** The live home: the template for reading, the services for commands. */
function liveFor(s: Settings): Live {
  let last = "";
  const headers = { Authorization: `Bearer ${s.token}`, "Content-Type": "application/json" };
  return {
    async load() {
      const { url, init } = templateRequest(s, TEMPLATE);
      const { status, body } = await fetchWithin(url, init, TIMEOUT_MS);
      if (status !== 200) throw new HttpError(status);
      // Most reads are the same answer: comparing two strings is cheap, parsing 9 KB on the bar's engine is not.
      if (body === last) return null;
      last = body;
      return homeFrom(body);
    },
    async send(cmd) {
      for (const [domain, service, data] of servicesFor(cmd)) {
        // The answer lists the changed states: read (within the limit) and dropped.
        const { status } = await fetchWithin(`${s.url}/api/services/${domain}/${service}`, { method: "POST", headers, body: JSON.stringify(data) }, TIMEOUT_MS);
        if (status !== 200) throw new HttpError(status);
      }
    },
  };
}

async function main(): Promise<void> {
  const stored = await device.AppsSettingsGet({ app_id: APP }).catch(() => undefined);
  const values = (stored as { values?: Record<string, unknown> } | undefined)?.values;
  setFactSeconds(factSeconds(values));
  const settings = settingsFrom(values);
  if (!settings) return offerDemo();
  // Drawn before any network call: until the first draw the firmware shows its own "Loading...".
  message("HOME", "connecting");
  const live = liveFor(settings);
  try {
    // The first read is never "the same as last time": it always gives a home.
    run((await live.load()) as Home, live);
  } catch (e) {
    const link: Link = e instanceof HttpError ? linkFrom(e.status, "") : { kind: "unreachable", detail: String(e) };
    const [title, sub] = linkLines(link);
    message(title, sub, true);
    showBack(() => statusBack(linkHelp(link, settings.url)));
    // Try again on Start/OK, and by itself: a bar that boots before Home Assistant (after a power cut) recovers alone.
    let done = false;
    const leave = (retry: boolean, byTimer = false) => {
      if (done) return;
      done = true;
      if (!byTimer) clearTimeout(timer);
      // Detached outside the handler (the app would stop inside it); the retry attaches its own handler.
      setTimeout(() => {
        unbind();
        if (retry) main().catch(report);
      }, 0);
    };
    const timer = setTimeout(() => leave(true, true), RETRY_MS);
    const unbind = listen("input", (ev) => {
      if (ev.action !== "short") return;
      if (ev.key === "back") leave(false);
      else if (ev.key === "start" || ev.key === "ok") leave(true);
    });
  }
}

main().catch(report);
