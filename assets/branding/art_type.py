#!/usr/bin/env python3
"""「寻宝趣」艺术标准字。

设计动作（都在可靠字形上做，不臆造笔画结构）：

1. **粗圆骨架**：以系统黑体 Hiragino W6 为骨架，描边加粗 + 高斯阈值"烫圆"直角，
   得到圆头圆角的粗圆体，和扁平定位针 Logo 是同一套语言。
2. **点即藏宝星**：字里孤立的小「点」（寻的寸点、宝的玉点）换成品牌五角星——中文里
   「点」本来就是最短的笔画，换成星不破坏结构，但一眼就是"这个牌子"。
3. **斜切**：竖笔整体右倾 6°，呼应原生成稿的斜体字势。
4. **手摆错落**：三字各自轻微旋转 + 上下错位，不是一条死直线。

只在「点」这一处动字形，其余笔画保持原结构，小尺寸下依然认得出是"寻宝趣"。
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

FONT_PATH = "/System/Library/Fonts/Hiragino Sans GB.ttc"


# --------------------------------------------------------------------------- #
# 基础工具
# --------------------------------------------------------------------------- #
def _components(mask: np.ndarray) -> list[list[tuple[int, int]]]:
    h, w = mask.shape
    seen = np.zeros_like(mask, bool)
    out: list[list[tuple[int, int]]] = []
    for sy, sx in map(tuple, np.argwhere(mask)):
        if seen[sy, sx]:
            continue
        stack = [(sy, sx)]
        seen[sy, sx] = True
        px: list[tuple[int, int]] = []
        while stack:
            cy, cx = stack.pop()
            px.append((cy, cx))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((ny, nx))
        out.append(px)
    return out


def _star(cx: float, cy: float, r: float, rot: float = -0.10, waist: float = 0.44):
    pts = []
    for i in range(10):
        ang = np.pi / 5 * i - np.pi / 2 + rot
        rr = r if i % 2 == 0 else r * waist
        pts.append((cx + rr * np.cos(ang), cy + rr * np.sin(ang)))
    return pts


def _shear_img(img: Image.Image, shear: float, em: int) -> Image.Image:
    if not shear:
        return img
    s = shear
    return img.transform(img.size, Image.AFFINE, (1, s, -s * em * 0.58, 0, 1, 0), resample=Image.BICUBIC)


@dataclass
class Glyph:
    body: Image.Image          # 去掉"点"的字（L，白=墨）
    star: Image.Image | None   # 星形（L），与 body 同框
    width: int
    height: int


# 需要换成星的「点」：能自动识别的用组件，识别不到的用 em 坐标（字体固定，坐标稳定）
# 需要换成星的「点」：(cx, cy, r, 是否先擦掉原点)，坐标以 em 为单位
#   寻：寸的点是独立连通块，可自动识别并擦除
#   宝：玉的点在该字体里与笔画相连（擦会缺口），改成把稍大的星直接压在点上
DOT_OVERRIDE: dict[str, list[tuple[float, float, float, bool]]] = {
    "宝": [(0.604, 0.512, 0.098, False)],
}


def glyph(ch: str, em: int = 1400, weight: float = 0.006, round_sigma: float = 0.011,
          shear: float = 0.10, stars: bool = True, star_scale: float = 1.12) -> Glyph:
    pad = int(em * 0.22)
    size = em + 2 * pad
    img = Image.new("L", (size, size), 0)
    ImageDraw.Draw(img).text((pad, pad), ch, font=ImageFont.truetype(FONT_PATH, em, index=2), fill=255,
                             stroke_width=int(em * weight), stroke_fill=255)
    arr = np.asarray(img).astype(np.float32)
    if round_sigma > 0:                                   # 烫圆
        blurred = Image.fromarray(arr.astype(np.uint8)).filter(ImageFilter.GaussianBlur(em * round_sigma))
        arr = ((np.asarray(blurred) > 127) * 255).astype(np.float32)
    mask = arr > 127

    star_mask = np.zeros_like(mask)
    if stars:
        specs: list[tuple[float, float, float, bool]] = []
        for (fx, fy, fr, erase) in DOT_OVERRIDE.get(ch, []):
            specs.append((pad + fx * em, pad + fy * em, fr * em * star_scale, erase))
        comps = [c for c in _components(mask) if len(c) < em * em * 0.035]
        if comps:
            dot = max(comps, key=lambda c: sum(p[0] for p in c) / len(c))
            ys = [p[0] for p in dot]
            xs = [p[1] for p in dot]
            if not specs:                                  # 无预设：把孤立点换星（擦掉原点）
                specs.append((sum(xs) / len(xs), sum(ys) / len(ys),
                              0.62 * max(max(xs) - min(xs), max(ys) - min(ys)), True))
            for cx, cy, r, erase in specs:
                if erase:
                    for y, x in dot:
                        mask[y, x] = False
        if specs:
            st = Image.new("L", (size, size), 0)
            ds = ImageDraw.Draw(st)
            for cx, cy, r, _ in specs:
                ds.polygon(_star(cx, cy, r), fill=255)
            star_mask = np.asarray(st) > 127

    body = Image.fromarray((mask * 255).astype(np.uint8), "L")
    star = Image.fromarray((star_mask * 255).astype(np.uint8), "L") if star_mask.any() else None
    body = _shear_img(body, shear, em)
    star = _shear_img(star, shear, em) if star is not None else None

    a = np.asarray(body)
    ys, xs = np.where(a > 8)
    box = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
    body = body.crop(box)
    star = star.crop(box) if star is not None else None
    return Glyph(body=body, star=star, width=body.width, height=body.height)


def _solid(img: Image.Image, color) -> Image.Image:
    out = Image.new("RGBA", img.size, color + (255,))
    out.putalpha(img.getchannel("A") if img.mode == "RGBA" else img)
    return out


# --------------------------------------------------------------------------- #
# 字组
# --------------------------------------------------------------------------- #
def wordmark(name: str = "寻宝趣", out_h: int = 900, em: int = 1400, weight: float = 0.006,
             round_sigma: float = 0.011, shear: float = 0.10, tracking: float = 0.03,
             tilts: tuple[float, ...] = (-2.2, 1.2, -1.6),
             dys: tuple[float, ...] = (0.014, -0.020, 0.006),
             scales: tuple[float, ...] = (1.0, 1.0, 0.99),
             color=(74, 44, 32), star_color=(255, 90, 54)) -> Image.Image:
    """生成整组标准字（透明底 RGBA）。"""
    glyphs = [glyph(c, em=em, weight=weight, round_sigma=round_sigma, shear=shear) for c in name]
    scale = out_h / em
    pitch = int(round(em * tracking * scale))
    widths = [int(round(g.width * scale)) for g in glyphs]
    total_w = sum(widths) + pitch * (len(glyphs) - 1)
    canvas = Image.new("RGBA", (total_w + 40, out_h + 120), (0, 0, 0, 0))

    x = 20
    cy = canvas.height / 2
    for i, g in enumerate(glyphs):
        k = scales[i % len(scales)]
        w, h = int(round(widths[i] * k)), int(round(g.height * scale * k))
        body = _solid(g.body.resize((w, h), Image.LANCZOS), color)
        tilt = tilts[i % len(tilts)]
        body_r = body.rotate(tilt, resample=Image.BICUBIC, expand=True)
        px = int(round(x + w / 2 - body_r.width / 2))
        py = int(round(cy + dys[i % len(dys)] * out_h - body_r.height / 2))
        canvas.alpha_composite(body_r, (px, py))
        if g.star is not None:
            star = _solid(g.star.resize((w, h), Image.LANCZOS), star_color)
            star_r = star.rotate(tilt, resample=Image.BICUBIC, expand=True)
            # 与 body 同一旋转中心 → 叠加位置一致
            canvas.alpha_composite(star_r, (px, py))
        x += w + pitch

    a = np.asarray(canvas.getchannel("A"))
    ys, xs = np.where(a > 8)
    return canvas.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))


if __name__ == "__main__":
    wm = wordmark(out_h=900)
    wm.save("/tmp/art/wordmark_art3.png")
    print("size", wm.size)
