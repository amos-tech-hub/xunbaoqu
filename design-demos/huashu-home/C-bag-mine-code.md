# 背包 / 我的 C 方向 · 代码落地

> 把 C 的「我的背包」「我的」落进现有 bag/mine tab 页；数据/合成/小世界/相册功能不变。

## 1. 背包

- 自定义 nav「我的背包」；奶油底。
- 分段：碎片 / 道具 / 合成（沿用 tab 切换）。
- 碎片/道具：3 列卡片，C 的 token 方块（首字 + 7 个 prop 配色）+ 名称 + 数量；可合成 badge。
- 合成：真实 synthReady / picked；立即合成；空态去发现。
- 小世界：movable-area/view 保留；C 的草地卡；摆放/保存截图；截图 canvas 改 C 奶油/深绿。
- 空态 CTA 改为去 discover（不再是 routes）；保留 save/shot/add 逻辑。
- 全部真实数据，不造「最近获得/图鉴」假数据。

## 2. 我的

- 自定义 nav「我的」；profile 用 logo 头像；统计三项。
- 背包入口；我创建的（最近 3 条，长按删）；我的收藏；海报相册；更多（帮助/隐私/关于）。
- C 的白卡/深绿/橙色/奶油；收藏用 ★ 图标；相册用 C 渐变占位。
- 统计/收藏/相册/删除/海报点击逻辑全部沿用。

## 3. 验证

- `node --check`：bag/mine/copy 通过；WXML 标签配对；WXSS 50/50、53/53 花括号。
- bag/mine `index.json` 改 custom；mine copy 新增 title；bag 截图 canvas 改 C 色。
- **开发者工具 CLI 仍被服务端口拦住**；请在 IDE 编译 bag/mine 走查。
- 下一步：创建三步/点位/线索/发布（唯一剩余页）；token/tabBar/routes 已完成（见 `C-tokens-routes-code.md`）；编译走查。
