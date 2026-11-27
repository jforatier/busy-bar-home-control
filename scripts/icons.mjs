// The launcher icons (src/appmeta/icon_front_8x8.png, icon_back_11x11.png): the house of Home, drawn in scripts/art.mjs.
// Run by hand after a change: `node scripts/icons.mjs`; the PNGs are committed (the launcher reads them).
// Front: real materials, lit from the top right, binary alpha. Back: one grey, #888888, no shading.
// A light bulb was the other candidate: clearer at a glance but generic, and it speaks of lights only, while the app
// also runs shutters, heating, media and alerts.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { png } from "./sprites.mjs";
import { LAUNCHER } from "./art.mjs";

const dir = fileURLToPath(new URL("../src/appmeta/", import.meta.url));
writeFileSync(`${dir}icon_front_8x8.png`, png(LAUNCHER.front));
writeFileSync(`${dir}icon_back_11x11.png`, png(LAUNCHER.back));
