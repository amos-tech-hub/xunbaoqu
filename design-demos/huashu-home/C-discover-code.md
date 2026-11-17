# 发现页 C 方向 · 代码落地

> 新增 `h5-app/miniprogram/pages/discover/index`，把 C 的「发现路线」接进代码；首页入口已改。

## 1. 已落

- 自定义 nav：返回 + 「发现路线」，右侧让胶囊。
- 搜索：输入、清空、最近搜索（会话内 ≤5、去重、清空）、热门 4 词（烈士公园/橘子洲/岳麓山/观鸟）；focus 空输入弹面板，输入有值保留结果，点词/回车记录，面板外点关闭。
- 玩法筛选：全部 + 实际 `playTypes`（onsite/plan/team/hike）；远端 `listRoutes` 按 gameplay 拉，失败/空回落本地公开路线。
- 地图卡：复用首页地图（长沙带地名 / 其他城市无地名），pill「城市 · 公开路线」。
- 我创建的：`store.listActivities` 过滤种子/平台；真实 `pointCount + joinCode`；点行进详情。
- 同城路线：真实 `title/venueName/km/playType`；搜索/筛选在客户端叠加；空态分「没有找到关键词」和「这个玩法还没有公开路线」，保留「创建一条」。
- 空态/骨架/分页/下拉刷新；页面奶油底/深绿/橙色与首页一致。

## 2. 首页入口

- 「发现路线」「全部 →」「查看全部同城路线」→ `/pages/discover/index`。
- 「搜索」/mini「搜索」→ `/pages/discover/index?focus=search`，进页自动聚焦搜索。
- 「我的路线」仍 → `/pages/routes/index`。
- 首页去掉了「发现只滚到路线区」的旧行为。

## 3. 验证

- `node --check`：discover/index.js、home/index.js、copy.js 通过。
- WXML 标签配对、WXSS 59/59 与 162/162 花括号、app.json 页面注册通过。
- **微信开发者工具 CLI 仍无法跑**：IDE 服务端口关闭；请在工具里编译新页。
- 搜索历史是页面会话内存，刷新/重进会清空；热门是示例词。

## 4. 未落/下一步

- 首页「我创建的」底部面板（当前用「我的路线」→ routes）。
- 详情/现场/背包/我的/创建三步的 C 化。
- routes 页 C 化 + 统一 token/tabBar。
- 开发者工具编译走查与报错修复。
