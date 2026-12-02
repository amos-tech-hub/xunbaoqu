// pages/activity/detail/index.js 路线详情：C 视觉（地图 hero / 详情卡 / 站点时间线 / 口令 / CTA）
const favorites = require("../../../utils/favorites.js");
const store = require("../../../utils/store.js");
const remote = require("../../../utils/remote.js");
const analytics = require("../../../utils/analytics.js");
const { t } = require("../../../config/copy.js");
const auth = require("../../../utils/auth.js");
const { THEME } = require("../../../config/theme.js");

const randomRoute = require("../../../utils/random-route.js");

function mapSrcFor(city) {
  const name = String(city || "").replace(/市$/, "");
  return name === "长沙" ? "/images/home-map.jpg" : "/images/home-map-generic.jpg";
}


Page({
  data: {
    L: {},
    id: "",
    activity: null,
    isOwner: true,
    fav: false,
    hasMap: false,
    center: null,
    markers: [],
    polyline: [],
    includePoints: [],
    mapScale: 14,
    mapSrc: mapSrcFor(""),
    stations: [],
    stationHint: "",
  },

  onLoad(options) {
    this.setData({ id: options.id || "" });
  },

  onShow() {
    this.load();
  },

  load() {
    const L = {
      detailTitle: t("detail.detailTitle"),
      cardKicker: t("detail.cardKicker"),
      codeLabel: t("detail.codeLabel"),
      copy: t("detail.copy"),
      regen: t("detail.regen"),
      edit: t("detail.edit"),
      delete: t("detail.delete"),
      share: t("detail.share"),
      play: t("detail.play"),
      joinBtn: t("detail.joinBtn"),
      introLabel: t("detail.introLabel"),
      venueLabel: t("detail.venueLabel"),
      venueNone: t("detail.venueNone"),
      favAdd: t("detail.favAdd"),
      favOn: t("detail.favOn"),
      report: t("detail.report"),
      stationDone: t("detail.stationDone"),
      stationCur: t("detail.stationCur"),
      stationTodo: t("detail.stationTodo"),
    };
    const loadActivity = () =>
      store.getActivity(this.data.id).then((a) => {
        if (a && !a.remote) return a;
        // 轮播图/深链进入时本地没有记录：按 id 从云端补拉一次
        return remote
          .getRoute(this.data.id)
          .then((r) => (r ? store.saveActivity(r) : null))
          .catch((err) => {
            if (err && (err.code === "route_unavailable" || err.code === "not_found" || err.code === "forbidden")) return null;
            return a;
          });
      });

    loadActivity().then((a) => {
      if (!a) {
        this.setData({ activity: null });
        wx.showToast({ title: t("mine.emptyCreated"), icon: "none", duration: 2000 });
        setTimeout(() => wx.navigateBack(), 800);
        return;
      }
      const isOwner = auth.isMine(a);
      return Promise.all([store.getLastRun(a.id), store.listFavorites()]).then((loaded) => {
        const run = loaded[0];
        const favs = loaded[1];
        const random = a.mode === "random";
        const checked = run && run.checkins && run.checkins[0];
        const done = random ? Number(!!checked) : (run && run.collectedCount) || 0;
        let playLabel = isOwner ? t("detail.play") : t("detail.joinBtn");
        if (a.status === "finished") playLabel = t("detail.playAgain");
        else if (run && run.status === "active" && done > 0) {
          playLabel = t("detail.resume", null, { done, total: a.pointCount });
        }
        const playType = a.playType || "plan";
        const allPoints = (a.points || []).slice().sort((x, y) => (x.order || 0) - (y.order || 0));
        const total = a.pointCount || allPoints.length || 0;
        const assigned = random && (checked ? checked.order : randomRoute.assignedOrder(a, auth.playerId()));
        const personal = random && !isOwner;
        const pts = personal ? allPoints.filter((p) => p.order === assigned) : allPoints;
        const start = personal ? pts[0] : a.start || pts[0];
        const curOrder = random ? (checked ? 0 : assigned) : (done < total ? done + 1 : 0);
        const isDone = (order) => random ? !!checked && order === assigned : order <= done;
        const stations = pts.map((p) => {
          const state = isDone(p.order) ? "done" : p.order === curOrder ? "cur" : "";
          const sub =
            state === "done"
              ? t("detail.stationDone")
              : state === "cur"
              ? t("detail.stationCur")
              : t("detail.stationTodo");
          return { order: p.order, name: p.name || ("第 " + p.order + " 站"), state, sub };
        });
        const stationHint = done && !curOrder ? "本次寻宝已完成" : done || random
          ? t("detail.stationProgress", null, { n: curOrder })
          : t("detail.stationStart");
        const route = (personal ? pts : [start].concat(pts)).filter((p) => p && p.latitude != null && p.longitude != null);
        const markers = [];
        if (!personal && start && start.latitude != null) {
          markers.push({
            id: 0,
            latitude: start.latitude,
            longitude: start.longitude,
            iconPath: "/images/markers/dot_dark.png",
            width: 22,
            height: 22,
            label: { content: "起点", color: THEME.ink2, bgColor: THEME.bg, borderRadius: 8, padding: 4, fontSize: 10 },
          });
        }
        pts.forEach((p) => {
          if (p.latitude == null || p.longitude == null) return;
          const icon =
            p.order === curOrder
              ? "/images/markers/dot_orange_big.png"
              : isDone(p.order)
              ? "/images/markers/dot_dark.png"
              : "/images/markers/dot_gray_1.png";
          markers.push({
            id: p.order,
            latitude: p.latitude,
            longitude: p.longitude,
            iconPath: icon,
            width: 22,
            height: 22,
            label: { content: "第 " + p.order + " 站", color: THEME.ink2, bgColor: THEME.bg, borderRadius: 8, padding: 4, fontSize: 10 },
          });
        });
        const polyline = route.length > 1
          ? [{
              points: route.map((p) => ({ latitude: p.latitude, longitude: p.longitude })),
              color: "#096540CC",
              width: 6,
            }]
          : [];
        const includePoints = route.map((p) => ({ latitude: p.latitude, longitude: p.longitude }));
        const center = start && start.latitude != null
          ? { latitude: start.latitude, longitude: start.longitude }
          : null;
        const city = a.city || "长沙";
        // 系统导航栏标题 = 路线名
        if (a && a.title) wx.setNavigationBarTitle({ title: a.title });
        this.setData({
          L,
          isOwner,
          fav: favs.indexOf(a.id) !== -1,
          stations,
          stationHint,
          hasMap: !/^act_seed_/.test(a.id) && !!(center && markers.length),
          center,
          markers,
          polyline,
          includePoints,
          mapSrc: mapSrcFor(city),
          activity: {
            id: a.id,
            remote: !!a.remote,
            title: a.title,
            joinCode: a.joinCode,
            statusText: t("status." + a.status, a.audience),
            status: a.status,
            checklist: a.checklist || [],
            official: /^act_seed_/.test(a.id),
            unavailable: a.status === "pending_review" || a.status === "offline",
            playName: t("playTypes." + playType + ".name"),
            playType,
            pubText: a.visibility === "public" ? t("detail.pubTag") : t("detail.privTag"),
            isPublic: a.visibility === "public",
            intro: a.intro || "",
            venueName: a.venueName || "",
            personal,
            pointCount: personal ? pts.length : total,
            kmText: ((a.distanceM || 0) / 1000).toFixed(1),
            rewardText: a.rewardText || "",
            playLabel: random && checked ? "查看寻宝结果" : playLabel,
            showResult: !!(random && checked),
            hasRun: !!run,
          },
        });
      });
    });
  },

  onBack() {
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack();
    } else {
      wx.switchTab({ url: "/pages/home/index" });
    }
  },

  onPlay() {
    const act = this.data.activity;
    if (!act || act.unavailable || act.official) return;
    if (act.showResult) {
      wx.navigateTo({ url: "/pages/play/finish/index?activityId=" + act.id });
      return;
    }
    if (act.status === "finished") {
      wx.showModal({
        title: t("detail.playAgain"),
        content: t("detail.playAgainBody"),
        confirmText: t("common.confirm"),
        cancelText: t("common.cancel"),
        success: (res) => {
          if (!res.confirm) return;
          analytics.track("play_enter", { activityId: this.data.id, replay: true });
          wx.navigateTo({ url: "/pages/play/index?activityId=" + this.data.id });
        },
      });
      return;
    }
    analytics.track("play_enter", { activityId: this.data.id });
    wx.navigateTo({ url: "/pages/play/index?activityId=" + this.data.id });
  },

  onFavorite() {
    const act = this.data.activity || {};
    if (!act.id) return;
    favorites.set(act, !this.data.fav).then((fav) => {
      analytics.track("favorite_toggle", { activityId: act.id, fav, from: "detail" });
      this.setData({ fav });
      wx.showToast({ title: fav ? t("detail.favDone") : t("detail.favOff"), icon: "none" });
    }).catch(() => wx.showToast({ title: "收藏更新失败，请重试", icon: "none" }));
  },

  onReport() {
    const reasons = t("detail.reportReasons");
    wx.showActionSheet({
      itemList: reasons,
      success: (res) => {
        const reason = reasons[res.tapIndex];
        const act = this.data.activity || {};
        const save = act.remote
          ? remote.reportRoute(this.data.id, reason)
          : store.reportActivity(this.data.id, reason);
        save.then(() => {
          analytics.track("activity_report", { activityId: this.data.id, reason: res.tapIndex });
          wx.showToast({ title: act.remote ? t("detail.reportDone") : "已在本机记录", icon: "none", duration: 2000 });
        }).catch(() => wx.showToast({ title: "举报提交失败，请重试", icon: "none" }));
      },
    });
  },

  onCopyCode() {
    wx.setClipboardData({
      data: this.data.activity.joinCode,
      success: () => wx.showToast({ title: t("detail.copied"), icon: "none", duration: 2000 }),
    });
  },

  onRegenCode() {
    const act = this.data.activity || {};
    // 云端路线：口令在服务端，必须换服务端的，否则分享出去还是旧口令
    if (act.remote) {
      remote
        .regenShareCode(act.id)
        .then((saved) => {
          const code = (saved && saved.shareCode) || "";
          return store
            .getActivity(act.id)
            .then((a) => {
              if (!a) return null;
              a.joinCode = code;
              a.shareCode = code;
              return store.saveActivity(a);
            })
            .then(() => code);
        })
        .then((code) => {
          if (!code) throw { code: "no_code" };
          analytics.track("code_regen", { id: act.id, remote: true });
          wx.showToast({ title: t("detail.regenDone"), icon: "none", duration: 2000 });
          this.load();
        })
        .catch(() =>
          wx.showToast({ title: t("detail.regenFail"), icon: "none", duration: 2000 })
        );
      return;
    }
    store.genCode().then((code) => {
      store.getActivity(this.data.id).then((a) => {
        a.joinCode = code;
        store.saveActivity(a).then(() => {
          analytics.track("code_regen", { id: a.id });
          wx.showToast({ title: t("detail.regenDone"), icon: "none", duration: 2000 });
          this.load();
        });
      });
    });
  },

  async onUseTemplate() {
    const a = await store.getActivity(this.data.id);
    if (!a || !/^act_seed_/.test(a.id)) return;
    const { title, city, venueName, points, playType } = a;
    const draft = await store.getDraft();
    if (draft.title || (draft.points || []).length) {
      const confirmed = await new Promise((resolve) => {
        wx.showModal({
          title: "替换当前草稿？",
          content: "复制模板会替换尚未发布的路线。",
          success: (result) => resolve(result.confirm),
          fail: () => resolve(false),
        });
      });
      if (!confirmed) return;
    }
    await store.clearDraft();
    await store.patchDraft({
      title, city, venueName, start: null, startName: "", points: [], venue: null, playType, template: playType,
      intro: (a.checklist || points.map((p) => p.clueText)).filter(Boolean).join("\n"), rewardText: "", mode: "sequential", visibility: "private", safetyAgreed: false,
    });
    wx.navigateTo({ url: "/pages/create/points/index" });
  },

  onEdit() {
    wx.navigateTo({ url: "/pages/create/clues/index?activityId=" + this.data.id });
  },

  onDelete() {
    wx.showModal({
      title: t("detail.delete"),
      content: t("detail.deleteConfirm"),
      confirmText: t("common.delete"),
      cancelText: t("common.cancel"),
      confirmColor: THEME.danger,
      success: (res) => {
        if (!res.confirm) return;
        const act = this.data.activity || {};
        const removeRemote = act.remote ? remote.deleteRoute(this.data.id).catch(() => {}) : Promise.resolve();
        removeRemote
          .then(() => store.deleteActivity(this.data.id))
          .then(() => {
            analytics.track("activity_delete", { id: this.data.id });
            wx.showToast({ title: t("detail.deleted"), icon: "none", duration: 2000 });
            setTimeout(() => wx.navigateBack(), 500);
          });
      },
    });
  },

  onShareAppMessage() {
    const a = this.data.activity || {};
    analytics.track("invite_share", { id: a.id });
    return {
      title: a.title,
      imageUrl: "/images/share_card.png",
      path: "/pages/home/index?from=share&code=" + (a.joinCode || ""),
    };
  },
});
