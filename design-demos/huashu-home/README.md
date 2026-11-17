# 寻宝趣首页 · 三方向设计交付

> 用 huashu-design 做的首页设计探索。**没有改线上小程序代码**，全部产出在 `design-demos/huashu-home/`。

## 先看什么

1. `compare.png`：三个完整方向的首屏并排（A/B/C）。
2. `thumbs.png`：六个候选总览（D/E/F 是备选）。
3. `dir-1.html` / `dir-2.html` / `dir-3.html`：完整首页，双击打开；图片已 base64 内嵌，无需 server。
4. `dir-1.png` / `dir-2.png` / `dir-3.png`：整页截图；`dir-N-first.png`：首屏 375×812 截图。

## 三个方向

| | 方向 | 逻辑 | 一句话 |
|---|---|---|---|
| A | 图形路线牌 | 佐藤可士和 · 大胆 | 品牌绿大块 + 巨针/星，两个动作条直接压在图形上；首屏转化最直接。 |
| B | 白纸寻宝 | 原研哉 · 安静 | 字、留白、细线；两个动作几乎不靠色块；给家长看的耐看版本。 |
| C | 户外行动台 | AllTrails / Topo · 清爽 | 长沙示意图 + 橙色路线；续玩浮在图下，两个动作落在图后。 |

备选：D 城市体验卡（Airbnb Experiences 逻辑）、E 寻宝任务盒（App 风格库 #3 Playful 3D）、F 民国书衣（东亚风格库 #3）。

## 共同约束

- 375×812 首屏，长页约 1100–1200；微信小程序；自定义导航：城市左、品牌居中、胶囊右；白底。
- 品牌 v2：`#1EB64B` / `#096540` / `#FBF1E8` / `#F7860D`；PingFang；真实 logo + 现有线性图标。
- 文案真实；路线名是长沙真实地点，点数/距离是示例，不编造参与人数和评价。
- 没有改 `h5-app/` 下任何文件。

## 过程文件

- `brand-spec.md`：品牌资产、色、字、形状、语气、禁用。
- `spec.md`：受众、场景、核心信息、格式、约束、成功标准、assumptions、form 五问。
- `directions.md`：六张方向卡（最佳设计师 ×2、现实参照 ×2、秒数轮盘 ×2）+ 选三张的理由。
- `thumbs.html` / `thumbs.png`：六个候选缩略图。
- `refs/`：Playful 3D、民国书衣、Topo Outdoor（AllTrails/Gaia 风格板）参考图。
- `polish-log.md`：每版最伤的三处与改法；记录了 playwright 缺失的降级方式。

## 参考与诚实说明

- AllTrails / Gaia GPS：真实产品；参考图是 skill 的 Topo Outdoor **风格板**，不是 App 截图。
- Airbnb Experiences：真实产品；`airbnb.com/experiences` 访问超时，**未直接截到图**，只按公开界面语言拆了卡片/分类结构，D 版因此只作备选。
- Playful 3D / 民国书衣：秒数 38 轮盘抽到；参考样张在 `refs/`。
- `learn.py` / `ledger` 为空；`design_lint.py check/compare` 因缺 Python playwright 跳过，已用 Chrome 截图人工核对。

## 下一步

请从 A / B / C 选一个（也可以「A 的结构 + C 的地图」这样混合）。选定后我会：
1. 写 `direction-approved.md`（记录你选的原话）；
2. 做正式版 2 轮打磨、交互态、真机字号/胶囊检查；
3. 再讨论是否落到小程序代码——本轮按你的要求没有改代码。

---

## A 细化（用户已选 A）

- `A-final.html` / `A-final.png` / `A-final-first.png`：细化后的完整首页。
- `A-before-after.png`：选定方向 A 与细化后的首屏对照 + 6 条改动说明。
- `A-states.html` / `A-states.png`：组件与状态板（动作条按压、续玩进度点、玩法 tab、路线行、6 格口令、城市选择弹层）。
- `A-spec.md`：可直接照着落 WXSS/WXML 的数值 spec（仍然没有改代码）。
- `direction-approved.md`：记录展示过的 A/B/C、用户原话「用A的方向细化首页 不改代码」、选定 A。

