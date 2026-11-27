import { test } from "node:test";
import assert from "node:assert/strict";
import { START, CONFIRM_MS, IDLE_MS, SET_IDLE_MS, scopes, functionsIn, targetsOf, step, tick, where, question } from "../src/home.ts";
import { demoHome, applyDemo } from "../src/demo.ts";
import { fit, width, ascii, frame } from "../src/view.ts";

/** Plays inputs from a navigation state, applying commands to the home like the app does. */
function play(home, inputs, nav = START, t0 = 1000) {
  let now = t0;
  const cmds = [];
  for (const i of inputs) {
    now += 100;
    const r = step(home, nav, i, now);
    nav = r.nav;
    if (r.cmd) { cmds.push(r.cmd); applyDemo(home, r.cmd); }
    if (r.exit) cmds.push("exit");
  }
  return { nav, cmds, now };
}

test("scopes: Home first, then the rooms that have devices", () => {
  const home = demoHome();
  assert.deepEqual(scopes(home).map((s) => s.name), ["Home", "Living room", "Kitchen", "Office", "Bedroom"]);
});

test("functions keep a fixed order and only what the scope has", () => {
  const home = demoHome();
  const [, living, kitchen] = scopes(home);
  assert.deepEqual(functionsIn(home, living), ["light", "cover", "climate", "media"]);
  assert.deepEqual(functionsIn(home, kitchen), ["light", "cover", "opening"]);
});

test("a room lists All, its partial groups, then each device; Home has one target", () => {
  const home = demoHome();
  const [all, living] = scopes(home);
  assert.deepEqual(targetsOf(home, living, "light").map((t) => t.name), ["All 4", "Floor lamps", "Lamp", "Shelf lamp", "TV lamp", "Ceiling"]);
  assert.deepEqual(targetsOf(home, living, "light")[1].ids, ["l.lamp", "l.shelf", "l.tv"]);
  const homeLights = targetsOf(home, all, "light");
  assert.equal(homeLights.length, 1);
  assert.ok(!homeLights[0].ids.includes("l.floor"), "a group is never commanded with its members");
});

test("the floor lamps at 40 %: living room, OK, OK, wheel to the group, OK, wheel, OK", () => {
  const home = demoHome();
  // The setting opens on 60 %, the lamp that is lit: what the user sees, not a mean with the dark ones.
  const { nav, cmds } = play(home, ["cw", "ok", "ok", "cw", "ok", "ccw", "ccw", "ok"]);
  assert.equal(cmds.length, 1);
  assert.deepEqual(cmds[0], { type: "set", kind: "light", ids: ["l.lamp", "l.shelf", "l.tv"], value: 40 });
  assert.equal(nav.level, "target");
  assert.ok(home.devices.filter((d) => cmds[0].ids.includes(d.id)).every((d) => d.value === 40 && d.on));
});

test("OK on an unchanged setting sends nothing: the dark lamps of a group stay off", () => {
  const home = demoHome();
  const { nav, cmds } = play(home, ["cw", "ok", "ok", "cw", "ok", "ok"]);
  assert.equal(cmds.length, 0);
  assert.equal(nav.level, "target");
  assert.equal(home.devices.find((d) => d.id === "l.shelf").on, false);
});

test("a single target skips its list and opens the setting", () => {
  const home = demoHome();
  // Office (3rd room), Shutters (2nd function): one shutter
  const { nav } = play(home, ["cw", "cw", "cw", "ok", "cw", "ok"]);
  assert.equal(where(home, nav).scope.name, "Office");
  assert.equal(nav.level, "set");
  assert.equal(nav.value, 100);
  const back = step(home, nav, "back", 99999).nav;
  assert.equal(back.level, "function", "Back from a skipped list goes up to the function");
});

test("Start acts now in a room: the living-room lights all go off", () => {
  const home = demoHome();
  const { cmds } = play(home, ["cw", "ok", "start"]);
  assert.equal(cmds[0].type, "power");
  assert.equal(cmds[0].on, false);
});

