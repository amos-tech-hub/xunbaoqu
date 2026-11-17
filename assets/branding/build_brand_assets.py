#!/usr/bin/env python3
"""「寻宝趣」小程序上架切图：从 vi/ 带水印原图生成全套品牌资产。

输入（vi/，均含「豆包 AI 生成」右下角水印，本脚本的取图窗口全部避开该区域）：
  寻宝趣Logo设计.png      图形 Logo（白底，主推精标版）
  寻宝趣Logo设计 (1).png  图形 + 中文组合（AI 稿写的是「寻宝趣」，字名以「寻宝趣」为准）

做法：
  1. 按「白底线性解混」把图形拆成 品牌绿(笔身) / 奶杏(路线) / 暖橙(星) / 白(内圆) 四个区域，
     每个像素拿到「该色覆盖了多少」这个连续量；再双三次放大合成。
     不做描摹（potrace），因为二值蒙版量化出来的直边、尖角缺口正是肉眼看到的锯齿。
  2. 中文标准字：生成稿上的字是「寻宝趣」，与品牌名「寻宝趣」不符、且是 AI 手绘无法局部改字，
     故按原稿"粗、圆、稳"的观感重排文字（Hiragino W6 + 描边加粗），三个字同一骨架。
  3. 按 readme 的组合规则排版：头像 / 启动页 / 分享卡 / 首页 Banner / 关于页组合。

输出：assets/branding/xunbaoqu/ 下按 readme 清单命名，另附 vi/clean/ 去水印原图。

用法：python3 build_brand_assets.py [--no-clean]
"""
from __future__ import annotations

import argparse
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from art_type import wordmark as art_wordmark

ROOT = Path(__file__).resolve().parents[2]
VI = ROOT / "vi"
OUT = ROOT / "assets" / "branding" / "xunbaoqu"
SRC = OUT / "source"

# ---- 品牌色（readme §4）----
PRIMARY = (30, 182, 75)       # #1EB64B 品牌绿（针身、按钮、强调）
INK = (9, 101, 64)            # #096540 深绿（文字、标准字、描边）
BG = (251, 241, 232)          # #FBF1E8 奶白（页面底、卡片、启动页）
ROAD = (254, 225, 189)        # #FEE1BD 路线奶杏（Logo 里的路）
ACCENT = (247, 134, 13)       # #F7860D 暖橙（藏宝星、点缀，只做图形）
SAGE = (42, 161, 99)          # #2AA163 苔绿（虚线路线、次级图形）
SUB = (45, 122, 89)           # #2D7A59 辅助文字（深苔绿，对比度 4.7:1）
SUN = (253, 205, 97)          # #FDCD61 暖黄（地图线、太阳等装饰）
WHITE = (255, 255, 255)

FONT_PATH = "/System/Library/Fonts/Hiragino Sans GB.ttc"

# 原图取图窗口（避开右下角水印）
MARK_SRC = VI / "寻宝去Logo设计.png"
MARK_WINDOW = (300, 200, 1260, 1300)     # 图形本体附近
# (1).png 是图形+文字的 AI 组合稿，现在只作视觉参考，不再从中抠字
COMBO_SRC = VI / "寻宝去Logo设计 (1).png"

MASTER_W = 2048      # 图形母版宽度


# --------------------------------------------------------------------------- #
# 基础工具
# --------------------------------------------------------------------------- #
def font(size: float, weight: str = "r") -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT_PATH, int(round(size)), index=2 if weight == "b" else 0)


def canvas(w: int, h: int, bg=None) -> Image.Image:
    im = Image.new("RGBA", (w, h), (bg + (255,)) if bg else (0, 0, 0, 0))
    return im


def _box_down(arr: np.ndarray, out_w: int, out_h: int) -> np.ndarray:
    """面积平均（box）缩小：把每个输出像素覆盖的源像素取平均。

    比 LANCZOS 更适合大幅缩小——不会产生振铃（振铃在绿/奶白这种高反差边上就是肉眼看到的"毛边/锯齿"）。
    """
    h, w = arr.shape[:2]
    ys = np.linspace(0, h, out_h + 1).astype(int)
    xs = np.linspace(0, w, out_w + 1).astype(int)
    ys[-1], xs[-1] = h, w
    rows = np.add.reduceat(arr, ys[:-1], axis=0)
    cols = np.add.reduceat(rows, xs[:-1], axis=1)
    counts = np.outer(np.diff(ys), np.diff(xs)).astype(np.float64)
    return cols / counts[..., None]


def resize_rgba(img: Image.Image, size: tuple[int, int]) -> Image.Image:
    """预乘 alpha 缩放。缩小走面积平均，放大走双三次（8 位通道，避免 F 模式 resize 出棋盘纹）。"""
    w, h = size
    w, h = max(1, w), max(1, h)
    if (w, h) == img.size:
        return img
    a = np.asarray(img.getchannel("A")).astype(np.float64) / 255.0
    rgb = np.asarray(img.convert("RGB")).astype(np.float64) * a[..., None]   # 预乘
    prem = np.dstack([rgb, a[..., None]])
    if w < img.width and h < img.height:
        out = _box_down(prem, w, h)
    else:
        chans = [np.asarray(Image.fromarray(np.clip(prem[..., c], 0, 255).astype(np.uint8), "L")
                            .resize((w, h), Image.BICUBIC), dtype=np.float64) for c in range(4)]
        out = np.dstack(chans) / 255.0
        out[..., :3] *= 255.0
    al = np.clip(out[..., 3], 0.0, 1.0)
    rgb2 = np.where(al[..., None] > 1e-4, out[..., :3] / np.maximum(al[..., None], 1e-4), 0)
    return Image.fromarray(np.dstack([np.clip(rgb2, 0, 255), al * 255]).astype(np.uint8), "RGBA")


