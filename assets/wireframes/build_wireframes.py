#!/usr/bin/env python3
"""「寻宝趣」小程序界面线框稿：375×812 × 6 屏，输出 2 张 3 联图。

只画结构与层级，不做视觉成品；颜色借用头像的橙/米/棕，用来判断品牌一致性。
所有图标用几何图形绘制，不依赖字体里的符号位（避免豆腐块）。
"""
from PIL import Image, ImageDraw, ImageFont

W, H = 375, 812
FONT = "/System/Library/Fonts/Hiragino Sans GB.ttc"

INK = (46, 35, 24)
INK2 = (107, 91, 75)
INK3 = (150, 133, 116)
LINE = (231, 223, 210)
BG = (250, 247, 241)
PAPER = (255, 247, 232)
ORANGE = (242, 106, 54)
ORANGE_DEEP = (217, 82, 42)
ORANGE_SOFT = (255, 224, 205)
GREEN = (47, 163, 107)
MAP_BG = (233, 239, 227)
MAP_PARK = (214, 230, 198)
MAP_ROAD = (255, 255, 255)
MAP_WATER = (205, 224, 238)
BLUE = (58, 132, 214)
WHITE = (255, 255, 255)


def font(size, weight="r"):
    return ImageFont.truetype(FONT, size, index=2 if weight == "b" else 0)


def text(d, xy, s, size=13, color=INK, weight="r", anchor="la"):
    d.text(xy, s, font=font(size, weight), fill=color, anchor=anchor)


def rbox(d, box, r=12, fill=None, outline=None, width=1):
    d.rounded_rectangle(box, radius=r, fill=fill, outline=outline, width=width)


# ------------------------------------------------------------------ 图标
def icon_chevron(d, x, y, s=7, color=INK, w=2, dir="left"):
    k = s if dir == "left" else -s
    d.line([(x + k, y - s), (x - k, y), (x + k, y + s)],
           fill=color, width=w, joint="curve")


def icon_close(d, x, y, s=6, color=INK2, w=2):
    d.line([(x - s, y - s), (x + s, y + s)], fill=color, width=w)
    d.line([(x + s, y - s), (x - s, y + s)], fill=color, width=w)


def icon_check(d, x, y, s=5, color=WHITE, w=2):
    d.line([(x - s, y), (x - s / 3, y + s * 0.7), (x + s, y - s * 0.7)], fill=color, width=w, joint="curve")


def icon_arrow_ne(d, x, y, s=9, color=ORANGE, w=2):
    d.line([(x - s, y + s), (x + s, y - s)], fill=color, width=w)
    d.line([(x + s, y - s), (x + s * 0.2, y - s)], fill=color, width=w)
    d.line([(x + s, y - s), (x + s, y - s * 0.2)], fill=color, width=w)


def icon_star4(d, x, y, r, color):
    d.polygon([(x, y - r), (x + r * 0.28, y - r * 0.28), (x + r, y),
               (x + r * 0.28, y + r * 0.28), (x, y + r),
               (x - r * 0.28, y + r * 0.28), (x - r, y),
               (x - r * 0.28, y - r * 0.28)], fill=color)


def icon_tree(d, cx, cy, s=11, color=ORANGE_DEEP):
    d.polygon([(cx, cy - s), (cx + s, cy + s * 0.35), (cx - s, cy + s * 0.35)], fill=color)
    d.rectangle([cx - 2, cy + s * 0.35, cx + 2, cy + s * 0.85], fill=color)


def icon_mountain(d, cx, cy, s=11, color=ORANGE_DEEP):
    d.polygon([(cx - s, cy + s * 0.6), (cx - s * 0.25, cy - s * 0.5), (cx + s * 0.4, cy + s * 0.6)], fill=color)
    d.polygon([(cx + s * 0.05, cy + s * 0.6), (cx + s * 0.55, cy - s * 0.15), (cx + s, cy + s * 0.6)], fill=color)


def icon_gift(d, cx, cy, s=10, color=ORANGE_DEEP):
    d.rectangle([cx - s, cy - s * 0.4, cx + s, cy + s * 0.9], fill=color)
    d.rectangle([cx - s * 0.2, cy - s * 0.4, cx + s * 0.2, cy + s * 0.9], fill=WHITE)
    d.rectangle([cx - s, cy - s * 0.15, cx + s, cy + s * 0.15], fill=WHITE)
    d.ellipse([cx - s * 0.55, cy - s, cx - s * 0.02, cy - s * 0.35], fill=color)
    d.ellipse([cx + s * 0.02, cy - s, cx + s * 0.55, cy - s * 0.35], fill=color)


