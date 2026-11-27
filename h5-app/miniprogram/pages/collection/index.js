const store = require("../../utils/store.js");
const { t } = require("../../config/copy.js");

const SYNTH_NEED = store.SYNTH_NEED || 3;

Page({
  data: {
    L: {
      title: t("collection.title"),
      sub: t("collection.sub"),
      owned: t("collection.owned"),
      none: t("collection.none"),
      synthRule: t("collection.synthRule"),
      totalLabel: t("collection.totalLabel"),
      ownedLabel: "个",
    },
    items: [],
    total: 0,
    previewIndex: -1,
  },

  onShow() {
    Promise.all([store.listBag(), store.PROPS]).then((loaded) => {
      const bag = loaded[0] || { fragments: {} };
      const frags = bag.fragments || {};
      const items = store.PROPS.map((p) => ({
        id: p.id,
        name: p.name,
        img: p.img,
        count: frags[p.id] || 0,
        countText: (t("collection.owned", null, { n: frags[p.id] || 0 })),
        canSynth: (frags[p.id] || 0) >= SYNTH_NEED,
      }));
      this.setData({
        items,
        total: items.reduce((a, it) => a + it.count, 0),
      });
    });
  },

  // 点击碎片看大图：全屏查看器（previewImage 加载本地包图会失败，改自绘 swiper）
  onPreview(e) {
    const idx = Number(e.currentTarget.dataset.index);
    if (isNaN(idx) || idx < 0) return;
    this.setData({ previewIndex: idx });
  },

  onSwiperChange(e) {
    this.setData({ previewIndex: e.detail.current });
  },

  onClosePreview() {
    this.setData({ previewIndex: -1 });
  },

  onStop() {},


});
