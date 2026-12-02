// pages/home/index.js 首页（新版本：寻宝趣 · 双大按钮 + 玩法分类 + 同城经典路线广场）
const favorites = require("../../utils/favorites.js");
const store = require("../../utils/store.js");
const analytics = require("../../utils/analytics.js");
const remote = require("../../utils/remote.js");
const api = require("../../config/api.js");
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
// 城市选中键：列表里是「长沙」，定位结果可能是「长沙市」→ 统一去行政后缀
function cityKeyOf(name) {
  return String(name || "").replace(/(市|州|盟|地区)$/, "");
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
      if (sys.windowWidth && menu.left) {
        navRight = Math.round(sys.windowWidth - menu.left + 8);
      }
    }
  } catch (e) {}
  return { statusH, navH, navTotal: statusH + navH, navRight };
}

const NAV = readNavMetrics();

// 6 位口令 → 6 个固定格子；输入框只做透明覆盖层，UI 由格子承载
// 云端口令是“字母+数字”（如 AB12CD），本地种子是 6 位数字，两种都要能输入
function normalizeCode(v) {
  return String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}
function codeCellsFrom(code) {
  const val = normalizeCode(code);
  const cells = [];
  for (let i = 0; i < 6; i += 1) cells.push({ i: i, v: val[i] || "" });
  return cells;
}

// 长沙用带地名的示意图；其他城市用无地名版本，避免城市切换后地图还写着长沙地名
function mapSrcFor(city) {
  const name = String(city || "").replace(/市$/, "");
  return name === "长沙" ? "/images/home-map.jpg" : "/images/home-map-generic.jpg";
}