def icon_home(d, x, y, s=7, color=ORANGE):
    d.polygon([(x, y - s), (x + s, y), (x + s * 0.7, y), (x + s * 0.7, y + s), (x - s * 0.7, y + s), (x - s * 0.7, y), (x - s, y)], fill=color)


def icon_person(d, x, y, s=6, color=INK3):
    d.ellipse([x - s * 0.45, y - s, x + s * 0.45, y - s * 0.1], fill=color)
    d.pieslice([x - s * 0.8, y - s * 0.15, x + s * 0.8, y + s * 1.4], 180, 360, fill=color)


def icon_pencil(d, x, y, s=6, color=INK3):
    d.line([(x - s, y + s), (x + s * 0.7, y - s * 0.7)], fill=color, width=2)
    d.polygon([(x - s - 2, y + s + 2), (x - s + 1, y + s - 1), (x - s - 1, y + s + 1)], fill=color)


# ------------------------------------------------------------------ 组件
def status_bar(d, color=INK):
    text(d, (24, 15), "9:41", 12, color, "b")
    for i, bw in enumerate([16, 14, 20]):
        x = 296 + i * 24
        d.rounded_rectangle([x, 17, x + bw, 26], 2, fill=color)


def nav(d, title, left="back", right=None, bg=BG, color=INK):
    d.rectangle([0, 0, W, 96], fill=bg)
    status_bar(d, color)
    if left == "back":
        icon_chevron(d, 26, 72, 7, color)
    elif left == "close":
        icon_close(d, 26, 72, 6, (107, 91, 75) if color == INK else color)
    text(d, (W / 2, 71), title, 15, color, "b", "mm")
    if right:
        text(d, (W - 20, 71), right, 12, (107, 91, 75) if color == INK else color, "r", "rm")


def tab_bar(d, active=0):
    d.rectangle([0, H - 72, W, H], fill=WHITE)
    d.line([0, H - 72, W, H - 72], fill=LINE)
    icon_home(d, 94, H - 46, 7, ORANGE if active == 0 else INK3)
    icon_person(d, 281, H - 51, 6, ORANGE if active == 1 else INK3)
    text(d, (94, H - 26), "首页", 10, ORANGE if active == 0 else INK3, "r", "mm")
    text(d, (281, H - 26), "我的", 10, ORANGE if active == 1 else INK3, "r", "mm")


def map_bg(d, top=96, bottom=H):
    d.rectangle([0, top, W, bottom], fill=MAP_BG)
    d.ellipse([-60, top + 40, 150, top + 230], fill=MAP_PARK)
    d.ellipse([210, top + 250, 420, top + 430], fill=MAP_PARK)
    d.ellipse([-40, top + 330, 140, top + 470], fill=MAP_WATER)
    d.line([(0, top + 170), (W, top + 120)], fill=MAP_ROAD, width=14)
    d.line([(120, top), (170, bottom)], fill=MAP_ROAD, width=12)
    d.line([(0, top + 360), (W, top + 330)], fill=MAP_ROAD, width=10)


def pin(d, xy, label, color=ORANGE, r=13):
    x, y = xy
    d.ellipse([x - r, y - r, x + r, y + r], fill=color, outline=WHITE, width=2)
    text(d, (x, y), label, 10, WHITE, "b", "mm")


def cta(d, label, y=H - 96, sub=None):
    rbox(d, [20, y, W - 20, y + 52], 26, fill=ORANGE)
    text(d, (W / 2, y + 26), label, 15, WHITE, "b", "mm")
    if sub:
        text(d, (W / 2, y + 68), sub, 10, INK3, "r", "mm")