**当前状态**：A 已细化并过 2 轮打磨；没有改 `h5-app/`。下一步等用户确认细化稿，再决定是否落地代码。

---

## C 细化（用户追加）

- `C-final.html` / `C-final.png` / `C-final-first.png`：细化后的 C 首页。
- `C-map-detail.png`：地图 750×680 细节（5 站路线、图例、状态胶囊、比例尺、指北）。
- `C-before-after.png`：C 方向稿 vs 细化后 + 6 条改动。
- `C-spec.md`：地图/组件/交互的实现数值。
- `direction-approved.md` 已追加「用C细化一下 不改代码」；A/C 两版细化稿并存，最终落地等用户定。

**当前状态**：A、C 两版都已细化并过 2 轮；没有改 `h5-app/`。下一步等用户选 A 还是 C，再讨论落地代码。

---

## C 的 APP 原型（用户追加：要用做 APP 的方式）

- `C-app.html`：**可点击 APP 原型**，单文件、图片 base64 内嵌，双击打开。
  - 真实 tab bar（项目 tab 图标）：首页 / 创建 / 背包 / 我的。
  - 首页 → 发现 → 路线详情 → 现场打卡；创建/城市为底部弹层；打卡后 CTA/进度/地图当前站切换。
  - 可用 `?screen=home|discover|detail|play|bag|mine` 直接打开某一屏；`?sheet=city|create` 打开弹层；`?screen=play&checked=1` 打开打卡成功态。
- `C-app-board.png`：9 屏展示板（主流程 4 屏 + 辅助/弹层/打卡态 5 屏）。
- `C-app-home-c.png` / `C-app-play-c.png` / `C-app-check-c.png` 等：各屏 750×1624 截图。
- `C-app-spec.md`：APP IA、屏幕、交互、视觉、限制。
- `C-final.html` 仍保留，作为单页长滚动的视觉参考。

**当前状态**：C 已从「长页设计稿」升级为「多屏可点击 APP 原型」；仍然没有改 `h5-app/` 代码，最终落地等用户确认。

### C-app 第二轮优化

- **固定导航**：nav 44 固定，内容在 `.scroll` 独立滚动；详情 CTA 吸底、现场上下两段固定。
- **发现筛选真过滤**：全部/亲子/城市/爬山/组队；组队空态带「创建一条 →」。截图：`C-app-empty-c.png`。
- **APP 状态**：背包 tab 2 个新碎片 badge、底部 home indicator、屏入 0.22s、当前站/蓝点呼吸。
- 截图加 `?noanim=1` 关闭动画（headless 会把屏入冻结在半透明）。
- 可用 `?screen=discover&filter=组队` 直接看空态。

### C-app 第三轮：创建三步 + 图鉴

- `C-create-board.png`：创建三步 + 发布成功 4 屏展示板。
- `C-create-step1-c.png` / `step2-c.png` / `step3-c.png` / `C-create-published-c.png`：各步截图。
- `C-app-bag-c.png`：背包新增「碎片图鉴 3/6」。
- `C-app.html` 创建 tab/首页创建/空态 CTA 都进入三步流程；`?screen=create&step=1|2|3`、`?screen=published` 可直接打开。
- 创建页是 flex 布局：nav 固定、中间 `.create-page` 滚动、底部主按钮固定；地图点选加点、点位自动编号、口令可换。

### C-app 第四轮：点位编辑

- `C-create-point-c.png`：点位编辑 sheet（第 2 个点位）。
- `C-create-board.png` 已扩成 5 屏：选模板 → 标点位 → 点位编辑 → 发布 → 发布成功。
- `C-app.html` 支持 `?screen=create&step=2&point=1` 直接打开点位编辑；点列表任意点位也会打开。
- 点位改名/线索只改当前原型内存；照片只做入口（toast），不接相册/后端。

### C-app 第五轮：发布后的本地状态

