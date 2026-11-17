// pages/home/index.js 首页（新版本：寻宝趣 · 双大按钮 + 玩法分类 + 同城公开路线广场）
const store = require("../../utils/store.js");
const analytics = require("../../utils/analytics.js");
const remote = require("../../utils/remote.js");
const auth = require("../../utils/auth.js");
const cityLoc = require("../../utils/location.js");
const { t } = require("../../config/copy.js");

// 热门城市（手动切换列表）
const HOT_CITIES = [
  "北京", "上海", "广州", "深圳", "杭州", "南京", "成都", "重庆", "武汉", "长沙",
  "西安", "郑州", "苏州", "天津", "合肥", "福州", "厦门", "昆明", "青岛", "沈阳",
];

// 自定义导航栏：高度按状态栏 + 胶囊按钮实时算，右侧留出胶囊安全区
// 模块加载时先算一次，避免首屏先按默认值渲染再跳一次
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
      if (sys.windowWidth && menu.left) {
        navRight = Math.round(sys.windowWidth - menu.left + 8);
      }
    }
  } catch (e) {}
  return { statusH, navH, navTotal: statusH + navH, navRight };
}

const NAV = readNavMetrics();

Page({
  data: {
    // 先填导航栏/口号，避免首帧空白
    L: {
      brand: t("brand"),
      cityLabel: cityLoc.resolveCity(),
      subtitleLead: t("home.subtitleLead"),
      subtitleFocus: t("home.subtitleFocus"),
    },
    cats: [],
    activeCat: "", // 空 = 全部
    plaza: [],
    loading: true, // 广场首屏骨架
    resume: null,
    joinCode: "",
    joining: false,
    citySheet: false, // 城市选择弹层
    cities: HOT_CITIES,
    statusH: NAV.statusH,
    navH: NAV.navH,
    navTotal: NAV.navTotal,
    navRight: NAV.navRight,
  },

  onLoad(options) {
    this.initNav();
    if (options && options.code) {
      this.setData({ joinCode: String(options.code).slice(0, 6) });
    }
  },

  // 胶囊位置可能晚于模块加载才就绪，进入页面后再校准一次
  initNav() {
    this.setData(readNavMetrics());
  },

  onShow() {
    this.flushPending();
    this.load();
  },

  onPullDownRefresh() {
    this.load();
    wx.stopPullDownRefresh();
  },

  // 离线时没发布成功的路线，回到首页补发（游客身份发不了，登录后再补）
  flushPending() {
    const u = auth.cachedUser();
    if (u && u.isGuest) return;
    store.listPendingUploads().then((list) => {
      if (!list || !list.length) return;
      list.forEach((item) => {
        remote
          .createRoute(item.payload)
          .then((saved) => {
            // 换成本地记录：远端 id + 分享码，之后走云端进度
            const local = Object.assign({}, item.payload, saved, {
              id: saved.id,
              joinCode: saved.shareCode || saved.joinCode,
            });
            return store.saveActivity(local).then(() => store.removePendingUpload(item.code));
          })
          .catch(() => {});
      });
    });
  },

  load() {
    const cats = ["onsite", "plan", "team", "hike"].map((id) => ({
      id,
      name: t("playTypes." + id + ".name"),
      emoji: { onsite: "🧸", plan: "🗺", team: "👥", hike: "⛰" }[id],
    }));
    const L = {
      brand: t("brand"),
      city: t("city"),
      cityLabel: cityLoc.resolveCity(),
      subtitle: t("home.subtitle"),
      subtitleLead: t("home.subtitleLead"),
      subtitleFocus: t("home.subtitleFocus"),
      create: t("home.create"),
      discover: t("home.discover"),
      catsTitle: t("home.catsTitle"),
      plazaTitle: t("home.plazaTitle"),
      plazaEmpty: t("home.plazaEmpty"),
      offlineB2b: t("home.offlineB2b"),
      joinTitle: t("home.joinTitle"),
      joinPlaceholder: t("home.joinPlaceholder"),
      join: t("home.join"),
      resumeKicker: t("home.resumeKicker"),
      resumeCta: t("home.resumeCta"),
    };
    this.setData({ L, cats });

    // 广场：云端分页 + 玩法筛选；云端不可用/为空时回落本地种子
    this._page = 1;
    this._total = 0;
    this._cloudMode = true;
    this._cards = [];
    this.fetchPlaza(true);
    this.loadResume();

    // 静默定位：授权且识别出城市时自动切换（失败保持默认长沙，不打扰用户）
    cityLoc.detect().then((loc) => {
      if (loc && loc.city && loc.city !== this.data.L.cityLabel) {
        analytics.track("city_detect", { city: loc.city });
        this.setData({ "L.cityLabel": loc.city });
        this._page = 1;
        this._total = 0;
        this._cloudMode = true;
        this._cards = [];
        this.fetchPlaza(true);
      }
    });
  },

  // 城市切换：先弹城市列表（手动选择），也支持地图选点
  onCityTap() {
    this.setData({ citySheet: true, cities: HOT_CITIES, cityQuery: "" });
  },

  onCityClose() {
    this.setData({ citySheet: false });
  },

  // 城市搜索：过滤热门列表；输入不在列表中的城市直接作为自定义项置顶
  onCityInput(e) {
    const q = (e.detail.value || "").trim();
    let list = q ? HOT_CITIES.filter((c) => c.indexOf(q) !== -1) : HOT_CITIES.slice();
    if (q && list.indexOf(q) === -1) list = [q].concat(list);
    this.setData({ cityQuery: q, cities: list });
  },

  // 阻止弹层内容区的点击冒泡（无操作占位）
  noop() {},

  applyCity(city) {
    cityLoc.save({ city: city });
    analytics.track("city_change", { city: city, source: "manual" });
    this.setData({ citySheet: false, "L.cityLabel": city });
    this._page = 1;
    this._total = 0;
    this._cloudMode = true;
    this._cards = [];
    this.fetchPlaza(true);
  },

  onCityCell(e) {
    this.applyCity(e.currentTarget.dataset.city);
  },

  // 地图选点：能拿到精确坐标（列表里没有的城市用这个）
  onCityMap() {
    this.setData({ citySheet: false });
    const def = cityLoc.resolveCity();
    cityLoc.pick(def).then((loc) => {
      if (!loc) return;
      analytics.track("city_change", { city: loc.city, source: "map" });
      this.setData({ "L.cityLabel": loc.city });
      this._page = 1;
      this._total = 0;
      this._cloudMode = true;
      this._cards = [];
      this.fetchPlaza(true);
    });
  },

  fetchPlaza(reset) {
    const cat = this.data.activeCat;
    remote
      .listRoutes({
        page: this._page,
        size: 10,
        city: cityLoc.resolveCity(),
        gameplay: cat ? remote.GAMEPLAY[cat] : 0,
      })
      .then((r) => {
        const items = r.items || [];
        this._total = r.total || 0;
        if (reset && !items.length) {
          this._cloudMode = false;
          return this.renderLocal();
        }
        return Promise.all(items.map((a) => store.saveActivity(a))).then(() => {
          this._cards = reset ? items : this._cards.concat(items);
          this.renderCards();
        });
      })
      .catch(() => {
        this._cloudMode = false;
        this.renderLocal();
      });
  },

  renderLocal() {
    store.listPublicActivities().then((acts) => {
      // 本地模式：按当前城市过滤（无城市/互相包含视为匹配），无结果回退全部
      const city = cityLoc.resolveCity();
      const norm = (s) => (s || "").replace(/市$/, "");
      let list = acts;
      {
        const hit = acts.filter(
          (a) => !a.city || norm(a.city).indexOf(norm(city)) !== -1 || norm(city).indexOf(norm(a.city)) !== -1
        );
        if (hit.length) list = hit;
      }
      this._cards = list;
      this.renderCards();
    });
  },

  renderCards() {
    Promise.all([store.listRuns(), store.listFavorites()]).then((loaded) => {
      const runs = loaded[0];
      const favs = loaded[1];
      const countBy = {};
      runs.forEach((r) => {
        countBy[r.activityId] = (countBy[r.activityId] || 0) + 1;
      });
      const plaza = this._cards.map((a) => ({
        id: a.id,
        title: a.title,
        venueName: a.venueName || t("city"),
        km: ((a.distanceM || 0) / 1000).toFixed(1),
        playType: a.playType || "plan",
        playName: t("playTypes." + (a.playType || "plan") + ".name"),
        plays: a.participantCount || countBy[a.id] || 0,
        fav: favs.indexOf(a.id) !== -1,
        remote: !!a.remote,
      }));
      this._plaza = plaza;
      // 云端模式已按玩法过滤；本地模式在前端再滤一次
      const list = this._cloudMode
        ? plaza
        : plaza.filter((x) => !this.data.activeCat || x.playType === this.data.activeCat);
      this.setData({ plaza: list, loading: false });
    });
  },

  onReachBottom() {
    if (!this._cloudMode || !this._cards) return;
    if (this._cards.length >= this._total) return;
    this._page += 1;
    this.fetchPlaza(false);
  },

  applyCat(cat) {
    this.setData({ activeCat: cat });
    if (!this._cloudMode) {
      this.renderCards();
      return;
    }
    // 云端模式：切玩法重新拉第一页
    this._page = 1;
    this.fetchPlaza(true);
  },

  onCat(e) {
    const cat = e.currentTarget.dataset.id;
    analytics.track("home_cat", { cat: cat || "all" });
    // 再点一次取消筛选
    this.applyCat(this.data.activeCat === cat ? "" : cat);
  },

  onDiscover() {
    analytics.track("home_discover");
    this.setData({ plazaFlash: true });
    wx.pageScrollTo({ selector: "#plaza", duration: 300 });
    clearTimeout(this._flashTimer);
    this._flashTimer = setTimeout(() => this.setData({ plazaFlash: false }), 1400);
  },

  loadResume() {
    store.listRuns().then((runs) => {
      const active = (runs || [])
        .filter((r) => r.status === "active")
        .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
      if (!active.length) {
        this.setData({ resume: null });
        return;
      }
      const run = active[0];
      store.getActivity(run.activityId).then((a) => {
        if (!a) {
          this.setData({ resume: null });
          return;
        }
        const total = a.pointCount || (a.points || []).length;
        const n = Math.min((run.collectedCount || 0) + 1, total);
        this.setData({
          resume: {
            activityId: a.id,
            title: a.title,
            progressText: t("home.resumeProgress", null, { n, total }),
          },
        });
      });
    });
  },

  onCreate() {
    analytics.track("create_start", { template: "park" });
    store.patchDraft({ startedAtMs: Date.now(), audience: "family", city: cityLoc.resolveCity() });
    wx.switchTab({ url: "/pages/create/template/index" });
  },

  onResume() {
    const r = this.data.resume;
    if (!r) return;
    analytics.track("run_resume", { activityId: r.activityId });
    wx.navigateTo({ url: "/pages/play/index?activityId=" + r.activityId });
  },

  onPlazaTap(e) {
    wx.navigateTo({ url: "/pages/activity/detail/index?id=" + e.currentTarget.dataset.id });
  },

  onFav(e) {
    const id = e.currentTarget.dataset.id;
    const item = (this._plaza || []).find((x) => x.id === id);
    const willFav = !(item && item.fav);
    const remoteSync = () => {
      const call = willFav ? remote.favorite : remote.unfavorite;
      return call(id).catch(() => {});
    };
    // 本地记一份保证离线可见，云端失败不影响点击反馈
    store.toggleFavorite(id).then((fav) => {
      analytics.track("favorite_toggle", { activityId: id, fav });
      if (item && item.remote) remoteSync();
      this.applyCat(this.data.activeCat);
    });
  },

  onCodeInput(e) {
    this.setData({ joinCode: e.detail.value.replace(/\D/g, "").slice(0, 6) });
  },

  onJoin() {
    const code = this.data.joinCode;
    if (code.length !== 6 || this.data.joining) return;
    this.setData({ joining: true });
    store
      .listActivities()
      .then((list) => {
        const found = list.find((a) => a.joinCode === code);
        if (found) return found;
        // 云端分享码（新接口 GET /v1/share/{code}），落地到本地再进现场
        return remote.getSharedRoute(code).then((activity) => store.saveActivity(activity));
      })
      .then((activity) => {
        this.setData({ joining: false });
        analytics.track("join", { source: "code" });
        wx.navigateTo({ url: "/pages/play/index?activityId=" + activity.id });
      })
      .catch((err) => {
        this.setData({ joining: false });
        const kind = (err && err.code) || "network";
        const msg =
          kind === "not_found"
            ? t("home.joinFail")
            : kind === "expired"
            ? t("home.joinExpired")
            : t("home.joinNetwork");
        wx.showToast({ title: msg, icon: "none", duration: 2000 });
      });
  },

  // 转发出去的卡片：品牌 logo + 口号
  onShareAppMessage() {
    analytics.track("share_home");
    return {
      title: t("home.subtitle"),
      imageUrl: "/images/share_card.png",
      path: "/pages/home/index",
    };
  },
});
