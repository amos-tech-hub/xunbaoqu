// pages/mine/index.js 个人中心：资料/统计 + 背包 + 我创建的 + 收藏 + 海报相册 + 帮助
const store = require("../../utils/store.js");
const remote = require("../../utils/remote.js");
const { BASE_URL } = require("../../config/api.js");
const analytics = require("../../utils/analytics.js");
const auth = require("../../utils/auth.js");
const { t } = require("../../config/copy.js");
const { THEME } = require("../../config/theme.js");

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

function dateText(ms) {
  if (!ms) return "";
  const d = new Date(ms);
  const mm = ("0" + (d.getMonth() + 1)).slice(-2);
  const dd = ("0" + d.getDate()).slice(-2);
  return d.getFullYear() + "-" + mm + "-" + dd;
}

Page({
  data: {
    user: { name: "寻宝探索者", sub: "本地记录，尚未登录", avatar: "" },
    L: {},
    stats: { created: 0, finished: 0, frags: 0 },
    created: [],
    favorites: [],
    posters: [],
    statusH: NAV.statusH,
    navH: NAV.navH,
    navTotal: NAV.navTotal,
    navRight: NAV.navRight,
  },

  onLoad() {
    this.setData(readNavMetrics());
  },

  onShow() {
    this._cloudPosters = [];
    this.loadCloudPosters();
    this.load();
    this.renderProfile();
  },

  // 头部登录态：真实昵称/游客/未登录 三态
  renderProfile() {
    const u = auth.cachedUser();
    let name = t("mine.profileName");
    let sub = t("mine.subLocal");
    let avatar = "";
    if (u && !u.isGuest) {
      name = u.nickname || "微信用户";
      sub = t("mine.subWechat");
      avatar = u.avatarUrl || "";
    } else if (u && u.isGuest) {
      name = "游客用户";
      sub = t("mine.subGuest");
    }
    this.setData({ user: { name, sub, avatar } });
  },

  // 点头像区：未登录/游客 → 登录引导；已登录 → 轻提示
  onProfileTap() {
    const u = auth.cachedUser();
    if (u && !u.isGuest && auth.isLoggedIn()) {
      wx.navigateTo({ url: "/pages/profile/index" });
      return;
    }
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
              wx.showToast({ title: "当前为游客身份，部分功能受限", icon: "none", duration: 2400 });
              this.renderProfile();
              return;
            }
            wx.showToast({ title: t("login.ok"), icon: "success" });
            analytics.track("login_success", { page: "mine" });
            this.renderProfile();
          })
          .catch(() => wx.showToast({ title: t("login.fail"), icon: "none", duration: 2200 }));
      },
    });
  },

  // 云端海报相册（POST /poster 存过的才有 imageUrl）；拿到后重渲染一次
  loadCloudPosters() {
    remote
      .myPosters()
      .then((list) => {
        const items = list || [];
        if (!items.length) return;
        return Promise.all(
          items.map((p) =>
            store.getActivity(p.routeId).then((a) => ({
              id: p.id,
              activityId: p.routeId,
              title: a ? a.title : "",
              dateText: dateText(typeof p.createdAt === "number" ? p.createdAt : Date.parse(p.createdAt) || 0),
              km: "",
              imageUrl: p.imageUrl
                ? p.imageUrl.indexOf("http") === 0
                  ? p.imageUrl
                  : BASE_URL + p.imageUrl
                : "",
            }))
          )
        ).then((posters) => {
          this._cloudPosters = posters.filter((p) => p.imageUrl);
          this.load();
        });
      })
      .catch(() => {});
  },

  load() {
    const L = {
      title: t("mine.title"),
      profileName: t("mine.profileName"),
      profileSub: t("mine.profileSub"),
      statCreated: t("mine.statCreated"),
      statFinished: t("mine.statFinished"),
      statFrags: t("mine.statFrags"),
      favTitle: t("mine.favTitle"),
      favEmpty: t("mine.favEmpty"),
      albumTitle: t("mine.albumTitle"),
      albumEmpty: t("mine.albumEmpty"),
      moreRoutes: t("mine.moreRoutes"),
      help: t("mine.help"),

      collection: t("mine.collection"),
      about: t("mine.about"),
      version: t("mine.version"),
      privacy: t("mine.privacy"),
      created: t("mine.created"),
      emptyCreated: t("mine.emptyCreated"),
      bagEntry: t("bag.title"),
      bagSub: t("bag.entrySub"),
    };

    // 收藏、背包优先取云端；失败回落本机
    const favSource = remote
      .myFavorites()
      .then((list) => {
        const items = list || [];
        if (!items.length) return this.localFavorites();
        return Promise.all(items.map((a) => store.saveActivity(a))).then(() => items);
      })
      .catch(() => this.localFavorites());

    const bagSource = remote
      .inventory()
      .catch(() => null)
      .then((cloud) => cloud || store.listBag());

    Promise.all([store.listActivities(), store.listRuns(), favSource, bagSource]).then(
      (loaded) => {
        const acts = loaded[0];
        const runs = loaded[1];
        const favActs = loaded[2];
        const bag = loaded[3];
        // 我创建的（排除平台种子和别人的公开路线）
        const mineActs = acts
          .filter((a) => String(a.id).indexOf("act_seed") !== 0 && a.ownerType !== "platform")
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        const created = mineActs.slice(0, 3).map((a) => ({
          id: a.id,
          title: a.title,
          sub:
            t("points.stat", a.audience, {
              count: a.pointCount,
              km: ((a.distanceM || 0) / 1000).toFixed(1),
            }) + " · " + a.joinCode,
          statusText: t("status." + a.status, a.audience),
          status: a.status,
        }));

        const favorites = (favActs || []).filter(Boolean).map((a) => ({
          id: a.id,
          emoji: a.visibility === "public" ? "🌳" : "🔒",
          title: a.title,
          sub:
            t("playTypes." + (a.playType || "plan") + ".name") +
            " · " +
            t("detail.pointsUnit", a.audience, { count: a.pointCount }),
        }));

        // 海报相册：云端海报（带真图）+ 本地完成记录兜底
        const localPosters = runs
          .filter((r) => r.status === "finished")
          .sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0))
          .map((r) => ({
            id: r.id,
            activityId: r.activityId,
            title: r.activityTitle,
            dateText: dateText(r.finishedAt || r.startedAt),
            km: (((r.distanceM || 0) / 1000) || 0).toFixed(1),
            imageUrl: "",
          }));
        const posters = this._cloudPosters.concat(localPosters);

        const frags = Object.keys(bag.fragments || {}).reduce(
          (sum, k) => sum + (bag.fragments[k] || 0),
          0
        );

        // 完成寻宝：数已完成的活动（本地 runs；云端海报只进相册，不重复计数；种子演示记录除外）
        const finishedRuns = runs.filter(
          (r) => r.status === "finished" && String(r.id).indexOf("run_seed") !== 0
        ).length;
        this.setData({
          L,
          created,
          favorites,
          posters,
          stats: {
            created: mineActs.length,
            finished: finishedRuns,
            frags,
          },
        });
      }
    );
  },

  // 本机收藏（activityId 列表 → 活动对象）
  localFavorites() {
    return store
      .listFavorites()
      .then((ids) => Promise.all((ids || []).map((id) => store.getActivity(id))))
      .then((list) => list.filter(Boolean));
  },

  onCreatedTap(e) {
    wx.navigateTo({ url: "/pages/activity/detail/index?id=" + e.currentTarget.dataset.id });
  },

  onMoreRoutes() {
    wx.navigateTo({ url: "/pages/routes/index" });
  },

  onFavTap(e) {
    wx.navigateTo({ url: "/pages/activity/detail/index?id=" + e.currentTarget.dataset.id });
  },

  onPosterTap(e) {
    wx.navigateTo({
      url: "/pages/play/finish/index?activityId=" + e.currentTarget.dataset.activityId,
    });
  },

  onOpenBag() {
    wx.navigateTo({ url: "/pages/bag/index" });
  },

  onCollection() {
    wx.navigateTo({ url: "/pages/collection/index" });
  },

  onHelp() {
    wx.showModal({
      title: t("mine.help"),
      content: t("mine.helpBody"),
      showCancel: false,
      confirmText: t("common.confirm"),
    });
  },

  onPrivacy() {
    wx.showModal({
      title: this.data.L.privacy,
      content: t("mine.privacyBody"),
      showCancel: false,
      confirmText: t("common.confirm"),
    });
  },

  onAbout() {
    analytics.track("about_open");
    wx.showModal({
      title: t("mine.about"),
      content: t("mine.aboutBody"),
      showCancel: false,
      confirmText: t("common.confirm"),
    });
  },

  // 长按创建记录：删除（详情页也有，这里给快捷路径）
  onCreatedDelete(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: t("common.delete"),
      content: t("mine.deleteConfirm"),
      confirmText: t("common.delete"),
      cancelText: t("common.cancel"),
      confirmColor: THEME.danger,
      success: (res) => {
        if (!res.confirm) return;
        store.deleteActivity(id).then(() => {
          analytics.track("activity_delete", { id, from: "mine" });
          wx.showToast({ title: t("mine.deleted"), icon: "none", duration: 2000 });
          this.load();
        });
      },
    });
  },
});
