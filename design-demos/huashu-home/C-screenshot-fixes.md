# 真机截图走查 · 修复记录

截图确认：discover / 详情 / 现场 / 创建第 1 步 均能编译运行；C 的奶油底/深绿/橙色已生效。

## 已修

1. **detail / play / create-points 地图发黑**
   - 原因：app.json `darkmode: true`，原生 `<map>` 跟随微信/系统深色。
   - 修复：`darkmode: false`（C 设计本身是纯浅色；theme.json 两套也已是浅色）。
2. **创建第 1 步「活动名称」输入框被全局 `.input` 污染**
   - 现象：输入框出现米色填充 + 圆角 + placeholder 上下裁切。
   - 修复：template 页 `.input` 重置 `padding:0 / background:transparent / border:none / border-radius:0`。
3. **现场 sheet 的站名重复**
   - 现象：kicker「第 1 站 · 年嘉湖栈道东口」+ 标题「年嘉湖栈道东口」。
   - 修复：kicker 只留「第 N 站」，标题保留站点名。
4. **发现页地图卡左侧空**
   - 修复：加淡绿地形 blob，补足地图卡的视觉重量。

## 待你再编译确认

- 三处 `<map>` 是否随 `darkmode:false` 变浅色（详情/现场/点位）。
- 创建第 1 步输入框是否干净、placeholder 不再裁切。
- 现场 sheet 是否只出现一次站名。
- 发现页地图卡左侧是否不再空。

## 第二轮截图（发现/详情/创建）

- **发现页筛选条**：「爬山徒步」被裁；改为 chip 短标签（全部/亲子/城市/组队/爬山），5 个全部放下，卡片里仍显示完整玩法名。
- **发现页地图卡**：首页地图的裁切只剩右上角路线，左侧空；换成 C 设计稿的横向路线地图 `images/discover-map.png`（1500×600），路线贯穿整卡。
- **详情页地图**：`darkmode:false` 已生效，地图变浅色；卡片/站点/CTA 正常。
- **创建第 1 步输入框**：已干净，placeholder 不再裁切；参与规则可继续下滑。
- **现场页**：本轮未收到新截图；darkmode 修复应让地图同时变浅，待你补一张现场截图确认。