test("whole house: Start asks, a second Start runs it", () => {
  const home = demoHome();
  const first = play(home, ["ok", "cw", "start"]); // Home, Shutters, Start
  assert.equal(first.cmds.length, 0);
  assert.ok(first.nav.confirmUntil > first.now);
  assert.equal(question(home, first.nav), "CLOSE 4?");
  const second = step(home, first.nav, "start", first.now + 500);
  assert.equal(second.cmd.type, "power");
  assert.equal(second.cmd.on, false);
});

test("whole house: the wheel moves to No, OK then cancels; back to Yes, OK runs it", () => {
  const home = demoHome();
  const first = play(home, ["ok", "cw", "start"]);
  const no = step(home, first.nav, "cw", first.now + 200);
  assert.equal(no.nav.confirmNo, true);
  assert.ok(no.nav.confirmUntil > first.now + 200, "turning keeps the question open");
  const cancelled = step(home, no.nav, "ok", first.now + 400);
  assert.equal(cancelled.cmd, undefined);
  assert.equal(cancelled.nav.flash, "CANCELLED");
  const yes = step(home, no.nav, "ccw", first.now + 400);
  const run = step(home, yes.nav, "ok", first.now + 600);
  assert.equal(run.cmd.type, "power");
  assert.equal(run.nav.level, first.nav.level, "OK confirms the question, it does not open the function");
});

test("whole house: the question shows its answers as pills", () => {
  const home = demoHome();
  const first = play(home, ["ok", "cw", "start"]);
  const els = front(home, first.nav, first.now + 100, true);
  assert.deepEqual(els.filter((e) => e.type === "text").map((e) => e.text), ["Close all 4?", "Yes", "No"]);
  assert.equal(els.find((e) => e.id === "f.p").path, "images/pill_cover_Yes.png");
});

test("whole house: Back or waiting cancels, nothing is sent", () => {
  const home = demoHome();
  const first = play(home, ["ok", "cw", "start"]);
  const back = step(home, first.nav, "back", first.now + 500);
  assert.equal(back.cmd, undefined);
  assert.equal(back.nav.flash, "CANCELLED");
  assert.equal(back.nav.level, "function", "Back cancels the question without leaving the screen");
  const waited = tick(first.nav, first.now + CONFIRM_MS + 1);
  assert.equal(waited.confirmUntil, 0);
  assert.equal(waited.flash, "CANCELLED");
});

test("timeouts: a setting returns after 5 s, the app returns Home after 30 s", () => {
  const home = demoHome();
  const { nav, now } = play(home, ["cw", "cw", "cw", "ok", "cw", "ok"]);
  assert.equal(tick(nav, now + SET_IDLE_MS + 1).level, "target");
  const idle = tick({ ...nav, level: "function" }, now + IDLE_MS + 1);
  assert.equal(idle.level, "scope");
  assert.equal(idle.scope, 0);
});

test("Back at the top leaves the app", () => {
  assert.deepEqual(play(demoHome(), ["back"]).cmds, ["exit"]);
});

test("texts fit their place and stay ASCII", () => {
  assert.equal(width("Shelf lamp", "bold"), 60);
  assert.equal(ascii("Entrée - Salle de Bain"), "Entree - Salle de Bain");
  assert.equal(ascii("Volet fenêtre ÉTÉ Œuf"), "Volet fenetre ETE OEuf", "both cases come from the table, not toUpperCase");
  const cut = fit("Bedroom ceiling light", "bold", 53);
  assert.ok(width(cut, "bold") <= 53 && cut.endsWith("."));
});

