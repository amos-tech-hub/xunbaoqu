#!/usr/bin/env python3
"""「寻宝趣」高保真界面稿 v2：375×812(pt) 设计，2x 渲染（750×1624）。

视觉语言：暖橙 + 米纸 + 深棕；扁平插画地图；白卡浮起；胶囊按钮。
坐标统一用 pt 书写，内部乘 S 输出，和设计标注 1:1 对应。
"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter

S = 2
W, H = 375, 812
PX, PY = W * S, H * S
FONT = "/System/Library/Fonts/Hiragino Sans GB.ttc"

INK = (46, 35, 24)
INK2 = (107, 91, 75)
INK3 = (150, 133, 116)
LINE = (238, 229, 216)
BG = (250, 247, 241)
CARD = (255, 255, 255)
PAPER = (255, 246, 230)
ORANGE = (242, 106, 54)
ORANGE_LIGHT = (255, 138, 88)
ORANGE_DEEP = (217, 82, 42)
ORANGE_SOFT = (255, 226, 208)
GREEN = (47, 163, 107)
RED = (223, 71, 61)
BLUE = (58, 132, 214)
MAP_BG = (234, 240, 227)
MAP_PARK = (216, 232, 199)
MAP_PARK2 = (186, 215, 163)
MAP_POND = (203, 227, 240)
MAP_ROAD = (255, 255, 255)
SAND = (244, 233, 213)
DARK = (58, 44, 30)


def font(size, weight="r"):
    return ImageFont.truetype(FONT, int(size * S), index=2 if weight == "b" else 0)


def txt(d, x, y, s, size=13, color=INK, weight="r", anchor="la"):
    d.text((x * S, y * S), s, font=font(size, weight), fill=color, anchor=anchor)


def box(d, x0, y0, x1, y1, r=12, fill=None, outline=None, w=1):
    d.rounded_rectangle([x0 * S, y0 * S, x1 * S, y1 * S], radius=r * S,
                        fill=fill, outline=outline, width=max(1, int(w * S)))


def shadow(base, b, r=16, blur=14, dy=8, alpha=26):
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).rounded_rectangle(
        [b[0] * S, (b[1] + dy) * S, b[2] * S, (b[3] + dy) * S], radius=r * S, fill=(70, 40, 20, alpha))
    layer = layer.filter(ImageFilter.GaussianBlur(blur * S / 2))
    return Image.alpha_composite(base, layer)


def card(base, b, r=16, fill=CARD, outline=None, w=1, blur=14, dy=6, alpha=22):
    base = shadow(base, b, r, blur, dy, alpha)
    d = ImageDraw.Draw(base)
    d.rounded_rectangle([b[0] * S, b[1] * S, b[2] * S, b[3] * S], radius=r * S,
                        fill=fill, outline=outline, width=max(1, int(w * S)))
    return base


def vgrad(size, top, bottom):
    img = Image.new("RGB", size)
    d = ImageDraw.Draw(img)
    for y in range(size[1]):
        t = y / max(1, size[1] - 1)
        d.line([(0, y), (size[0], y)], fill=tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    return img


def chevron(d, x, y, s=6, color=INK, w=2, direction="left"):
    k = 1 if direction == "left" else -1
    d.line([((x + k * s) * S, (y - s) * S), ((x - k * s) * S, y * S), ((x + k * s) * S, (y + s) * S)],
           fill=color, width=max(1, int(w * S)), joint="curve")


def close_icon(d, x, y, s=6, color=INK2, w=2):
    d.line([((x - s) * S, (y - s) * S), ((x + s) * S, (y + s) * S)], fill=color, width=max(1, int(w * S)))
    d.line([((x + s) * S, (y - s) * S), ((x - s) * S, (y + s) * S)], fill=color, width=max(1, int(w * S)))


def check_icon(d, x, y, s=5, color=CARD, w=2):
    d.line([((x - s) * S, y * S), ((x - s / 3) * S, (y + s * 0.7) * S), ((x + s) * S, (y - s * 0.7) * S)],
           fill=color, width=max(1, int(w * S)), joint="curve")


def sparkle(d, x, y, r, color):
    pts = [(x, y - r), (x + r * 0.26, y - r * 0.26), (x + r, y), (x + r * 0.26, y + r * 0.26),
           (x, y + r), (x - r * 0.26, y + r * 0.26), (x - r, y), (x - r * 0.26, y - r * 0.26)]
    d.polygon([(px * S, py * S) for px, py in pts], fill=color)


def shard(d, x, y, r, fill, outline=None):
    """碎片：五边形宝石"""
    pts = [(x, y - r), (x + r * 0.95, y - r * 0.3), (x + r * 0.6, y + r * 0.85),
           (x - r * 0.6, y + r * 0.85), (x - r * 0.95, y - r * 0.3)]
    d.polygon([(px * S, py * S) for px, py in pts], fill=fill, outline=outline)


def tree(d, x, y, r=9, crown=MAP_PARK2, trunk=(178, 150, 112)):
    d.rectangle([(x - 1.1) * S, (y + r * 0.55) * S, (x + 1.1) * S, (y + r * 1.0) * S], fill=trunk)
    d.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=crown)
    d.ellipse([(x - r * 0.55) * S, (y - r * 0.85) * S, (x + r * 0.05) * S, (y - r * 0.25) * S],
              fill=(204, 227, 184))


def route(d, pts, color=ORANGE, w=4, dotted=False, caps=True):
    if dotted:
        for a, b in zip(pts, pts[1:]):
            steps = max(1, int((((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5) / 6))
            for i in range(0, steps, 2):
                t0, t1 = i / steps, min(1, (i + 1) / steps)
                d.line([((a[0] + (b[0] - a[0]) * t0) * S, (a[1] + (b[1] - a[1]) * t0) * S),
                        ((a[0] + (b[0] - a[0]) * t1) * S, (a[1] + (b[1] - a[1]) * t1) * S)],
                       fill=color, width=max(1, int(w * S)))
    else:
        d.line([(p[0] * S, p[1] * S) for p in pts], fill=color, width=max(1, int(w * S)), joint="curve")
        if caps:
            for p in pts:
                d.ellipse([(p[0] - w / 2) * S, (p[1] - w / 2) * S, (p[0] + w / 2) * S, (p[1] + w / 2) * S],
                          fill=color)


def pin(d, x, y, r=12, color=ORANGE, label=None):
    d.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=(255, 255, 255, 60))
    d.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=color, outline=CARD, width=int(1.6 * S))
    if label:
        txt(d, x, y, label, 9, CARD, "b", "mm")


def map_scene(size_pt, park=True, pond=True, roads=True, trees=True, route_pts=None, pins=None,
              start=None, mini=False):
    w, h = int(size_pt[0] * S), int(size_pt[1] * S)
    img = Image.new("RGB", (w, h), MAP_BG)
    d = ImageDraw.Draw(img)
    if pond:
        d.ellipse([(-0.18 * w), 0.5 * h, 0.45 * w, 1.15 * h], fill=MAP_POND)
    if park:
        d.ellipse([0.34 * w, 0.02 * h, 1.18 * w, 0.64 * h], fill=MAP_PARK)
        if not mini:
            d.ellipse([-0.12 * w, 0.0 * h, 0.3 * w, 0.42 * h], fill=MAP_PARK)
    if roads:
        d.line([(0, 0.33 * h), (w, 0.24 * h)], fill=MAP_ROAD, width=int(9 * S))
        d.line([(0.62 * w, 0), (0.53 * w, h)], fill=MAP_ROAD, width=int(8 * S))
        d.line([(0, 0.8 * h), (w, 0.88 * h)], fill=MAP_ROAD, width=int(6 * S))
        if not mini:
            d.line([(0.16 * w, 0), (0.26 * w, h)], fill=SAND, width=int(4 * S))
    if trees:
        for tx, ty, tr in [(0.1, 0.16, 7), (0.19, 0.27, 5), (0.45, 0.3, 6),
                           (0.78, 0.14, 5), (0.87, 0.44, 6), (0.14, 0.66, 5)]:
            tree(d, tx * w / S, ty * h / S, tr * (0.7 if mini else 1))
    if route_pts:
        route(d, route_pts, caps=not mini)
    if start:
        d.ellipse([(start[0] - 6) * S, (start[1] - 6) * S, (start[0] + 6) * S, (start[1] + 6) * S],
                  fill=BLUE, outline=CARD, width=int(2 * S))
    if pins:
        for i, p in enumerate(pins, 1):
            pin(d, p[0], p[1], 10, ORANGE, str(i))
    return img


def paste_rounded(base, img, box_pt, r=16):
    x0, y0, x1, y1 = [int(v * S) for v in box_pt]
    img = img.resize((x1 - x0, y1 - y0), Image.LANCZOS)
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, img.size[0] - 1, img.size[1] - 1], radius=r * S, fill=255)
    base.paste(img, (x0, y0), mask)


def status_bar(d, color=INK):
    txt(d, 24, 14, "9:41", 12, color, "b")
    for i, bw in enumerate([15, 13, 19]):
        x = 297 + i * 22
        d.rounded_rectangle([x * S, 18 * S, (x + bw) * S, 26 * S], 2 * S, fill=color)


def nav(d, title, left="back", right=None, bg=BG, color=INK):
    d.rectangle([0, 0, PX, 96 * S], fill=bg)
    status_bar(d, color)
    if left == "back":
        chevron(d, 26, 71, 6, color)
    elif left == "close":
        close_icon(d, 26, 71, 6, color)
    txt(d, W / 2, 71, title, 15, color, "b", "mm")
    if right:
        txt(d, W - 20, 71, right, 12, INK2 if color == INK else color, "r", "rm")


def cta(d, label, y=700, sub=None):
    box(d, 16, y, W - 16, y + 52, 26, fill=ORANGE)
    txt(d, W / 2, y + 26, label, 15, CARD, "b", "mm")
    if sub:
        txt(d, W / 2, y + 66, sub, 10, INK3, "r", "mm")


def tab_bar(d, active=0):
    box(d, 0, 744, W, H, 0, fill=CARD)
    d.line([0, 744 * S, PX, 744 * S], fill=LINE, width=max(1, int(0.6 * S)))
    hc = ORANGE if active == 0 else INK3
    d.polygon([(94 * S, 756 * S), (104 * S, 765 * S), (100 * S, 765 * S), (100 * S, 778 * S),
               (88 * S, 778 * S), (88 * S, 765 * S), (84 * S, 765 * S)], fill=hc)
    d.rectangle([(90 * S), (771 * S), (98 * S), (778 * S)], fill=CARD)
    pc = ORANGE if active == 1 else INK3
    d.ellipse([(280 - 4) * S, 756 * S, (280 + 4) * S, 764 * S], fill=pc)
    d.pieslice([(280 - 8) * S, 764 * S, (280 + 8) * S, 780 * S], 180, 360, fill=pc)
    txt(d, 94, 790, "首页", 10, ORANGE if active == 0 else INK3, "r", "mm")
    txt(d, 280, 790, "我的", 10, ORANGE if active == 1 else INK3, "r", "mm")


# --------------------------------------------------------------- 01 首页
def screen_home():
    img = Image.new("RGBA", (PX, PY), BG)
    d = ImageDraw.Draw(img)
    status_bar(d)
    txt(d, 20, 46, "寻宝趣", 22, INK, "b")
    box(d, 302, 50, 355, 72, 11, fill=CARD, outline=LINE)
    d.ellipse([311 * S, 58 * S, 317 * S, 64 * S], fill=ORANGE)
    txt(d, 321, 61, "长沙", 10, INK2, "r", "lm")

    # hero：橙色渐变 + 右侧藏宝图纸卡
    img = card(img, [16, 96, 359, 272], 24, ORANGE, blur=18, dy=10, alpha=40)
    hero = Image.new("RGBA", (343 * S, 176 * S), (0, 0, 0, 0))
    hg = vgrad((343 * S, 176 * S), (255, 154, 96), (233, 92, 44)).convert("RGBA")
    hero.alpha_composite(hg)
    img.paste(hero, (16 * S, 96 * S), hero)
    d = ImageDraw.Draw(img)

    # 图纸卡
    card_img = Image.new("RGBA", (118 * S, 132 * S), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card_img)
    cd.rounded_rectangle([0, 0, 118 * S, 132 * S], 14 * S, fill=(255, 249, 238, 255))
    cd.line([(10 * S, 116 * S), (34 * S, 88 * S), (64 * S, 96 * S), (92 * S, 52 * S)],
            fill=ORANGE, width=3 * S, joint="curve")
    for p in [(34, 88), (64, 96)]:
        cd.ellipse([(p[0] - 3) * S, (p[1] - 3) * S, (p[0] + 3) * S, (p[1] + 3) * S], fill=ORANGE)
    cd.ellipse([(10 - 3) * S, (116 - 3) * S, (10 + 3) * S, (116 + 3) * S], fill=BLUE)
    cd.line([(85 * S, 45 * S), (99 * S, 59 * S)], fill=RED, width=4 * S)
    cd.line([(99 * S, 45 * S), (85 * S, 59 * S)], fill=RED, width=4 * S)
    cshadow = card_img.filter(ImageFilter.GaussianBlur(0))
    img.alpha_composite(card_img, (212 * S, 112 * S))

    d = ImageDraw.Draw(img)
    txt(d, 36, 114, "周末出门", 11, (255, 231, 216))
    txt(d, 36, 134, "不用踩点，", 17, CARD, "b")
    txt(d, 36, 156, "也能做条寻宝路线", 17, CARD, "b")
    box(d, 36, 196, 178, 232, 18, fill=CARD)
    txt(d, 107, 214, "创建一场寻宝", 13, ORANGE_DEEP, "b", "mm")

    txt(d, 20, 294, "参加别人的寻宝", 12, INK2, "b")
    box(d, 16, 316, 255, 364, 13, fill=CARD, outline=LINE)
    txt(d, 32, 340, "输入 6 位口令", 12, INK3, "r", "lm")
    box(d, 267, 316, 359, 364, 13, fill=PAPER, outline=(247, 190, 160))
    txt(d, 313, 340, "加入", 13, ORANGE_DEEP, "b", "mm")

    txt(d, 20, 388, "我的活动", 12, INK2, "b")
    txt(d, 359, 390, "全部", 10, INK3, "r", "rm")

    rows = [("烈士公园 · 秋日寻宝", "5 个点 · 1.4 公里", "待开始", ORANGE, True),
            ("国庆家庭寻宝", "4 个点 · 1.1 公里", "已完成", GREEN, False)]
    y = 408
    for name, meta, badge, col, park in rows:
        img = card(img, [16, y, 359, y + 84], 16, CARD, blur=12, dy=5, alpha=18)
        thumb = map_scene((54, 54), park=park, pond=not park, mini=True,
                          route_pts=[(12, 44), (26, 26), (42, 30)], pins=[(42, 30)], start=(12, 44))
        paste_rounded(img, thumb, [30, y + 15, 84, y + 69], 12)
        d = ImageDraw.Draw(img)
        txt(d, 96, y + 18, name, 14, INK, "b")
        txt(d, 96, y + 44, meta, 11, INK3)
        pw = d.textlength(badge, font=font(10)) / S + 16
        box(d, W - 40 - pw, y + 32, W - 40, y + 52, 10, fill=CARD, outline=col)
        txt(d, W - 40 - pw / 2, y + 42, badge, 10, col, "b", "mm")
        chevron(d, W - 22, y + 42, 4, INK3, 1.4, "right")
        y += 94

    txt(d, 20, 606, "第一次用？先看 30 秒演示", 11, INK2)
    chevron(d, 172, 610, 4, INK2, 1.4, "right")
    tab_bar(d, 0)
    return img.convert("RGB")


# ------------------------------------------------------- 02 创建 · 选模板
def screen_template():
    img = Image.new("RGBA", (PX, PY), BG)
    d = ImageDraw.Draw(img)
    nav(d, "创建寻宝", "back", "1/3")
    for i in range(3):
        box(d, 16 + i * 116, 104, 128 + i * 116, 108, 2, fill=ORANGE if i == 0 else LINE)
    txt(d, 16, 122, "选一个起点", 22, INK, "b")
    txt(d, 16, 154, "先选玩法，点位和线索我们帮你填好", 11, INK2)

    cards = [("公园寻宝", "5 个点 · 45 分钟 · 1.4 公里", "适合第一次：平路、多休息点", "park"),
             ("徒步寻宝", "6 个点 · 60 分钟 · 2.4 公里", "适合体力好的队伍：上山也玩", "hill"),
             ("生日惊喜", "4 个点 · 30 分钟", "藏礼物用：终点是一件礼物", "gift")]
    y = 184
    for i, (title, meta, desc, kind) in enumerate(cards):
        sel = i == 0
        img = card(img, [16, y, 359, y + 100], 18, CARD,
                   outline=ORANGE if sel else None, w=1.6, blur=14, dy=6, alpha=22)
        if kind == "park":
            thumb = map_scene((70, 70), park=True, pond=True, trees=True,
                              route_pts=[(12, 58), (28, 34), (52, 38)], pins=[(52, 38)], start=(12, 58))
        elif kind == "hill":
            thumb = Image.new("RGB", (140, 140), (238, 243, 230))
            td = ImageDraw.Draw(thumb)
            td.ellipse([84, 6, 124, 46], fill=(255, 214, 168))
            td.polygon([(-10, 150), (52, 56), (120, 150)], fill=(198, 219, 178))
            td.polygon([(60, 150), (104, 82), (150, 150)], fill=(176, 203, 154))
            td.line([(14 * 2, 128 * 2), (52 * 2, 96 * 2), (92 * 2, 106 * 2), (118 * 2, 74 * 2)],
                    fill=ORANGE, width=6, joint="curve")
            td.ellipse([(118 - 7) * 2, (74 - 7) * 2, (118 + 7) * 2, (74 + 7) * 2],
                       fill=ORANGE, outline=(255, 255, 255), width=3)
        else:
            thumb = Image.new("RGB", (140, 140), (255, 243, 229))
            td = ImageDraw.Draw(thumb)
            td.rounded_rectangle([36, 66, 104, 120], 8, fill=(236, 100, 52))
            td.rounded_rectangle([30, 48, 110, 70], 8, fill=(250, 126, 72))
            td.rectangle([63, 48, 77, 120], fill=(255, 214, 168))
            td.rounded_rectangle([58, 84, 82, 104], 6, fill=(255, 199, 84))
            td.ellipse([52, 34, 70, 52], fill=(255, 199, 84))
            td.ellipse([70, 34, 88, 52], fill=(255, 199, 84))
            td.ellipse([64, 42, 76, 54], fill=(236, 100, 52))
        paste_rounded(img, thumb, [30, y + 15, 100, y + 85], 14)
        d = ImageDraw.Draw(img)
        txt(d, 112, y + 18, title, 15, INK, "b")
        txt(d, 112, y + 44, meta, 11, INK2)
        txt(d, 112, y + 66, desc, 10, INK3)
        if sel:
            d.ellipse([(334 - 10) * S, (y + 22 - 10) * S, (334 + 10) * S, (y + 22 + 10) * S], fill=ORANGE)
            check_icon(d, 334, y + 22, 5)
        else:
            d.ellipse([(334 - 9) * S, (y + 22 - 9) * S, (334 + 9) * S, (y + 22 + 9) * S],
                      outline=LINE, width=int(1.4 * S))
        y += 112

    txt(d, 16, 542, "选好后能改，不用想太久", 10, INK3)

    img = card(img, [16, 570, 359, 640], 16, PAPER, blur=10, dy=4, alpha=14)
    d = ImageDraw.Draw(img)
    d.ellipse([32 * S, 584 * S, 52 * S, 604 * S], fill=ORANGE)
    txt(d, 42, 594, "!", 10, CARD, "b", "mm")
    txt(d, 62, 582, "第一次做，4—5 个点就够", 11, INK, "b")
    txt(d, 62, 602, "再多就走不完，中途还要照顾体力", 10, INK2)
    txt(d, 62, 620, "30—45 分钟刚好，中途能坐下喝水", 10, INK2)

    cta(d, "下一步：选点位", 700, "第 2 步约 2 分钟")
    return img.convert("RGB")


# ------------------------------------------------------- 03 创建 · 选点位
def screen_points():
    img = Image.new("RGBA", (PX, PY), BG)
    d = ImageDraw.Draw(img)
    scene = map_scene((375, 409), park=True, pond=True, roads=True, trees=True)
    paste_rounded(img, scene, [0, 96, 375, 505], 0)
    d = ImageDraw.Draw(img)
    pts = [(55, 448), (112, 352), (196, 326), (252, 240), (300, 168)]
    route(d, pts, ORANGE, 4)
    for i, p in enumerate(pts, 1):
        pin(d, p[0], p[1], 12, DARK if i == 1 else ORANGE, str(i))

    nav(d, "选点位", "back", "2/3")
    img = card(img, [12, 104, 363, 144], 15, CARD, blur=10, dy=4, alpha=30)
    d = ImageDraw.Draw(img)
    d.ellipse([24 * S, 117 * S, 34 * S, 127 * S], fill=DARK)
    txt(d, 40, 114, "起点 · 东门集合", 12, INK, "b")
    txt(d, 40, 131, "5 个点 · 约 1.4 公里", 9, INK3)
    box(d, 288, 112, 355, 136, 12, fill=PAPER, outline=(247, 190, 160))
    txt(d, 321, 124, "自动推荐", 9, ORANGE_DEEP, "b", "mm")

    box(d, 0, 486, W, H, 24, fill=CARD)
    box(d, 172, 494, 203, 499, 3, fill=LINE)
    txt(d, 20, 510, "点位顺序", 15, INK, "b")
    txt(d, 355, 514, "长按地图加点", 10, INK3, "r", "rm")

    rows = [("1", "东门集合", "找到红色凉亭，看看柱子上刻着什么"),
            ("2", "湖边栈道", "数一数湖里有几只鸭子"),
            ("3", "大草坪", "在这里拍一张全家福")]
    y = 536
    for n, name, clue in rows:
        d.ellipse([20 * S, y * S, 44 * S, (y + 24) * S], fill=PAPER)
        txt(d, 32, y + 12, n, 11, ORANGE_DEEP, "b", "mm")
        txt(d, 54, y - 1, name, 13, INK, "b")
        txt(d, 54, y + 20, clue, 10, INK3)
        d.line([(20 * S, (y + 40) * S), (355 * S, (y + 40) * S)], fill=(245, 239, 229), width=max(1, int(0.6 * S)))
        y += 46

    txt(d, 20, y + 4, "还有 2 个点", 10, INK3)
    cta(d, "下一步：写线索", 700)
    return img.convert("RGB")


# ---------------------------------------------------------- 04 现场寻宝
def screen_play():
    img = Image.new("RGBA", (PX, PY), BG)
    d = ImageDraw.Draw(img)
    scene = map_scene((375, 374), park=True, pond=True, roads=True, trees=True)
    paste_rounded(img, scene, [0, 96, 375, 470], 0)
    d = ImageDraw.Draw(img)
    route(d, [(70, 330), (120, 275), (215, 255), (240, 190)], ORANGE, 4)
    d.ellipse([(240 - 42) * S, (190 - 42) * S, (240 + 42) * S, (190 + 42) * S],
              outline=ORANGE, width=int(1.1 * S))
    pin(d, 240, 190, 13, ORANGE, "2")
    d.ellipse([(70 - 7) * S, (330 - 7) * S, (70 + 7) * S, (330 + 7) * S], fill=BLUE, outline=CARD, width=int(2 * S))

    nav(d, "第 2 站 / 共 5 站", "close", "帮助")
    d.rectangle([0, 96 * S, PX, 100 * S], fill=(238, 229, 216))
    d.rectangle([0, 96 * S, int(PX * 0.4), 100 * S], fill=ORANGE)

    img = card(img, [16, 160, 150, 196], 18, CARD, blur=10, dy=4, alpha=36)
    d = ImageDraw.Draw(img)
    txt(d, 83, 178, "还有 120 米", 13, INK, "b", "mm")

    box(d, 0, 470, W, H, 24, fill=CARD)
    d.ellipse([20 * S, 486 * S, 28 * S, 494 * S], fill=ORANGE)
    txt(d, 36, 482, "线索", 11, INK3, "b")
    txt(d, 16, 502, "找到那座红色的凉亭，", 16, INK, "b")
    txt(d, 16, 526, "看看柱子上刻着什么字", 16, INK, "b")

    box(d, 16, 560, 359, 648, 18, fill=PAPER)
    txt(d, 32, 574, "还有", 11, INK2)
    txt(d, 32, 588, "120", 34, INK, "b")
    txt(d, 126, 610, "米", 12, INK2)
    d.line([(150 * S, 596 * S), (150 * S, 636 * S)], fill=(240, 214, 190), width=max(1, int(0.6 * S)))
    txt(d, 162, 596, "朝右上方走", 10, INK3)
    txt(d, 162, 616, "沿着湖边的小路", 10, INK3)
    d.line([(338 * S, 606 * S), (350 * S, 590 * S)], fill=ORANGE, width=int(2.4 * S))
    d.polygon([(352 * S, 588 * S), (344 * S, 590 * S), (350 * S, 596 * S)], fill=ORANGE)

    box(d, 16, 664, 359, 716, 26, fill=(238, 234, 226))
    txt(d, W / 2, 690, "再走近一点就能打卡", 14, INK3, "b", "mm")
    txt(d, W / 2, 736, "定位不准？手动确认到达", 11, ORANGE_DEEP, "r", "mm")
    txt(d, W / 2, 758, "只在打卡时获取位置，不记录路线", 9, INK3, "r", "mm")
    return img.convert("RGB")


# ---------------------------------------------------------- 05 打卡成功
def screen_collect():
    img = Image.new("RGBA", (PX, PY), PAPER)
    d = ImageDraw.Draw(img)
    status_bar(d)
    close_icon(d, 26, 72, 7, INK2)

    d.ellipse([(187 - 76) * S, (238 - 76) * S, (187 + 76) * S, (238 + 76) * S], fill=CARD)
    d.ellipse([(187 - 64) * S, (238 - 64) * S, (187 + 64) * S, (238 + 64) * S], fill=ORANGE_SOFT)
    txt(d, 187, 232, "2", 46, ORANGE_DEEP, "b", "mm")
    txt(d, 187, 272, "碎片", 10, ORANGE_DEEP, "r", "mm")
    for dx, dy, r in [(100, -60, 8), (-102, -28, 6), (88, 52, 5), (-74, 62, 4)]:
        sparkle(d, 187 + dx, 238 + dy, r, ORANGE)

    txt(d, 187, 330, "找到第 2 个碎片", 20, INK, "b", "mm")
    txt(d, 187, 358, "还剩 3 站 · 大约 900 米", 12, INK2, "r", "mm")

    img = card(img, [16, 392, 359, 492], 18, CARD, blur=12, dy=5, alpha=18)
    d = ImageDraw.Draw(img)
    txt(d, 32, 406, "下一站线索", 10, INK3, "b")
    txt(d, 32, 428, "往湖边走，找一条", 13, INK)
    txt(d, 32, 450, "伸进水里的木栈道", 13, INK)

    box(d, 16, 514, 359, 566, 26, fill=ORANGE)
    txt(d, W / 2, 540, "继续出发", 15, CARD, "b", "mm")
    txt(d, W / 2, 590, "先休息一下", 12, INK2, "r", "mm")

    img = card(img, [16, 628, 359, 716], 18, CARD, blur=12, dy=5, alpha=18)
    d = ImageDraw.Draw(img)
    txt(d, 32, 640, "碎片收藏", 10, INK3, "b")
    txt(d, 200, 640, "已走 0.9 公里 · 42 分钟", 9, INK3, "r", "rm")
    for i in range(5):
        x = 44 + i * 62
        filled = i < 2
        shard(d, x, 684, 15, ORANGE if filled else (245, 238, 226))
        txt(d, x, 684, str(i + 1), 10, CARD if filled else INK3, "b", "mm")
    return img.convert("RGB")


# -------------------------------------------------------------- 06 完成
def screen_finish():
    img = Image.new("RGBA", (PX, PY), BG)
    d = ImageDraw.Draw(img)
    nav(d, "寻宝完成", None, "分享")

    img = card(img, [16, 104, 359, 512], 22, PAPER, blur=16, dy=8, alpha=20)
    d = ImageDraw.Draw(img)
    txt(d, 36, 122, "寻宝趣", 10, INK2, "b")
    txt(d, 36, 142, "烈士公园 · 秋日寻宝", 17, INK, "b")
    txt(d, 36, 170, "10 月 26 日 · 和周小满一起", 10, INK3)
    d.line([(36 * S, 194 * S), (339 * S, 194 * S)], fill=(238, 222, 198), width=max(1, int(0.6 * S)))

    txt(d, 36, 206, "1.4", 38, ORANGE_DEEP, "b")
    w1 = d.textlength("1.4", font=font(38, "b")) / S
    txt(d, 36 + w1 + 7, 252, "公里", 11, INK2, "r", "ls")
    txt(d, 196, 206, "5", 38, ORANGE_DEEP, "b")
    w2 = d.textlength("5", font=font(38, "b")) / S
    txt(d, 196 + w2 + 7, 252, "个碎片", 11, INK2, "r", "ls")
    txt(d, 36, 266, "42 分钟", 12, INK2, "b")
    txt(d, 96, 267, "· 平均每站 8 分钟", 10, INK3)

    mini = map_scene((303, 104), park=True, pond=True, roads=False, trees=True, mini=True)
    m = ImageDraw.Draw(mini)
    rp = [(40, 86), (96, 46), (160, 62), (208, 30), (266, 40)]
    route(m, rp, ORANGE, 3, caps=False)
    for p in rp:
        m.ellipse([(p[0] - 3) * S, (p[1] - 3) * S, (p[0] + 3) * S, (p[1] + 3) * S], fill=ORANGE)
    m.ellipse([(40 - 5) * S, (86 - 5) * S, (40 + 5) * S, (86 + 5) * S], fill=BLUE, outline=CARD, width=2 * S)
    m.ellipse([(266 - 8) * S, (40 - 8) * S, (266 + 8) * S, (40 + 8) * S], outline=ORANGE, width=2 * S)
    paste_rounded(img, mini, [36, 296, 339, 400], 14)
    d = ImageDraw.Draw(img)
    txt(d, 36, 412, "结果卡不含精确地点和个人信息", 9, INK3)
    txt(d, 36, 430, "寻宝趣 · 出发，去寻宝", 9, (198, 168, 138))
    txt(d, 36, 454, "再创建一场，就用上次的 5 个点", 9, ORANGE_DEEP, "r")

    box(d, 16, 540, 359, 592, 26, fill=ORANGE)
    txt(d, W / 2, 566, "保存结果卡", 15, CARD, "b", "mm")
    box(d, 16, 606, 359, 654, 26, fill=CARD, outline=LINE)
    txt(d, W / 2, 630, "再创建一场", 14, INK, "b", "mm")

    txt(d, W / 2, 684, "分享给一起玩过的人", 10, INK3, "r", "mm")
    # 微信气泡
    x = 108
    d.rounded_rectangle([(x - 20) * S, 704 * S, (x + 20) * S, 742 * S], 14 * S, fill=CARD)
    d.rounded_rectangle([(x - 20) * S, 704 * S, (x + 20) * S, 742 * S], 14 * S, outline=LINE, width=1 * S)
    d.ellipse([(x - 11) * S, 713 * S, (x - 1) * S, 723 * S], fill=INK2)
    d.ellipse([(x + 1) * S, 713 * S, (x + 11) * S, 723 * S], fill=INK2)
    d.polygon([((x - 10) * S, 726 * S), ((x - 16) * S, 736 * S), ((x - 4) * S, 726 * S)], fill=INK2)
    txt(d, x, 764, "微信", 9, INK3, "r", "mm")
    # 朋友圈（相机）
    x = 187
    d.rounded_rectangle([(x - 20) * S, 704 * S, (x + 20) * S, 742 * S], 14 * S, fill=CARD)
    d.rounded_rectangle([(x - 20) * S, 704 * S, (x + 20) * S, 742 * S], 14 * S, outline=LINE, width=1 * S)
    d.rounded_rectangle([(x - 11) * S, 716 * S, (x + 11) * S, 732 * S], 3 * S, fill=INK2)
    d.ellipse([(x - 4) * S, 719 * S, (x + 4) * S, 727 * S], fill=CARD)
    txt(d, x, 764, "朋友圈", 9, INK3, "r", "mm")
    # 海报（图框）
    x = 266
    d.rounded_rectangle([(x - 20) * S, 704 * S, (x + 20) * S, 742 * S], 14 * S, fill=CARD)
    d.rounded_rectangle([(x - 20) * S, 704 * S, (x + 20) * S, 742 * S], 14 * S, outline=LINE, width=1 * S)
    d.rounded_rectangle([(x - 10) * S, 710 * S, (x + 10) * S, 734 * S], 3 * S, outline=INK2, width=2 * S)
    d.polygon([((x - 8) * S, 731 * S), ((x - 2) * S, 722 * S), ((x + 3) * S, 728 * S), ((x + 9) * S, 718 * S),
               ((x + 9) * S, 731 * S)], fill=INK2)
    txt(d, x, 764, "海报", 9, INK3, "r", "mm")
    return img.convert("RGB")


def sheet(screens, path, gap=40, pad=40):
    sw = W * S * len(screens) + gap * (len(screens) - 1) + pad * 2
    sh = PY + pad * 2
    out = Image.new("RGB", (sw, sh), (243, 239, 232))
    x = pad
    for s in screens:
        out.paste(s, (x, pad))
        x += W * S + gap
    out.save(path)
    print(path, out.size)


if __name__ == "__main__":
    screens = [screen_home(), screen_template(), screen_points(),
               screen_play(), screen_collect(), screen_finish()]
    names = ["home", "template", "points", "play", "collect", "finish"]
    for s, n in zip(screens, names):
        s.save(f"assets/hifi/{n}.png")
    sheet(screens[:3], "assets/hifi/sheet_a.png")
    sheet(screens[3:], "assets/hifi/sheet_b.png")
