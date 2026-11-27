"""Catalog screenshots from the demo home, on the bar (settings emptied for the run, restored in `finally`: no real home
is shown or touched). Writes screenshots/front-1..8.png (72x16) and back-1..2.png (160x80 greys, system icons included),
and records one cycle of Home's facts (5 s each) into .reel/ for the README's animation (scripts/media.py).

  python scripts/shots.py        # from the repo root, bar on USB, the app installed

The demo's own life sets the timing: the doorbell rings at 20 s, a leak runs from 45 s to 2 min.
Order: Home's glance first (house, weather, sun), then a room, the dimmer, an alert, the question, a notification.
"""
import base64, glob, json, os, subprocess, time
from PIL import Image

# BAR=http://127.0.0.1:8640 runs it on the official emulator; OUT=<folder> keeps screenshots/ untouched.
B = os.environ.get("BAR", "http://10.0.4.20") + "/api"
APP = "net.foratier.home-control"
OUT = os.environ.get("OUT", "screenshots")
REEL = ".reel"  # git-ignored frames, named by their time in ms


def curl(method, url, body=None):
    args = ["curl", "-s", "-m", "15", "-X", method, url]
    if body is not None:
        args += ["-H", "Content-Type: application/json", "--data-binary", "@-"]
    return subprocess.run(args, input=body.encode() if body else None, capture_output=True).stdout


def front():
    raw = base64.b64decode(curl("GET", f"{B}/screen?display=0"))
    rgb = bytearray(raw); rgb[0::3], rgb[2::3] = raw[2::3], raw[0::3]
    return Image.frombytes("RGB", (72, 16), bytes(rgb))


def back():
    raw = base64.b64decode(curl("GET", f"{B}/screen?display=1"))
    px = bytearray()
    for b in raw:
        px += bytes(((b & 15) * 17, (b >> 4) * 17))  # 2 px per byte, low nibble first
    return Image.frombytes("L", (160, 80), bytes(px))


def key(k, wait=1.1):
    curl("POST", f"{B}/input?key={k}")
    time.sleep(wait)


def save(im, name):
    im.save(os.path.join(OUT, name), optimize=True)
    print("wrote", name)


os.makedirs(OUT, exist_ok=True)
stored = json.loads(curl("GET", f"{B}/apps/settings?app_id={APP}"))
demo = {"version": stored["version"], "values": {**stored["values"], "ha_url": "", "ha_token": ""}}
try:
    curl("POST", f"{B}/apps/quit"); time.sleep(1)
    curl("PUT", f"{B}/apps/settings?app_id={APP}", json.dumps(demo))
    curl("POST", f"{B}/apps/launch?app_id={APP}"); time.sleep(6)
    key("start", 0.3)
    t0 = time.time()  # the demo's clock starts about here
    time.sleep(3.5)  # inputs sent while the demo starts are lost
    # 1. The living room seen from inside (a lamp on, the heating, the day's sky in the window), then its floor lamps
    #    on the wheel: Lights, All -> Floor lamps, the setting at 60 %.
    key("up", 1.3)  # up = a clockwise step
    save(front(), "front-4.png")
    for k in ("ok", "ok", "up", "ok"):
        key(k)
    time.sleep(0.6)
    save(front(), "front-5.png")
    time.sleep(0.4)
    save(back(), "back-1.png")
    # 2. Back to Home: its facts start with the living house.
    for k in ("back", "back", "back"):
        key(k, 0.8)
    key("down", 2.5)
    save(front(), "front-1.png")
    time.sleep(0.5)
    save(back(), "back-2.png")
    # 3. The doorbell at 20 s (a notification for 3 s; any press would acknowledge it, so none until it is captured).
    time.sleep(max(0, t0 + 21.5 - time.time()))
    save(front(), "front-8.png")
    time.sleep(max(0, t0 + 24 - time.time()))  # gone by itself
    # 4. The whole-house question: in Home's Lights, Start asks before switching every light.
    key("start", 1.0)  # Start on a place goes in, like OK
    key("start", 1.0)
    save(front(), "front-7.png")
    key("back", 1.0)  # cancels the question
    key("back", 1.0)  # up to Home
    # 5. The leak at 45 s (an urgent alert, after its round reveal).
    time.sleep(max(0, t0 + 48.5 - time.time()))
    save(front(), "front-6.png")
    # 6. One cycle of Home's facts, 5 s each, recorded from a fresh start: house, weather, lights, door, speaker,
    #    chargers, sunset (the doorbell comes over the speaker at 20 s).
    curl("POST", f"{B}/apps/quit"); time.sleep(1)
    curl("PUT", f"{B}/apps/settings?app_id={APP}", json.dumps({**demo, "values": {**demo["values"], "fact_seconds": "5"}}))
    curl("POST", f"{B}/apps/launch?app_id={APP}"); time.sleep(6)
    os.makedirs(REEL, exist_ok=True)
    for f in glob.glob(os.path.join(REEL, "*.png")):
        os.remove(f)
    key("start", 0)
    t0 = time.time()  # the first fact starts at this press
    frames = {}
    while time.time() - t0 < 36.5:
        t = time.time() - t0
        frames[t] = front()
        frames[t].save(os.path.join(REEL, f"{int(t * 1000):05d}.png"))
    # The middle of the 2nd and 7th facts; a capture can stall a few seconds, so say how far the nearest frame is.
    for name, mid in (("front-2.png", 7.5), ("front-3.png", 32.5)):
        t = min(frames, key=lambda x: abs(x - mid))
        print(f"{name}: frame at {t:.1f} s (wanted {mid} s)")
        save(frames[t], name)
finally:
    curl("POST", f"{B}/apps/quit"); time.sleep(1)
    curl("PUT", f"{B}/apps/settings?app_id={APP}", json.dumps({"version": stored["version"], "values": stored["values"]}))
    curl("POST", f"{B}/apps/launch?app_id={APP}")
    print("real settings restored, app relaunched")
