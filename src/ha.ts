// Home Assistant access: the pure parts (address, request, what an answer means), tested in scripts/ha.test.mjs.
// Answers must stay small: the app heap is a few hundred KiB, and reading a large body (the full /api/states of a
// big home is several hundred KB) restarts the bar. So the app asks Home Assistant for compact lists through
// /api/template and never reads /api/states whole (specs/04).
import type { Alert, AlertKind, Area, Command, Device, Home, HomeEvent, Kind } from "./home.ts";

export type Settings = { url: string; token: string };

/** What the connection check found, in the order the user fixes them. */
export type Link =
  | { kind: "setup" }
  | { kind: "unreachable"; detail: string }
  | { kind: "refused" }
  | { kind: "error"; status: number }
  | { kind: "ok"; areas: number };

/** Reads the two settings, trimmed; the address loses any trailing slash. */
export function settingsFrom(values: Record<string, unknown> | undefined): Settings | null {
  let url = String(values?.ha_url ?? "").trim().replace(/\/+$/, "");
  // A bare address (`192.168.1.20`, `192.168.1.20:8123`) is what people type: Home Assistant's own scheme and port.
  if (url && !/^https?:\/\//i.test(url)) url = `http://${url}${/:\d+$/.test(url) ? "" : ":8123"}`;
  const token = String(values?.ha_token ?? "").trim();
  return url && token ? { url, token } : null;
}

/** How long Home shows each fact, in seconds: the setting when it is one of its options, else 15. */
export function factSeconds(values: Record<string, unknown> | undefined): number {
  const s = Number(values?.fact_seconds);
  return [5, 10, 15, 30].includes(s) ? s : 15;
}

/** The request for a template rendered by Home Assistant. */
export function templateRequest(s: Settings, template: string): { url: string; init: RequestInit } {
  return {
    url: `${s.url}/api/template`,
    init: {
      method: "POST",
      headers: { Authorization: `Bearer ${s.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ template }),
    },
  };
}

/** Turns the answer to the area-count template into a link state. */
export function linkFrom(status: number, body: string): Link {
  if (status === 401 || status === 403) return { kind: "refused" };
  if (status !== 200) return { kind: "error", status };
  const areas = Number.parseInt(body, 10);
  return { kind: "ok", areas: Number.isFinite(areas) ? areas : 0 };
}

/** The two lines the front display shows for a link state (ASCII: the bar's fonts have no accents). */
export function linkLines(link: Link): [string, string] {
  switch (link.kind) {
    case "setup":
      return ["SET UP", "in app settings"];
    case "unreachable":
      return ["NO HOME", "check address"];
    case "refused":
      return ["REFUSED", "check token"];
    case "error":
      return ["HA ERROR", `HTTP ${link.status}`];
    case "ok":
      return ["HOME OK", `${link.areas} areas`];
  }
}

/** The back display's explanation of a failed link: what happened and where to fix it (the front has two words). */
export function linkHelp(link: Link, url: string): string[] {
  const why =
    link.kind === "refused" ? ["Home Assistant refused the token.", "Create a long-lived access token", "and paste it in the app settings."]
    : link.kind === "error" ? [`Home Assistant answered HTTP ${link.status}.`, "Check the address in the app settings."]
    : ["No answer from Home Assistant at", url, "Check its IP and port in the app settings."];
  return [...why, "Start: try again (also every 30 s)"];
}

// ---------- The live home ----------

/** One row of the template's answer (src/home.jinja). */
type Row = [string, Kind, string, boolean, number | null, number | null, string[] | null, string, "opening" | "closing" | "heating" | false];

type AlertRow = [AlertKind, string, string, string, number];
type EventRow = [string, string, string, boolean];

/** The template's answer as a home. Throws on anything that is not the expected shape. */
export function homeFrom(body: string, now = Date.now()): Home {
  const [rawAreas, rows, alertRows, eventRows, armed, w, sun, inside, heating, name] = JSON.parse(body) as [[string, string, number | null][], Row[], AlertRow[]?, EventRow[]?, boolean?, ([string, number | null] | null)?, ([boolean, string, number, string, number] | null)?, (number | null)?, boolean?, (string | null)?];
  const areas: Area[] = rawAreas.map(([id, name, temp]) => ({ id, name, temp: temp ?? undefined }));
  const devices: Device[] = rows.map(([id, kind, area, on, value, current, members, name, doing]) => ({
    id, kind, area, on,
    name, // as Home Assistant names it: a long name slides on the screen, the app never rewrites it
    value: value ?? undefined,
    current: current ?? undefined,
    members: members ?? undefined,
    moving: doing === "opening" || doing === "closing" ? doing : undefined,
    heating: doing === "heating" || undefined,
  }));
  const alerts: Alert[] = (alertRows ?? []).map(([kind, id, name, area, minutes]) => ({ kind, id, area, since: minutes * 60, name }));
  const events: HomeEvent[] = (eventRows ?? []).map(([id, name, at, doorbell]) => ({ id, name, at, doorbell }));
  return {
    areas, devices, alerts, events, armed: !!armed,
    weather: w ? { state: w[0], temp: w[1] ?? undefined } : undefined,
    sun: sun ? { up: sun[0], set: sun[1], setAt: now + sun[2] * 60000, rise: sun[3], riseAt: now + sun[4] * 60000 } : undefined,
    inside: inside ?? undefined,
    heating: !!heating,
    name: name || undefined,
  };
}

/** The Home Assistant service calls for a command: [domain, service, data]. */
export function servicesFor(cmd: Command): [string, string, Record<string, unknown>][] {
  const entity_id = cmd.ids;
  if (cmd.type === "scene") return [["scene", "turn_on", { entity_id }]];
  if (cmd.type === "stop") return [["cover", "stop_cover", { entity_id }]];
  const k = cmd.kind;
  if (cmd.type === "power") {
    if (k === "light") return [["light", cmd.on ? "turn_on" : "turn_off", { entity_id }]];
    if (k === "cover") return [["cover", cmd.on ? "open_cover" : "close_cover", { entity_id }]];
    if (k === "climate") return [["climate", cmd.on ? "turn_on" : "turn_off", { entity_id }]];
    if (k === "media") return [["media_player", cmd.on ? "media_play" : "media_pause", { entity_id }]];
    // Switches, input booleans and fans together: the generic service turns each on or off in its own domain.
    if (k === "switch") return [["homeassistant", cmd.on ? "turn_on" : "turn_off", { entity_id }]];
    return [];
  }
  if (k === "light") return [cmd.value > 0 ? ["light", "turn_on", { entity_id, brightness_pct: cmd.value }] : ["light", "turn_off", { entity_id }]];
  if (k === "cover") return [["cover", "set_cover_position", { entity_id, position: cmd.value }]];
  if (k === "climate") return [["climate", "set_temperature", { entity_id, temperature: cmd.value }]];
  if (k === "media") return [["media_player", "volume_set", { entity_id, volume_level: cmd.value / 100 }]];
  return [];
}

/** A fetch that gives up after `ms`: the bar's own wait on an absent host is about 110 s. */
export function fetchWithin(url: string, init: RequestInit, ms: number): Promise<{ status: number; body: string }> {
  // The limit covers the body too: a body that stalls (Wi-Fi lost mid-answer) would otherwise leave the app
  // waiting forever, and a home that is never read again.
  return new Promise((resolve, reject) => {
    let late = false; // a timer that already fired must not be cleared: the bar logs that as an error
    const t = setTimeout(() => { late = true; reject(new Error("timeout")); }, ms);
    const stop = () => { if (!late) clearTimeout(t); };
    fetch(url, init)
      .then((r) => r.text().then((body) => ({ status: r.status, body })))
      .then((a) => { stop(); resolve(a); }, (e) => { stop(); reject(e); });
  });
}