test("every screen of the demo draws, with unique ids, on both displays", () => {
  const home = demoHome();
  let nav = START;
  const seen = new Set();
  for (const i of ["cw", "ok", "cw", "ok", "cw", "ok", "cw", "back", "back", "back", "ok", "cw", "start"]) {
    nav = step(home, nav, i, 2000).nav;
    const els = frame(home, nav, 2000, true);
    const ids = els.map((e) => e.id);
    assert.equal(new Set(ids).size, ids.length, `duplicate id at ${nav.level}`);
    assert.ok(els.some((e) => e.display === "front") && els.some((e) => e.display === "back"));
    for (const e of els) if (e.type === "text") assert.match(e.text, /^[\x20-\x7E°]*$/);
    seen.add(nav.level);
  }
  assert.deepEqual([...seen].sort(), ["function", "scope", "set", "target"]);
});

test("Start on a moving shutter stops it", () => {
  const home = demoHome();
  home.devices.find((d) => d.id === "c.office").moving = "closing";
  // Office (3 steps), Shutters
  const { cmds } = play(home, ["cw", "cw", "cw", "ok", "cw", "start"]);
  assert.deepEqual(cmds[0], { type: "stop", ids: ["c.office"] });
});

import { alertsOf, isWarning, freshEvents, GARAGE_AFTER_S, touch } from "../src/home.ts";
import { marquee, front, skyOf } from "../src/view.ts";
import { demoTick } from "../src/demo.ts";

test("alerts: most urgent first; a garage waits 15 min unless the alarm is armed", () => {
  const a = (kind, since = 0) => ({ id: kind, kind, name: kind, area: "", since });
  const home = { areas: [], devices: [], alerts: [a("battery"), a("garage", 60), a("smoke"), a("alarm")] };
  assert.deepEqual(alertsOf(home).map((x) => x.kind), ["alarm", "smoke", "battery"]);
  home.alerts.push(a("garage", GARAGE_AFTER_S));
  assert.deepEqual(alertsOf(home).map((x) => x.kind), ["alarm", "smoke", "garage", "garage", "battery"].filter((k, i) => k !== "garage" || i === 2));
  assert.equal(isWarning(a("garage"), false), true);
  assert.equal(isWarning(a("garage"), true), false, "armed: a garage left open is an alert");
  assert.equal(isWarning(a("battery"), true), true);
});

test("notifications: only a changed time on an event already seen", () => {
  const ev = (at) => [{ id: "e", name: "Doorbell", at, doorbell: true }];
  assert.deepEqual(freshEvents(null, ev("1")), [], "the first look only learns");
  assert.deepEqual(freshEvents({ e: "1" }, ev("1")), []);
  assert.equal(freshEvents({ e: "1" }, ev("2")).length, 1);
  assert.deepEqual(freshEvents({ e: "1" }, ev("")), [], "an empty time is not an event");
});

test("Start on a place goes in like OK and sends nothing (a room, Home)", () => {
  for (const keys of [["cw", "start"], ["start"]]) {
    const r = play(demoHome(), keys);
    assert.equal(r.cmds.length, 0);
    assert.equal(r.nav.level, "function");
    assert.equal(r.nav.confirmUntil, 0);
  }
});

test("demo life: the doorbell rings at 20 s, a leak runs from 45 s to 2 min", () => {
  const home = demoHome();
  const seen = { "e.doorbell": "" };
  demoTick(home, 10000);
  assert.equal(freshEvents(seen, home.events).length, 0);
  demoTick(home, 21000);
  assert.equal(freshEvents(seen, home.events).length, 1);
  demoTick(home, 50000);
  assert.equal(alertsOf(home)[0].kind, "leak");
  demoTick(home, 125000);
  assert.equal(alertsOf(home).length, 0);
});

