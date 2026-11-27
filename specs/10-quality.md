# 10 — Quality

## Code map

| Path | Role |
|---|---|
| `src/main.ts` | Entry point: reads the settings, runs the demo home or the link check, turns input into steps |
| `src/home.ts` | Pure model and navigation: places, functions, targets, `step` (one input → new state + command), `tick` (timeouts) |
| `src/demo.ts` | The demo home and how a command changes it |
| `src/view.ts` | Pure rendering: state → front and back elements, text fitting |
| `src/display.ts` | Display senders, one per display: only what changed, one draw in flight, removed elements parked off-screen |
| `src/home.jinja` | The template Home Assistant renders into the compact home (bundled as text) |
| `src/ha.ts` | Home Assistant: settings, template request, link states, the answer → home, names cleaned, commands → service calls, fetch with a timeout |
| `scripts/art.mjs` | The pixel art as code: every 16x16 icon and its loop, the scenes (the living house, the garden under the weather and the sun), the ambient loops, the shading, the back's 8x8 icons and 16 greys, the launcher icons |
| `scripts/sprites.mjs` | Writes the art at build, test and typecheck, all git-ignored: `src/images/` (16x16 icons, 72x16 backgrounds per context and intensity, pills, badge), `src/animations/` (icon loops and screen transitions, `.anim` written by its own encoder), `src/sprites.gen.ts` (8x8 back icons as XPM, font widths, asset lists) |
| `scripts/icons.mjs` | The launcher icons (rows in `scripts/art.mjs`); run by hand, writes the committed `src/appmeta/icon_front_8x8.png` and `icon_back_11x11.png` |
| `scripts/sprites.test.mjs` | The PNG and `.anim` encoders; the art's sizes, ambient boxes, kept alpha and back greys |
| `scripts/home.test.mjs` | Navigation and rendering tests on the demo home |
| `src/appmeta/` | Manifest, settings schema, launcher icons (the house of Home, 8x8 colour and 11x11 grey) |
| `shared/device.ts` | The bar's API client (`@busy-app/busy-lib`) |
| `scripts/ha.test.mjs` | Tests of `src/ha.ts` (`node --test`; Node 24 strips the types) |
| `scripts/changelog.mjs` | `CHANGELOG.md` checker: format, versions match `package.json` and the manifest |
| `scripts/patch-busy-cli.mjs` | Postinstall fix for `@busy-app/cli` font maps on Windows |
| `scripts/shots.py`, `scripts/media.py` | The catalog screenshots, captured on the bar from the demo home (`screenshots/`), and the README images and social preview drawn from them (`docs/media/`); Python with Pillow, run by hand |
| `catalog.json`, `CATALOG.md` | The catalog texts: category, short description, changelog, description |
| `.github/` | CI, tag-driven release, Dependabot, issue forms, pull request template |
| `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md` | Community files |

## Conventions

- TypeScript, small functions, a comment only for the *why*. Pure logic in `src/ha.ts` with a test.
- Display text in printable ASCII: the bar's fonts lack accents.
- Every Home Assistant answer stays small ([04](04-platform.md)).

## Checks

```sh
npm test            # unit tests
npm run changelog   # CHANGELOG.md format and versions
npm run build       # busy-cli build, as the catalog runs it
npm run typecheck
```

CI runs the same on every push to `main` and every pull request. A tag equal to the manifest version publishes a release with the package attached.
