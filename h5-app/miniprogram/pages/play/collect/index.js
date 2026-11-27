// pages/play/collect/index.js 打卡成功（碎片庆祝 + 下一站预告，户外 1 秒能看完）
const store = require("../../../utils/store.js");
const geo = require("../../../utils/geo.js");
const { t } = require("../../../config/copy.js");

const SYMBOLS = { shard: "◆", star: "★", gem: "❖" };


Page({
  data: {
    L: {},
    activityId: "",
    order: 1,
    symbol: "◆",
    titleText: "",
    remainText: "",
    nextClue: "",
    isLast: false,
    dots: [],
    prop: null,
    propCount: 0,
    canSynth: false,
    rewardType: "", // physical = 实物奖品（现场领取）
    rewardName: "",
  },

  onLoad(options) {
    const order = Number(options.order) || 1;
    this.setData({
      activityId: options.activityId || "",
      order,
      propId: options.propId || "",
      rewardType: options.rewardType || "",
      rewardName: decodeURIComponent(options.rewardName || ""),
    });
    this.load(order);
    if (options.propId) this.loadProp(options.propId);
    wx.vibrateShort({ type: "light" });
  },

  // 本轮掉落的虚拟碎片
  loadProp(propId) {
    const meta = store.getProp(propId);
    if (!meta) return;
    store.listBag().then((bag) => {
      const count = (bag.fragments && bag.fragments[propId]) || 0;
      this.setData({
        prop: {
          img: meta.img,
          emoji: meta.emoji,
          name: meta.name,
          text: t("collect.gotFragment", null, { emoji: meta.emoji, name: meta.name }),
          countText: t("collect.bagCount", null, { n: count }),
        },
        propCount: count,
        canSynth: count >= store.SYNTH_NEED,
      });
    });
  },

  load(order) {
    Promise.all([store.getActivity(this.data.activityId), store.getLastRun(this.data.activityId)]).then(
      (loaded) => {
        const a = loaded[0];
        if (!a) return;
        const total = a.pointCount;
        const isLast = order >= total;
        const next = (a.points || []).find((p) => p.order === order + 1);
        const dots = [];
        for (let i = 0; i < total; i++) dots.push(i < order);

        let remainText = t("collect.remainLast");
        if (!isLast) {
          const cur = (a.points || []).find((p) => p.order === order);
          const rest = (a.points || []).filter((p) => p.order > order);
          const meters = cur ? store.routeDistanceOf([cur].concat(rest)) : 0;
          remainText = t("collect.remain", null, {
            n: total - order,
            dist: geo.distanceLabel(meters),
          });
        }

        this.setData({
          L: {
            nextLabel: t("collect.nextLabel"),
            physicalTitle: t("collect.physicalTitle"),
            physicalHint: t("collect.physicalHint"),
            continue: t("collect.continue"),
            viewResult: t("collect.viewResult"),
            rest: t("collect.rest"),
            restTip: t("collect.restTip"),
            synthReady: t("collect.synthReady"),
            openBag: t("collect.openBag"),
          },
          symbol: SYMBOLS[a.collectibleTheme] || SYMBOLS.shard,
          titleText: isLast ? t("collect.titleLast") : t("collect.titleOne", null, { n: order }),
          remainText,
          nextClue: next ? next.clueText : "",
          isLast,
          dots,
        });
      }
    );
  },

  // 回现场页继续（不重新走栈）
  onBack() {
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack();
    } else {
      wx.switchTab({ url: "/pages/home/index" });
    }
  },

  onContinue() {
    wx.navigateBack();
  },

  onFinish() {
    wx.redirectTo({ url: "/pages/play/finish/index?activityId=" + this.data.activityId });
  },

  onOpenBag() {
    wx.navigateTo({ url: "/pages/bag/index" });
  },

  onRest() {
    wx.switchTab({ url: "/pages/home/index" });
  },
});
