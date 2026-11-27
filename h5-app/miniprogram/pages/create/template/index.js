// pages/create/template/index.js 创建第 1 步：基础信息 + 玩法 + 权限 + 安全协议（新版本表单式）
const store = require("../../../utils/store.js");
const analytics = require("../../../utils/analytics.js");
const auth = require("../../../utils/auth.js");
const { t } = require("../../../config/copy.js");

const PLAY_TYPES = ["onsite", "plan", "team", "hike"];
const LEGACY = { park: "plan", birthday: "onsite", hike: "hike" };
const EMOJI = { onsite: "🧸", plan: "🗺", team: "👥", hike: "⛰" };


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
  },

  onLoad() {
    // 创建路线需要登录：进页面先静默登录，失败才弹窗提示（不打扰正常用户）
    auth.requireLogin().then((ok) => {
      if (!ok) this.promptLogin();
    });
    store.getDraft().then((draft) => {
      // 新进入创建流程：清掉上次遗留的点位/起点（第 2 步回来编辑不受影响，navigateBack 不触发 onLoad）
      if (draft.points && draft.points.length) {
        store.patchDraft({ points: [], startName: "", start: null });
      }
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
        rulePoint: t("create.rulePoint"),
        rulePointVal: t("create.rulePointVal"),
        rulePointDesc: t("create.rulePointDesc"),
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
  // 登录提示弹窗：可重试；失败继续留在本页，发布时还会兜底校验
  promptLogin() {
    wx.showModal({
      title: t("login.title"),
      content: t("login.body"),
      confirmText: t("login.retry"),
      cancelText: t("common.cancel"),
      success: (res) => {
        if (!res.confirm) return;
        auth
          .login()
          .then(() => auth.cachedUser())
          .then((user) => {
            if (user && user.isGuest) {
              // 游客身份不能发布，继续弹窗
              this.promptLogin();
              return;
            }
            wx.showToast({ title: t("login.ok"), icon: "success" });
            analytics.track("login_success", { page: "create" });
          })
          .catch(() => wx.showToast({ title: t("login.fail"), icon: "none", duration: 2200 }));
      },
    });
  },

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

    // 点位留空：由用户在第 2 步自己长按地图标点（想要示例可点「自动推荐」）
    // 选了地点则把地图初始视野定位到该地点
    const points = [];
    const start = this._venue || null;
    const startName = form.venueName || t("points.defaultStartName");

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
