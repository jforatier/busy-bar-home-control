# 20 — Catalog and contest

How the app gets into the [BUSY Apps Catalog](https://github.com/busy-app/busy-apps-catalog) and what the BUSY Bar Apps Hackathon asks.

Sources: the catalog's `CONTRIBUTING.md` and `TERMS.md`, the [official rules](https://busy.app/pages/terms-of-js-apps-contest). Re-read them before submitting: they can change.

## Dates (contest)

| When (UTC) | What |
|---|---|
| until 2026-12-07 23:59 | Entry period. The version judged is the one in the PR at the end |
| 2026-12-10 | The app must be **approved and published** to win |
| 2026-12-11 | Winners announced |

## How the catalog builds and checks an app

- Source in a **public GitHub repo**, pinned by a full 40-character `commit_sha`, with a `LICENSE` and a committed lockfile.
- Built by the catalog with `npm ci` (no install scripts) then `busy-cli build`, **offline, without secrets**: anything the build needs is in git.
- Automated checks, an AI review of code, texts and images, then a human moderator.
- Each `.js` file ≤ 250 KiB, archive ≤ 100 MB.

## Submission checklist

| Item | State |
|---|---|
| Public repo `jforatier/busy-bar-home-control` | done, CI passing |
| `LICENSE` (MIT) | done |
| `package-lock.json` committed | done |
| Manifest `id`, `name`, `version`, `api_version` | done, id `net.foratier.home-control` |
| Icons 8×8 front, 11×11 back | done (the house) |
| Builds from a clean copy with `npm ci --ignore-scripts` + `busy-cli build` | done (1.0.0) |
| Tested on the latest firmware (real bar, 1.5.1) and on 1.4.1 (the emulator), API 27.15.0; the emulator's `check` | done: every demo screen replayed on 1.4.1 and identical to the bar; 53 of 66 pass, none fails (6 can only be checked on the pull request, 7 do not apply) |
| Screenshots 72×16 (8) + back 160×80 (2), from the demo home only | done: `screenshots/`, rebuilt by `scripts/shots.py`; Home's glance first (`front-1` the living house, then the weather and the sun's path), then a room, the dimmer, an alert, the question, a notification |
| `catalog.json` + `CATALOG.md` (texts) | done |
| `CHANGELOG.md` `[1.0.0]` with Highlights, version in the manifest | done; tag `1.0.0`, GitHub release with the package |
| Fork of the catalog adding only `applications/net.foratier.home-control/manifest.yml` | done: [pull request #242](https://github.com/busy-app/busy-apps-catalog/pull/242), 1.0.0 |

## Contest specifics

- One category per app: **`smart-home`**.
- Criteria, unweighted: usefulness, originality, code quality, UX and ease of use, aesthetics. Judges are BUSY staff; likes and views don't count.
- The jury may not run Home Assistant: the app must show its value without one.
- Entering grants the organiser a broad non-exclusive licence on the app and its materials for the catalog and marketing; the code stays MIT.
- Rule 4.4a (the entry is the author's own work): outside pull requests are merged only after the results ([CONTRIBUTING.md](../CONTRIBUTING.md)).