# ---------------------------------------------------------------- 01 首页
def screen_home():
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    status_bar(d)
    text(d, (20, 52), "寻宝趣", 21, INK, "b")
    rbox(d, [300, 50, 355, 76], 13, fill=WHITE, outline=LINE)
    text(d, (327, 63), "长沙", 10, INK2, "r", "mm")

    # 主卡（内容画在独立图层再裁剪，避免装饰圆溢出）
    card = Image.new("RGBA", (W - 40, 160), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    rbox(cd, [0, 0, W - 40, 160], 24, fill=ORANGE)
    cd.ellipse([195, -30, 380, 160], fill=(255, 138, 88))
    text(cd, (20, 20), "周末带娃", 12, (255, 226, 210))
    text(cd, (20, 40), "不用踩点，做条寻宝路线", 18, WHITE, "b")
    text(cd, (20, 70), "孩子主动走向下一个点", 12, (255, 234, 222))
    rbox(cd, [20, 96, 165, 136], 20, fill=WHITE)
    text(cd, (92, 116), "创建一场寻宝", 13, ORANGE_DEEP, "b", "mm")
    mask = Image.new("L", card.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, W - 40, 160], radius=24, fill=255)
    img.paste(card, (20, 100), mask)

    text(d, (20, 284), "参加别人的寻宝", 12, INK2, "b")
    rbox(d, [20, 306, 265, 354], 12, fill=WHITE, outline=LINE)
    text(d, (36, 330), "输入 6 位口令", 12, INK3, "r", "lm")
    rbox(d, [277, 306, 355, 354], 12, fill=PAPER, outline=ORANGE)
    text(d, (316, 330), "加入", 13, ORANGE_DEEP, "b", "mm")

    text(d, (20, 378), "我的活动", 12, INK2, "b")
    text(d, (W - 20, 382), "全部", 10, INK3, "r", "rm")
    rows = [
        ("烈士公园 · 秋日寻宝", "5 个点 · 1.4 公里", "待开始", ORANGE),
        ("国庆家庭寻宝", "4 个点 · 1.1 公里", "已完成", GREEN),
    ]
    y = 402
    for name, meta, badge, col in rows:
        rbox(d, [20, y, W - 20, y + 80], 16, fill=WHITE, outline=LINE)
        rbox(d, [32, y + 14, 84, y + 66], 12, fill=PAPER)
        text(d, (58, y + 40), "宝", 16, ORANGE, "b", "mm")
        text(d, (96, y + 18), name, 13, INK, "b")
        text(d, (96, y + 44), meta, 11, INK3)
        pw = d.textlength(badge, font=font(10)) + 18
        rbox(d, [W - 32 - pw, y + 30, W - 32, y + 52], 11, fill=WHITE, outline=col)
        text(d, (W - 32 - pw / 2, y + 41), badge, 10, col, "r", "mm")
        icon_chevron(d, W - 22, y + 40, 5, INK3, 1)
        y += 92

    text(d, (20, 598), "第一次用？先看 30 秒演示", 11, INK2)
    icon_chevron(d, 168, 604, 4, INK2, 1, "right")
    tab_bar(d, 0)
    return img


# ---------------------------------------------------------- 02 创建 1/3
def screen_template():
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    nav(d, "创建寻宝", "back", "1/3")
    for i in range(3):
        d.rounded_rectangle([20 + i * 112, 104, 124 + i * 112, 110], 3,
                            fill=ORANGE if i == 0 else LINE)
    text(d, (20, 124), "选一个起点", 19, INK, "b")
    text(d, (20, 152), "先选玩法，点位和线索我们给你填好", 11, INK2)

    cards = [
        ("公园寻宝", "5 个点 · 45 分钟 · 1.4 公里", "适合第一次：平路、多休息点", icon_tree),
        ("徒步寻宝", "6 个点 · 60 分钟 · 2.4 公里", "适合走得动的娃：上山也玩", icon_mountain),
        ("生日惊喜", "4 个点 · 30 分钟 · 室内外都行", "藏礼物用：终点是一件礼物", icon_gift),
    ]
    y = 186
    for i, (title, meta, desc, ic) in enumerate(cards):
        sel = i == 0
        rbox(d, [20, y, W - 20, y + 108], 18, fill=WHITE,
             outline=ORANGE if sel else LINE, width=2 if sel else 1)
        rbox(d, [36, y + 22, 100, y + 86], 14, fill=PAPER)
        ic(d, 68, y + 54)
        text(d, (114, y + 22), title, 15, INK, "b")
        text(d, (114, y + 48), meta, 11, INK2)
        text(d, (114, y + 70), desc, 10, INK3)
        if sel:
            d.ellipse([W - 54, y + 20, W - 30, y + 44], fill=ORANGE)
            icon_check(d, W - 42, y + 32)
        y += 120

    text(d, (20, 556), "选好后能改，不用想太久", 10, INK3)
    cta(d, "下一步：选点位", H - 108, "第 2 步约 2 分钟")
    return img


