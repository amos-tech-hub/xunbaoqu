#!/usr/bin/env python3
"""「寻宝趣」品牌视觉规范一页纸（PNG）。

输出：assets/branding/xunbaoqu/brand_guidelines.png
内容：品牌色（含对比度）/ 配色比例 / 字级与字体 / 标识组合与安全区 / 三底色 / 最小尺寸 /
      禁用用法 / 图形元素与圆角、栅格。

所有数值与 code 里的常量同源（build_brand_assets.py / build_guidelines.py），
改色只改这里，重跑即更新规范图。
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "assets" / "branding"))

from build_brand_assets import (  # noqa: E402
    ACCENT, BG, INK, OUT, PRIMARY, ROAD, SAGE, SUB, WHITE,
    canvas, font, paste_fit,
)

W = 1600
PAD = 84
GUT = 32

# 色板（顺序 = 使用优先级）
SWATCHES = [
    ("品牌绿", PRIMARY, "#1EB64B", "主色：针身、主按钮、强调", "白字 2.7:1 · 只做大字/图形"),
    ("奶白", BG, "#FBF1E8", "底色：页面、卡片、启动页", "深绿字 6.4:1 ✓"),
    ("深绿", INK, "#096540", "文字与标准字：标题、正文、星星", "奶白底 6.4:1 ✓"),
    ("路线奶杏", ROAD, "#FEE1BD", "Logo 内路线、次级图形填充", "只做图形，不做文字"),
    ("暖橙", ACCENT, "#F7860D", "藏宝星、点缀、角标、强调图形", "只做图形（2.25:1）"),
    ("苔绿", SAGE, "#2AA163", "虚线路线、地图线、次级图形", "图形用；文字用 #2D7A59"),
]

RATIO = [("奶白 / 白 底", 62, BG), ("品牌绿 强调", 16, PRIMARY), ("深绿 文字·图形", 14, INK),
         ("暖橙 点缀", 8, ACCENT)]

TYPE_SCALE = [
    ("展示字 / Logo", "__WORDMARK__", 46, "b", "标准字图形文件，不参与正文排版"),
    ("一级标题", "带孩子走完一整场", 40, "b", "40 / 56 · 深绿 · 用于页面主标题"),
    ("二级标题", "这条路线有 5 个藏宝点", 28, "b", "28 / 42 · 深绿"),
    ("正文", "到了点位，孩子自己确认到达；家长只负责创建路线。", 22, "r", "22 / 36 · 深绿 / 辅助深苔"),
    ("说明 / 辅助", "亲子寻宝 · 家长创建 · 微信邀请", 18, "r", "18 / 28 · 辅助深苔 #2D7A59"),
]


def section(d: ImageDraw.ImageDraw, y: int, no: str, title: str, note: str = "") -> int:
    d.text((PAD, y), no, font=font(18, "b"), fill=ACCENT + (255,))
    d.text((PAD + 52, y - 6), title, font=font(30, "b"), fill=INK + (255,))
    if note:
        d.text((PAD + 52 + d.textlength(title, font=font(30, "b")) + 24, y + 6), note,
               font=font(17, "r"), fill=SUB + (220,))
    d.line([(PAD, y + 46), (W - PAD, y + 46)], fill=INK + (30,), width=2)
    return y + 72


def star5(d: ImageDraw.ImageDraw, cx: float, cy: float, r: float, fill, rot: float = -0.1, waist: float = 0.44) -> None:
    pts = []
    for i in range(10):
        ang = np.pi / 5 * i - np.pi / 2 + rot
        rr = r if i % 2 == 0 else r * waist
        pts.append((cx + rr * np.cos(ang), cy + rr * np.sin(ang)))
    d.polygon(pts, fill=fill)


def card(base: Image.Image, box, r=20, fill=WHITE, outline=None) -> None:
    layer = canvas(base.width, base.height)
    ImageDraw.Draw(layer).rounded_rectangle(box, radius=r, fill=fill + (255,) if len(fill) == 3 else fill,
                                            outline=outline)
    base.alpha_composite(layer)


def swatch_grid(base: Image.Image, y: int) -> int:
    cols, gap = 3, 24
    cw = (W - 2 * PAD - gap * (cols - 1)) // cols
    ch = 208
    for i, (name, rgb, hexv, use, note) in enumerate(SWATCHES):
        r, c = divmod(i, cols)
        x = PAD + c * (cw + gap)
        yy = y + r * (ch + gap)
        card(base, (x, yy, x + cw, yy + ch), 20, WHITE)
        blk = canvas(cw, 96)
        ImageDraw.Draw(blk).rounded_rectangle((0, 0, cw, 96), radius=18, fill=rgb + (255,))
        base.alpha_composite(blk, (x, yy))
        d = ImageDraw.Draw(base)
        d.text((x + 18, yy + 112), name, font=font(20, "b"), fill=INK + (255,))
        d.text((x + 18, yy + 140), hexv, font=font(15, "r"), fill=SUB + (255,))
        d.text((x + 18, yy + 164), use, font=font(13, "r"), fill=SUB + (235,))
        d.text((x + 18, yy + 184), note, font=font(13, "r"), fill=ACCENT + (240,))
    rows = (len(SWATCHES) + cols - 1) // cols
    return y + rows * (ch + gap)


def ratio_bar(base: Image.Image, y: int) -> int:
    bw = W - 2 * PAD - 2 * 28
    card(base, (PAD, y, W - PAD, y + 150), 20, WHITE)
    bar = canvas(bw, 64)
    d = ImageDraw.Draw(bar)
    x = 0
    for i, (label, pct, rgb) in enumerate(RATIO):
        ww = int(bw * pct / 100) if i < len(RATIO) - 1 else bw - x
        d.rectangle([x, 0, x + ww, 64], fill=rgb + (255,))
        d.line([(x, 0), (x, 64)], fill=INK + (40,), width=1)
        x += ww
    d.line([(0, 0), (bw, 0)], fill=INK + (40,), width=1)
    d.line([(0, 63), (bw, 63)], fill=INK + (40,), width=1)
    d.line([(bw - 1, 0), (bw - 1, 64)], fill=INK + (40,), width=1)
    base.alpha_composite(bar, (PAD + 28, y + 26))
    d2 = ImageDraw.Draw(base)
    x = PAD + 28
    for label, pct, rgb in RATIO:
        ww = int(bw * pct / 100)
        d2.text((x + 2, y + 104), f"{label} {pct}%", font=font(15, "r"), fill=SUB + (255,))
        if rgb == BG:
            d2.text((x + ww // 2 - 70, y + 50), "奶白 / 白 62%", font=font(14, "r"), fill=SUB + (230,))
        x += ww
    return y + 176


def logo_lockup(path_name: str, h: int) -> Image.Image:
    img = Image.open(OUT / path_name).convert("RGBA")
    w = int(img.width * h / img.height)
    return img.resize((w, h), Image.LANCZOS)


def clear_space_diagram(base: Image.Image, y: int) -> int:
    combo = logo_lockup("xunbao_logo_splash.png", 470)
    # 用母版组合更清楚：横版组合
    combo = logo_lockup("xunbao_logo_combination_horizontal.png", 210)
    cx = W // 2
    x0 = cx - combo.width // 2
    base.alpha_composite(combo, (x0, y + 34))
    d = ImageDraw.Draw(base)
    # 安全区 = 图形高度的 25%
    xs = int(210 * 0.25)
    box = (x0 - xs, y + 34 - xs, x0 + combo.width + xs, y + 34 + combo.height + xs)
    layer = canvas(base.width, base.height)
    dl = ImageDraw.Draw(layer)
    dash_rect(dl, box, PRIMARY + (255,), 3, 14, 10)
    base.alpha_composite(layer)
    d.text((box[0] + 4, box[1] - 40), f"安全留白 X = 图形高度 × 25% = {xs}px（图形 210px 高时）",
           font=font(15, "r"), fill=SUB + (255,))
    return y + combo.height + xs + 92


def dash_rect(d: ImageDraw.ImageDraw, box, color, width=2, dash=12, gap=8):
    x0, y0, x1, y1 = box
    for (xa, ya, xb, yb) in ((x0, y0, x1, y0), (x1, y0, x1, y1), (x1, y1, x0, y1), (x0, y1, x0, y0)):
        ln = ((xb - xa) ** 2 + (yb - ya) ** 2) ** 0.5
        n = max(1, int(ln // (dash + gap)))
        for i in range(n + 1):
            t0 = min(1.0, i * (dash + gap) / ln)
            t1 = min(1.0, (i * (dash + gap) + dash) / ln)
            if t1 <= t0:
                break
            d.line([(xa + (xb - xa) * t0, ya + (yb - ya) * t0),
                    (xa + (xb - xa) * t1, ya + (yb - ya) * t1)], fill=color, width=width)


def bg_versions(base: Image.Image, y: int) -> int:
    items = [("奶白底（默认）", "xunbao_logo_combination.png", BG),
             ("白底", "xunbao_logo_combination_white_bg.png", WHITE),
             ("品牌绿底（反白）", "xunbao_logo_icon_primary_bg.png", PRIMARY)]
    cw = (W - 2 * PAD - 2 * GUT) // 3
    ch = 300
    for i, (label, f, bg) in enumerate(items):
        x = PAD + i * (cw + GUT)
        tile = canvas(cw, ch, bg)
        ImageDraw.Draw(tile).rounded_rectangle((0, 0, cw - 1, ch - 1), radius=20, outline=INK + (34,), width=2)
        if label.startswith("品牌绿"):
            img = Image.open(OUT / f).convert("RGBA")
            img = img.resize((ch - 40, ch - 40), Image.LANCZOS)
            tile.alpha_composite(img, ((cw - img.width) // 2, 20))
        else:
            paste_fit(tile, Image.open(OUT / f).convert("RGBA"), (30, 24, cw - 30, ch - 56))
        base.alpha_composite(tile, (x, y))
        d = ImageDraw.Draw(base)
        d.text((x + 6, y + ch + 10), label, font=font(15, "r"),
               fill=(INK if bg in (WHITE, BG) else ACCENT) + (255,))
    return y + ch + 46


def min_size_row(base: Image.Image, y: int) -> int:
    rows = [("图标", "xunbao_logo_icon_transparent.png", 64),
            ("头像", "xunbao_logo_icon_transparent.png", 128),
            ("页面内", "xunbao_logo_icon_transparent.png", 48)]
    x = PAD
    baseline = y + 150
    for label, f, size in rows:
        img = Image.open(OUT / f).convert("RGBA").resize((size, size), Image.LANCZOS)
        chip = canvas(size, size, WHITE)
        chip.alpha_composite(img)
        base.alpha_composite(chip, (x, baseline - size))
        d = ImageDraw.Draw(base)
        d.text((x, baseline + 16), f"{label} · {size}px", font=font(15, "r"), fill=SUB + (255,))
        x += 128 + 84
    return y + 210


def donts_grid(base: Image.Image, y: int) -> int:
    mark = Image.open(OUT / "source" / "logo_mark_master.png").convert("RGBA")
    base_mark = mark.resize((150, int(150 * mark.height / mark.width)), Image.LANCZOS)
    tiles = []
    # 拉伸
    t = base_mark.resize((int(base_mark.width * 1.35), int(base_mark.height * 0.85)), Image.LANCZOS)
    tiles.append(("不要拉伸变形", t))
    # 改色
    arr = np.asarray(base_mark).copy()
    arr[..., 0] = (arr[..., 0] * 0.2 + 60).astype(np.uint8)
    arr[..., 1] = (arr[..., 1] * 0.3 + 130).astype(np.uint8)
    tiles.append(("不要改色 / 换渐层", Image.fromarray(arr, "RGBA")))
    # 投影
    shadow = canvas(base_mark.width + 40, base_mark.height + 40)
    sh = base_mark.getchannel("A").point(lambda v: int(v * 0.35))
    shLayer = Image.new("RGBA", sh.size, (0, 0, 0, 255))
    shLayer.putalpha(sh)
    shLayer = shLayer.filter(ImageFilter.GaussianBlur(7))
    shadow.alpha_composite(shLayer, (24, 26))
    shadow.alpha_composite(base_mark, (14, 14))
    tiles.append(("不要加投影 / 发光", shadow))
    # 旋转
    tiles.append(("不要旋转 / 倾斜", base_mark.rotate(14, resample=Image.BICUBIC, expand=True)))

    cw = (W - 2 * PAD - 3 * GUT) // 4
    ch = 250
    for i, (label, img) in enumerate(tiles):
        x = PAD + i * (cw + GUT)
        card(base, (x, y, x + cw, y + ch), 20, WHITE)
        base.alpha_composite(img, (x + (cw - img.width) // 2, y + (ch - 20 - img.height) // 2))
        d = ImageDraw.Draw(base)
        d.line([(x + cw - 54, y + 16), (x + cw - 22, y + 48)], fill=(198, 74, 46), width=5)
        d.line([(x + cw - 22, y + 16), (x + cw - 54, y + 48)], fill=(198, 74, 46), width=5)
        d.text((x + 16, y + ch + 10), label, font=font(15, "r"), fill=(198, 74, 46))
    return y + ch + 46


def elements_row(base: Image.Image, y: int) -> int:
    items = [
        ("藏宝星 五角，扁平", "star"),
        ("路线 虚线 + 定位点", "route"),
        ("圆角 16 / 24", "radius"),
        ("栅格 8 的倍数", "grid"),
    ]
    cw = (W - 2 * PAD - 3 * GUT) // 4
    ch = 190
    for i, (label, kind) in enumerate(items):
        x = PAD + i * (cw + GUT)
        card(base, (x, y, x + cw, y + ch), 20, WHITE)

    d = ImageDraw.Draw(base)
    # 星
    x0 = PAD
    star5(d, x0 + cw // 2, y + 76, 42, ACCENT + (255,))
    # 路线
    layer = canvas(base.width, base.height)
    dl = ImageDraw.Draw(layer)
    pts = [(x0 + cw + GUT + 30, y + 96), (x0 + cw + GUT + 120, y + 62), (x0 + cw + GUT + 210, y + 96)]
    for a, b in zip(pts, pts[1:]):
        seg = ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5
        n = max(1, int(seg // 18))
        for i in range(n + 1):
            t0, t1 = min(1, i * 18 / seg), min(1, (i * 18 + 11) / seg)
            if t1 <= t0:
                break
            dl.line([(a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0),
                     (a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1)], fill=SAGE + (220,), width=3)
    dl.ellipse([pts[1][0] - 11, pts[1][1] - 11, pts[1][0] + 11, pts[1][1] + 11],
               fill=BG + (255,), outline=SAGE + (230,), width=3)
    base.alpha_composite(layer)
    # 圆角
    xr = x0 + 2 * (cw + GUT)
    d.rounded_rectangle([xr + 24, y + 42, xr + cw - 24, y + 120], radius=20, outline=PRIMARY + (255,), width=3)
    # 栅格
    xg = x0 + 3 * (cw + GUT) + 26
    for gy in range(2):
        for gx in range(4):
            d.rectangle([xg + gx * 22, y + 62 + gy * 22, xg + gx * 22 + 18, y + 62 + gy * 22 + 18],
                        outline=INK + (90,), width=1)
    for i, (label, _) in enumerate(items):
        x = PAD + i * (cw + GUT)
        d.text((x + 16, y + ch - 34), label, font=font(14, "r"), fill=SUB + (255,))
    return y + ch + 30


def main() -> int:
    H = 3800                      # 先给足高度，最后按内容裁切
    base = canvas(W, H, BG)

    # 页眉
    mark = Image.open(OUT / "source" / "logo_mark_master.png").convert("RGBA")
    mh = 96
    mark = mark.resize((int(mark.width * mh / mark.height), mh), Image.LANCZOS)
    base.alpha_composite(mark, (PAD, 56))
    wm = Image.open(OUT / "source" / "wordmark_master.png").convert("RGBA")
    wh = 46
    wm_small = wm.resize((int(wm.width * wh / wm.height), wh), Image.LANCZOS)
    base.alpha_composite(wm_small, (PAD + mark.width + 28, 66))
    d = ImageDraw.Draw(base)
    d.text((PAD + mark.width + 28, 122), "品牌视觉规范 v1", font=font(20, "r"), fill=SUB + (255,))
    d.text((W - PAD - 330, 78), "微信小程序 · 上架资产配套", font=font(16, "r"), fill=SUB + (220,))
    d.text((W - PAD - 330, 104), "2026-11 · assets/branding/xunbaoqu", font=font(13, "r"),
           fill=SUB + (170,))
    d.line([(PAD, 186), (W - PAD, 186)], fill=INK + (40,), width=2)

    y = 216
    y = section(d, y, "01", "品牌色", "深绿写字、奶白托底、绿橙点睛")
    y = swatch_grid(base, y)
    y += 44
    y = section(d, y, "02", "配色比例", "页面别超过三种颜色")
    y = ratio_bar(base, y)
    y += 34
    y = section(d, y, "03", "字体与字级", "中文 Hiragino Sans GB（端上用 PingFang SC）")
    for label, sample, size, weight, note in TYPE_SCALE:
        d.text((PAD, y), label, font=font(15, "r"), fill=SUB + (255,))
        if sample == "__WORDMARK__":
            wm_row = Image.open(OUT / "source" / "wordmark_master.png").convert("RGBA")
            rh = size + 6
            wm_row = wm_row.resize((int(wm_row.width * rh / wm_row.height), rh), Image.LANCZOS)
            base.alpha_composite(wm_row, (PAD + 190, y - 10))
        else:
            d.text((PAD + 190, y - 8), sample, font=font(size, weight), fill=INK + (255,))
        d.text((W - PAD - 330, y + 4), note, font=font(13, "r"), fill=SUB + (210,))
        y += size + 34
    y += 18
    y = section(d, y, "04", "标识用法", "安全区、底色、最小尺寸")
    y = clear_space_diagram(base, y + 46)
    y = bg_versions(base, y)
    y = min_size_row(base, y)
    y += 40
    y = section(d, y, "05", "禁用用法", "任何一项都会让标识看起来不像正版")
    y = donts_grid(base, y)
    y += 30
    y = section(d, y, "06", "图形元素", "星、路线、圆角、栅格")
    y = elements_row(base, y)

    # 页脚：跟在内容后面，再按内容裁切
    y += 26
    d.line([(PAD, y), (W - PAD, y)], fill=INK + (28,), width=2)
    d.text((PAD, y + 18), "寻宝趣 · 品牌视觉规范 v1 · 配套资产见 assets/branding/xunbaoqu/",
           font=font(14, "r"), fill=SUB + (190,))
    out = base.crop((0, 0, W, min(H, y + 70)))
    out.convert("RGB").save(OUT / "brand_guidelines.png")
    print("saved", (OUT / "brand_guidelines.png"), out.size)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
