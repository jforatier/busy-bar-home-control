# 01 — Behaviour

What the app does today.

## Settings

Three fields in `src/appmeta/settings.json`, filled from the bar's web interface or the BUSY app:

| Field | Type | Content |
|---|---|---|
| `ha_url` | string, ≤ 64 | Home Assistant address with IP and port, e.g. `http://192.168.1.20:8123`. Spaces and trailing slashes are ignored |
| `ha_token` | string, ≤ 255, `sensitive` | A long-lived access token, created in Home Assistant: profile → Security → Long-lived access tokens. Tokens are about 180 characters |
| `fact_seconds` | enum 5, 10, 15, 30 (default 15) | How long Home shows each fact before the next one; also applies to the demo |

## Without settings: the demo home

With either field empty (or never set), the front shows the house, `No home set up`, `Demo` on an amber pill and `START`; the back says how to set up (the Home Assistant address and a long-lived access token, in the app settings). Start or OK opens the demo at once; with no press, it opens by itself after 8 s, so nobody is left on a setup screen. Back leaves. An error with settings filled (an unreachable address, a refused token) keeps its own screen: that is not "nothing set up".

The demo is a built-in home (`src/demo.ts`): Living room, Kitchen, Office, Bedroom; lights (one user group of three lamps), shutters, a thermostat, two speakers, three scenes without a room, two doors. Commands change it in memory, as Home Assistant would. The Home screen says `DEMO`.

## With settings: the live home

The app shows `HOME / connecting`, then reads the home through one template rendered by Home Assistant (`src/home.jinja`, `POST /api/template`): every area with its first temperature sensor, and every light, cover, climate, media player, scene and door/window sensor, the alerts, the followed events, the weather and the sun, as compact JSON (about 8.8 KB for a home of 54 devices). Left out: entities hidden in Home Assistant, unavailable ones, and the BUSY Bar itself (its Matter light would start a session and close the app). The label `BUSY Bar` adds what would be left out: labelled switches, input booleans and fans (as Switches, on and off with Start) and labelled hidden entities; everything else shows as without it. Names are shown exactly as Home Assistant gives them (`Den: Smart speaker - Living Nest`): the app never rewrites them, and a name too long for its place slides (front: facts, alerts, targets, settings, notifications; the back, with three times the width, cuts the rare name that does not fit). A name is changed in Home Assistant, where every screen of the home follows.

Commands go to Home Assistant's services (`light.turn_on` with `brightness_pct`, `cover.set_cover_position`, `cover.stop_cover`, `climate.set_temperature`, `media_player.volume_set`, `scene.turn_on`...). The screen shows the new state at once; the home is read again 0.8 s after a command, and every 6 s while nobody touches the bar; an answer identical to the last one is skipped without parsing (times are sent in minutes, so most answers are identical) (never while the user is turning or pressing: a read stalls the engine). A read that fails shows `OFFLINE` for 2 s and keeps the last home; a refused command shows `FAILED`. Every request gives up after 5 s (the bar's own wait on an absent host is about 110 s).

If the first read fails, the app shows what to fix:

| State | Title | Line | Meaning |
|---|---|---|---|
| Unreachable | NO HOME | check address | the request failed (wrong IP, Home Assistant down, a `.local` name) |
| Refused | REFUSED | check token | HTTP 401 or 403 |
| Other error | HA ERROR | HTTP <code> | any other status |

The front has two words, so the back says what happened and where to fix it (the address tried, or how to make a token). Start or OK tries again, and so does the app by itself every 30 s: a bar that starts before Home Assistant (after a power cut) recovers alone. Back leaves.

