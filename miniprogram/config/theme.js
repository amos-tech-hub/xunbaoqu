/**
 * 主题：颜色 / 圆角 / 地图风格。页面不写死色值，一律 getTheme(activity.themeId)。
 *
 *   const { getTheme } = require('../../config/theme')
 *   const theme = getTheme(activity.themeId)
 *   style="background: {{theme.primary}}"
 *
 * 加一个景区/品牌皮肤 = 在这里补一个 key，不动任何页面。
 */
const themes = {
  // 默认：暖橙 + 米纸（V1）
  default: {
    id: 'default',
    primary: '#F26A36',
    primaryDeep: '#D9522A',
    paper: '#FFF6E6',
    bg: '#FAF7F1',
    ink: '#2E2318',
    ink2: '#6B5B4B',
    ink3: '#968574',
    line: '#EEE5D8',
    success: '#2FA36B',
    warning: '#E0A100',
    danger: '#DF473D',
    radius: { card: 16, sheet: 24, button: 26 },
    map: 'illustration', // illustration | plain
  },

  // 预留：B 端品牌皮肤（示例，V1 不用）
  brandExample: {
    id: 'brandExample',
    primary: '#1F7A6B',
    primaryDeep: '#15594E',
    paper: '#F1F7F4',
    bg: '#F7FAF8',
    ink: '#1E2A26',
    ink2: '#4C5F58',
    ink3: '#83958E',
    line: '#DFE9E4',
    success: '#2FA36B',
    warning: '#D69A00',
    danger: '#C4453C',
    radius: { card: 14, sheet: 20, button: 24 },
    map: 'illustration',
  },
}

function getTheme(id) {
  return themes[id] || themes.default
}

module.exports = { themes, getTheme }
