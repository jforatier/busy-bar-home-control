# Changelog

All notable changes to BB Home Control. The format follows [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/) and versions follow [Semantic Versioning 2.0.0](https://semver.org/), as the BUSY Bar platform does.

Each release opens with **Highlights**, written for people who use the app: they become the release notes in the BUSY Apps Catalog. The sections below them (Added, Changed, Deprecated, Removed, Fixed, Security) are the technical record.

## [Unreleased]

## [1.0.0] - 2026-11-29

### Highlights

- Your Home Assistant home on your BUSY Bar: the front tells what matters, one fact at a time (your house and the temperature inside, the weather, lights on, a door open, music playing, shutters open after sunset, the time to sunset), on backgrounds tinted by the moment.
- Home's recap is a living house: lit windows for the lights on, shutters down with yours, the door open, smoke from the chimney while the heating runs, the sun crossing the sky and the moon at night; with your home's name and the temperature inside.
- Each room is drawn from inside, as it is now: its window on the sky of the moment (sun, moon, stars), the shutter down or running, the lamp warming the room, a speaker playing, the radiator heating, the door open.
- The weather and the time to sunset are drawn in the same garden: rain splashing on the lawn, snow, stars and the moon, a heatwave's shimmer, the sun on its path.
- Pixel art made for the LEDs: filled, shaded icons in real materials, and everything that is on or happening moves, calmly (a lit bulb breathes, a speaker's waves travel, a shutter runs while it moves), with a quiet second motion beside short values (warm motes, notes).
- Run the house room by room with the bar's own controls: the wheel chooses and dims, OK goes in and sends, Start acts at once and stops what moves; anything on the whole house asks Yes or No first.
- Alarm, smoke, water leak, a garage left open and low batteries take the screen; the doorbell and the automations you choose show a notification.
- Both displays: the back shows the list you are in, each room's temperature and lights on, and a gauge while setting a value.
- Set up once with Home Assistant's address and a token, local only, no cloud; with nothing set up, a demo home opens so every screen can be tried.

### Added

- Connection errors say what to fix: unreachable address, token refused, other HTTP error, with the details on the back; every request gives up after 5 s; Start tries again, and the app retries by itself every 30 s. A bare address (`192.168.1.20`) gets Home Assistant's `http://` and port 8123.
- Demo home, shown when nothing is set up: four rooms, lights with a group, shutters, thermostat, speakers, scenes and doors, changed in memory.
- Navigation: Home and the rooms on the wheel, then the functions of the place, then its targets (All, groups, each device); OK goes in, opens a setting and sends it; Start/Pause acts at once; Back cancels or goes up. Whole-house actions ask first, a Start or a setting sent on Home alike, with Yes and No on pills: the wheel chooses, OK or Start confirms. OK on an unchanged setting sends nothing.
- Live home: with an address and a token set, the app reads the home from Home Assistant (lights, covers, climate, media, scenes, doors and windows by room; hidden and unavailable entities and the bar itself left out; a `BUSY Bar` label adds switches, input booleans, fans and hidden entities) and sends each command to it; the screen answers at once and the home is re-read after.
- Home at rest tells the home in facts, one after the other, each with an animated icon or scene: alerts holding, the house and the temperature inside, the weather outside, lights on, doors open, media playing, labelled switches on, shutters open after sunset, the time to sunset (to sunrise at night). Only what says something.
- Alerts: a triggered alarm, smoke, a garage left open, a leak, a low battery take the screen in that order with an animated icon; urgent ones until a press, warnings for 6 s; then they lead Home's facts until their cause is fixed.
- Notifications: a doorbell press or a run of an automation labelled `BUSY Bar notify` shows for 3 s.
- Start on a place (Home or a room) goes in like OK: nothing moves from a screen that shows no device.
- Full-colour look: a background tinted by context (sky by day or night, warm for lights, red for an alert) whose intensity follows how much the moment matters (a heatwave, an urgent alert, the doorbell are vivid); icons as filled objects in real materials (terracotta, oak, brass, glass) with hue-shifted ramps, off states as the same object in cool grey, a room seen from inside; labels in the context's colour, values in white.
- Transitions played by the bar itself, eased and soft (nothing goes black): the new screen slides in under a light shadow going in or coming back, Home's facts cross-fade, an alert opens from its icon; none on a wheel step.
- A setting for how long Home shows each fact: 5, 10, 15 (default) or 30 s.
- Everything on or happening moves, in calm loops played by the bar itself: a lit bulb and a plug's LED breathe, a speaker's waves travel, an open door and Home's window glow, a scene sparkles, the thermometer breathes, alerts have their own motion. A cover opening or closing shows its shutter travelling.
- Ambient loops beside a short value (warm motes, notes above the music), on Home's facts and the Lights and Media screens.
- The weather and the sun's path drawn in the house's garden: the sky of the forecast (sun and drifting clouds, rain splashing on the lawn, snow, stars and the moon, a heatwave's shimmer), and the time to sunset (`Sunset in 2h43`) on the sun's dotted path, or to sunrise at night.
- Home's recap tile: the house in its garden drawn in layers from the home (windows, shutters, door, chimney smoke from a heating thermostat, the sun or moon on its arc, a warm sky around sunrise and sunset), titled with the home's name (`zone.home`), with pictos for music, switches and the armed alarm.
- Names exactly as Home Assistant gives them, never rewritten; a long one slides wherever it shows on the front.
- With nothing set up, the app says so and opens the demo home by itself after 8 s (or at once on Start or OK); the back display tells how to set up.
- The demo home rings its doorbell after 20 s and has a leak from 45 s to 2 min.
- Pixel art generated at build (16x16 icons and their loops, 8x8 back icons in 16 greys), and a back display that lists the current level with the current line lit.

[Unreleased]: https://github.com/jforatier/busy-bar-home-control/compare/1.0.0...HEAD
[1.0.0]: https://github.com/jforatier/busy-bar-home-control/releases/tag/1.0.0