The address may be typed bare: `192.168.1.20` becomes `http://192.168.1.20:8123` (Home Assistant's scheme and port), `192.168.1.20:8124` keeps its port; an address with `http://` or `https://` is used as written.

## Navigation

Four levels (`src/home.ts`):

| Level | The wheel turns through | Front display |
|---|---|---|
| Place | Home, then each room that has a device | Home: its facts, below. A room: the room seen from inside as it is now ([02](02-design.md#a-room-seen-from-inside)), its name and temperature |
| Function | what the place has, in a fixed order: Lights, Shutters, Climate, Media, Switches, Scenes, Openings | the function's icon in its state and a summary (`1 ON`, `2 OPEN`, `19.5°`, `PLAYING`) |
| Target | Home: one target, the whole house. A room: All (when it has several), the user's groups that cover part of the room, then each device. A list of one is skipped | the target's name, its state on the right |
| Setting | the value: brightness or position by 10, temperature by 0.5°, volume by 5 | the screen fills behind the text up to the value, in a gradient of the kind's colour; two ticks at the top and bottom show the real value; `OK?` once it differs. OK on an unchanged value sends nothing; on Home, OK asks first (`All 7 to 40%?`, Yes or No on pills) |

| Control | Effect |
|---|---|
| OK | go in; on a target, open its setting; in a setting, send the value |
| Start/Pause | act now on what is shown: on/off, open/close, play/pause, run a scene; on a place, go in like OK (nothing is sent). On a Home function it first asks (`Close all 4?`, counting the devices that will change) with `Yes` and `No`, the selected one on a pill: the wheel moves between them, OK or Start confirms (Yes is selected first, so a second Start runs it); 5 s without an answer cancels |
| Back | cancel a pending question (`CANCELLED` over the dimmed screen, nothing sent), leave a setting, go up; at the top, leave the app |

A group and its members are never commanded together: "All" lists the devices themselves. A setting opens on the value the user sees (the mean of the lit lights; every shutter). A setting left 5 s untouched closes; after 30 s without input the app returns to Home.

## Alerts

Read with the home (`src/home.jinja`): a triggered alarm panel, a smoke, gas or carbon-monoxide sensor on, a garage door open (shown after 15 min, at once when an alarm panel is armed), a leak (moisture sensor on), a low battery (battery sensor on). Hidden entities are left out. The most urgent one covers the front: its animated 16x16 icon (a beacon sweeping, puffs rising to a smoke detector, a drop falling from a pipe, a garage door rolling up, a battery draining), the room in small, the word in bold (`ALARM`, `SMOKE`, `OPEN 25m`, `LEAK`, `BATTERY`) breathing in white, on a vivid red background (urgent) or a medium amber one (a warning); the back tells the device, the room, how long. An urgent alert (alarm, smoke, leak) stays until a press, which does nothing else; a warning (battery, garage while the alarm is off) stays 6 s. Every alert still holding then leads Home's facts in red. An alert ends when its cause is fixed, at the next read; it is then forgotten, so it shows again if it comes back.

## Notifications

Events read with the home: Home Assistant doorbells (`event` entities of class `doorbell`) and the automations labelled `BUSY Bar notify` (their last run; a label of its own, so following an automation never filters the devices). When one changes since the last read, a notification covers the front for 3 s: the doorbell as a swinging bell and `DOORBELL`, an automation as its name under `Automation`. The first read only learns the times. A press dismisses it. They arrive with the reads, so up to about 4 s late, and only while the app runs.

## Demo life

The demo home lives on its own so a visitor sees both: the doorbell rings 20 s after the app starts, and a leak under the kitchen sink holds from 45 s to 2 min.

## Home's facts

Home at rest shows one fact at a time: a 16x16 icon (for the house, the weather and the sun's path, a 32x16 scene of the same garden), a title in small, a value in bold, on its context's background; every 15 s by default (`fact_seconds`) the next one comes in with a cross-fade (`src/view.ts`, `facts`). The facts are computed once per minute or when the home changes. In order, and only when they say something:

| Fact | Title, value | When |
|---|---|---|
| Each alert holding | room, `BATTERY`… in red | always, first |
| The house (recap) | the home's name (Home Assistant's `zone.home`, else `Home`; the demo's is `My home`), the temperature inside: the sensor labelled `BUSY Bar` (the home's own average, say), else the median of the rooms' temperatures (a garden or garage area does not drag it down). The picture is the house as the home is now ([02](02-design.md#the-living-house)) | always; the temperature only once at least half the rooms seen reporting in this run do (while Home Assistant restarts, its sensors come back one by one) |
| Outside | the weather word (`Some sun`, `Rain`, `Clear night`…, short enough to sit beside the scene), `2.1°` (the scene and the word already say outside, as on any weather widget); from 30° `Heatwave` on a vivid background; at night a sunny or partly cloudy forecast reads `Clear night`, under the moon. The picture is the house's garden under that sky ([02](02-design.md#the-garden-under-the-weather-and-the-sun)) | when Home Assistant has a weather entity (its default forecast) |
| Lights | the lamp's name or `Lights`, `2 ON` | when some are on |
| Doors and windows | the name or `Doors, windows`, `OPEN` | when some are open |
| Media | the player's name (or `2 players`), `PLAYING` | when one plays |
| Switches | the switch's name and `ON`, or `Switches` and `2 ON` (a plug icon) | when a labelled switch, input boolean or fan is on |
| Shutters | `After sunset`, `4 OPEN` | when some are open after sunset |
| Daylight | `Sunset in`, `2h43` (`23 min` in the last hour); at night `Sunrise in`, `5h40`. The picture is the sun on its dotted path over the garden, or the moon | when Home Assistant has `sun.sun` |

The sun's times are formatted by Home Assistant in local time; the app counts down from the read. A thermostat heating is read from its `hvac_action`.

## Look

Backgrounds, icons, their loops, ambient loops and transitions: [02 — Design](02-design.md).

## Back display

A title (`Home Control`, the place, or `place - function`) and the list of the current level, five lines with an 8x8 icon, the name and the state, the current line lit; `n/total` when the list is longer. In a setting: the target, the value, a gauge and the controls. The back is redrawn 0.12 s after what it shows changes (the home, the level, the selection, an alert), never on the front's own motion: the front answers each step on its own.

## Text

Names are folded to ASCII (the bar's fonts lack accents), measured from per-character widths generated at build, and cut with a full stop to fit; the bold name of a target slides when it is too long (rest 1.5 s, 24 px/s, rest 1 s), under a mask that keeps the icon clean. A last word that repeats an earlier one is dropped (Home Assistant appends a sensor's class: `Capteur porte Porte` shows as `Capteur porte`).
