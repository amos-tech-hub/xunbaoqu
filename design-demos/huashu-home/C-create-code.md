# 创建三步 C 方向 · 代码落地

> 创建流程三页 C 化：template（基础信息/玩法/规则/可见性）、points（地图/点位抽屉）、clues（线索/收集物/发布）。

## 1. Template（第 1 步）

- 自定义 nav：创建寻宝 + 1/3；奶油底。
- STEP 1 kicker + 标题；基础信息表单（名称/简介/地点）。
- 玩法卡（真实 playTypes，去 emoji，圆点 + 单选）；规则（半径/重复）；公开/私密；安全协议；下一步 CTA。
- 数据/校验/draft 逻辑不变。

## 2. Points（第 2 步）

- 自定义 nav：返回 + 标点位 + 2/3；`disableScroll` + 固定底部 CTA。
- 真实 `<map>` + 起点/推荐/长按加点；点位抽屉：序号、名称、线索摘要、道具/奖励 badge、移动/改名/改线索/道具/奖励/删除。
- 底部「下一步」；空/模式提示保留。
- 点位编辑仍走现有系统弹窗（未另造假 sheet），保证能写回 draft。

## 3. Clues（第 3 步）

- 自定义 nav：返回 + 写线索 + 3/3。
- 活动名；每个点的线索卡（三选一模板 / 填空 / 自动预览）；收集物 / 奖励；发布 CTA。
- 发布仍走 `onPublish`（登录/编辑/云端/本地/pending 全保留）；发布成功后的跳转沿用现状。

## 4. 验证

- `node --check`：template/points/clues/copy/theme 通过。
- WXML 标签配对；WXSS 55/55、38/38、34/34 花括号；三页 `index.json` 均 custom。
- **开发者工具 CLI 仍被服务端口拦住**：无法做最终编译/走查；需要 IDE 开服务端口或人工编译。
- collect/finish 也已 C 化（见 `C-collect-finish-code.md`）；全 12 页静态校验 0 错。
