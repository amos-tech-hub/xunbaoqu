// config/theme.js 设计 token 唯一来源（C 方向：奶油/深绿/橙）
// 单位说明：radius 以 px 计（375 设计稿），wxss 中对应 CSS 变量按 ×2 转 rpx
const THEME = {
  primary: "#1EB64B",
  primaryDeep: "#096540",
  paper: "#F2EDDA",
  bg: "#F7F2E4",
  ink: "#2A2A20",
  ink2: "#6F6B55",
  ink3: "#8A8A76",
  line: "#E3D9C1",
  success: "#1EB64B",
  danger: "#C05F00",
  warn: "#E0A100",
  disabledBg: "#E9E2D2",
  disabledInk: "#A49A82",
  primaryTint: "#EAF6ED",
  joinBg: "#C8E6C9",
  warnBg: "#FFF6DC",
  divider: "#EEE6D2",
  accent: "#F7860D", // 发现路线 / 次按钮橙色（C 方向第二色）
  radius: { card: 16, sheet: 24, button: 26 },
};

function getTheme(id) {
  if (!id) return THEME;
  return THEME[id];
}

module.exports = { THEME, getTheme };