test("a demo shutter runs for a while: the front shows it closing, then it stops", () => {
  const home = demoHome();
  // Office (3 steps), Shutters, Start: close
  const { nav } = play(home, ["cw", "cw", "cw", "ok", "cw", "start"]);
  const office = home.devices.find((d) => d.id === "c.office");
  assert.equal(office.moving, "closing");
  const path = () => front(home, nav, 2000, true).find((e) => e.id === "f.a" || e.id === "f.i").path;
  assert.equal(path(), "animations/coverClosing.anim");
  demoTick(home, 0, Date.now() + 9000);
  assert.equal(office.moving, undefined);
  assert.equal(path(), "images/cover4.png");
});

test("weather and sun: the garden of the house under the sky, the sun on its path", () => {
  const now = 1_000_000;
  const home = demoHome(now);
  const land = (state, temp, at = now) => {
    home.weather = { state, temp };
    touch(home);
    return facts(home, at, []).find((f) => f.title !== "My home").land.sky;
  };
  assert.equal(land("rainy", 6), "wx_rain");
  assert.equal(land("sunny", 34), "wx_heat");
  const night = home.sun.setAt + 3 * 3600_000;
  assert.equal(land("partlycloudy", 6, night), "wx_night", "a clear sky at night is the moon");
  assert.equal(land("clear-night", 3, night), "wx_night");
  assert.equal(land("snowy", -2, night), "wx_snow_night", "a covered sky at night: the day's scene in the dark");
  const sun = (at) => facts(home, at, []).find((f) => f.icon === "sun");
  const day = sun(now);
  assert.deepEqual([day.title, day.value, day.land.sky, day.land.ground, day.land.sun.up], ["Sunset in", "2h16", "sn_sky_late", "lv_ground_day", true]);
  assert.ok(day.land.path > 8 && day.land.path < 16, "past noon, the path mostly run");
  const golden = sun(home.sun.setAt - 23 * 60_000);
  assert.deepEqual([golden.value, golden.land.sky, golden.land.ground], ["23 min", "sn_sky_dusk", "sn_ground_dusk"]);
  const dark = sun(night);
  assert.deepEqual([dark.title, dark.land.sky, dark.land.sun.up, dark.land.path], ["Sunrise in", "sn_sky_night", false, undefined]);
  // Drawn: background, sky, path, sun, ground, then the words at x 34.
  touch(home);
  const f = front(home, START, 6 * 15_000 + 1000, true).filter((e) => e.id !== "f.t"); // the 7th fact of 7: the sun (no cross-fade)
  assert.deepEqual(f.map((e) => e.id), ["f.bg", "f.sky", "f.path", "f.sun", "f.gnd", "f.s", "f.b"]);
  assert.ok(/^images\/sn_path_\d+\.png$/.test(f[2].path) && f[3].path === "animations/lv_sun.anim");
  assert.deepEqual([f[5].text, f[5].x, f[6].x], ["Sunset in", 34, 34]);
});

test("the recap: the house as the home is now, its sky from the sun", () => {
  const now = 1_000_000;
  const home = demoHome(now);
  const r = () => facts({ ...home, rev: Math.random() }, now, []).find((f) => f.scene);
  // Demo: 2 lights on, the bedroom shutter closed, the patio door open, the thermostat heating, a speaker, a plug on.
  assert.deepEqual({ ...r().scene, frac: undefined }, { sky: "day", up: true, frac: undefined, lights: 2, covers: "some", door: true, heating: true, pictos: ["media", "switch"] });
  for (const d of home.devices) if (d.kind === "cover") d.on = true;
  assert.equal(r().scene.covers, 0);
  for (const d of home.devices) if (d.kind === "cover") d.on = false;
  assert.equal(r().scene.covers, "all");
  // Sunset at 17:05, sunrise at 08:10: 45 min each side is the golden hour; at night the moon runs from set to rise.
  const at = (ms) => skyOf(home, ms);
  assert.equal(at(home.sun.setAt - 30 * 60_000).sky, "dusk");
  assert.deepEqual(at(home.sun.setAt - 3 * 3600_000).sky, "day");
  const night = { ...home, sun: { ...home.sun, up: false } };
  assert.equal(skyOf(night, home.sun.setAt + 3 * 3600_000).sky, "night");
  assert.equal(skyOf(night, home.sun.setAt + 20 * 60_000).up, false, "the moon, though the sky is still warm");
  const els = front(home, START, 70 * 15_000 + 1000, true); // the 1st fact of 7: the recap
  assert.ok(els.some((e) => e.path === "animations/lv_sky_day.anim") && els.some((e) => e.path === "animations/lv_smoke.anim"));
  assert.equal(els.find((e) => e.id === "f.s").text, "My home");
  const pictos = (e) => e.filter((x) => x.id.startsWith("f.p") && x.x === 65).map((x) => [x.path, x.y]);
  // "My home" (30 px) fits beside the scene without sliding, but not before a top picto: one picto, beside the value.
  assert.deepEqual(pictos(els), [["images/p_media.png", 8]]);
  const short = front({ ...home, name: "Home", rev: 1234 }, START, 70 * 15_000 + 1000, true);
  assert.deepEqual(pictos(short), [["images/p_media.png", 8], ["images/p_switch.png", 1]]);
});

