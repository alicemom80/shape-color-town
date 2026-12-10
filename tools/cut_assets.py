"""Dreamina 원본(흰 배경)을 잘라 투명 WebP로 저장한다.

- 배경 제거: 테두리에서 시작하는 흰색 flood fill (캐릭터 외곽선 안쪽 흰색은 지우지 않음)
- 닫힌 틈(팔과 몸 사이 등)의 흰 배경은 배경색과 같은 성질(푸른 기 도는 순백)이고 넓을 때만 지움
- 가장자리: 흰색과 섞인 안티앨리어싱 픽셀의 알파를 추정하고 흰색을 빼서 흰 테두리를 없앰
사용: python cut_assets.py
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "그림", "원본")
OUT = os.path.join(ROOT, "app", "assets")

WHITE_MIN = 236          # 이 값 이상이면 배경 후보(최소 채널 기준)
EDGE_BAND = 3            # 가장자리 보정 두께(px)
PAD = 12                 # 자를 때 여백


def load(name):
    return np.array(Image.open(os.path.join(SRC, name)).convert("RGB"))


def is_whiteish(rgb):
    return rgb.min(axis=2) >= WHITE_MIN


def background_mask(rgb, keep_enclosed_white=False):
    """True = 배경."""
    white = is_whiteish(rgb)
    lab, _ = ndimage.label(white)
    h, w = white.shape
    border = np.unique(np.concatenate([lab[0, :], lab[-1, :], lab[:, 0], lab[:, -1]]))
    border = border[border > 0]
    bg = np.isin(lab, border)
    if keep_enclosed_white:
        return bg
    # 닫힌 흰 영역: 배경처럼 푸른 기 도는 순백이고 충분히 넓으면 배경으로
    enclosed = white & ~bg
    lab2, n2 = ndimage.label(enclosed)
    if n2:
        idx = np.arange(1, n2 + 1)
        sizes = ndimage.sum(np.ones_like(lab2), lab2, idx)
        rgbf = rgb.astype(float)
        mr = ndimage.mean(rgbf[..., 0], lab2, idx)
        mb = ndimage.mean(rgbf[..., 2], lab2, idx)
        mmin = ndimage.mean(rgbf.min(axis=2), lab2, idx)
        for i, s, r, b, mn in zip(idx, sizes, mr, mb, mmin):
            if s > 600 and mn >= 249 and b >= r - 0.5:
                bg |= lab2 == i
    return bg


def matte(rgb, bg):
    """배경 마스크 → RGBA. 가장자리 흰색 섞임을 걷어 냄."""
    rgbf = rgb.astype(float)
    alpha = (~bg).astype(float)
    dist = ndimage.distance_transform_edt(~bg)
    band = (dist > 0) & (dist <= EDGE_BAND)
    # 흰색과 섞인 정도: 흰색에서 얼마나 떨어졌는가(가장 어두운 채널 기준)
    darkness = (255.0 - rgbf.min(axis=2)) / 255.0
    est = np.clip(darkness / 0.55, 0, 1)
    alpha[band] = np.minimum(alpha[band], est[band])
    # 흰색 빼기(unpremultiply against white)
    a = np.clip(alpha, 1e-3, 1)[..., None]
    out = np.clip((rgbf - (1 - a) * 255.0) / a, 0, 255)
    out = np.where(alpha[..., None] > 0, out, 0)
    # 아주 살짝 부드럽게
    alpha_img = Image.fromarray((alpha * 255).astype(np.uint8))
    rgba = np.dstack([out.astype(np.uint8), np.array(alpha_img)])
    return rgba


def objects_in(rgb, min_area=3000, merge=6):
    """흰 배경 위 물체 덩어리들의 상자 목록(왼→오, 위→아래)."""
    fg = ~is_whiteish(rgb)
    fg = ndimage.binary_dilation(fg, iterations=merge)
    lab, n = ndimage.label(fg)
    boxes = []
    for sl in ndimage.find_objects(lab):
        ys, xs = sl
        area = (ys.stop - ys.start) * (xs.stop - xs.start)
        if area >= min_area:
            boxes.append((xs.start + merge, ys.start + merge, xs.stop - merge, ys.stop - merge))
    return boxes


def union_box(boxes):
    return (min(b[0] for b in boxes), min(b[1] for b in boxes),
            max(b[2] for b in boxes), max(b[3] for b in boxes))


def cut_isolated(rgb, mine, all_boxes, name, remove_enclosed, merge=6):
    """다른 칸 물체 픽셀은 흰색으로 덮고 자른다(덩어리 라벨 기준)."""
    fg = ndimage.binary_dilation(~is_whiteish(rgb), iterations=merge)
    lab, _ = ndimage.label(fg)
    keep = set()
    for b in mine:
        cy, cx = (b[1] + b[3]) // 2, (b[0] + b[2]) // 2
        sub = lab[b[1]:b[3], b[0]:b[2]]
        vals, counts = np.unique(sub[sub > 0], return_counts=True)
        keep.add(int(vals[np.argmax(counts)]))
    work = rgb.copy()
    other = (lab > 0) & ~np.isin(lab, list(keep))
    work[other] = 255
    return cut(work, union_box(mine), name, keep_enclosed_white=not remove_enclosed)


def cut(rgb, box, name, keep_enclosed_white=True, max_side=900):
    x0, y0, x1, y1 = box
    h, w = rgb.shape[:2]
    x0, y0 = max(0, x0 - PAD), max(0, y0 - PAD)
    x1, y1 = min(w, x1 + PAD), min(h, y1 + PAD)
    crop = rgb[y0:y1, x0:x1]
    bg = background_mask(crop, keep_enclosed_white)
    arr = matte(crop, bg)
    # 떨어진 작은 점(옆 그림 부스러기) 지우기: 가장 큰 덩어리의 3% 미만이면 투명
    lab, n = ndimage.label(arr[..., 3] > 8)
    if n > 1:
        sizes = ndimage.sum(np.ones_like(lab), lab, np.arange(1, n + 1))
        small = [i + 1 for i, s in enumerate(sizes) if s < sizes.max() * 0.03]
        arr[np.isin(lab, small)] = 0
    rgba = Image.fromarray(arr, "RGBA")
    # 투명 여백 정리
    bbox = rgba.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    if bbox:
        rgba = rgba.crop((max(0, bbox[0] - 4), max(0, bbox[1] - 4),
                          min(rgba.width, bbox[2] + 4), min(rgba.height, bbox[3] + 4)))
    scale = min(1.0, max_side / max(rgba.size))
    if scale < 1:
        rgba = rgba.resize((round(rgba.width * scale), round(rgba.height * scale)), Image.LANCZOS)
    path = os.path.join(OUT, name + ".webp")
    rgba.save(path, "WEBP", quality=90, method=6)
    return name, rgba


def cut_elephant(results):
    rgb = load("1-코끼리.png")
    boxes = sorted(objects_in(rgb), key=lambda b: b[0])
    names = ["el_full", "el_body", "el_head_smile", "el_head_happy", "el_head_sleep", "el_ear", "el_trunk"]
    if len(boxes) != len(names):
        sys.exit(f"코끼리 조각 수가 다름: {len(boxes)}")
    for b, n in zip(boxes, names):
        results.append(cut(rgb, b, n))


def cut_grid(fname, cols, rows, names, results, remove_enclosed=()):
    """시트 전체에서 덩어리를 찾고, 덩어리 가운데가 속한 칸으로 나눈다(옆 칸 침범 방지)."""
    rgb = load(fname)
    h, w = rgb.shape[:2]
    cw, ch = w / cols, h / rows
    boxes = objects_in(rgb, min_area=2500)
    for i, n in enumerate(names):
        if n is None:
            continue
        col, row = i % cols, i // cols
        mine = [b for b in boxes
                if int(((b[0] + b[2]) / 2) // cw) == col and int(((b[1] + b[3]) / 2) // ch) == row]
        if not mine:
            sys.exit(f"{fname} {n}: 물체 없음")
        results.append(cut_isolated(rgb, mine, boxes, n, n in remove_enclosed))


def cut_backgrounds():
    def save_bg(img, name):
        img = img.convert("RGB")
        # 16:10 무대에 맞춰 좌우를 잘라 냄
        tw = round(img.height * 1.6)
        if tw < img.width:
            off = (img.width - tw) // 2
            img = img.crop((off, 0, off + tw, img.height))
        img = img.resize((1600, 1000), Image.LANCZOS)
        img.save(os.path.join(OUT, name + ".webp"), "WEBP", quality=86, method=6)

    save_bg(Image.open(os.path.join(SRC, "5-마을지도.png")), "bg_map")
    sheet = Image.open(os.path.join(SRC, "6-장소배경4.png"))
    inset = 3
    quads = {
        "bg_forest": (0, 0, 1273, 713),
        "bg_restaurant": (1287, 0, 2560, 713),
        "bg_workshop": (0, 726, 1273, 1440),
        "bg_garden": (1287, 726, 2560, 1440),
    }
    for n, (x0, y0, x1, y1) in quads.items():
        save_bg(sheet.crop((x0 + inset, y0 + inset, x1 - inset, y1 - inset)), n)


def contact_sheet(results):
    cell = 220
    cols = 7
    rows = (len(results) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cell, rows * (cell + 24)), (40, 120, 60))
    # 두 가지 배경(어두운 초록 / 진한 분홍 체크)으로 흰 테두리가 보이게
    draw = ImageDraw.Draw(sheet)
    for i, (n, im) in enumerate(results):
        x, y = (i % cols) * cell, (i // cols) * (cell + 24)
        bgc = (40, 110, 70) if (i // cols + i) % 2 == 0 else (150, 40, 90)
        draw.rectangle([x, y, x + cell - 1, y + cell + 23], fill=bgc)
        t = im.copy()
        t.thumbnail((cell - 10, cell - 10))
        sheet.paste(t, (x + (cell - t.width) // 2, y + (cell - t.height) // 2), t)
        draw.text((x + 4, y + cell + 4), n, fill=(255, 255, 255))
    path = os.path.join(OUT, "..", "..", "감수", "캡처", "제작-1차", "00-잘라낸그림-확인시트.png")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    sheet.save(path)
    return os.path.abspath(path)


def main():
    os.makedirs(OUT, exist_ok=True)
    results = []
    cut_elephant(results)
    cut_grid("2-괴물-물감통.png", 4, 2,
             ["mongle_idle", "mongle_eat", "ppul_idle", "ppul_eat",
              "wagle_idle", "wagle_eat", "paint_pot", None],
             results)
    cut_grid("3-아이콘.png", 4, 3,
             ["icon_house", "icon_tree", "icon_flower", "icon_cat",
              "icon_dog", "icon_bird", "icon_fish", "icon_car",
              "icon_boat", "icon_rocket", "icon_child", "icon_mystery"], results)
    rgb = load("4-물고기-고양이.png")
    boxes = sorted(objects_in(rgb), key=lambda b: b[0])
    results.append(cut(rgb, boxes[0], "morph_fish"))
    results.append(cut(rgb, union_box(boxes[1:]), "morph_cat"))
    cut_backgrounds()
    print("saved", len(results), "sprites")
    print(contact_sheet(results))


if __name__ == "__main__":
    main()
