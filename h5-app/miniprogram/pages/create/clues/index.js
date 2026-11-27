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
        venueName: draft.venueName || "",
        start: draft.start || null,
        startName: draft.startName || "",
        visibility: draft.visibility || "private",
        mode: draft.mode || "sequential",
        safetyAgreed: draft.safetyAgreed !== false,
        repeatable: !!draft.repeatable,
        audience: draft.audience || "family",
      });
    });
  },


  // 返回/离开时回写草稿，保证「每步返回不丢数据」
  onUnload() {
    if (this.data.editMode) return;
    store.patchDraft({
      title: this.data.title,
      rewardText: this.data.reward,
      collectibleTheme: this.data.collectible,
      points: this.data.points.map((p) => ({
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

  onPublish() {
    auth.requireLogin().then((ok) => {
      if (ok) {
        this.doPublish();
        return;
      }
      wx.showModal({
        title: t("create.needLoginTitle"),
        content: t("create.needLoginBody"),
        confirmText: t("create.loginRetry"),
        cancelText: t("common.cancel"),
        success: (r) => {
          if (r.confirm) this.onPublish();
        },
      });
    });
  },

  // 寻宝模式：顺序闯关（默认）/ 大众寻宝（每人随机 1 点）
  onPickMode(e) {
    const mode = e.currentTarget.dataset.mode === "random" ? "random" : "sequential";
    this.setData({ mode });
    analytics.track("mode_pick", { mode });
  },

  doPublish() {
    const { points, title } = this.data;
    if (!title.trim()) {
      wx.showToast({ title: this.data.L.titlePlaceholder, icon: "none", duration: 2000 });
      return;
    }
    const filled = points.map((p) => ({
      order: p.order,
      name: p.name,
      latitude: p.latitude,
      longitude: p.longitude,
      clueText: p.clueText || "",
      propId: p.propId || "",
      pointType: p.pointType || "",
      rewardText: p.rewardText || "",
    }));

    if (this.data.editMode) {
      store.getActivity(this.data.activityId).then((a) => {
        const next = Object.assign({}, a, {
          title: title.trim(),
          points: filled,
          pointCount: filled.length,
          distanceM: store.routeDistanceOf(filled),
          rewardText: this.data.reward,
          collectibleTheme: this.data.collectible,
        });
        store.saveActivity(next).then(() => {
          // 云端路线用 PATCH，本地草稿（无 remote 标记）跳过
          const sync = next.remote
            ? remote.updateRoute(next.id, next)
            : remote.createRoute(next);
          sync
            .then((saved) => {
              const merged = Object.assign({}, next, saved, {
                joinCode: saved.shareCode || next.joinCode,
              });
              return store.saveActivity(merged);
            })
            .catch(() => {
              store.addPendingUpload({ code: next.joinCode, payload: next, at: Date.now() });
            });
          analytics.track("create_publish", { mode: "edit", count: filled.length });
          wx.showToast({ title: t("clues.saved") });
          setTimeout(() => wx.navigateBack(), 400);
        });
      });
      return;
    }

    store.genCode().then((code) => {
      const activity = {
        id: "act_" + Date.now(),
        title: title.trim(),
        template: this.data.playType, // 兼容旧字段
        playType: this.data.playType,
        intro: this.data.intro,
        venueName: this.data.venueName,
        visibility: this.data.visibility,
        mode: this.data.mode || "sequential",
        safetyAgreed: this.data.safetyAgreed,
        repeatable: this.data.repeatable,
        start: this.data.start,
        startName: this.data.startName,
        audience: this.data.audience,
        city: t("city"),
        status: "created",
        joinCode: code,
        createdAt: Date.now(),
        rewardText: this.data.reward,
        collectibleTheme: this.data.collectible,
        scope: "private",
        ownerType: "user",
        creatorId: auth.getUserId() || "",
        venueId: null,
        themeId: "default",
        points: filled,
        pointCount: filled.length,
        distanceM: store.routeDistanceOf(filled),
      };
      store.saveActivity(activity).then(() => {
        analytics.track("create_publish", { mode: "new", count: filled.length, code });
        store.clearDraft();
        const goDetail = (id) =>
          wx.redirectTo({ url: "/pages/activity/detail/index?id=" + id });

        // 发布到云端：先确保登录（未登录会 401）；成功则用云端 id + 分享码替换本地临时记录；失败进补发队列
        auth
          .requireLogin()
          .then((ok) => {
            if (!ok) throw { code: "login_required" };
            return remote.createRoute(activity);
          })
          .then((saved) => {
            const merged = Object.assign({}, activity, saved, {
              id: saved.id,
              joinCode: saved.shareCode || code,
            });
            return store
              .deleteActivity(activity.id)
              .then(() => store.saveActivity(merged))
              .then(() => goDetail(merged.id));
          })
          .catch((err) => {
            // 登录没成功：明确提示（路线已存本地，稍后自动补发），别让用户以为发布成功了
            if (err && ["login_required", "unauthorized", "no_token", "wx_login"].indexOf(err.code) !== -1) {
              wx.showModal({
                title: t("login.title"),
                content: t("login.body"),
                confirmText: t("login.retry"),
                cancelText: t("common.cancel"),
                success: (r) => {
                  if (!r.confirm) return;
                  auth
                    .login()
                    .then(() => auth.cachedUser())
                    .then((user) => {
                      if (!user || user.isGuest) throw { code: "login_required" };
                      wx.showToast({ title: t("login.ok"), icon: "success" });
                      remote.flushPendingUploads();
                    })
                    .catch(() => wx.showToast({ title: t("login.publishFail"), icon: "none", duration: 2600 }));
                },
              });
            }
            store.addPendingUpload({ code: activity.joinCode, payload: activity, at: Date.now() });
            goDetail(activity.id);
          });
      });
    });
  },
});