import { roomOf } from "../src/view.ts";
test("a room: seen from inside, as it is now", () => {
  const now = 1_000_000;
  const home = demoHome(now);
  const scope = (area) => scopes(home).find((s) => s.area === area);
  const at = (area, rev) => roomOf({ ...home, rev }, scope(area), now);
  // Living room: one lamp at 60 %, shutters open, its own thermostat heating. Office: off, music, chargers on.
  assert.deepEqual({ ...at("living", 1), frac: undefined }, { sky: "day", up: true, frac: undefined, lights: 2, covers: 0, moving: undefined, media: false, door: false, heating: true, pictos: [] });
  assert.deepEqual([at("office", 2).lights, at("office", 2).media, at("office", 2).pictos], [0, true, ["switch"]]);
  assert.deepEqual([at("bedroom", 3).covers, at("kitchen", 3).door], ["all", true]);
  // A room without a thermostat follows the home's heating (one central thermostat).
  assert.equal(at("kitchen", 4).heating, true);
  assert.equal(roomOf({ ...home, heating: false, rev: 5 }, scope("kitchen"), now).heating, false);
  home.devices.find((d) => d.id === "l.lamp").value = 30;
  assert.equal(at("living", 6).lights, 1, "a dim lamp: the softer light");
  // On the bar: the room lit by the lamp, the sky and the sun through the window, the heating; no "1 on".
  const i = scopes(home).findIndex((s) => s.area === "living");
  const els = front({ ...home, rev: 7 }, { ...START, scope: i, touched: now }, now, true);
  const paths = els.filter((e) => e.x > -1000 && e.path).map((e) => e.path);
  for (const p of ["images/bg_warm1.png", "animations/rm_sky_day.anim", "animations/rm_sun.anim", "images/rm_room_day_1.png", "animations/rm_lamp.anim", "animations/rm_heat.anim"]) assert.ok(paths.includes(p), p);
  assert.deepEqual(els.filter((e) => e.type === "text" && e.x > -1000).map((e) => [e.text, e.x]), [["Living room", 34], ["19.5°", 34]]);
  // The bedroom with its shutter closed by day: no sky behind it, the room dim.
  const b = scopes(home).findIndex((s) => s.area === "bedroom");
  const bed = front({ ...home, rev: 8 }, { ...START, scope: b, touched: now }, now, true).filter((e) => e.x > -1000).map((e) => e.path);
  assert.ok(bed.includes("images/rm_room_night_0.png") && bed.includes("images/rm_shut_all_day.png") && !bed.includes("animations/rm_sky_day.anim"));
});

import { moving } from "../src/view.ts";
test("a notification asks for redraws: it ends on its own, the screen must follow", () => {
  const home = demoHome();
  const els = front(home, START, 1000, true, { toast: { id: "e.doorbell", name: "Doorbell", at: "rang", doorbell: true } });
  assert.ok(els.some((e) => e.text === "DOORBELL"));
  assert.equal(moving, true);
});

