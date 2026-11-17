/**
 * 文案包：页面不写死面向用户的句子。
 *
 *   const { t } = require('../../config/copy')
 *   t('home.create')                       // → 创建一场寻宝
 *   t('collect.title', 'family', { n: 2 }) // → 找到第 2 个碎片
 *
 * V1 只用 family；adult 是给团建/景区预留的示例，缺失的键自动回落 family。
 * 角色词（孩子/家长/队员/组织者）只在 common 里出现，页面通过 {{player}} 引用。
 */
const packs = {
  family: {
    common: { player: '孩子', organizer: '家长' },
    home: {
      kicker: '周末出门',
      title1: '不用踩点，',
      title2: '也能做条寻宝路线',
      sub: '边走边找，一路有惊喜',
      create: '创建一场寻宝',
      joinTitle: '参加别人的寻宝',
      joinPlaceholder: '输入 6 位口令',
      join: '加入',
      mine: '我的活动',
      mineAll: '全部',
      demo: '第一次用？先看 30 秒演示',
    },
    template: {
      nav: '创建寻宝',
      title: '选一个起点',
      sub: '先选玩法，点位和线索我们帮你填好',
      park: '公园寻宝',
      hill: '徒步寻宝',
      birthday: '生日惊喜',
      hillDesc: '适合体力好的队伍：上山也玩',
      tipTitle: '第一次做，4—5 个点就够',
      tipBody: '再多就走不完，中途还要照顾体力',
      next: '下一步：选点位',
    },
    points: {
      nav: '选点位',
      auto: '自动推荐',
      order: '点位顺序',
      addHint: '长按地图加点',
      more: '还有 {{n}} 个点',
      next: '下一步：写线索',
    },
    play: {
      progress: '第 {{current}} 站 / 共 {{total}} 站',
      clueLabel: '线索',
      away: '还有 {{m}} 米',
      near: '再走近一点就能打卡',
      arrive: '我到了',
      manualConfirm: '定位不准？手动确认到达',
      privacy: '只在打卡时获取位置，不记录路线',
      help: '帮助',
    },
    collect: {
      title: '找到第 {{n}} 个碎片',
      left: '还剩 {{left}} 站 · 大约 {{m}} 米',
      nextClue: '下一站线索',
      go: '继续出发',
      rest: '先休息一下',
      album: '碎片收藏',
    },
    finish: {
      nav: '寻宝完成',
      km: '公里',
      shards: '个碎片',
      minutes: '{{n}} 分钟',
      perStop: '· 平均每站 {{n}} 分钟',
      privacy: '结果卡不含精确地点和个人信息',
      save: '保存结果卡',
      again: '再创建一场',
      share: '分享给一起玩过的人',
      shareWx: '微信',
      shareMoments: '朋友圈',
      sharePoster: '海报',
    },
  },

  // 预留示例：团建/成人。只覆盖需要换语气的键，其余回落 family。
  adult: {
    common: { player: '队员', organizer: '组织者' },
    home: {
      kicker: '周末组队',
      title1: '不用踩点，',
      title2: '也能做条团建寻宝',
      sub: '边走边找，一路有惊喜',
      create: '创建一场寻宝',
      mine: '我的活动',
    },
    play: { manualConfirm: '定位不准？组织者确认到达' },
    finish: { share: '拉同事一起玩' },
  },
}

function pick(audience) {
  return packs[audience] || packs.family
}

/** 取某个键；对象（如 common）直接返回对象，字符串做 {{var}} 插值。 */
function t(path, audience = 'family', vars = {}) {
  const read = (pack) => path.split('.').reduce((acc, k) => (acc == null ? undefined : acc[k]), pack)
  let value = read(pick(audience))
  if (value === undefined) value = read(packs.family)
  if (value === undefined) return ''
  if (typeof value !== 'string') return value
  return value.replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] === undefined ? '' : vars[k]))
}

module.exports = { packs, pick, t }