# ---------------------------------------------------------- 03 创建 2/3
def screen_points():
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    map_bg(d, 132, 500)
    pts = [(70, 420), (120, 330), (215, 300), (270, 215), (300, 150)]
    for a, b in zip(pts, pts[1:]):
        d.line([a, b], fill=ORANGE, width=4)
    for i, p in enumerate(pts, 1):
        pin(d, p, str(i), INK if i == 1 else ORANGE)
    d.ellipse([120 - 8, 330 - 8, 120 + 8, 330 + 8], fill=BLUE, outline=WHITE, width=3)

    nav(d, "选点位", "back", "2/3")
    d.rectangle([0, 96, W, 132], fill=WHITE)
    text(d, (20, 108), "起点 · 东门集合", 12, INK, "b")
    text(d, (120, 109), "5 个点 · 约 1.4 公里", 10, INK3)
    pw = d.textlength("自动推荐", font=font(10)) + 18
    rbox(d, [W - 20 - pw, 104, W - 20, 126], 11, fill=WHITE, outline=ORANGE)
    text(d, (W - 20 - pw / 2, 115), "自动推荐", 10, ORANGE_DEEP, "r", "mm")

    rbox(d, [0, 486, W, H], 24, fill=WHITE)
    rbox(d, [W / 2 - 18, 496, W / 2 + 18, 502], 3, fill=LINE)
    text(d, (20, 514), "点位顺序", 14, INK, "b")
    text(d, (W - 20, 518), "长按地图加点", 10, INK3, "r", "rm")
    rows = [
        ("1", "东门集合", "找到红色凉亭"),
        ("2", "湖边栈道", "数一数有几只鸭子"),
        ("3", "大草坪", "拍一张全家照"),
    ]
    y = 546
    for n, name, clue in rows:
        d.ellipse([24, y + 2, 52, y + 30], fill=PAPER)
        text(d, (38, y + 16), n, 11, ORANGE_DEEP, "b", "mm")
        text(d, (62, y), name, 13, INK, "b")
        text(d, (62, y + 21), clue, 10, INK3)
        icon_pencil(d, W - 26, y + 14)
        y += 46
    text(d, (20, y + 2), "还有 2 个点 ⋯", 10, INK3)
    cta(d, "下一步：写线索", H - 76)
    return img


# ---------------------------------------------------------- 04 现场寻宝
def screen_play():
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    map_bg(d, 104, 470)
    d.line([(96, 380), (150, 330), (240, 300), (262, 240)], fill=ORANGE, width=4)
    d.ellipse([96 - 9, 380 - 9, 96 + 9, 380 + 9], fill=BLUE, outline=WHITE, width=3)
    d.ellipse([262 - 34, 240 - 34, 262 + 34, 240 + 34], outline=ORANGE, width=2)
    pin(d, (262, 240), "2", ORANGE, 15)
    rbox(d, [232, 282, 292, 304], 11, fill=WHITE, outline=ORANGE)
    text(d, (262, 293), "120 米", 10, ORANGE_DEEP, "b", "mm")

    nav(d, "第 2 站 / 共 5 站", "close", "帮助")
    d.rectangle([0, 96, W, 104], fill=ORANGE)
    d.rectangle([0, 96, W * 0.4, 104], fill=ORANGE_DEEP)

    rbox(d, [0, 470, W, H], 24, fill=WHITE)
    d.ellipse([20, 486, 30, 496], fill=ORANGE)
    text(d, (40, 482), "线索", 11, INK3, "b")
    text(d, (20, 506), "找到那座红色的凉亭，", 16, INK, "b")
    text(d, (20, 530), "看看柱子上刻着什么字", 16, INK, "b")

    rbox(d, [20, 570, W - 20, 660], 16, fill=PAPER)
    text(d, (36, 582), "还有", 11, INK2)
    text(d, (36, 598), "120", 34, INK, "b")
    text(d, (110, 616), "米", 12, INK2)
    icon_arrow_ne(d, W - 56, 602, 10, ORANGE, 2)
    text(d, (W - 36, 632), "朝右上方走", 10, INK3, "r", "rm")

    rbox(d, [20, 676, W - 20, 728], 26, fill=(238, 234, 226))
    text(d, (W / 2, 702), "再走近一点就能打卡", 14, INK3, "b", "mm")
    text(d, (W / 2, 744), "定位不准？家长确认到达", 11, ORANGE_DEEP, "r", "mm")
    text(d, (W / 2, 768), "只在打卡时获取位置，不记录路线", 9, INK3, "r", "mm")
    return img


