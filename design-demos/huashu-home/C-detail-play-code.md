# 详情 / 现场 C 方向 · 代码落地

> 把 C 的「路线详情」「现场寻宝」落进现有 detail/play 页；真实地图 + 真实站点，不掺示例数据。

## 1. 详情页

- 自定义 nav：返回 +「路线详情」，右侧让胶囊。
- 地图 hero：有坐标时用真实 `<map>`（起点/站点 markers + 路线 polyline + include-points），无坐标回退首页地图；`cover-view` 叠「玩法 · 公开/私密」。
- 详情卡：标题、玩法/点位数/状态 chips、stats（站点/公里/玩法，不用假的预计用时）、简介、地点。
- 路线站点：真实 points 时间线；已打卡/当前/待解锁三态；有 rewardText 时显示奖励条。
- 口令卡：复制 / 换口令（owner）；分享、编辑、删除、收藏、举报全部保留。
- 粘底 CTA：真实 playLabel；公开/私密 + 口令加入提示。
- 奶油底 / 白卡 / 深绿 / 橙色。

## 2. 现场页

- 自定义 nav：返回 +「第 n 站 / 共 m 站」+ 帮助；`disableScroll` 保留。
- 真实 `<map>`：markers/circles/polyline/show-location；`cover-view` 显示进度。
- 底部 sheet：第 n 站 + 站点名、真实 clueText、奖励/距离、低精度/拒绝/超时提示、看线索/我到了/重试/去设置、家长确认、进度卡 + 导航、队伍轮换、下一站、footer。
- 状态机、打卡、手动确认、团队、下一站逻辑全部沿用；只换视觉。
- 奶油底 / 白 sheet / 深绿 CTA / 橙色 kicker。

## 3. 验证

- `node --check`：detail/play/copy 通过。
- WXML 标签配对；WXSS 53/53、42/42 花括号；detail/play 的 `index.json` 改 custom；copy 新增 detail station 文案、play offline 补进 L。
- **开发者工具 CLI 仍被服务端口拦住**；请在 IDE 里编译 detail/play 走查。
- 地图为真实 map 组件；无 GPS/后端改动。

## 4. 下一步

1. 背包 / 我的 C 化已完成（见 `C-bag-mine-code.md`）。
2. 创建三步 / 点位 / 线索 / 发布 C 化（下一步）。
3. routes 页 C 化 + 统一 token/tabBar。
4. 开发者工具编译与逐页修复。
