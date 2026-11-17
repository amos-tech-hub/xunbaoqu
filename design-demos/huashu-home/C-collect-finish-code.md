# 打卡成功 / 寻宝完成 C 化

- `pages/play/collect`：C nav「找到宝藏」+ 奶油底；星屑/碎片 token、标题、剩余、碎片掉落卡、进度点、下一站、继续/结果/休息；自定义 nav 返回。
- `pages/play/finish`：C nav「寻宝完成」+ 庆祝条、海报 canvas、口令票券、保存/分享/再创建；自定义 nav 返回。
- 两页 `index.json` custom；数据/保存/分享/跳转逻辑不变。
- 海报 canvas 仍用原绘制逻辑；外框/背景改 C。
- 全 12 页静态校验：WXML 标签、WXSS 花括号、JS `node --check`、JSON、页面文件存在，0 错。
- 唯一未完成：微信开发者工具编译/走查（服务端口关闭，等待 IDE 侧编译报错）。