Page({
  data: {
    // 先填导航栏/口号，避免首帧空白
    L: {
      brand: t("brand"),
      cityLabel: cityLoc.resolveCity(),
      subtitleLead: t("home.subtitleLead"),
      subtitleFocus: t("home.subtitleFocus"),
      create: t("home.create"),
      createSub: t("home.createSub"),
      discover: t("home.discover"),
      discoverSub: t("home.discoverSub"),
      catsTitle: t("home.catsTitle"),
      catsCount: t("home.catsCount"),
      plazaTitle: t("home.plazaTitle"),
      plazaEmpty: t("home.plazaEmpty"),
      mapToday: t("home.mapToday"),
      mapSub: t("home.mapSub"),
      mapNote: t("home.mapNote"),
      myRoutes: t("home.myRoutes"),
      joinTitle: t("home.joinTitle"),
      joinHint: t("home.joinHint"),
      join: t("home.join"),
      firstTry: t("home.firstTry"),
      resumeCta: t("home.resumeCta"),
      citySheetTitle: t("home.citySheetTitle"),
      offlineB2b: t("home.offlineB2b"),
    },
    cats: [],
    activeCat: "", // 空 = 全部
    plaza: [],
    loading: true, // 广场首屏骨架
    resume: null,
    joinCode: "",
    joining: false,
    citySheet: false, // 城市选择弹层
    // 默认轮播：本地 AI 生成三图；后台 /v1/banners 拉到则覆盖
    banners: [
      { id: "b1", imageUrl: "/images/banner/banner1.jpg", title: "城市寻宝", linkValue: "" },
      { id: "b2", imageUrl: "/images/banner/banner2.jpg", title: "收集合成", linkValue: "" },
      { id: "b3", imageUrl: "/images/banner/banner3.jpg", title: "亲子共创", linkValue: "" },
    ],
    cities: HOT_CITIES,
    cityKey: cityKeyOf(cityLoc.resolveCity()),
    statusH: NAV.statusH,
    navH: NAV.navH,
    navTotal: NAV.navTotal,
    navRight: NAV.navRight,
    mapSrc: mapSrcFor(cityLoc.resolveCity()),
    // 滚动吸顶 / 地图收缩
    navScrolled: false,
    navMini: false,
    mapCompact: false,
    plazaTotal: 0,
    mapStat: "",
    heroRoute: null,
    // 6 位口令
    codeCells: codeCellsFrom(""),
    codeFocus: false,
    codeFocusIndex: 0,
  },

  onLoad(options) {
    this.initNav();
    let raw = (options && options.code) || "";
    // 小程序码进入：口令放在 options.scene（URL 编码，形如 code=AB12CD）
    if (!raw && options && options.scene) {
      let scene = "";
      try {
        scene = decodeURIComponent(String(options.scene));
      } catch (e) {
        scene = String(options.scene);
      }
      const hit = /(?:^|&)code=([A-Za-z0-9]{6})/.exec(scene);
      if (hit) raw = hit[1];
    }
    if (raw) {
      const code = normalizeCode(raw);
      this.setData({ joinCode: code, codeCells: codeCellsFrom(code), codeFocusIndex: code.length });
    }
  },

  // 地图 36px 收缩、120px 切 nav 标题 + 两行吸顶；6px 加导航阴影
  onPageScroll(e) {
    const y = (e && e.scrollTop) || 0;
    const navScrolled = y > 6;
    const mapCompact = y > 36;
    const navMini = y > 120;
    if (
      navScrolled !== this.data.navScrolled ||
      mapCompact !== this.data.mapCompact ||
      navMini !== this.data.navMini
    ) {
      this.setData({ navScrolled: navScrolled, mapCompact: mapCompact, navMini: navMini });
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
    this.load().finally(() => wx.stopPullDownRefresh());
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
      id: id,
      name: t("playTypes." + id + ".name"),
    }));
    const city = cityLoc.resolveCity();
    const L = {
      brand: t("brand"),
      city: t("city"),
      cityLabel: city,
      subtitle: t("home.subtitle"),
      subtitleLead: t("home.subtitleLead"),
      subtitleFocus: t("home.subtitleFocus"),
      create: t("home.create"),
      createSub: t("home.createSub"),
      discover: t("home.discover"),
      discoverSub: t("home.discoverSub"),
      catsTitle: t("home.catsTitle"),
      catsCount: t("home.catsCount"),
      plazaTitle: t("home.plazaTitle"),
      plazaEmpty: t("home.plazaEmpty"),
      mapToday: t("home.mapToday"),
      mapSub: t("home.mapSub"),
      mapNote: t("home.mapNote"),
      myRoutes: t("home.myRoutes"),
      joinTitle: t("home.joinTitle"),
      joinHint: t("home.joinHint"),
      joinPlaceholder: t("home.joinPlaceholder"),
      join: t("home.join"),
      firstTry: t("home.firstTry"),
      resumeKicker: t("home.resumeKicker"),
      resumeCta: t("home.resumeCta"),
      citySheetTitle: t("home.citySheetTitle"),
      offlineB2b: t("home.offlineB2b"),
    };
    this.setData({ L: L, cityKey: cityKeyOf(city), cats: cats, mapSrc: mapSrcFor(city), mapStat: city + " · 经典路线" });

    // 广场：云端分页 + 玩法筛选；云端不可用/为空时回落本地种子
    const plaza = this.fetchPlaza(true);
    this.loadResume();

    // 后台轮播图：拉到就替换内置三页；失败/为空保持内置
    remote
      .getBanners()
      .then((list) => {
        if (list && list.length) this.setData({ banners: list, hasBanner: true });
      })
      .catch(() => {});

    this.refreshLocatedCity();
    return plaza;
  },

  // 轮播图点击：route → 路线详情；page → 指定页面；none 忽略
  // 轮播图加载失败：剔除坏图；全部失败自动回退内置三页
  onBannerError(e) {
    const id = e.currentTarget.dataset.id;
    const rest = this.data.banners.filter((b) => b.id !== id);
    this.setData({ banners: rest, hasBanner: rest.length > 0 });
    analytics.track("banner_error", { id });
  },

  onBannerTap(e) {
    const item = e.currentTarget.dataset.item;
    if (!item || !item.linkValue) return;
    analytics.track("banner_tap", { id: item.id, linkType: item.linkType });
    if (item.linkType === "route") {
      wx.navigateTo({ url: "/pages/activity/detail/index?id=" + item.linkValue });
    } else if (item.linkType === "page" && item.linkValue.indexOf("/") === 0) {
      wx.navigateTo({ url: item.linkValue, fail: () => {} });
    }
  },

  // 城市切换：优先显示定位结果，也可手动选择
  onCityTap() {
    if (!this.data.locatedCity) this.refreshLocatedCity();
    this.setData({ citySheet: true, cities: HOT_CITIES, cityQuery: "", cityKey: cityKeyOf(this.data.L.cityLabel) });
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
    this.setData({ citySheet: false, "L.cityLabel": city, cityKey: cityKeyOf(city), mapSrc: mapSrcFor(city) });
    this.fetchPlaza(true);
  },

  onCityCell(e) {
    this.applyCity(e.currentTarget.dataset.city);
  },

  refreshLocatedCity() {
    if (this._locatingCity) return;
    this._locatingCity = true;
    this.setData({ locatingCity: true });
    cityLoc.detect().then((loc) => {
      this.setData({ locatedCity: loc ? cityKeyOf(loc.city) : "" });
      if (loc && !cityLoc.current()) {
        cityLoc.save(loc);
        this.setData({ "L.cityLabel": loc.city, cityKey: cityKeyOf(loc.city), mapSrc: mapSrcFor(loc.city) });
        this.fetchPlaza(true);
      }
    }).finally(() => {
      this._locatingCity = false;
      this.setData({ locatingCity: false });
    });
  },

  onLocatedCityTap() {
    if (this.data.locatedCity) this.applyCity(this.data.locatedCity);
    else this.refreshLocatedCity();
  },

  async fetchPlaza(reset) {
    if (!reset && (this._loadingPlaza || !this.data.hasMore)) return;
    const request = (this._plazaRequest || 0) + 1;
    this._plazaRequest = request;
    this._loadingPlaza = true;
    const page = reset ? 1 : this._page + 1;
    const city = this.data.L.cityLabel || cityLoc.resolveCity();
    const cat = this.data.activeCat;
    if (reset) {
      this._cards = [];
      this._plaza = [];
      this.setData({ loading: true, plaza: [], heroRoute: null, hasMore: false, plazaTotal: 0, cachedPlaza: false });
    }
    this.setData({ paging: !reset, pageFailed: false });
    try {
      const result = await store.seedIfEmpty().then(() => store.listPublicActivities()).then((routes) => {
        const items = routes.filter((a) => cityKeyOf(a.city) === cityKeyOf(city) && (!cat || a.playType === cat));
        return { items, total: items.length };
      });
      if (request !== this._plazaRequest) return;
      this._cloudMode = true;
      this._page = page;
      const items = result.items || [];
      const previous = new Set(this._cards.map((a) => a.id));
      this._cards = this._cards.concat(items.filter((a) => !previous.has(a.id)));
      this._total = result.total || 0;
      this.setData({ hasMore: items.length > 0 && page * 10 < this._total });
      await store.saveActivities(items).catch(() => {});
    } catch (error) {
      if (request !== this._plazaRequest) return;
      if (!reset) {
        this.setData({ pageFailed: true });
        return;
      }
      const activities = await store.listPublicActivities().catch(() => []);
      if (request !== this._plazaRequest) return;
      this._cloudMode = false;
      this._cards = activities.filter((a) => !a.city || cityKeyOf(a.city) === cityKeyOf(city));
      this.setData({ cachedPlaza: true });
    } finally {
      if (request === this._plazaRequest) {
        this._loadingPlaza = false;
        this.setData({ paging: false });
      }
    }
    if (request === this._plazaRequest) await this.renderCards();
  },

  renderCards() {
    const request = this._plazaRequest;
    return Promise.all([store.listRuns(), store.listFavorites()]).then((loaded) => {
      if (request !== this._plazaRequest) return;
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
        distanceLabel: a.distanceM > 0 ? (a.distanceM / 1000).toFixed(1) + " km" : "",
        templateOnly: /^act_seed_/.test(a.id),
        random: a.mode === "random",
        cover: a.coverUrl && a.coverUrl.startsWith("/media/") ? api.BASE_URL + a.coverUrl : a.coverUrl || "",
        pointCount: a.pointCount || 0,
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
      const total = this._cloudMode ? this._total || list.length : list.length;
      this.setData({ plaza: list, loading: false, plazaTotal: total, heroRoute: list[0] || null });
      this.updateMapStat();
    });
  },

  // 地图上的状态：续玩优先（第 n 站/共 n 站），没有续玩显示经典路线数
  updateMapStat() {
    if (this.data.resume && this.data.resume.total) return;
    const total = this.data.plazaTotal || 0;
    const city = (this.data.L && this.data.L.cityLabel) || "同城";
    this.setData({
      mapStat: total ? "共 " + total + " 条经典路线" : city + " · 经典路线",
    });
  },

  onReachBottom() {
    if (!this.data.pageFailed) return this.fetchPlaza(false);
  },

  onLoadMore() {
    return this.fetchPlaza(false);
  },

  retryPlaza() {
    return this.fetchPlaza(true);
  },

  applyCat(cat) {
    this.setData({ activeCat: cat });
    return this.fetchPlaza(true);
  },

  onCat(e) {
    const cat = e.currentTarget.dataset.id;
    analytics.track("home_cat", { cat: cat || "all" });
    // 再点一次取消筛选
    this.applyCat(this.data.activeCat === cat ? "" : cat);
  },

  onDiscover() {
    analytics.track("home_discover");
    wx.navigateTo({ url: "/pages/discover/index" });
  },

  onSearch() {
    analytics.track("home_search");
    wx.navigateTo({ url: "/pages/discover/index?focus=search" });
  },

  onHeroRoute() {
    const r = this.data.heroRoute;
    if (!r) return;
    analytics.track("home_hero_route", { activityId: r.id });
    wx.navigateTo({ url: "/pages/activity/detail/index?id=" + r.id });
  },

  onHeroCreate() {
    analytics.track("home_hero_create");
    this.onCreate();
  },

  onMyRoutes() {
    analytics.track("home_my_routes");
    wx.navigateTo({ url: "/pages/routes/index" });
  },

  loadResume() {
    store.listRuns().then((runs) => {
      const active = (runs || [])
        .filter((r) => r.status === "active")
        .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
      if (!active.length) {
        this.setData({ resume: null });
        this.updateMapStat();
        return;
      }
      const run = active[0];
      store.getActivity(run.activityId).then((a) => {
        if (!a) {
          this.setData({ resume: null });
          this.updateMapStat();
          return;
        }
        const points = a.points || [];
        const total = a.pointCount || points.length || 0;
        const n = total ? Math.min((run.collectedCount || 0) + 1, total) : 0;
        const nextPoint = points[n - 1] || {};
        const left = Math.max(total - n, 0);
        const km = ((a.distanceM || 0) / 1000).toFixed(1);
        const dots = [];
        for (let i = 0; i < total; i += 1) {
          dots.push({ i: i, s: i < n - 1 ? "done" : i === n - 1 ? "cur" : "todo" });
        }
        this.setData({
          resume: {
            activityId: a.id,
            title: a.title,
            progressText: t("home.resumeProgress", null, { n: n, total: total }),
            n: n,
            total: total,
            nextName: nextPoint.name || "",
            left: left,
            km: km,
            dots: dots,
          },
          mapStat: total ? total + " 站 · " + km + "km" : "",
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
    if (!item) return;
    favorites.set(item, !item.fav).then((fav) => {
      analytics.track("favorite_toggle", { activityId: id, fav });
      this.renderCards();
    }).catch(() => wx.showToast({ title: "收藏更新失败，请重试", icon: "none" }));
  },

  onCodeInput(e) {
    const val = normalizeCode(e.detail.value);
    this.setData({ joinCode: val, codeCells: codeCellsFrom(val), codeFocusIndex: val.length });
  },

  onCodeFocus() {
    this.setData({ codeFocus: true });
  },

  onCodeBlur() {
    this.setData({ codeFocus: false });
  },

  onJoin() {
    const code = this.data.joinCode;
    if (code.length !== 6 || this.data.joining) return;
    this.setData({ joining: true });
    auth.ensureLogin()
      .then(() => remote.getSharedRoute(code))
      .then(async (activity) => {
        await remote.joinRoute(activity.id);
        return store.saveActivity(activity);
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