def paste_fit(base: Image.Image, img: Image.Image, box, anchor="mm", opacity=1.0) -> None:
    """把 img 等比塞进 box=(x0,y0,x1,y1)，按 anchor 对齐后 alpha 合成到 base。"""
    x0, y0, x1, y1 = box
    bw, bh = x1 - x0, y1 - y0
    scale = min(bw / img.width, bh / img.height)
    nw, nh = max(1, round(img.width * scale)), max(1, round(img.height * scale))
    im = resize_rgba(img, (nw, nh))
    if opacity < 1.0:
        a = im.getchannel("A").point(lambda v: int(v * opacity))
        im.putalpha(a)
    ax = {"l": 0.0, "m": 0.5, "r": 1.0}[anchor[0]]
    ay = {"t": 0.0, "m": 0.5, "b": 1.0}[anchor[1]]
    px = int(round(x0 + (bw - nw) * ax))
    py = int(round(y0 + (bh - nh) * ay))
    base.alpha_composite(im, (px, py))


def trim(img: Image.Image, thresh: int = 8) -> Image.Image:
    a = np.asarray(img.getchannel("A"))
    ys, xs = np.where(a > thresh)
    return img.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))


def draw_layer(base: Image.Image, fn) -> None:
    """在独立图层上作画再合成，保证底色不透明（半透明笔触不会渗进成品 alpha）。"""
    layer = canvas(base.width, base.height)
    fn(ImageDraw.Draw(layer))
    base.alpha_composite(layer)


def sparkle(d: ImageDraw.ImageDraw, cx: float, cy: float, r: float, fill, waist=0.22) -> None:
    """四角星（品牌装饰：藏宝星的小号化）。"""
    pts = []
    for i in range(8):
        ang = np.pi / 4 * i - np.pi / 2
        rr = r if i % 2 == 0 else r * waist
        pts.append((cx + rr * np.cos(ang), cy + rr * np.sin(ang)))
    d.polygon(pts, fill=fill)


# --------------------------------------------------------------------------- #
# 一、图形 Logo：区域解混（每像素覆盖度）→ 双三次放大 → 纯色合成
# --------------------------------------------------------------------------- #
def unmix_regions(rgb: np.ndarray, refs: dict[str, tuple[int, int, int]]):
    """把「白底 + 单色平涂」的像素拆成 区域标签 + 每区覆盖度。

    1. 对每个候选色 C，取 v=255-px 在 (255-C) 方向上的投影 t 与残差；残差最小者为所属区，
       t 就是该色覆盖的比例（抗锯齿靠它，是连续量）。
    2. 低覆盖率的模糊带方向不稳，容易把绿色边缘误判成路线色，所以只让「饱和、可信」的像素
       当种子，其余按邻域多数投票补齐。
    3. 清洗 1–2px 的细丝：某个像素自己这个标签在 8 邻域里票数很低、而邻域有明确多数时，
       改判给多数——这条能把路线与内圆交界处那条假绿线去掉，同时不动曲线形状。
    """
    v = 255.0 - rgb
    vnorm = np.linalg.norm(v, axis=2)
    h, w = vnorm.shape
    best_res = np.full((h, w), 1e9, np.float32)
    label = np.zeros((h, w), np.int8)
    cover = np.zeros((h, w), np.float32)
    for k, name in enumerate(refs):
        rc = 255.0 - np.array(refs[name], np.float32)
        rcn = np.linalg.norm(rc)
        t = np.clip((v @ (rc / rcn)) / rcn, 0.0, 1.0)
        res = np.linalg.norm(v - t[..., None] * rc, axis=2)
        take = res < best_res
        best_res[take] = res[take]
        label[take] = k
        cover[take] = t[take]

    bg = vnorm < 25
    confident = (~bg) & (best_res < 26) & (cover > 0.06) & (vnorm > 70)
    lab = np.where(confident, label, np.int8(-1))
    unknown = (~bg) & (lab < 0)

    for _ in range(8):                                # 邻域投票补模糊带
        if not unknown.any():
            break
        lab = _vote_fill(lab, unknown, len(refs))
        unknown = (~bg) & (lab < 0)

    ink = lab >= 0
    lab = _despur(lab, ink, len(refs))

    covs = []
    for k, name in enumerate(refs):
        rc = 255.0 - np.array(refs[name], np.float32)
        rcn = np.linalg.norm(rc)
        t = np.clip((v @ (rc / rcn)) / rcn, 0.0, 1.0)
        c = np.where(lab == k, t, 0.0).astype(np.float32)
        c[c < 0.03] = 0.0
        covs.append(c)
    return lab.astype(np.int8), ink, covs


