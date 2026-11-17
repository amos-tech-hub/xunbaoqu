// pages/create/clues/index.js 第 3/3 步：写线索（三选一填空模板，自动拼成一句话）
const store = require("../../../utils/store.js");
const analytics = require("../../../utils/analytics.js");
const remote = require("../../../utils/remote.js");
const auth = require("../../../utils/auth.js");
const { t } = require("../../../config/copy.js");

const TYPES = ["landmark", "observe", "photo"];
const COLLECTIBLES = ["shard", "star", "gem"];
const LEGACY = { park: "plan", birthday: "onsite", hike: "hike" };

// 每种模板：用几个空、每空提示
const SLOTS = {
  landmark: [
    { key: "A", hint: "slotLandmarkA" },
    { key: "B", hint: "slotLandmarkB" },
  ],
  observe: [{ key: "A", hint: "slotObserveA" }],
  photo: [{ key: "A", hint: "slotPhotoA" }],
};

function sentenceOf(item) {
  const key = "clues.sentence" + item.clueType.charAt(0).toUpperCase() + item.clueType.slice(1);
  return t(key, null, {
    A: (item.slots && item.slots.A) || "",
    B: (item.slots && item.slots.B) || "",
  });
}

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
    statusH: NAV.statusH,
    navH: NAV.navH,
    navTotal: NAV.navTotal,
    navRight: NAV.navRight,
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
    this.setData(readNavMetrics());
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
    };
    const types = TYPES.map((id) => ({
      id,
      name: t("clues.type" + id.charAt(0).toUpperCase() + id.slice(1)),
      slots: SLOTS[id].map((s) => ({ key: s.key, hint: t("clues." + s.hint) })),
      twoSlots: SLOTS[id].length > 1,
    }));
    const collectibles = COLLECTIBLES.map((id) => ({
      id,
      name: t("clues.collectible" + id.charAt(0).toUpperCase() + id.slice(1)),
    }));

    if (this.data.editMode) {
      store.getActivity(this.data.activityId).then((a) => {
        const points = (a.points || []).map((p) => {
          const item = {
            order: p.order,
            name: p.name,
            latitude: p.latitude,
            longitude: p.longitude,
            clueType: p.clueType || "landmark",
            slots: p.slots || {},
            propId: p.propId || "",
            rewardText: p.rewardText || "",
          };
          item.preview = sentenceOf(item);
          return item;
        });
        this.setData({
          L,
          types,
          collectibles,
          points,
          title: a.title,
          reward: a.rewardText || t("clues.rewardDefault"),
          collectible: a.collectibleTheme || "shard",
        });
      });
      return;
    }

    store.getDraft().then((draft) => {
      const points = (draft.points || []).map((p) => {
        const item = {
          order: p.order,
          name: p.name,
          latitude: p.latitude,
          longitude: p.longitude,
          clueType: p.clueType || "landmark",
          slots: p.slots || {},
          propId: p.propId || "",
          rewardText: p.rewardText || "",
        };
        item.preview = sentenceOf(item);
        return item;
      });
      const rawType = draft.playType || draft.template || "onsite";
      const playType = LEGACY[rawType] || rawType;
      const tplName = t("playTypes." + playType + ".name");
      this.setData({
        L,
        types,
        collectibles,
        points,
        title: draft.title || t("clues.titleDefault", null, { name: tplName }),
        reward: draft.rewardText || t("clues.rewardDefault"),
        collectible: draft.collectibleTheme || "shard",
        template: playType,
        playType,
        intro: draft.intro || "",
        venueName: draft.venueName || "",
        start: draft.start || null,
        startName: draft.startName || "",
        visibility: draft.visibility || "private",
        safetyAgreed: draft.safetyAgreed !== false,
        repeatable: !!draft.repeatable,
        audience: draft.audience || "family",
      });
    });
  },

  onTypeSelect(e) {
    const { idx, type } = e.currentTarget.dataset;
    const points = this.data.points.slice();
    points[idx] = Object.assign({}, points[idx], { clueType: type });
    points[idx].preview = sentenceOf(points[idx]);
    this.setData({ points });
  },

  // 输入框聚焦高亮
  onFieldFocus(e) {
    this.setData({ focusField: e.currentTarget.dataset.field });
  },

  onFieldBlur() {
    this.setData({ focusField: "" });
  },

  onSlotInput(e) {
    const { idx, slot } = e.currentTarget.dataset;
    const points = this.data.points.slice();
    const item = points[idx];
    item.slots = Object.assign({}, item.slots, { [slot]: e.detail.value.slice(0, 20) });
    item.preview = sentenceOf(item);
    this.setData({ points });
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
        latitude: p.latitude,
        longitude: p.longitude,
        clueType: p.clueType,
        slots: p.slots,
        clueText: p.preview,
        propId: p.propId || "",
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
      clueType: p.clueType,
      slots: p.slots,
      clueText: p.preview || t("clues.emptyClue"),
      propId: p.propId || "",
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

        // 发布到云端：成功则用云端 id + 分享码替换本地临时记录；失败进补发队列
        remote
          .createRoute(activity)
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
          .catch(() => {
            store.addPendingUpload({ code: activity.joinCode, payload: activity, at: Date.now() });
            goDetail(activity.id);
          });
      });
    });
  },
});
