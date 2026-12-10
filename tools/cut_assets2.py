"""2차 그림(그림/원본/2차) → app/assets. 배경은 16:10로 가운데를 잘라 원본 해상도 그대로, 스티커·변신은 흰 배경 제거.
사용: python cut_assets2.py
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cut_assets as ca  # noqa: E402

ca.SRC = os.path.join(ca.ROOT, "그림", "원본", "2차")
OUT = ca.OUT


def bg(src, name):
    img = Image.open(os.path.join(ca.SRC, src)).convert("RGB")
    tw = round(img.height * 1.6)
    off = (img.width - tw) // 2
    img.crop((off, 0, off + tw, img.height)).save(os.path.join(OUT, name + ".webp"), "WEBP", quality=86, method=6)


def main():
    for src, name in [("bg-forest.png", "bg_forest"), ("bg-restaurant.png", "bg_restaurant"), ("bg-workshop.png", "bg_workshop"),
                      ("bg-garden.png", "bg_garden"), ("bg-sleep.png", "bg_sleep"), ("map.png", "bg_map")]:
        bg(src, name)
    results = []
    rgb = ca.load("sheet-hand-pot-jar.png")
    boxes = ca.objects_in(rgb, min_area=3000)
    w3 = rgb.shape[1] / 3
    for i, n in enumerate(["hand_tablet", "paint_pot_empty", "star_jar"]):
        mine = [b for b in boxes if int(((b[0] + b[2]) / 2) // w3) == i]
        if not mine:
            sys.exit(n + ": 없음")
        results.append(ca.cut(rgb, ca.union_box(mine), n, max_side=700))
    for src, n in [("transform-fish.png", "morph_fish"), ("transform-cat.png", "morph_cat")]:
        rgb = ca.load(src)
        results.append(ca.cut(rgb, ca.union_box(ca.objects_in(rgb, min_area=20000)), n, max_side=1000))
    for n, im in results:
        a = np.array(im.getchannel("A"))
        print(n, im.size, "투명 비율 %.2f" % (a < 10).mean())


if __name__ == "__main__":
    main()