# ---------------------------------------------------------- 05 打卡成功
def screen_collect():
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)
    status_bar(d)
    icon_close(d, 26, 74, 7, INK2)

    cx, cy = W / 2, 250
    d.ellipse([cx - 74, cy - 74, cx + 74, cy + 74], fill=WHITE)
    d.ellipse([cx - 62, cy - 62, cx + 62, cy + 62], fill=ORANGE_SOFT)
    text(d, (cx, cy), "2", 52, ORANGE_DEEP, "b", "mm")
    for dx, dy, r in [(96, -60, 7), (-100, -30, 5), (86, 46, 4)]:
        icon_star4(d, cx + dx, cy + dy, r, ORANGE)

    text(d, (cx, 352), "找到第 2 个碎片", 20, INK, "b", "mm")
    text(d, (cx, 380), "还剩 3 站 · 大约 900 米", 12, INK2, "r", "mm")

    rbox(d, [20, 412, W - 20, 512], 16, fill=WHITE, outline=LINE)
    text(d, (36, 426), "下一站线索", 10, INK3, "b")
    text(d, (36, 448), "往湖边走，找一条", 13, INK)
    text(d, (36, 470), "伸进水里的木栈道", 13, INK)

    rbox(d, [20, 540, W - 20, 592], 26, fill=ORANGE)
    text(d, (W / 2, 566), "继续出发", 15, WHITE, "b", "mm")
    text(d, (W / 2, 618), "先休息一下", 12, INK2, "r", "mm")

    rbox(d, [20, 660, W - 20, 736], 16, fill=WHITE, outline=LINE)
    text(d, (36, 672), "已收集", 10, INK3, "b")
    for i in range(5):
        x = 40 + i * 52
        filled = i < 2
        d.ellipse([x, 696, x + 28, 724], fill=ORANGE if filled else (245, 238, 226))
        text(d, (x + 14, 710), str(i + 1), 11, WHITE if filled else INK3, "b", "mm")
    return img


# ---------------------------------------------------------- 06 完成
def screen_finish():
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    status_bar(d)
    nav(d, "寻宝完成", None, "分享")

    rbox(d, [20, 108, W - 20, 500], 22, fill=PAPER)
    text(d, (40, 126), "寻宝趣", 11, INK2, "b")
    text(d, (40, 148), "烈士公园 · 秋日寻宝", 17, INK, "b")
    text(d, (40, 176), "10 月 26 日 · 和周小满一起", 10, INK3)

    d.line([40, 202, W - 40, 202], fill=(238, 222, 198))
    text(d, (40, 218), "1.4", 44, ORANGE_DEEP, "b")
    text(d, (120, 252), "公里", 12, INK2)
    text(d, (200, 218), "5", 44, ORANGE_DEEP, "b")
    text(d, (232, 248), "个碎片", 12, INK2)

    text(d, (40, 294), "42 分钟", 12, INK2, "b")
    text(d, (100, 294), "· 平均每站 8 分钟", 11, INK3)

    rbox(d, [40, 326, W - 40, 436], 14, fill=WHITE)
    d.line([(70, 406), (120, 366), (200, 386), (250, 336), (300, 346)], fill=ORANGE, width=3)
    for p in [(70, 406), (120, 366), (200, 386), (250, 336), (300, 346)]:
        d.ellipse([p[0] - 4, p[1] - 4, p[0] + 4, p[1] + 4], fill=ORANGE)
    text(d, (W - 56, 418), "示意图", 9, INK3, "r", "rm")

    text(d, (40, 452), "结果卡不含精确地点和孩子信息", 9, INK3)

    rbox(d, [20, 530, W - 20, 582], 26, fill=ORANGE)
    text(d, (W / 2, 556), "保存结果卡", 15, WHITE, "b", "mm")
    rbox(d, [20, 596, W - 20, 646], 26, fill=WHITE, outline=LINE)
    text(d, (W / 2, 621), "再创建一场", 14, INK, "b", "mm")

    text(d, (W / 2, 676), "分享给一起玩过的家庭", 11, INK2, "r", "mm")
    for i, s in enumerate(["微信", "朋友圈", "海报"]):
        x = 120 + i * 68
        d.ellipse([x - 20, 700, x + 20, 740], fill=WHITE, outline=LINE)
        text(d, (x, 720), s[0], 12, INK2, "r", "mm")
        text(d, (x, 756), s, 9, INK3, "r", "mm")
    return img


def sheet(screens, path):
    gap, pad = 28, 24
    sw = W * len(screens) + gap * (len(screens) - 1) + pad * 2
    sh = H + pad * 2
    out = Image.new("RGB", (sw, sh), (245, 242, 236))
    x = pad
    for s in screens:
        out.paste(s, (x, pad))
        x += W + gap
    out.save(path)
    print(path, out.size)


if __name__ == "__main__":
    sheet([screen_home(), screen_template(), screen_points()], "assets/wireframes/sheet_1.png")
    sheet([screen_play(), screen_collect(), screen_finish()], "assets/wireframes/sheet_2.png")
