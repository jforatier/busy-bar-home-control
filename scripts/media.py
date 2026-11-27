"""The README's images and the repository's social preview, from the catalog screenshots (scripts/shots.py first).

  python scripts/media.py        # from the repo root; needs Pillow

Writes docs/media/screens.png (the eight front screenshots as LED dots), docs/media/back.png (back-1 and back-2),
docs/media/home.gif (one cycle of Home's facts, from the frames shots.py records in .reel/, at their real pace) and
docs/media/social-preview.png (1280x640). The headline font is a system one (Segoe UI or Arial bold).
"""
import glob, os
from PIL import Image, ImageDraw, ImageFont

BG, OFF = (12, 12, 16), (26, 26, 32)
OUT = "docs/media"


def leds(img, k):
    """An image as LED dots, k px per pixel."""
    img = img.convert("RGB")
    out = Image.new("RGB", (img.width * k, img.height * k), BG)
    d = ImageDraw.Draw(out)
    for y in range(img.height):
        for x in range(img.width):
            c = img.getpixel((x, y))
            d.rectangle([x * k, y * k, x * k + k - 2, y * k + k - 2], fill=c if sum(c) > 24 else OFF)
    return out


def font(size):
    for name in ("segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


def shot(name):
    return Image.open(os.path.join("screenshots", name))


os.makedirs(OUT, exist_ok=True)
fronts = [leds(shot(f"front-{i}.png"), 8) for i in range(1, 9)]
gap = 16
screens = Image.new("RGB", (fronts[0].width + 2 * gap, len(fronts) * (fronts[0].height + gap) + gap), BG)
for i, f in enumerate(fronts):
    screens.paste(f, (gap, gap + i * (f.height + gap)))
screens.save(os.path.join(OUT, "screens.png"), optimize=True)

backs = [leds(shot(f"back-{i}.png"), 3) for i in (1, 2)]
back = Image.new("RGB", (2 * backs[0].width + 3 * gap, backs[0].height + 2 * gap), BG)
for i, b in enumerate(backs):
    back.paste(b, (gap + i * (b.width + gap), gap))
back.save(os.path.join(OUT, "back.png"), optimize=True)

card = Image.new("RGB", (1280, 640), BG)
d = ImageDraw.Draw(card)
d.text((64, 52), "Home Control", font=font(64), fill=(245, 245, 245))
d.text((64, 140), "Your Home Assistant home on your BUSY Bar", font=font(34), fill=(220, 220, 225))
d.text((64, 190), "What matters at a glance · every room on the wheel · alerts · local, no cloud", font=font(26), fill=(150, 150, 160))
card.paste(leds(shot("front-1.png"), 9), (64, 276))
card.paste(leds(shot("front-2.png"), 4), (64, 448))
card.paste(leds(shot("front-3.png"), 4), (64 + 72 * 4 + 24, 448))

b = leds(shot("back-1.png"), 3)
card.paste(b, (1280 - 64 - b.width, 276))
d.text((1280 - 64 - b.width, 276 + b.height + 12), "back display", font=font(22), fill=(110, 110, 120))
card.save(os.path.join(OUT, "social-preview.png"), optimize=True)
names = ["screens.png", "back.png", "social-preview.png"]

# Home's facts as an animation: each frame shown until the next one was captured (the bar's real pace).
reel = sorted(glob.glob(os.path.join(".reel", "*.png")))
if reel:
    times = [int(os.path.basename(f)[:-4]) for f in reel]
    frames = [leds(Image.open(f), 6) for f in reel]
    durations = [max(20, b - a) for a, b in zip(times, times[1:])] + [1000]
    frames[0].save(os.path.join(OUT, "home.gif"), save_all=True, append_images=frames[1:], duration=durations, loop=0, optimize=True)
    names.append("home.gif")
else:
    print("no .reel/ frames: run scripts/shots.py first; docs/media/home.gif left as it is")
print("wrote", ", ".join(os.path.join(OUT, n) for n in names))
