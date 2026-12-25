"""Lifts the woman in the founder's white-coat photos off their brown wall, so
she can stand on our own blue. Writes see-through PNGs into the root folder
`cutouts/`; scripts/coat-photos.mjs turns those into the site's pictures.
Run from glufloat-web:  python scripts/cut-out.py   (needs: pip install rembg)
The edges are re-coloured (pymatting) so no brown is left round hair or coat."""
import os
import numpy as np
from PIL import Image
from rembg import new_session, remove
from pymatting import estimate_foreground_ml

s = new_session("birefnet-portrait" if os.environ.get("BEST") else "isnet-general-use")
os.makedirs("../cutouts", exist_ok=True)
for src, out in [("home1.png", "coat-smile.png"), ("plans page.png", "coat-plans.png")]:
    im = Image.open("../" + src).convert("RGB")
    a = np.asarray(remove(im, session=s, only_mask=True)).astype(float) / 255
    a = np.clip((a - 0.06) / 0.88, 0, 1)
    if out == "coat-smile.png":  # the wall showing between her arms and her sides
        rgb = np.asarray(im).astype(float)
        sat = (rgb.max(2) - rgb.min(2)) / rgb.max(2)
        for x0, y0, x1, y1 in [(225, 950, 290, 1140), (815, 930, 905, 1125)]:
            wall = np.clip((sat[y0:y1, x0:x1] - 0.2) / 0.25, 0, 1)
            a[y0:y1, x0:x1] = np.minimum(a[y0:y1, x0:x1], 1 - wall)
    fg = estimate_foreground_ml(np.asarray(im) / 255.0, a)
    rgba = np.dstack([np.clip(fg, 0, 1), a])
    Image.fromarray((rgba * 255).round().astype("uint8"), "RGBA").save("../cutouts/" + out)
    print(out, im.size, "solid", round(float((a > 0.98).mean()), 3), "soft", round(float(((a > 0.02) & (a < 0.98)).mean()), 4))