test("a long name slides, then rests; a short one stays", () => {
  assert.equal(marquee(40, 53, 5000), 0);
  assert.equal(marquee(80, 53, 1000), 0, "rests first");
  assert.ok(marquee(80, 53, 2000) > 0);
  assert.equal(marquee(80, 53, 1500 + (27 / 24) * 1000 + 500), 27, "rests at the end");
});

test("the alert takes the front: a vivid red background, its loop played by the firmware, the place", () => {
  const home = demoHome();
  demoTick(home, 50000);
  const els = front(home, START, 1000, true, { alert: alertsOf(home)[0] });
  const t = els.filter((e) => e.type === "text").map((e) => e.text);
  assert.deepEqual(t, ["Kitchen", "LEAK"]);
  assert.equal(els.find((e) => e.id === "f.bg").path, "images/bg_alert3.png");
  const a = els.find((e) => e.id === "f.a");
  assert.deepEqual([a.path, a.loop], ["animations/leak.anim", true]);
});

import { facts } from "../src/view.ts";

test("Home's facts: the house, outside, then only what is not the quiet default", () => {
  const now = 1_000_000;
  const home = demoHome(now);
  const titles = facts(home, now, [], true).map((f) => `${f.title}|${f.value}`);
  assert.deepEqual(titles, ["My home|18.8°", "Some sun|6°", "Lights|2 ON", "Patio door|OPEN", "Speaker|PLAYING", "Desk chargers|ON", "Sunset in|2h16"]);
  // Everything off and closed, after sunset: the lights and doors disappear, open shutters become a reminder.
  for (const d of home.devices) if (d.kind !== "cover") d.on = false;
  home.rev = 99;
  const night = facts(home, home.sun.setAt + 60_000, [], false).map((f) => `${f.title}|${f.value}`);
  assert.deepEqual(night, ["My home|18.8°", "Clear night|6°", "After sunset|4 OPEN", "Sunrise in|14h43"]);
});

test("alerts lead Home's facts, on their alert background", () => {
  const home = demoHome(0);
  const f = facts(home, 0, [{ id: "b", kind: "battery", name: "Window sensor", area: "office", since: 9 }]);
  assert.deepEqual([f[0].title, f[0].value, f[0].ctx], ["Office", "BATTERY", "warning"]);
});

test("a heatwave gets its own words and the vivid background", () => {
  const home = demoHome(0);
  home.weather = { ...home.weather, temp: 34 };
  const w = facts(home, 0, [])[1];
  assert.deepEqual([w.title, w.value, w.ctx, w.level], ["Heatwave", "34°", "heat", 3]);
});

import { welcome } from "../src/view.ts";

test("no home set up: the front offers the demo on a pill, the back tells how to set up", () => {
  const els = welcome();
  const front = els.filter((e) => e.display === "front").map((e) => e.text).filter(Boolean);
  assert.deepEqual(front, ["No home set up", "Demo", "START"]);
  assert.equal(els.find((e) => e.id === "f.p").path, "images/pill_warm_Demo.png");
  assert.ok(els.filter((e) => e.display === "back").some((e) => /access token/.test(e.text)));
  for (const e of els) if (e.type === "text") assert.ok(width(e.text, e.font) <= (e.display === "back" ? 144 : 72), e.text);
  assert.ok(19 + width("Demo", "small") + 6 + 2 <= 71 - width("START", "small"), "the pill and START do not touch");
});

import { moveBetween } from "../src/view.ts";

