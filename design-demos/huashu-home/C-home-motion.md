# C · 首页动效 / 地图收缩 + mini 区头

> 用户上一轮说「可以」，接的是「首屏动效/地图收缩 + 区头吸顶」。**只做滚动视觉，不改功能，不改 `h5-app/` 代码。**

## 1. 做了什么

- **滚 36px**：地图 `320 → 150`（height 0.28s ease）；口号卡、图例、5站·1.4km、示意图注记 `opacity 0 / translateY(-4px)`（0.2s）；地图只留路线，把空间让给列表。
- **滚 120px**：出现 **mini 区头**「同城路线 · 长沙 / 我创建的 3 / 搜索」，固定在 nav 下方（top 88），和正文区头同一套内容；列表继续在下面滚。
- **滚 6px**：nav 加 `0 2px 10px rgba(61,54,36,.06)` 阴影。
- tab bar、home indicator、状态栏不动。

## 2. 为什么正文区头不做 sticky

实测首页内容高度 879、scroll 视口 724、最大滚动 155；「同城路线」区头在内容 y≈480，滚到底也只到 y≈325，**sticky 永远贴不到 top 0**。首页只有 2 条路线 + 口令 + 页脚，内容不够长。

所以改成 **mini 区头**：它不依赖内容长度，滚 120 就固定在 nav 下；正文区头仍留在内容里。这样“区头吸顶”真的能用，而不是做了个永远不吸的 sticky。

## 3. 阈值/参数

- 地图收缩：`scrollTop > 36`；`.map-wrap{height:150px}`；`transition:height .28s ease`。
- 淡出：口号/图例/状态/注记 `transition:opacity .2s ease,transform .2s ease`。
- mini：`scrollTop > 120`；`.home-mini` 44px 高，top 88，`var(--soft)` 实底 + 发丝线；显示 class 在 `.screen[data-screen=home].mini`。
- nav 阴影：`scrollTop > 6`；`.scrolled .nav`。
- 可复现：`?screen=home&scroll=60`、`?scroll=520`；`?noanim=1` 关闭过渡做静态截图。

## 4. 验证

- `scroll=60`：地图 150、口号/图例/状态/注记消失，续玩和动作上提，列表露出更多。
- `scroll=520`：max scroll 155，mini 区头在 nav 下；「我创建的 3 / 搜索」可点；列表、口令、页脚继续滚。
- 无 JS 报错；补 `window.onerror` 检查为 `NO_ERROR`。
- 本轮踩坑：motion CSS 用 `/* create flow */` 当锚点，又被 `replace` 全替换插进 `<script>`，造成 `SyntaxError`；用 `rfind` 删掉 JS 里的 CSS 段后恢复。另删掉 symbol 里重复的「示意图」文字（HTML 注记已有一份）。

## 5. 限制

- 地图收缩是**阈值过渡**，不是逐帧 scroll-linked；移动端快速滑动时是一次 0.28s 收起，不是跟手。
- mini 区头是原型里的固定条；落地到小程序需要配合 `page-container`/自定义导航/scroll-view，并处理 safe-area。
- 地图仍是 SVG 示意图，不接 GPS/导航/后端。
- 没有改 `h5-app/` 代码。

## 6. 文件

- `C-home-motion.png`：默认 / 滚 60 / 滚到底 3 屏。
- `C-motion-default-c.png` / `C-motion-s60-c.png` / `C-motion-s520-c.png`。
- `C-app.html`：`?screen=home&scroll=60|520`；mini 区头已接入。
- `C-app-board.png` 01 首页已换新图；`C-app-spec.md` / `polish-log.md` / `README.md` 同步。
