// pages/routes/index.js 我的路线（新版本 tab3：我创建的 + 我参与的）
const store = require("../../utils/store.js");
const remote = require("../../utils/remote.js");
const analytics = require("../../utils/analytics.js");
const { t } = require("../../config/copy.js");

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
    created: [],
    joined: [],
    loading: true, // 首屏骨架
    statusH: NAV.statusH,
    navH: NAV.navH,
    navTotal: NAV.navTotal,
    navRight: NAV.navRight,
  },

  onLoad() {
    this.setData(readNavMetrics());
  },

  onShow() {
    this.load();
  },

  onPullDownRefresh() {
    this.load();
    wx.stopPullDownRefresh();
  },

  load() {
    const L = {
      title: t("routes.title"),
      created: t("routes.created"),
      createdSub: t("routes.createdSub"),
      joined: t("routes.joined"),
      joinedSub: t("routes.joinedSub"),
      emptyCreated: t("routes.emptyCreated"),
      emptyJoined: t("routes.emptyJoined"),
      privacy: t("routes.privacy"),
    };
    const localCreated = () =>
      store.listActivities().then((acts) =>
        acts.filter((a) => String(a.id).indexOf("act_seed") !== 0 && a.ownerType !== "platform")
      );

    // 云端优先：我创建的 / 我参与的；失败或空退回本机
    const createdSource = remote
      .myRoutes()
      .then((list) => {
        if (!list.length) return localCreated();
        return Promise.all(list.map((a) => store.saveActivity(a))).then(() => list);
      })
      .catch(localCreated);

    const joinedSource = remote
      .myParticipations()
      .then((list) => {
        if (!list.length) throw { code: "empty" };
        return Promise.all(list.map((a) => store.saveActivity(a))).then(() => list);
      })
      .catch(() =>
        store.listRuns().then((runs) =>
          store.listActivities().then((acts) =>
            runs
              .map((r) => {
                const a = acts.find((x) => x.id === r.activityId);
                return a ? Object.assign({ __run: r }, a) : null;
              })
              .filter(Boolean)
          )
        )
      );

    Promise.all([createdSource, joinedSource]).then((loaded) => {
      const createdActs = loaded[0];
      const joinedActs = loaded[1];
      const cardOf = (a, sub) => ({
        id: a.id,
        title: a.title,
        sub,
        code: a.joinCode,
        playType: a.playType || "plan",
        playName: t("playTypes." + (a.playType || "plan") + ".name"),
        statusText: t("status." + a.status, a.audience),
        status: a.status,
        visibility: a.visibility || "private",
      });
      const created = createdActs.map((a) =>
        cardOf(
          a,
          t("routes.stat", null, {
            count: a.pointCount,
            km: ((a.distanceM || 0) / 1000).toFixed(1),
          })
        )
      );
      const joined = joinedActs.map((a) =>
        cardOf(
          a,
          a.__run
            ? t("routes.progress", null, {
                done: a.__run.collectedCount || 0,
                total: a.__run.pointCount || a.pointCount,
              })
            : t("routes.stat", null, {
                count: a.pointCount,
                km: ((a.distanceM || 0) / 1000).toFixed(1),
              })
        )
      );
      this.setData({ L, created, joined, loading: false });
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

  onCreate() {
    analytics.track("create_start", { from: "routes" });
    wx.switchTab({ url: "/pages/create/template/index" });
  },

  onOpen(e) {
    wx.navigateTo({ url: "/pages/activity/detail/index?id=" + e.currentTarget.dataset.id });
  },
});