- 发布成功会同时写入「我的 → 我创建的」和「发现 → 我创建的」：名称、点数、口令、`我创建的 · 新` 标签、我的创建路线数 +1。
- `C-app-discover-c.png` / `C-app-mine-c.png` 展示了「我创建的」卡片；`C-create-published-c.png` 增加「已保存到我的/发现」。
- 发布后的路线只在当前页面内存，刷新重置；详情复用示例站点/统计，只有标题和 tag 切换。
- 本轮踩坑：CSS 用 `/* create flow */` 当锚点误插进 JS 导致 SyntaxError，已修复并加 `window.onerror` 检查。

### 首页打磨（专业 · 精细 · 易用）

- `C-home-before-after.png`：前后首屏 + 8 条改动。
- `C-home-before-c.png` / `C-app-home-c.png`：前后对照。
- 首页玩法 chip 变发现筛选快捷入口（亲子/城市/组队/爬山）；「发现路线」「查看全部」重置全部；续玩补「第 3 站·大草坪」；创建副标 3 步/2 分钟；口号卡去重；路线卡 chevron + meta 12。
- `C-app.html?screen=home` 可点；`C-app-board.png` 01 首页已换新图。

### 首页第二轮：搜索 + 我创建的 + 空态

- `C-home-round2.png`：首页区头 + 搜索有结果 + 搜索空态 3 屏展示板。
- `C-r2-home-c.png` / `C-r2-search-c.png` / `C-r2-empty-c.png`：首页区头、搜索「烈士」、搜索「雪山」空态。
- 首页同城路线区头：`我创建的 3 ｜ 搜索`；搜索进发现并聚焦；示例路线移到页脚。
- 发现搜索是真 `input type=search`，按标题过滤、和玩法 chip 叠加；搜索/玩法空态分开；`我创建的`/`同城路线` 分组无结果时整组隐藏。
- `?screen=discover&q=烈士` / `?q=雪山` 可直接看结果/空态；发布后首页「我创建的」3→4。

### 首页 UI 打磨（只收视觉）

- `C-home-ui-board.png`：UI 前后 + 8 条视觉改动。
- `C-home-ui-before-c.png` / `C-home-ui-c.png`：前后首屏。
- 地图 340→320、删假比例尺/指北/3 条街名；口号卡白底；续玩 32 +「继续 →」+ 7 个点；动作 icon 30 / 绿底 0.95；chips 32 +「全部 →」；区头 6px 热区；路线卡轻阴影；tab 9.5。
- 单行图例试过压住「烈士公园」，回退 3 行紧凑版；地图仍示意图；不改代码。

### 首页动效：地图收缩 + mini 区头

- `C-home-motion.png`：默认 / 滚 60 / 滚到底 3 屏。
- `C-motion-default-c.png` / `C-motion-s60-c.png` / `C-motion-s520-c.png`。
- 滚 36px 地图 320→150；滚 120px 出现 mini 区头（同城路线 / 我创建的 3 / 搜索）；滚 6px nav 阴影；tab 不动。
- 正文区头不做 sticky：首页内容 879、视口 724、maxScroll 155，sticky 永远贴不到顶；改用 mini 区头。
- `?screen=home&scroll=60|520` 可复现；`?noanim=1` 关闭过渡；不改代码。

### 首页：我创建的展开

- `C-home-created-board.png`：首页入口 + 我创建的面板 + 5 条改动。
- `C-home-created-c.png` / `C-home-created-before-c.png`。
- 首页区头 / mini 的「我创建的 3」→ 底部面板：最近 3 条、点行看详情、新建/去我的；发布 prepend、计数 3→4。
- `?screen=home&sheet=created` 可直接看；修 `.sheet-wrap` 的 `data-sheet` 冒泡 bug；不改代码。

### 搜索历史/热门词 + 真吸顶 nav

- `C-home-search-sticky.png`：搜索面板 + 真吸顶 nav 2 屏。
- `C-search-panel-c.png` / `C-sticky-s520-c.png`。
- 发现搜索 focus 空输入 → 最近搜索 + 热门 4 词；点词/Enter 记录；输入有值收起；外点关闭；历史只在原型内存。
- 首页滚 120 → nav 品牌切「同城路线」，mini 只留「我创建的 3 / 搜索」，nav+mini 两行 header 吸顶。
- `?screen=discover&panel=search` / `?screen=home&scroll=520` 可复现；`?noanim=1` 关过渡。


