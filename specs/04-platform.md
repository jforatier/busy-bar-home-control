# 04 — Platform

Facts the app relies on, checked on a real BUSY Bar (firmware 1.5.1, HTTP API 27.16.0) against Home Assistant 2026.11. The manifest asks for API 27.15.0 (firmware 1.4.1), the lowest it needs: every screen of the demo home was replayed on the official emulator's 1.4.1 firmware and matched the bar.

## BUSY Bar and the smart home

- **Matter** shows the bar to a home (Apple Home, Google Home, Alexa, SmartThings, Home Assistant) as one smart light with two states: on while a BUSY or CUSTOM session runs, off otherwise. Homes use it as a trigger (dim the lights when BUSY starts), a condition, or an action (start BUSY from a button). See the [BUSY smart home docs](https://docs.busy.app/bar/smart-home).
- **Apps cannot reach Matter**: the bar's `smart_home/*` endpoints are not on the list of endpoints a JavaScript app may call (the firmware's `applications_js/AGENTS.md`). An app's only link to it is starting a BUSY session (`PUT busy`), which turns the Matter light on.
- The official Home Assistant integration (`busy-app/busy-hacs`) works the other way round: Home Assistant drives the bar over its Wi-Fi API. It is not an app and does not need this one.

## Reaching Home Assistant from an app

- **The BUSY Bar is in the home**: a bar paired over Matter is a light in Home Assistant (device manufacturer `Flipper FZCO`, model `BUSY Bar`). Turning it on starts a BUSY session, which closes any app: the template leaves it out by model.
- **Local HTTP works**: `fetch("http://<ip>:8123/api/…")` from the app answers in **27–47 ms** on the local network (Internet HTTPS takes about 1.7 s per call). The `Authorization: Bearer <token>` header and POST bodies pass.
- **`.local` names do not resolve** on the bar (`TypeError: no mDNS listener`), so the address is an IP.
- **Large answers restart the bar**: reading Home Assistant's full `/api/states` (435 KB for a home of 938 entities) into the app's heap rebooted the bar. The app therefore asks for compact text through `POST /api/template`, rendered by Home Assistant: all lights of that home as `entity=state;` came to 615 bytes.
- `GET /api/states/<entity_id>` returns one entity (about 400 bytes), fine for a single device.

## Settings

- Fields are filled from the bar's web interface or the BUSY app; apps read them with `device.AppsSettingsGet({ app_id })` at start and cannot write them.
- A `sensitive` string field is masked in the settings page; strings hold up to 255 characters, enough for a Home Assistant token.

- A request is limited to 5 s for its whole answer, body included: a limit on the headers alone lets a body that stalls (the Wi-Fi lost mid-answer) hold the app forever, and the home would never be read again.
- After a power cut or a restart, the bar relaunches the app before its Wi-Fi is connected (about 16 s): the first read fails, and the error screen tries again by itself.

## Display, input, engine

- The engine is slow: one list line of the back display (icon, name fitted, state) costs about 10 ms to build, and a draw answers in 90-250 ms. The app therefore caches what derives from the home per revision, reuses unchanged element objects (the sender skips them unserialized), builds only the five visible lines, and draws the front before the back, each with its own sender: a wheel step changes the front in about 0.25 s, measured from the PC (input request to a changed capture).
- Reading the live home (about 9 KB) takes 0.4-0.9 s end to end (Home Assistant renders the template in about 0.35 s) and stalls input and draws meanwhile (draws waited up to 1.2 s, frames stopped up to 2.2 s), hence no read while the user is active, a read every 6 s at most, and an unchanged answer skipped by a string comparison.
- **Startup**: the firmware shows its own `Loading...` for about 4.5 s before the app's first draw (a 105 KB script; cutting it to 90 KB gained about 0.5 s, so most of the wait is the engine's own start).
- **An app draws at about 4 frames per second at best**: a draw answers in 110-200 ms whatever its size, plus the frame's build. A slide of 0.3-0.5 s therefore shows 2-3 uneven jumps; Home's facts change with a dim and a cut instead. A clock at 50 ms driving draws back to back was followed once by a reboot of the bar (not reproduced; the 150 ms clock ran stable): the app keeps 150 ms.
- The engine (JerryScript) has no `String.prototype.normalize`: calling it throws, so accents are folded from a table; its `toUpperCase` leaves accented letters unchanged, so the table lists both cases.
- A wheel step reaches the app as `{ key: "encoder", delta }`: a clockwise turn has `delta: 1` (the app's "next"), checked by hand. A simulated `down` key (`POST /api/input?key=down`) arrives with `delta: -1`, a counter-clockwise step; lists loop, so a test with simulated keys still reaches every item, backwards.

- **The front is a full-colour screen**: an `image` element shows a PNG from the app's `images/` (72x16 backgrounds, 16x16 icons with binary alpha) and an `animation` element plays a `.anim` from `animations/`, smoothly, without the app redrawing. Swapping an image's path costs about 80 ms a draw, like a text change: cheaper than XPM data. `scripts/sprites.mjs` writes the `.anim` files itself (format `bicycle1` of the firmware's `scripts/seq2anim.py`, argb8888, every frame a key frame with raw pixels, about 1 KB a 16x16 frame); the bar plays them as written.
- A one-shot full-screen `.anim` (72x16, `loop: false`, over the new screen) plays as a smooth transition at 20-25 frames per second, and **partial alpha is blended** (a shadow at alpha 150, a background fading from 255 to 0). The bar applies a draw's elements in order, so the transition leads the draw and the removed elements are parked before the new ones are drawn: otherwise a capture catches an old text beside the new screen; the bar does not replay an animation whose path stays the same, even sent with another section, so each transition exists as two identical files and the app alternates them.

The BUSY Bar facts shared with every app (72×16 front, 160×80 back in 16 greys, fonts and their rows, `z_index`, the slow engine, input events) apply as described in the firmware's `applications_js/AGENTS.md`.
