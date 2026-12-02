// pages/create/clues/index.js 第 3/3 步：路线预览 + 可选的收集物与整体奖励（线索已在标点位时逐点写好）
const store = require("../../../utils/store.js");
const analytics = require("../../../utils/analytics.js");
const remote = require("../../../utils/remote.js");
const auth = require("../../../utils/auth.js");
const { t } = require("../../../config/copy.js");

const COLLECTIBLES = ["shard", "star", "gem"];
const LEGACY = { park: "plan", birthday: "onsite", hike: "hike" };


Page({
  data: {
    L: {},
    types: [],
    points: [],
    collectibles: [],
    title: "",
    reward: "",
    collectible: "shard",
    editMode: false,
    activityId: "",
  },

  onLoad(options) {
    this.setData({ activityId: options.activityId || "", editMode: !!options.activityId });
    const L = {
      title: t("clues.title"),
      hint: t("clues.hint"),
      previewLabel: t("clues.previewLabel"),
      titleLabel: t("clues.titleLabel"),
      titlePlaceholder: t("clues.titlePlaceholder"),
      rewardLabel: t("clues.rewardLabel"),
      rewardPlaceholder: t("clues.rewardPlaceholder"),
      collectibleLabel: t("clues.collectibleLabel"),
      publish: t("clues.publish"),
      emptyClue: t("clues.emptyClue"),
      save: t("common.save"),
      reviewTitle: t("clues.reviewTitle"),
      clueEmptyReview: t("clues.clueEmptyReview"),
      physicalTag: t("clues.physicalTag"),
      checkinTag: t("clues.checkinTag"),
      optional: t("clues.optional"),
      synthLabel: t("clues.synthLabel"),
      modeLabel: t("clues.modeLabel"),
      modeSeq: t("clues.modeSeq"),
      modeSeqSub: t("clues.modeSeqSub"),
      modeRandom: t("clues.modeRandom"),
      modeRandomSub: t("clues.modeRandomSub"),
      synthHint: t("clues.synthHint"),
    };
    const collectibles = COLLECTIBLES.map((id) => ({
      id,
      name: t("clues.collectible" + id.charAt(0).toUpperCase() + id.slice(1)),
    }));

    if (this.data.editMode) {
      store.getActivity(this.data.activityId).then((a) => {
        const points = (a.points || []).map((p) => ({
          ...p,
          order: p.order,
          name: p.name,
          clueText: p.clueText || "",
          pointType: p.pointType || "",
          rewardText: p.rewardText || "",
          photoUrl: p.photoUrl || "",
        }));
        this.setData({
          L: Object.assign(L, { reviewSub: t("clues.reviewSub", null, { n: points.length }) }),
          collectibles,
        propPreviews: store.PROPS,
          propPreviews: store.PROPS,
          points,
          safetyAgreed: a.safetyAgreed === true,
          needsAgreement: a.safetyAgreed !== true,
          title: a.title,
          reward: a.rewardText || "",
          collectible: a.collectibleTheme || "shard",
          mode: a.mode || "sequential",
        });
      });
      return;
    }

    store.getDraft().then((draft) => {
      const points = (draft.points || []).map((p) => ({
          ...p,
        order: p.order,
        name: p.name,
        clueText: p.clueText || "",
        pointType: p.pointType || "",
        rewardText: p.rewardText || "",
        photoUrl: p.photoUrl || "",
      }));
      const rawType = draft.playType || draft.template || "onsite";
      const playType = LEGACY[rawType] || rawType;
      const tplName = t("playTypes." + playType + ".name");
      this.setData({
        L: Object.assign(L, { reviewSub: t("clues.reviewSub", null, { n: points.length }) }),
        collectibles,
        propPreviews: store.PROPS,
        points,
        title: draft.title || t("clues.titleDefault", null, { name: tplName }),
        reward: draft.rewardText || "",
        collectible: draft.collectibleTheme || "shard",
        template: playType,
        playType,
        intro: draft.intro || "",
        city: draft.city || t("city"),
        venueName: draft.venueName || "",
        start: draft.start || null,
        startName: draft.startName || "",
        visibility: "private",
        mode: draft.mode || "sequential",
        safetyAgreed: draft.safetyAgreed === true,
        needsAgreement: draft.safetyAgreed !== true,
        repeatable: !!draft.repeatable,
        audience: draft.audience || "family",
      });
    });
  },


  // 返回/离开时回写草稿，保证「每步返回不丢数据」
  onUnload() {
    if (this.data.editMode || this._published) return;
    store.patchDraft({
      title: this.data.title,
      mode: this.data.mode,
      rewardText: this.data.reward,
      collectibleTheme: this.data.collectible,
      points: this.data.points.map((p) => ({
          ...p,
        order: p.order,
        name: p.name,
        clueText: p.clueText,
        pointType: p.pointType || "",
        rewardText: p.rewardText || "",
      })),
    });
  },

  onTitleInput(e) {
    this.setData({ title: e.detail.value.slice(0, 20) });
  },

  onRewardInput(e) {
    this.setData({ reward: e.detail.value.slice(0, 40) });
  },

  onCollectibleSelect(e) {
    this.setData({ collectible: e.currentTarget.dataset.id });
  },

  // 生成寻宝：创建路线必须登录（游客身份不行），参与类功能不受影响
  onBack() {
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack();
    } else {
      wx.switchTab({ url: "/pages/create/template/index" });
    }
  },

  onAgreementChange(e) {
    this.setData({ safetyAgreed: e.detail.value.includes("agree") });
  },

  async onPublish() {
    if (this.data.publishing || this._published) return;
    if (!this.data.safetyAgreed) {
      wx.showToast({ title: t("create.agreeRequired"), icon: "none" });
      return;
    }
    this.setData({ publishing: true });
    try {
      if (!await auth.requireLogin()) {
        wx.showToast({ title: "请登录后再发布", icon: "none" });
        return;
      }
      await this.doPublish();
    } catch (err) {
      wx.showToast({ title: (err && err.message) || "发布失败，请重试", icon: "none" });
    } finally {
      this.setData({ publishing: false });
    }
  },

  // 寻宝模式：顺序闯关（默认）/ 大众寻宝（每人随机 1 点）
  onPickMode(e) {
    const mode = e.currentTarget.dataset.mode === "random" ? "random" : "sequential";
    this.setData({ mode });
    analytics.track("mode_pick", { mode });
  },

  async doPublish() {
    const { points, title } = this.data;
    if (!title.trim()) throw new Error("请填写路线名称");
    if (!points.length || points.some((p) => !Number.isFinite(p.latitude) || !Number.isFinite(p.longitude))) {
      throw new Error("请返回地图确认点位坐标");
    }

    const previous = this.data.editMode ? await store.getActivity(this.data.activityId) : null;
    if (this.data.editMode && !previous) throw new Error("找不到原路线");
    const activity = Object.assign({}, previous, {
      title: title.trim(),
      playType: previous ? previous.playType : this.data.playType,
      intro: previous ? previous.intro : this.data.intro,
      venueName: previous ? previous.venueName : this.data.venueName,
      city: previous ? previous.city : this.data.city || t("city"),
      start: previous ? previous.start : this.data.start,
      mode: this.data.mode || "sequential",
      visibility: "private",
      safetyAgreed: true,
      points,
      rewardText: this.data.reward,
      collectibleTheme: this.data.collectible,
    });
    let publishKey;
    if (!previous || !previous.remote) {
      const draft = await store.getDraft();
      publishKey = draft.publishKey || ("route-" + Date.now() + "-" + Math.random().toString(36).slice(2));
      if (!draft.publishKey) await store.patchDraft({ publishKey });
    }
    const saved = previous && previous.remote
      ? await remote.updateRoute(previous.id, activity)
      : await remote.createRoute(activity, publishKey);
    await store.saveActivity(Object.assign({}, activity, saved));
    this._published = true;
    if (!previous) await store.clearDraft();
    else if (publishKey) await store.patchDraft({ publishKey: "" });
    analytics.track("create_publish", { mode: previous ? "edit" : "new", count: points.length });
    wx.redirectTo({ url: "/pages/activity/detail/index?id=" + encodeURIComponent(saved.id) });
  },
});