test("transitions: in going deeper, out coming back, iris for an alert, a cross-fade between facts; none on a wheel step", () => {
  assert.equal(moveBetween("fact", "fact", 0, 0), "fade");
  assert.equal(moveBetween("fact", "nav", 0, 1), "in");
  assert.equal(moveBetween("nav", "nav", 1, 2), "in");
  assert.equal(moveBetween("nav", "nav", 2, 1), "out");
  assert.equal(moveBetween("nav", "fact", 1, 0), "out");
  assert.equal(moveBetween("fact", "alert", 0, 0), "iris");
  assert.equal(moveBetween("alert", "fact", 0, 0), "fade");
  assert.equal(moveBetween("nav", "nav", 1, 1), undefined, "a wheel step answers at once");
  assert.equal(moveBetween("fact", "nav", 0, 0), undefined, "turning from Home to a room");
});

test("transitions: OK from Home plays the wipe in once, then stays the same element (never re-sent)", () => {
  const home = demoHome();
  front(home, START, 1000, true);
  const nav = step(home, START, "ok", 1100).nav;
  const a = front(home, nav, 1200, true).find((e) => e.id === "f.t");
  assert.match(a.path, /^animations\/t_in_[ab]\.anim$/);
  assert.equal(a.loop, false);
  assert.equal(front(home, nav, 1400, true).find((e) => e.id === "f.t"), a);
  const back = step(home, nav, "back", 1500).nav;
  const b = front(home, back, 1600, true).find((e) => e.id === "f.t");
  assert.match(b.path, /^animations\/t_out_[ab]\.anim$/);
  assert.notEqual(b.path.slice(-6), a.path.slice(-6), "the copy alternates so the bar replays it");
});

test("transitions: the next fact cross-fades from the old fact's background", () => {
  const home = demoHome(0);
  const els0 = front(home, START, 1000, true);
  const bg0 = els0.find((e) => e.id === "f.bg").path.slice(10, -4);
  const t = front(home, START, 1000 + 15100, true).find((e) => e.id === "f.t");
  assert.match(t.path, new RegExp(`^animations/t_fade_${bg0}_[ab]\.anim$`));
});

import { insideTemp } from "../src/view.ts";

test("inside is the chosen sensor, else the rooms' median", () => {
  const areas = (...t) => t.map((temp, i) => ({ id: `a${i}`, name: `A${i}`, temp }));
  assert.equal(insideTemp({ areas: areas(20, 21, 1.3), devices: [] }), 20); // a garden area does not drag it down
  assert.equal(insideTemp({ areas: areas(20, 22, undefined), devices: [] }), 21);
  assert.equal(insideTemp({ areas: areas(20, 1), devices: [], inside: 20.9 }), 20.9);
  assert.equal(insideTemp({ areas: areas(undefined), devices: [] }), undefined);
  // Home Assistant restarting: 1 room of the 3 seen so far reports; no inside rather than a wrong one.
  assert.equal(insideTemp({ areas: areas(0.7, undefined, undefined), devices: [] }), undefined);
  assert.equal(insideTemp({ areas: areas(20, 0.7, undefined), devices: [] }), 10.35);
});

test("a whole-house setting asks first: Yes sends it, No sends nothing", () => {
  // Home, Lights (the list of one target, All, is skipped: the setting opens), one step up, OK: the question; then Yes.
  let home = demoHome();
  let r = play(home, ["ok", "ok", "cw", "ok"]);
  assert.equal(r.cmds.length, 0);
  assert.ok(r.nav.confirmUntil > 0);
  assert.match(question(home, r.nav), /^SET \d+ \d+%\?$/);
  const yes = play(home, ["ok"], r.nav, 2000);
  assert.equal(yes.cmds.length, 1);
  assert.equal(yes.cmds[0].type, "set");
  assert.equal(yes.nav.level, "function");
  // The wheel to No, then OK: nothing leaves.
  home = demoHome();
  r = play(home, ["ok", "ok", "cw", "ok", "cw", "ok"]);
  assert.equal(r.cmds.length, 0);
  assert.equal(r.nav.confirmUntil, 0);
});
