# BB Home Control

[![CI](https://github.com/jforatier/busy-bar-home-control/actions/workflows/ci.yml/badge.svg)](https://github.com/jforatier/busy-bar-home-control/actions/workflows/ci.yml) [![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

Your Home Assistant home on your [BUSY Bar](https://busy.app): what matters at a glance, every room on the wheel, alerts when it counts. One app for the whole home: **Home Control** shows it, runs its lights, shutters, climate, media, switches and scenes, and warns when something needs you. It talks straight to your Home Assistant on the local network: no cloud, no relay, no YAML.

![Home at rest, recorded on the bar: the house as it is now and the temperature inside, the weather in its garden, the lights on, a door open, the doorbell, a speaker playing, a plug on, the time to sunset on the sun's path](docs/media/home.gif)

![Eight screens of the front display: the living house, the weather in its garden, the time to sunset on the sun's path, the living room seen from inside, a lamp dimmed to 60 % with the wheel, a water leak alert, the question before switching off every light, the doorbell](docs/media/screens.png)

![The back display: a lamp's setting with its gauge and what each button does; Home and the rooms with their temperature and lights on](docs/media/back.png)

> **Version 1.0.0.** Facts at a glance, lights, shutters, climate, media, switches and scenes room by room, alerts and notifications, both displays, and a demo home. Install it from the BUSY Apps Catalog on your bar, or take the `.tgz` from [Releases](https://github.com/jforatier/busy-bar-home-control/releases). Changes are in [CHANGELOG.md](CHANGELOG.md); how it works and why is in [specs/](specs/00-index.md).

An independent app, not affiliated with or endorsed by Home Assistant, the Open Home Foundation or BUSY.

## What it does

- **At a glance**: at rest, the front tells the home one fact at a time, on a background tinted by the moment: your house drawn as it is now (lit windows, shutters, the chimney smoking while it heats) with the temperature inside, the weather in its garden, the lights on, a door open, the music playing, shutters still open after sunset, the time to sunset on the sun's path. Only what says something.
- **The wheel is a dimmer**: turn through Home and the rooms, each drawn from inside as it is now (its window on the sky, the shutter, the lamp, the music, the radiator), press to go in, and on a lamp the wheel sets its level; the screen fills up to it, OK sends it.
- **Start acts now**: on and off, open and close, play and pause, stop what moves; on a room, it goes in like OK. Anything on the whole house asks first, with Yes and No.
- **Alerts**: alarm, smoke, water leak, garage left open, low battery, the most serious first; a doorbell and the automations you choose show a notification.
- **Both sides**: the back display shows the list you are in, the rooms' temperatures, and a gauge while setting a value.
- **A demo home**: with nothing set up, the app opens a demo home by itself, so every screen can be tried without Home Assistant.

## Set up

1. In Home Assistant, open your profile → **Security** → **Long-lived access tokens** → **Create token**, and copy it. A dedicated, non-administrator Home Assistant user for the bar is safer ([specs/11](specs/11-security.md)).
2. In the app's settings (the bar's web interface or the BUSY app), enter Home Assistant's **address**, its IP (`192.168.1.20`; port 8123 is added, or give a full `https://…` address; the bar cannot resolve `homeassistant.local`), and **paste the token**.
3. Start **Home Control** on the bar. If something is wrong, the front says what (`NO HOME`, `REFUSED`) and the back explains it; Start tries again.

The app shows your areas' lights, covers, climate, media players, scenes, doors and windows, named as in Home Assistant; entities hidden there stay hidden. Shutters means every cover, garage doors and gates included: in a room or on the device, one press of Start opens or closes them. Two labels tune it, from Home Assistant:

| Label | Effect |
|---|---|
| `BUSY Bar` | adds what is not shown by default: a plug or any switch, an input boolean, a fan, a hidden entity; on a temperature sensor, it becomes the inside temperature |
| `BUSY Bar notify` | on an automation: each run shows a notification on the bar |

## Controls

| Button | Does |
|---|---|
| Wheel | choose (Home, a room, a function, a device), or set a value |
| OK | go in; open a setting; send it |
| Start/Pause | act now: on/off, open/close, play/pause; stop what moves; on a room, go in like OK |
| Back | cancel, or go up a level; leave the app from Home |

## Build and install

Requirements: a BUSY Bar connected over USB, **Node 24** (`.nvmrc`; the BUSY tools break on Node 26).

```sh
git clone https://github.com/jforatier/busy-bar-home-control
cd busy-bar-home-control
npm ci
npm test
npm run build         # dist/net.foratier.home-control.tgz (icons and animations are drawn at build)
npm run app:install   # on the BUSY Bar connected over USB
npm run app:run
```

**No BUSY Bar?** The official [BUSY Bar Emulator](https://github.com/busy-app/busybar-emulator) runs the bar's own firmware: start it, then `npx busy-cli app install --addr 127.0.0.1:8640` and `npx busy-cli app run --addr 127.0.0.1:8640`. With no settings, the demo home opens.

**Windows:** run the npm commands from PowerShell or cmd, not Git Bash (its `tar` can't package the app). `npm install` also patches a Windows path bug in `@busy-app/cli` 0.6.0 (`scripts/patch-busy-cli.mjs`).

**Changed the app icon?** The bar's app menu keeps the old icon until **Settings → System → Power → Restart device**.

The screenshots and the animation come from the demo home: `python scripts/shots.py` (bar on USB), then `python scripts/media.py` for the images above.

## Contributing

Bug reports and ideas are welcome: open an issue with one of the forms, and read [CONTRIBUTING.md](CONTRIBUTING.md) before a pull request. The app is entered in the BUSY Bar Apps Contest, whose rules require the entry to be the author's own work, so pull requests from outside are merged only after the results (mid-December 2026).

## Licence

[MIT](LICENSE). "Home Assistant" is a trademark of the Open Home Foundation, used here only to say what the app works with.
