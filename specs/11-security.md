# 11 — Security

## What the app talks to

- The bar's local API (`http://localhost/api/`), within the endpoints allowed to apps.
- The Home Assistant address the user entered, on the local network, with the user's token. Nothing else: no cloud, no analytics, no third-party server.
- What it asks of Home Assistant: one template render to read the home, and service calls on the entities it shows (lights, covers, climate, media players, scenes, and the switches, input booleans and fans the user labelled `BUSY Bar`, through `homeassistant.turn_on`/`turn_off`), only after a press. It never calls a service on an entity it does not show; anything sent to the whole house (a Start or a setting on Home) asks Yes or No first, and a setting left unchanged sends nothing. Alerts and notifications are read only: acknowledging one changes nothing in Home Assistant.

## The token

- A Home Assistant long-lived access token carries the rights of the user who created it. If that user is an administrator, the token can do anything an administrator can. The setup text advises creating a dedicated, non-administrator Home Assistant user for the bar.
- It is stored by the bar's firmware in the app's settings, in a `sensitive` field (masked in the settings page). The app never logs it, never draws it, and sends it only in the `Authorization` header to the address the user entered.
- The user revokes it at any time from Home Assistant (profile → Security).

## Accepted risks

- **Plain HTTP on the local network**: Home Assistant usually serves HTTP on the LAN, so the token travels unencrypted between the bar and Home Assistant. Anyone able to sniff that network could read it. An `https://` address works when the user's Home Assistant offers one.
- **Whoever can open the bar's settings page** can replace the address. The bar's own access settings protect that page.
- **Over USB, the bar's API returns the settings in clear**, token included (`GET /api/apps/settings`): the mask is only in the settings page. Physical access to the bar is trusted, as for any of its settings.

## Last audit

2026-11-27, version 1.0.0: every network call reviewed (the bar's API, and Home Assistant's template and service endpoints at the user's address only, each with a 5 s limit); the token only in the `Authorization` header, never logged or drawn; no dependency shipped with a known vulnerability (`npm audit --omit=dev`: 0). No finding beyond the accepted risks above.
