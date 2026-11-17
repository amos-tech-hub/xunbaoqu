# 首页 C 方向 · 开始落代码（第一刀）

> 用户：「开始改代码」。本轮把 C 首页落进 `h5-app/miniprogram/pages/home`，**这次真的改了 `h5-app/`**；设计稿在 `design-demos/huashu-home/`。

## 1. 这次改了什么

- **地图 hero**：750×640 静态示意图（`images/home-map.png`）；口号卡、图例、状态、示意图注记；
  - 长沙用带地名的图，其他城市用 `images/home-map-generic.png`（无地名），避免切城市后地图还写着长沙地名。
- **续玩**：从本机 active run + activity 取 `n/total/nextName/distanceM`，显示「第 n 站 · 下一站」+ 进度点 +「还剩 n 站」+「继续」。
- **双动作**：C 的 80px 高实底硬投影；创建副标「3 步创建，约 2 分钟」、发现副标「同城好路线，一键出发」。
- **玩法 chips**：去 emoji，换成 4 色圆点；仍按 `onsite/plan/team/hike` 筛同一批公开路线。
- **同城路线**：由横向滚动改成竖向列表；真实字段 `title/venueName/km/playType/plays/fav`；保留收藏和 0 人「抢先体验」。
- **口令**：6 格输入（透明 input 覆盖 + 自定义 caret），沿用原 `onJoin` 逻辑。
- **吸顶**：`onPageScroll` 6px 导航阴影、36px 地图 640→300rpx、120px 品牌切「同城路线」+ nav 下两行 mini（「共 X 条 / 我的路线」）。
- **「我的路线」**：首页区头/mini 都进 `pages/routes/index`（现有页面就是我的路线，不是 C 设计里的「我创建的 + 搜索」）。

## 2. 文件

- `pages/home/index.wxml` / `index.wxss` / `index.js`
- `config/copy.js`（home 新文案/标签）
- `images/home-map.png`（长沙，174K）/ `images/home-map-generic.png`（无地名，157K）
- 旧首页备份在 `design-demos/huashu-home/code-backup/`（wxml/wxss/js）

## 3. 和 C 设计稿的偏差（必须先说）

- C 设计稿的「搜索」已落：新增独立 `pages/discover/index`，含搜索历史/热门词、玩法筛选、我创建的、公开路线、空态和地图卡。
- 「发现路线」动作改走 discover；「全部 →」「查看全部同城路线」「搜索」都接 discover；「我的路线」仍进 `pages/routes/index`。
- C 设计稿的「我创建的面板」仍没落：现有 discover 的「我创建的」组 + routes 页；首页是「我的路线」入口。
- 地图是**示意图**，路线/点位不是真实导航；没有 GPS/后端改动。
- C 的「同城路线 2 条 + 查看全部」改成现有公开路线竖列表（保留分页/收藏/参与数），因为当前没有全量发现页。

## 4. 验证

- `node --check`：`index.js`、`copy.js` 通过。
- WXML 标签配对、WXSS 151 对花括号、`L.*` 文案键检查通过。
- **微信开发者工具 CLI 没跑成**：IDE 的「服务端口」是关闭状态，CLI 无法编译/预览；没有改你的安全设置。
- 请在开发者工具里打开 `h5-app` 编译首屏；如果 WXML/WXSS 报错，把报错发我，我按报错修。

## 5. 下一步

1. C 化活动详情 + 现场 play 已完成（见 `C-detail-play-code.md`）。
2. C 化背包/我的，并把 routes 页 C 化（下一步）。
3. C 化创建三步/点位/线索/发布；统一 token 与 tabBar；开发者工具编译走查。

## 首屏 hero 换轮播（2026-11-17）

- 原来的静态地图 hero 换成 3 屏 `swiper`：
  1. 今日路线：地图 + 口号/图例/状态/示意图注记（保留 C 原首屏）。
  2. 本周精选：取当前同城路线列表第一条，展示标题/地点/公里/玩法，点进详情。
  3. 创建寻宝：深绿 promo，3 步/2 分钟/6 位口令，点进创建。
- autoplay 4.5s、circular、原生指示点（深绿）。
- 地图收缩（36px）不再作用于 hero，nav 120px mini 仍保留；hero 固定 640rpx。
- 空列表时第二屏显示「还没有公开路线」+ 去创建。