## 代码落地：首页 C 方向（2026-11-17）

- 已改 `h5-app/miniprogram/pages/home`：地图 hero + 续玩 + 双动作 + 玩法 chips + 竖向同城路线 + 6 位口令 + 吸顶 nav/mini。
- 地图资产：`h5-app/miniprogram/images/home-map.png`（长沙）/ `home-map-generic.png`（其他城市）。
- 旧首页备份：`design-demos/huashu-home/code-backup/`。
- 说明/偏差/下一步：`C-home-code.md`。
- 搜索历史/热门词、独立发现页、我创建的面板还没落（现有 App 没有 discover 页；下一步接）。


### 代码落地：发现页 + 搜索历史/热门（2026-11-17）

- 新增 `h5-app/miniprogram/pages/discover`：搜索历史/热门、玩法筛选、地图卡、我创建的、公开路线、空态。
- 首页「发现路线 / 全部 → / 查看全部同城路线 / 搜索 / mini 搜索」已接 discover；「我的路线」仍走 routes。
- 说明：`C-discover-code.md`；下一步 C 化详情/现场/背包/我的/创建。


### 代码落地：详情 / 现场 C 化（2026-11-17）

- `pages/activity/detail`：自定义 nav、真实 map hero、详情卡/stats/站点时间线/口令/粘底 CTA；保留收藏/举报/分享/编辑/删除/换口令。
- `pages/play`：自定义 nav + 真实 map + clue sheet；状态机/打卡/手动确认/团队/下一站逻辑不变。
- 说明：`C-detail-play-code.md`；下一步背包/我的/创建三步。


### 代码落地：背包 / 我的 C 化（2026-11-17）

- `pages/bag`：自定义 nav、seg、碎片/道具 3 列卡片、合成、小世界、截图 canvas C 色；数据/合成/摆放逻辑不变。
- `pages/mine`：自定义 nav、logo 头像、统计、背包入口、我创建的、收藏、相册、更多；数据/删除/海报逻辑不变。
- 说明：`C-bag-mine-code.md`；下一步创建三步/点位/线索/发布。


### 代码落地：token/tabBar/我的路线（2026-11-17）

- theme.js / app.wxss / theme.json 全换 C 奶油/深绿/橙；原生 tabBar 图标重上色（选中 #096540）。
- routes 页 C 化；create 页因 token 更新自动变奶油底。
- 说明：`C-tokens-routes-code.md`；下一步创建三步 C 化 + 编译走查。


### 代码落地：创建三步 C 化（2026-11-17）

- create/template、points、clues 全部 C 化：自定义 nav + 奶油底 + 深绿 CTA + 橙色 kicker。
- 数据/校验/地图布点/线索模板/发布/编辑/云端同步逻辑不变；点位编辑仍走系统弹窗。
- 说明：`C-create-code.md`。
- 代码侧 C 化全部覆盖；只剩开发者工具编译/走查（服务端口关闭，需要 IDE 侧开启）。


### 代码落地：collect/finish C 化（2026-11-17）

- play/collect、play/finish 两页 C 化；全 12 页静态校验 0 错。
- 说明：`C-collect-finish-code.md`；只剩 IDE 编译/走查。


### 真机截图走查修复（2026-11-17）

- darkmode false 修三处地图发黑；template 输入框重置；play kicker 去重复；discover 地图补地形。
- 说明：`C-screenshot-fixes.md`；待用户再编译确认。


### 首屏 hero 换轮播（2026-11-17）

- home hero 由静态地图改为 3 屏 swiper：今日路线 / 本周精选 / 创建寻宝；autoplay 4.5s + 原生指示点。
- 说明：`C-home-code.md` 的「首屏 hero 换轮播」。


### 第二轮截图修复（发现/详情/创建）

- discover 筛选短标签 + 专用横向地图 `images/discover-map.png`；详情地图已变浅；创建输入框已干净；现场待补截图。
