# 主题 token / tabBar / 我的路线 C 化

## 1. Token 统一

- `config/theme.js` 与 `app.wxss` 全部换成 C：
  - primary #1EB64B / primaryDeep #096540 / bg #F7F2E4 / paper #F2EDDA /
    ink #2A2A20 / ink2 #6F6B55 / ink3 #8A8A76 / line #E3D9C1 /
    accent #F7860D / danger #C05F00 / tint #EAF6ED。
- `theme.json` light/dark 同步：nav #FBF7EA、bg #F7F2E4、tab 选中 #096540、未选 #8A8A76。
- 原生 tabBar 图标按 C 重上色：未选 #8A8A76、选中 #096540（tab_*.png / tab_*_on.png）。
- 这样未单独 C 化的 create/routes 页也会自动落到奶油底/深绿/橙；单独 C 化的页保持自己的固定色。

## 2. 我的路线

- 自定义 nav：返回 +「我的路线」；奶油底。
- 我创建的/我参与的：C 白卡、token 方块、play/可见性标签、状态 pill、骨架、空态。
- 数据/打开详情/去创建逻辑不变。

## 3. 验证

- `node --check`：theme/routes/copy 通过；theme.json JSON 通过；routes WXML 标签/26 对花括号通过。
- tab 图标已重上色（200×200 保留 alpha）。
- **开发者工具 CLI 仍被服务端口拦住**；需要在 IDE 里编译走查。
- 下一步：创建三步已 C 化（见 `C-create-code.md`）；只剩整体编译/走查。