def _shift(lab: np.ndarray, dy: int, dx: int) -> np.ndarray:
    h, w = lab.shape
    out = np.full_like(lab, -1)
    ys0, ys1 = max(0, dy), h + min(0, dy)
    xs0, xs1 = max(0, dx), w + min(0, dx)
    out[ys0:ys1, xs0:xs1] = lab[max(0, -dy):h + min(0, -dy), max(0, -dx):w + min(0, -dx)]
    return out


def _vote_fill(lab: np.ndarray, unknown: np.ndarray, k_n: int) -> np.ndarray:
    votes = np.zeros((k_n,) + lab.shape, np.float32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dx == 0 and dy == 0:
                continue
            shifted = _shift(lab, dy, dx)
            for k in range(k_n):
                votes[k] += (shifted == k)
    pick = votes.argmax(axis=0)
    take = unknown & (votes.max(axis=0) > 0)
    out = lab.copy()
    out[take] = pick[take].astype(np.int8)
    return out


def _despur(lab: np.ndarray, ink: np.ndarray, k_n: int, rounds: int = 2) -> np.ndarray:
    """把 1–2px 宽的孤立细丝（票数极少的像素）改判给邻域多数。"""
    out = lab.copy()
    for _ in range(rounds):
        votes = np.zeros((k_n,) + lab.shape, np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dx == 0 and dy == 0:
                    continue
                shifted = _shift(out, dy, dx)
                for k in range(k_n):
                    votes[k] += (shifted == k)
        own = np.take_along_axis(votes, np.clip(out, 0, None)[None].astype(np.intp), axis=0)[0]
        major = votes.argmax(axis=0)
        maj = votes.max(axis=0)
        change = ink & (out >= 0) & (own <= 3) & (maj >= 5)
        if not change.any():
            break
        out[change] = major[change].astype(np.int8)
    return out


def enclosed(mask: np.ndarray) -> np.ndarray:
    """mask 里被包围（不与画布边缘连通）的部分。"""
    h, w = mask.shape
    seen = np.zeros_like(mask)
    stack = []
    for x in range(w):
        for y in (0, h - 1):
            if mask[y, x] and not seen[y, x]:
                seen[y, x] = True
                stack.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if mask[y, x] and not seen[y, x]:
                seen[y, x] = True
                stack.append((x, y))
    while stack:
        x, y = stack.pop()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and mask[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                stack.append((nx, ny))
    return mask & ~seen


def build_mark(tmp: Path) -> dict[str, Image.Image]:
    """生成两种图形母版（透明底）。

    normal  绿针 + 奶杏路 + 橙星 + 内部白圆
    reverse 反白版：笔身白、内部圆留空（品牌绿底上原色笔身会「消失」，必须反白）

    做法：源图本身是抗锯齿的，所以直接把它「解混」成各区域的**覆盖度**（而不是二值蒙版），
    再双三次放大合成。这样边缘是连续的覆盖度曲线，没有描摹（potrace）带来的直边、
    尖角缺口和细缝——之前那些人眼能看到的锯齿，基本都是描摹量化出来的。
    """
    rgb = np.asarray(Image.open(MARK_SRC).convert("RGB")).astype(np.float32)
    x0, y0, x1, y1 = MARK_WINDOW
    crop = rgb[y0:y1, x0:x1]
    h0, w0, _ = crop.shape

    refs = {"primary": (30, 182, 75), "road": (254, 225, 189), "accent": (251, 99, 6)}
    label, ink, covs = unmix_regions(crop, refs)

    # 内圆白 = 被轮廓包住的空白；轮廓里没人覆盖的小缝也并进去（否则反白版会漏底）
    disc = enclosed(~ink)
    disc |= enclosed(ink | disc) & ~(ink | disc)
    label = np.where(disc, np.int8(3), label).astype(np.int8)
    label[~ink & ~disc] = -1

    # 只保留图形实际范围，母版宽度才等于 MASTER_W
    ys, xs = np.where(ink | disc)
    yb0, yb1, xb0, xb1 = int(ys.min()), int(ys.max()) + 1, int(xs.min()), int(xs.max()) + 1
    label, ink = label[yb0:yb1, xb0:xb1], ink[yb0:yb1, xb0:xb1]
    disc = disc[yb0:yb1, xb0:xb1]
    covs = [c[yb0:yb1, xb0:xb1] for c in covs]
    h0, w0 = yb1 - yb0, xb1 - xb0

    cov_primary, cov_road, cov_accent = covs
    total = cov_primary + cov_road + cov_accent
    # 内圆白用「1 − 其它色的覆盖」补足，保证各层铺满、边缘混色正确
    cov_disc = np.where(label == 3, np.clip(1.0 - total, 0.0, 1.0), 0.0).astype(np.float32)

    W = MASTER_W
    H = int(round(h0 * W / w0))

    def up(a: np.ndarray) -> np.ndarray:
        # 用 8 位 L 模式放大（Pillow 对 F 模式的 resize 支持不可靠，会出棋盘纹），
        # 覆盖度量化到 1/255 足够做 alpha。
        src = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), "L")
        out = np.asarray(src.resize((W, H), Image.BICUBIC), dtype=np.float32) / 255.0
        return np.clip(out, 0.0, 1.0)

    covs_up = {n: up(c) for n, c in (("primary", cov_primary), ("road", cov_road),
                                     ("accent", cov_accent), ("disc", cov_disc))}

    def compose(paint: dict[str, tuple[int, int, int]]) -> Image.Image:
        acc = np.zeros((H, W, 3), np.float32)
        alpha = np.zeros((H, W), np.float32)
        for n, color in paint.items():
            c = covs_up[n]
            acc += c[..., None] * np.array(color, np.float32)
            alpha += c
        a = np.clip(alpha, 0.0, 1.0)
        a[a < 0.04] = 0.0
        rgb_out = np.where(a[..., None] > 1e-4, acc / np.maximum(alpha[..., None], 1e-6), 0)
        img = Image.fromarray(np.dstack([np.clip(rgb_out, 0, 255), a * 255]).astype(np.uint8), "RGBA")
        return trim(img)

    normal = compose({"primary": PRIMARY, "road": ROAD, "accent": ACCENT, "disc": WHITE})
    reverse = compose({"primary": WHITE, "road": ROAD, "accent": ACCENT})
    # trim 会去掉边缘 1–2px，这里补回精确宽度
    normal = resize_rgba(normal, (MASTER_W, round(normal.height * MASTER_W / normal.width)))
    reverse = resize_rgba(reverse, (MASTER_W, round(reverse.height * MASTER_W / reverse.width)))
    print(f"  图形母版 {normal.width}×{normal.height}（宽高比 {normal.width / normal.height:.3f}）"
          f" + 反白版")
    return {"normal": normal, "reverse": reverse}


BRAND_NAME = "寻宝趣"


def plain_wordmark(name: str = BRAND_NAME, stroke_ratio: float = 0.006) -> Image.Image:
    """正式标准字：干净排字（Hiragino W6 + 极轻描边补重）。

    stroke_ratio 控制字重：0 = 字体原重（笔画约 11% em），0.006 ≈ 12.2%，0.022 ≈ 15.4%（偏粗，已弃用）。
    """
    size = 1500
    pad = size // 4
    img = Image.new("RGBA", (size * len(name) + pad * 2, int(size * 1.9)), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    f = ImageFont.truetype(FONT_PATH, size, index=2)
    d.text((pad, pad), name, font=f, fill=INK + (255,),
           stroke_width=int(size * stroke_ratio), stroke_fill=INK + (255,))
    img = trim(img, thresh=120)
    return resize_rgba(img, (MASTER_W, round(img.height * MASTER_W / img.width)))


def build_wordmark(tmp: Path) -> Image.Image:
    """正式标准字「寻宝趣」：干净排字（Hiragino W6 + 0.006 轻描边 ≈ 笔画 12.2% em）。

    原生成稿上的字是「寻宝去」、且字形是 AI 手绘，无法沿用；这里按品牌名重排。
    字重比上一版（15.4%）压下一档，正式场合更耐看；活泼一档的艺术字保留在
    source/wordmark_art_master.png，需要时再换。
    """
    wm = plain_wordmark(BRAND_NAME)
    print(f"  标准字母版 {wm.width}×{wm.height}（宽高比 {wm.width / wm.height:.2f}，正式排字）")
    return wm


# --------------------------------------------------------------------------- #
# 二、组合排版
# --------------------------------------------------------------------------- #
def stacked(mark: Image.Image, word: Image.Image, width: int, mark_h_ratio: float,
            gap_ratio: float, word_w_ratio: float, bg=None) -> Image.Image:
    """图形在上、标准字在下（readme 组合 B）。"""
    mark_h = width * mark_h_ratio
    word_w = width * word_w_ratio
    gap = width * gap_ratio
    total = mark_h + gap + letter_h(word, word_w)
    im = canvas(width, width, bg)
    y = (width - total) / 2
    paste_fit(im, mark, (0, y, width, y + mark_h))
    y2 = y + mark_h + gap
    paste_fit(im, word, (0, y2, width, y2 + letter_h(word, word_w)))
    return im


def letter_h(word: Image.Image, width: float) -> float:
    return width * word.height / word.width


def horizontal(mark: Image.Image, word: Image.Image, W: int, H: int, mark_h: int,
               gap: int, word_w: int, bg=None) -> Image.Image:
    im = canvas(W, H, bg)
    wh = letter_h(word, word_w)
    block_w = mark_h * mark.width / mark.height + gap + word_w
    x = (W - block_w) / 2
    paste_fit(im, mark, (x, (H - mark_h) / 2, x + mark_h * mark.width / mark.height, (H + mark_h) / 2))
    x2 = x + mark_h * mark.width / mark.height + gap
    paste_fit(im, word, (x2, (H - wh) / 2, x2 + word_w, (H + wh) / 2))
    return im


def smooth_through(ctrl, samples: int = 26) -> np.ndarray:
    """Catmull-Rom：用少量控制点得到平滑曲线（路线装饰用）。"""
    P = [np.array(ctrl[0], float)] + [np.array(p, float) for p in ctrl] + [np.array(ctrl[-1], float)]
    out = []
    for i in range(len(P) - 3):
        p0, p1, p2, p3 = P[i], P[i + 1], P[i + 2], P[i + 3]
        for t in np.linspace(0, 1, samples, endpoint=False):
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(P[-2])
    return np.array(out)


def decor_route(base: Image.Image, ctrl, color=SAGE, alpha=64, width=3, dash=26, gap=20,
                pins=(), star=None) -> None:
    """一条虚线路线：中段撒定位点，终点收一颗藏宝星。"""
    line = smooth_through(ctrl)
    seg = np.linalg.norm(np.diff(line, axis=0), axis=1)
    cum = np.concatenate([[0.0], np.cumsum(seg)])
    total = cum[-1]

    def at(t):
        s = np.clip(t, 0, 1) * total
        i = int(np.searchsorted(cum, s, side="right") - 1)
        i = min(i, len(line) - 2)
        f = (s - cum[i]) / max(seg[i], 1e-6)
        return tuple(line[i] + (line[i + 1] - line[i]) * np.clip(f, 0, 1))

    layer = canvas(base.width, base.height)
    d = ImageDraw.Draw(layer)
    s = dash * 0.5
    while s < total:
        a, b = at(s / total), at(min(total, s + dash) / total)
        d.line([a, b], fill=color + (alpha,), width=width)
        s += dash + gap
    for t in pins:
        px, py = at(t)
        r = 15
        d.ellipse([px - r, py - r, px + r, py + r], fill=BG + (255,),
                  outline=color + (min(255, alpha + 40),), width=max(2, width - 1))
        d.ellipse([px - r * 0.32, py - r * 0.32, px + r * 0.32, py + r * 0.32],
                  fill=color + (min(255, alpha + 40),))
    if star is not None:
        sx, sy = at(star)
        sparkle(d, sx, sy, 17, color + (min(255, alpha + 60),))
    base.alpha_composite(layer)


def label_text(base: Image.Image, xy, s, size, color=INK, weight="b", anchor="mm", opacity=1.0) -> None:
    layer = canvas(base.width, base.height)
    d = ImageDraw.Draw(layer)
    fill = color + (int(255 * opacity),)
    d.text(xy, s, font=font(size, weight), fill=fill, anchor=anchor)
    base.alpha_composite(layer)


# --------------------------------------------------------------------------- #
# 三、成品
# --------------------------------------------------------------------------- #
def icon(mark: Image.Image, size: int, bg=None, mark_ratio: float = 0.70) -> Image.Image:
    im = canvas(size, size, bg)
    h = round(size * mark_ratio)
    w = h * mark.width / mark.height
    paste_fit(im, mark, (0, (size - h) / 2, size, (size + h) / 2))
    return im


def splash(mark: Image.Image, word: Image.Image) -> Image.Image:
    W, H = 1080, 1920
    im = canvas(W, H, BG)
    mark_h, gap, word_w = 452, 42, 648
    total = mark_h + gap + letter_h(word, word_w)
    top = H * 0.365 - total / 2
    mw = mark_h * mark.width / mark.height
    paste_fit(im, mark, ((W - mw) / 2, top, (W + mw) / 2, top + mark_h))
    y2 = top + mark_h + gap
    paste_fit(im, word, ((W - word_w) / 2, y2, (W + word_w) / 2, y2 + letter_h(word, word_w)))

    label_text(im, (W / 2, H * 0.615), "出发，去寻宝", 56, INK, "b")
    decor_route(im, [(150, H * 0.7354), (400, H * 0.7156), (660, H * 0.748), (930, H * 0.725)],
                width=3, pins=(0.24, 0.72), star=1.0)

    def _sparks(d):
        sparkle(d, 176, H * 0.545, 14, ACCENT + (120,))
        sparkle(d, 906, H * 0.572, 11, ACCENT + (120,))
        sparkle(d, W / 2, H * 0.668, 16, ACCENT + (135,))
    draw_layer(im, _sparks)
    label_text(im, (W / 2, H * 0.915), "亲子寻宝 · 公园遛娃 · 周末户外", 26, SUB, "r", opacity=0.95)
    return im


def share_card(mark: Image.Image, word: Image.Image) -> Image.Image:
    S = 750
    im = canvas(S, S, BG)
    mark_h, gap, word_w = 198, 26, 356
    top = 82
    mw = mark_h * mark.width / mark.height
    paste_fit(im, mark, ((S - mw) / 2, top, (S + mw) / 2, top + mark_h))
    y2 = top + mark_h + gap
    paste_fit(im, word, ((S - word_w) / 2, y2, (S + word_w) / 2, y2 + letter_h(word, word_w)))

    label_text(im, (S / 2, 502), "出发，去寻宝", 50, INK, "b")
    decor_route(im, [(102, 622), (272, 592), (470, 628), (648, 598)],
                width=3, pins=(0.26, 0.74), star=1.0)

    def _sparks(d):
        sparkle(d, 122, 548, 11, ACCENT + (125,))
    draw_layer(im, _sparks)
    label_text(im, (S / 2, 686), "亲子寻宝 · 家长创建 · 微信邀请", 20, SUB, "r", opacity=0.95)
    return im


def share_card_5x4(mark: Image.Image, word: Image.Image) -> Image.Image:
    """分享卡 5:4 版：微信 onShareAppMessage 的 imageUrl 实际按 5:4 裁切，1:1 会掉上下。"""
    W, H = 750, 600
    im = canvas(W, H, BG)
    mark_h = 236
    mw = mark_h * mark.width / mark.height
    left = 72
    paste_fit(im, mark, (left, (H - mark_h) / 2, left + mw, (H + mark_h) / 2))

    word_w = 364
    x2 = left + mw + 50
    wh = letter_h(word, word_w)
    ytop = H / 2 - wh / 2 - 26
    paste_fit(im, word, (x2, ytop, x2 + word_w, ytop + wh))
    label_text(im, (x2 + 6, ytop + wh + 42), "出发，去寻宝", 38, INK, "b", anchor="lm")
    tw = ImageDraw.Draw(im).textlength("出发，去寻宝", font=font(38, "b"))

    def _dot(d):          # 口号右侧一颗暖橙小星，作为"去处"的视觉提示
        sparkle(d, x2 + 6 + tw + 20, ytop + wh + 42, 11, ACCENT + (255,))
    draw_layer(im, _dot)

    def _sparks(d):
        sparkle(d, 640, 92, 12, ACCENT + (125,))
        sparkle(d, 692, 486, 9, ACCENT + (125,))
    draw_layer(im, _sparks)
    return im


def home_banner(mark: Image.Image, word: Image.Image) -> Image.Image:
    W, H = 750, 420
    im = canvas(W, H, BG)
    mark_h = 214
    mw = mark_h * mark.width / mark.height
    word_w = 300
    gap = 46
    block_w = mw + gap + word_w
    x = (W - block_w) / 2
    paste_fit(im, mark, (x, (H - mark_h) / 2, x + mw, (H + mark_h) / 2))

    wh = letter_h(word, word_w)
    x2 = x + mw + gap
    group_h = wh + 38 + 44
    ytop = (H - group_h) / 2
    paste_fit(im, word, (x2, ytop, x2 + word_w, ytop + wh))
    label_text(im, (x2 + 8, ytop + wh + 38 + 22), "出发，去寻宝", 42, INK, "b", anchor="lm")
    tw = ImageDraw.Draw(im).textlength("出发，去寻宝", font=font(42, "b"))

    def _dot(d):
        sparkle(d, x2 + 8 + tw + 20, ytop + wh + 38 + 22, 12, ACCENT + (255,))
    draw_layer(im, _dot)
    decor_route(im, [(566, 92), (626, 66), (684, 88)], alpha=52, width=2, star=1.0)

    def _sparks(d):
        sparkle(d, 528, 108, 9, ACCENT + (125,))
        sparkle(d, 96, 62, 10, ACCENT + (125,))
    draw_layer(im, _sparks)
    return im


def about_page(mark: Image.Image, word: Image.Image) -> Image.Image:
    """关于页 / 品牌介绍页（readme §2.5：750×1000，3:4）。"""
    W, H = 750, 1000
    im = canvas(W, H, BG)
    mark_h, gap, word_w = 186, 24, 312
    top = 92
    mw = mark_h * mark.width / mark.height
    paste_fit(im, mark, ((W - mw) / 2, top, (W + mw) / 2, top + mark_h))
    y2 = top + mark_h + gap
    paste_fit(im, word, ((W - word_w) / 2, y2, (W + word_w) / 2, y2 + letter_h(word, word_w)))

    label_text(im, (W / 2, 474), "把一条公园路线，做成孩子想走完的寻宝图", 22, SUB, "r", opacity=0.9)

    keys = ["城市寻宝", "地图探索", "亲子户外"]
    f = font(23, "b")

    def _pills(d):
        widths = [d.textlength(k, font=f) + 50 for k in keys]
        gapx = 14
        bx = (W - (sum(widths) + gapx * (len(keys) - 1))) / 2
        cy = 556
        for k, bw in zip(keys, widths):
            d.rounded_rectangle([bx, cy - 24, bx + bw, cy + 24], radius=24, fill=(255, 255, 255, 235),
                                outline=PRIMARY + (95,), width=2)
            d.text((bx + bw / 2, cy), k, font=f, fill=INK + (255,), anchor="mm")
            bx += bw + gapx
    draw_layer(im, _pills)

    decor_route(im, [(130, 690), (330, 654), (530, 698), (655, 662)], width=3,
                pins=(0.3, 0.76), star=1.0)
    def _rule(d):
        d.line([(W / 2 - 56, 786), (W / 2 + 56, 786)], fill=PRIMARY + (70,), width=3)
    draw_layer(im, _rule)
    for i, line in enumerate(["家长创建 · 微信一键邀请", "不用踩点，也能给孩子做一条寻宝路线"]):
        label_text(im, (W / 2, 832 + i * 40), line, 21, SUB, "r", opacity=0.95 - i * 0.12)
    label_text(im, (W / 2, 944), "xunbaoqu", 16, SUB, "r", opacity=0.7)
    return im


def preview_sheet(items: list[tuple[str, Image.Image]]) -> Image.Image:
    pad, label_h = 34, 40
    cols, cell = 3, 420
    rows = (len(items) + cols - 1) // cols
    W = pad * 2 + cols * (cell + pad)
    H = pad * 2 + rows * (cell + label_h + pad)
    sheet = canvas(W, H, (243, 240, 234))
    for i, (name, img) in enumerate(items):
        r, c = divmod(i, cols)
        x = pad + c * (cell + pad)
        y = pad + r * (cell + label_h + pad)
        tile = canvas(cell, cell, (255, 255, 255))
        chk = Image.new("RGBA", (cell, cell), (255, 255, 255, 255))
        dd = ImageDraw.Draw(chk)
        for gy in range(0, cell, 24):
            for gx in range(0, cell, 24):
                if (gx // 24 + gy // 24) % 2:
                    dd.rectangle([gx, gy, gx + 23, gy + 23], fill=(238, 238, 238, 255))
        chk.alpha_composite(img, (0, 0)) if img.size == (cell, cell) else None
        if img.size == (cell, cell):
            tile = chk
        else:
            paste_fit(tile, img, (0, 0, cell, cell))
        sheet.alpha_composite(tile, (x, y))
        label_text(sheet, (x + cell / 2, y + cell + label_h / 2), name, 22, INK, "r", opacity=0.9)
    return sheet


# --------------------------------------------------------------------------- #
# 四、去水印原图（记录 + 交付备份）
# --------------------------------------------------------------------------- #
def watermark_box(rgb: np.ndarray) -> tuple[int, int, int, int] | None:
    """在右下角小窗内定位水印：以窗口底色为基准，取偏离像素的外接框（带 MAD 自适应阈值）。"""
    h, w, _ = rgb.shape
    wx0, wy0 = int(w * 0.80), int(h * 0.94)
    sub = rgb[wy0:, wx0:]
    bg = np.median(sub.reshape(-1, 3), axis=0)
    dev = np.abs(sub - bg).max(axis=2)
    mad = float(np.median(np.abs(dev - np.median(dev))))
    thr = max(7.0, 6.0 * mad)
    m = dev > thr
    if m.sum() < 60:
        return None
    ys, xs = np.where(m)
    return (int(xs.min()) + wx0, int(ys.min()) + wy0, int(xs.max()) + 1 + wx0, int(ys.max()) + 1 + wy0)


def clean_copy(path: Path, dst: Path) -> tuple[tuple[int, int, int, int] | None, str]:
    """去水印备份：遮罩定位水印笔画，用「同高左侧干净块的纹理 + 周围底色校正」补洞。

    只改水印笔画及其 2–3px 过渡带，底色纹理（点阵/渐变）保持不变；
    不使用整块涂平，避免出现一块「干净矩形」。
    """
    img = Image.open(path).convert("RGB")
    rgb = np.asarray(img).astype(np.float32)
    box = watermark_box(rgb)
    dst.parent.mkdir(parents=True, exist_ok=True)
    if box is None:
        img.save(dst)
        return None, "未检出"

    h, w, _ = rgb.shape
    pad = 22
    x0, y0 = max(0, box[0] - pad), max(0, box[1] - pad)
    x1, y1 = min(w, box[2] + pad), min(h, box[3] + pad)
    src = rgb[y0:y1, x0:x1]

    # 底色基准：取裁剪区里「亮部」的中位数（水印比底色暗，天然被排除）
    lum = src.mean(axis=2)
    base = np.median(src[lum > np.percentile(lum, 75)], axis=0)

    # 遮罩：比底色暗/偏色的笔画 + 轻微膨胀与羽化
    dev = np.abs(src - base).max(axis=2)
    mask = (dev > 6).astype(np.float32)
    m = Image.fromarray((mask * 255).astype(np.uint8), "L")
    m = m.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.4))
    m = np.clip(np.asarray(m).astype(np.float32) / 255.0, 0, 1)[..., None]

    # 纹理块：同一高度、左侧干净区（避开原水印区）
    bw, bh = x1 - x0, y1 - y0
    sx = max(0, x0 - (bw + 70))
    patch = rgb[y0:y0 + bh, sx:sx + bw]
    if patch.shape[:2] != (bh, bw):
        patch = np.resize(patch, (bh, bw, 3))
    patch = patch + (base - np.median(patch.reshape(-1, 3), axis=0))

    fixed = src * (1 - m) + patch * m
    out = rgb.copy()
    out[y0:y1, x0:x1] = fixed
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(dst)
    return box, f"纹理补洞（遮罩 {int((mask > 0).sum())} px，取自 x-{x0 - sx}）"


# --------------------------------------------------------------------------- #
# 五、校验
# --------------------------------------------------------------------------- #
def content_bbox(img: Image.Image) -> tuple[int, int, int, int] | None:
    a = np.asarray(img.getchannel("A"))
    ys, xs = np.where(a > 8)
    if not len(xs):
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def check_icon_safety(mark: Image.Image, size: int, ratio: float) -> str:
    h = size * ratio
    w = h * mark.width / mark.height
    r = size / 2
    half_diag = ((w / 2) ** 2 + (h / 2) ** 2) ** 0.5
    ok = half_diag <= r
    pad = (size - h) / 2 / size * 100
    return (f"图形 {w:.0f}×{h:.0f}，对角半长 {half_diag:.1f} ≤ 圆半径 {r:.0f} "
            f"→ 圆形裁切{'安全' if ok else '有裁切风险'}；上下留白 {pad:.1f}%")


def report(paths: list[Path]) -> None:
    print("\n== 成品清单 ==")
    for p in paths:
        im = Image.open(p)
        has_a = im.mode in ("RGBA", "LA") and np.asarray(im.getchannel("A")).min() < 255
        bb = content_bbox(im) if has_a else None
        extra = ""
        if bb:
            mx = min(bb[0], bb[1], im.width - bb[2], im.height - bb[3])
            extra = f" 内容留白 {mx}px ({mx / min(im.size) * 100:.1f}%)"
        print(f" {p.name:36s} {im.width}×{im.height} {im.mode} "
              f"{'透明底' if has_a else '实底'}{extra}  {p.stat().st_size / 1024:.0f}KB")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-clean", action="store_true", help="跳过 vi/clean/ 去水印原图")
    args = ap.parse_args()

    OUT.mkdir(parents=True, exist_ok=True)
    SRC.mkdir(parents=True, exist_ok=True)
    made: list[Path] = []

    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        print("· 拟合图形母版 …")
        marks = build_mark(tmp)
        mark, mark_rev = marks["normal"], marks["reverse"]
        print("· 拟合标准字母版 …")
        word = build_wordmark(tmp)

    # 备选艺术字（同色系）：需要更活泼的字时换它
    art_wordmark(BRAND_NAME, out_h=1500, em=1400, color=INK, star_color=ACCENT).save(
        SRC / "wordmark_art_master.png")
    mark.save(SRC / "logo_mark_master.png")
    mark_rev.save(SRC / "logo_mark_reverse_master.png")
    word.save(SRC / "wordmark_master.png")
    made += [SRC / "logo_mark_master.png", SRC / "logo_mark_reverse_master.png",
             SRC / "wordmark_master.png", SRC / "wordmark_art_master.png"]

    print("· 头像 / 图标 …")
    icon_1024 = icon(mark, 1024, None)
    icon_512 = icon(mark, 512, None)
    icon_144 = icon(mark, 144, None)
    white_512 = icon(mark, 512, WHITE)
    primary_512 = icon(mark_rev, 512, PRIMARY)
    for name, im in [
        ("xunbao_logo_icon_transparent.png", icon_512),
        ("xunbao_logo_icon_transparent@1024.png", icon_1024),
        ("xunbao_logo_icon_144.png", icon_144),
        ("xunbao_logo_icon_white_bg.png", white_512),
        ("xunbao_logo_icon_primary_bg.png", primary_512),
    ]:
        im.save(OUT / name)
        made.append(OUT / name)

    print("· 图形 + 中文组合 …")
    combo = stacked(mark, word, 1024, 0.46, 0.055, 0.72, None)
    combo_w = stacked(mark, word, 1024, 0.46, 0.055, 0.72, WHITE)
    combo_h = horizontal(mark, word, 1200, 460, 312, 56, 566, None)
    for name, im in [
        ("xunbao_logo_combination.png", combo),
        ("xunbao_logo_combination_white_bg.png", combo_w),
        ("xunbao_logo_combination_horizontal.png", combo_h),
    ]:
        im.save(OUT / name)
        made.append(OUT / name)

    print("· 启动页 / 分享卡 / Banner / 关于页 …")
    for name, im in [
        ("xunbao_logo_splash.png", splash(mark, word)),
        ("xunbao_logo_share_card.png", share_card(mark, word)),
        ("xunbao_logo_share_card_5x4.png", share_card_5x4(mark, word)),
        ("xunbao_logo_home_banner.png", home_banner(mark, word)),
        ("xunbao_logo_about_page.png", about_page(mark, word)),
    ]:
        im.convert("RGB").save(OUT / name)
        made.append(OUT / name)

    print("· 预览拼版 …")
    sheet = preview_sheet([
        ("icon_transparent", icon(mark, 420, None)),
        ("icon_white_bg", icon(mark, 420, WHITE)),
        ("icon_primary_bg", icon(mark_rev, 420, PRIMARY)),
        ("combination", combo),
        ("share_card 1:1", Image.open(OUT / "xunbao_logo_share_card.png").convert("RGBA")),
        ("splash 9:16", Image.open(OUT / "xunbao_logo_splash.png").convert("RGBA")),
        ("home_banner 16:9", Image.open(OUT / "xunbao_logo_home_banner.png").convert("RGBA")),
        ("about_page 3:4", Image.open(OUT / "xunbao_logo_about_page.png").convert("RGBA")),
        ("share_card 5:4", Image.open(OUT / "xunbao_logo_share_card_5x4.png").convert("RGBA")),
        ("combination_white_bg", combo_w),
        ("combination_horizontal", combo_h),
    ])
    sheet.save(OUT / "preview_brand_sheet.png")
    made.append(OUT / "preview_brand_sheet.png")

    if not args.no_clean:
        print("· 生成 vi/clean/ 去水印原图 …")
        for p in sorted(VI.glob("*.png")):
            box, how = clean_copy(p, VI / "clean" / p.name)
            print(f"   {p.name}: 水印区 {box} → {how}")

    report(made)
    print("\n== 头像安全区 ==")
    print(" " + check_icon_safety(mark, 512, 0.70))
    print(f" 取图窗口（避开右下水印）：图形 {MARK_WINDOW}（源 {MARK_SRC.name}）")
    print(f"\n输出目录：{OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
