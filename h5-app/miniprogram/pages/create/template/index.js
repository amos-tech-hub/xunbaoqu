// pages/create/template/index.js 创建第 1 步：基础信息 + 玩法 + 权限 + 安全协议（新版本表单式）
const store = require("../../../utils/store.js");
const analytics = require("../../../utils/analytics.js");
const { t } = require("../../../config/copy.js");

const PLAY_TYPES = ["onsite", "plan", "team", "hike"];
const LEGACY = { park: "plan", birthday: "onsite", hike: "hike" };
const EMOJI = { onsite: "🧸", plan: "🗺", team: "👥", hike: "⛰" };

function readNavMetrics() {
  let sys = {};
  try {
    sys = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
  } catch (e) {}
  const statusH = sys.statusBarHeight || 20;
  let navH = 44;
  let navRight = 100;
  try {
    const menu = wx.getMenuButtonBoundingClientRect();
    if (menu && menu.height) {
      navH = Math.max(44, (menu.top - statusH) * 2 + menu.height);
      if (sys.windowWidth && menu.left) navRight = Math.round(sys.windowWidth - menu.left + 8);
    }
  } catch (e) {}
  return { statusH: statusH, navH: navH, navTotal: statusH + navH, navRight: navRight };
}
const NAV = readNavMetrics();

Page({
  data: {
    L: {},
    playTypes: [],
    form: {
      title: "",
      intro: "",
      venueName: "",
      playType: "",
      visibility: "private",
      repeatable: false,
      safetyAgreed: false,
    },
    canNext: false,
    statusH: NAV.statusH,
    navH: NAV.navH,
    navTotal: NAV.navTotal,
    navRight: NAV.navRight,
  },

  onLoad() {
    this.setData(readNavMetrics());
    store.getDraft().then((draft) => {
      const raw = draft.playType || draft.template || "";
      const playType = LEGACY[raw] || raw;
      const form = {
        title: draft.title || "",
        intro: draft.intro || "",
        venueName: draft.venueName || "",
        playType: playType,
        visibility: draft.visibility || "private",
        repeatable: !!draft.repeatable,
        safetyAgreed: !!draft.safetyAgreed,
      };
      this._venue = draft.venue || null;
      this.setData({ form }, () => this.refresh());
    });
  },

  refresh() {
    const form = this.data.form;
    this.setData({
      L: {
        title: t("create.title"),
        subtitle: t("create.subtitle"),
        nameLabel: t("create.nameLabel"),
        namePh: t("create.namePh"),
        introLabel: t("create.introLabel"),
        introPh: t("create.introPh"),
        venueLabel: t("create.venueLabel"),
        venuePh: t("create.venuePh"),
        playLabel: t("create.playLabel"),
        rulesLabel: t("create.rulesLabel"),
        ruleRadius: t("create.ruleRadius"),
        ruleRadiusVal: t("create.ruleRadiusVal"),
        ruleRepeat: t("create.ruleRepeat"),
        ruleRepeatDesc: t("create.ruleRepeatDesc"),
        visLabel: t("create.visLabel"),
        visPublic: t("create.visPublic"),
        visPublicDesc: t("create.visPublicDesc"),
        visPrivate: t("create.visPrivate"),
        visPrivateDesc: t("create.visPrivateDesc"),
        agree: t("create.agree"),
        agreeLink: t("create.agreeLink"),
        next: t("create.next"),
        step1: t("create.title"),
      },
      playTypes: PLAY_TYPES.map((id) => ({
        id,
        emoji: EMOJI[id],
        name: t("playTypes." + id + ".name"),
        desc: t("playTypes." + id + ".desc"),
        selected: form.playType === id,
      })),
      canNext: !!form.title.trim() && !!form.playType && form.safetyAgreed,
    });
  },

  onInput(e) {
    const field = e.currentTarget.dataset.field;
    const form = Object.assign({}, this.data.form, { [field]: e.detail.value });
    this.setData({ form }, () => this.refresh());
  },

  // 输入框聚焦高亮
  onFieldFocus(e) {
    this.setData({ focusField: e.currentTarget.dataset.field });
  },

  onFieldBlur() {
    this.setData({ focusField: "" });
  },

  onPickVenue() {
    wx.chooseLocation({
      success: (res) => {
        if (!res.latitude) return;
        this._venue = { latitude: res.latitude, longitude: res.longitude };
        const form = Object.assign({}, this.data.form, {
          venueName: res.name || res.address || t("create.venueLabel"),
        });
        this.setData({ form }, () => this.refresh());
        analytics.track("create_venue", { name: form.venueName });
      },
      fail: () => wx.showToast({ title: t("create.venueFail"), icon: "none", duration: 2000 }),
    });
  },

  onSelectPlay(e) {
    const id = e.currentTarget.dataset.id;
    const form = Object.assign({}, this.data.form, { playType: id });
    analytics.track("create_playtype", { value: id });
    this.setData({ form }, () => this.refresh());
  },

  onVisibility(e) {
    const v = e.currentTarget.dataset.v;
    const form = Object.assign({}, this.data.form, { visibility: v });
    this.setData({ form }, () => this.refresh());
  },

  onToggleRepeat() {
    const form = Object.assign({}, this.data.form, { repeatable: !this.data.form.repeatable });
    this.setData({ form }, () => this.refresh());
  },

  onToggleAgree() {
    const form = Object.assign({}, this.data.form, { safetyAgreed: !this.data.form.safetyAgreed });
    this.setData({ form }, () => this.refresh());
  },

  onShowAgreement() {
    wx.showModal({
      title: t("create.agreementTitle"),
      content: t("create.agreement"),
      showCancel: false,
      confirmText: t("common.confirm"),
    });
  },

  onNext() {
    const form = this.data.form;
    if (!form.title.trim()) {
      wx.showToast({ title: t("create.nameRequired"), icon: "none", duration: 2000 });
      return;
    }
    if (!form.playType) {
      wx.showToast({ title: t("create.playRequired"), icon: "none", duration: 2000 });
      return;
    }
    if (!form.safetyAgreed) {
      wx.showToast({ title: t("create.agreeRequired"), icon: "none", duration: 2000 });
      return;
    }
    analytics.track("create_step", { step: 1, value: form.playType });

    // 点位：按玩法生成推荐路线；如果选了地点，把整条路线平移到该地点
    let points = store.generatePoints(form.playType);
    const routeStart = store.getStart(form.playType);
    let start = { latitude: routeStart.latitude, longitude: routeStart.longitude };
    if (this._venue) {
      const dLat = this._venue.latitude - start.latitude;
      const dLng = this._venue.longitude - start.longitude;
      points = points.map((p) =>
        Object.assign({}, p, {
          latitude: Number((p.latitude + dLat).toFixed(6)),
          longitude: Number((p.longitude + dLng).toFixed(6)),
        })
      );
      start = this._venue;
    }
    const startName = form.venueName || routeStart.name || t("points.defaultStartName");

    store
      .patchDraft({
        template: form.playType, // 兼容旧字段
        playType: form.playType,
        title: form.title.trim(),
        intro: form.intro.trim(),
        venueName: form.venueName,
        venue: this._venue,
        visibility: form.visibility,
        repeatable: form.repeatable,
        safetyAgreed: form.safetyAgreed,
        start,
        startName,
        points,
        city: t("city"),
      })
      .then(() => {
        wx.navigateTo({ url: "/pages/create/points/index" });
      });
  },
});
