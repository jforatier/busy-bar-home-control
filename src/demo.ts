// The demo home: what the app shows with no Home Assistant set up, and the tests' fixture (specs/01).
// Four rooms, every kind of device, one user group, a scene without a room; commands change it in memory.
// It also lives on its own (demoTick): a doorbell, then a leak.
import { touch, type Command, type Device, type Home } from "./home.ts";

export function demoHome(now = Date.now()): Home {
  const d = (id: string, kind: Device["kind"], name: string, area: string, on: boolean, extra: Partial<Device> = {}): Device => ({ id, kind, name, area, on, ...extra });
  return {
    areas: [
      { id: "living", name: "Living room", temp: 19.5 },
      { id: "kitchen", name: "Kitchen", temp: 20 },
      { id: "office", name: "Office", temp: 17 },
      { id: "bedroom", name: "Bedroom", temp: 18 },
    ],
    devices: [
      d("l.floor", "light", "Floor lamps", "living", true, { members: ["l.lamp", "l.shelf", "l.tv"] }),
      d("l.lamp", "light", "Lamp", "living", true, { value: 60 }),
      d("l.shelf", "light", "Shelf lamp", "living", false, { value: 0 }),
      d("l.tv", "light", "TV lamp", "living", false, { value: 0 }),
      d("l.ceiling", "light", "Ceiling", "living", false, { value: 0 }),
      d("c.bay", "cover", "Bay window", "living", true, { value: 100 }),
      d("c.gable", "cover", "Gable window", "living", true, { value: 100 }),
      d("t.living", "climate", "Thermostat", "living", true, { value: 20, current: 19.5, heating: true }),
      d("m.living", "media", "Speaker", "living", false, { value: 30 }),
      d("l.kitchen", "light", "Ceiling", "kitchen", true, { value: 100 }),
      d("c.kitchen", "cover", "Window", "kitchen", true, { value: 100 }),
      d("o.patio", "opening", "Patio door", "kitchen", true),
      d("l.desk", "light", "Desk lamp", "office", false, { value: 0 }),
      d("c.office", "cover", "Shutter", "office", true, { value: 100 }),
      d("m.office", "media", "Speaker", "office", true, { value: 25 }),
      d("p.desk", "switch", "Desk chargers", "office", true),
      d("l.bed1", "light", "Bedside left", "bedroom", false, { value: 0 }),
      d("l.bed2", "light", "Bedside right", "bedroom", false, { value: 0 }),
      d("c.bedroom", "cover", "Shutter", "bedroom", false, { value: 0 }),
      d("o.front", "opening", "Front door", "", false),
      d("s.movie", "scene", "Movie", "", false),
      d("s.dinner", "scene", "Dinner", "", false),
      d("s.night", "scene", "Good night", "", false),
    ],
    alerts: [],
    weather: { state: "partlycloudy", temp: 6 },
    name: "My home", // short enough to sit beside the scene and a picto
    heating: true, // the thermostat is below its target: the chimney smokes
    sun: { up: true, set: "17:05", setAt: now + 2 * 3600e3 + 16 * 60e3, rise: "08:10", riseAt: now + 17 * 3600e3 },
    events: [{ id: "e.doorbell", name: "Doorbell", at: "", doorbell: true }],
  };
}

/** A demo cover runs for this long after a command, so its moving icon shows; then it is where it was sent. */
export const DEMO_TRAVEL_MS = 8000;
const arrives: Record<string, number> = {};

/** Applies a command to the demo home, as Home Assistant would. */
export function applyDemo(home: Home, cmd: Command, now = Date.now()): void {
  for (const dev of home.devices) {
    if (!cmd.ids.includes(dev.id)) continue;
    if (cmd.type === "stop") dev.moving = undefined;
    else if (cmd.type === "power") {
      dev.on = cmd.on;
      if (dev.kind === "light") dev.value = cmd.on ? dev.value || 100 : 0;
      if (dev.kind === "cover") {
        dev.value = cmd.on ? 100 : 0;
        dev.moving = cmd.on ? "opening" : "closing";
        arrives[dev.id] = now + DEMO_TRAVEL_MS;
      }
    } else if (cmd.type === "set") {
      dev.value = cmd.value;
      if (dev.kind === "light" || dev.kind === "cover") dev.on = cmd.value > 0;
    }
  }
  // A group is on when any member is.
  for (const g of home.devices) if (g.members) g.on = home.devices.some((x) => g.members!.includes(x.id) && x.on);
  touch(home);
}

/** The demo's own life, so a visitor sees a notification and an alert without a real home:
 *  the doorbell rings after 20 s, a leak starts under the kitchen sink after 45 s and stops after 2 min. */
export function demoTick(home: Home, elapsedMs: number, now = Date.now()): void {
  for (const dev of home.devices)
    if (dev.moving && now >= (arrives[dev.id] ?? 0)) {
      dev.moving = undefined;
      touch(home);
    }
  const s = elapsedMs / 1000;
  const bell = s >= 20 ? "rang" : "";
  const leak = s >= 45 && s < 120;
  const events = home.events ?? [];
  const hadLeak = (home.alerts ?? []).length > 0;
  if ((events[0]?.at ?? "") === bell && hadLeak === leak) return;
  home.events = [{ id: "e.doorbell", name: "Doorbell", at: bell, doorbell: true }];
  home.alerts = leak ? [{ id: "a.leak", kind: "leak", name: "Under the sink", area: "kitchen", since: Math.round(s - 45) }] : [];
  touch(home);
}
