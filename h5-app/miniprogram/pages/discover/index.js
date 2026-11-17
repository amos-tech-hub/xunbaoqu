// pages/discover/index.js 发现路线：公开路线 + 搜索历史/热门 + 玩法筛选 + 我创建的
const store = require("../../utils/store.js");
const remote = require("../../utils/remote.js");
const analytics = require("../../utils/analytics.js");
const cityLoc = require("../../utils/location.js");
const { t } = require("../../config/copy.js");

const HOT = ["烈士公园", "橘子洲", "岳麓山", "观鸟"];
const TYPES = ["all", "onsite", "plan", "team", "hike"];
const HISTORY_MAX = 5;
let recentSearches = []; // 页面会话内历史；真实落地时可换 storage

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
  return { statusH: statusH, navH: navH, navTotal: statusH + navH, navRight: navRight };
}

function mapSrcFor(city) {
  const name = String(city || "").replace(/市$/, "");
  return name === "长沙" ? "/images/home-map.png" : "/images/home-map-generic.png";
}

const NAV = readNavMetrics();

Page({
  data: {
    L: {
      title: t("discover.title"),
      searchPlaceholder: t("discover.searchPlaceholder"),
      recent: t("discover.recent"),
      hot: t("discover.hot"),
      hotSub: t("discover.hotSub"),
      historyEmpty: t("discover.historyEmpty"),
      clear: t("discover.clear"),
      created: t("discover.created"),
      createdSub: t("discover.createdSub"),
      publicTitle: t("discover.publicTitle"),
      publicSub: t("discover.publicSub"),
      emptyCta: t("discover.emptyCta"),
      foot: t("discover.foot"),
      all: t("discover.all"),
    },
    statusH: NAV.statusH,
    navH: NAV.navH,
    navTotal: NAV.navTotal,
    navRight: NAV.navRight,
    cityLabel: cityLoc.resolveCity(),
    mapSrc: mapSrcFor(cityLoc.resolveCity()),
    filters: [],
    activeFilter: "all",
    hot: HOT.slice(),
    recent: [],
    search: "",
    panelOpen: false,
    focus: false,
    created: [],
    public: [],
    publicTotal: 0,
    loading: true,
    showEmpty: false,
    emptyTitle: "",
    emptySub: "",
    emptySearch: false,
  },

  onLoad(options) {
    this.initNav();
    const city = cityLoc.resolveCity();
    this.setData({
      cityLabel: city,
      mapSrc: mapSrcFor(city),
      "L.mapPill": t("discover.mapPill", null, { city: city }),
      filters: TYPES.map((id) => ({
        id: id,
        name: id === "all" ? t("discover.all") : t("playTypes." + id + ".name"),
        short: { all: "全部", onsite: "亲子", plan: "城市", team: "组队", hike: "爬山" }[id],
      })),
      recent: recentSearches.slice(),
    });
    if (options && options.focus === "search") this._focusSearch = true;
    this.loadCreated();
    this.fetchPublic(true);
  },

  onReady() {
    if (this._focusSearch) {
      this._focusSearch = false;
      setTimeout(() => this.setData({ focus: true, panelOpen: true }), 120);
    }
  },

  onShow() {
    // 从创建/详情返回时刷新「我创建的」；首次 onLoad 已经拉过
    if (this._shown) this.loadCreated();
    this._shown = true;
  },

  initNav() {
    this.setData(readNavMetrics());
  },

  // ---------- 我创建的 ----------
  loadCreated() {
    store.listActivities().then((acts) => {
      const created = (acts || [])
        .filter((a) => String(a.id).indexOf("act_seed") !== 0 && a.ownerType !== "platform")
        .map((a) => ({
          id: a.id,
          title: a.title,
          meta: t("discover.createdMeta", null, {
            count: a.pointCount || (a.points || []).length || 0,
            code: a.joinCode || "",
          }),
          tag: t("discover.createdTag"),
          mine: true,
        }));
      this._created = created;
      this.applyFilter();
    });
  },

  // ---------- 公开路线 ----------
  fetchPublic(reset) {
    const page = reset ? 1 : (this._page || 1) + 1;
    this._page = page;
    if (reset) this.setData({ loading: true });
    const filter = this.data.activeFilter;
    remote
      .listRoutes({
        page: page,
        size: 10,
        city: cityLoc.resolveCity(),
        gameplay: filter && filter !== "all" ? remote.GAMEPLAY[filter] : 0,
      })
      .then((r) => {
        const items = r.items || [];
        this._total = r.total || 0;
        if (reset && !items.length) {
          this._cloudMode = false;
          return this.loadLocalPublic();
        }
        return Promise.all(items.map((a) => store.saveActivity(a))).then(() => {
          const cards = items.map((a) => this.cardOf(a));
          this._public = reset ? cards : (this._public || []).concat(cards);
          this.setData({ loading: false, publicTotal: this._total });
          this.applyFilter();
        });
      })
      .catch(() => {
        this._cloudMode = false;
        this.loadLocalPublic();
      });
  },

  loadLocalPublic() {
    store.listPublicActivities().then((acts) => {
      const city = cityLoc.resolveCity();
      const norm = (s) => (s || "").replace(/市$/, "");
      let list = acts || [];
      const hit = list.filter(
        (a) => !a.city || norm(a.city).indexOf(norm(city)) !== -1 || norm(city).indexOf(norm(a.city)) !== -1
      );
      if (hit.length) list = hit;
      const cards = list.map((a) => this.cardOf(a));
      this._public = cards;
      this.setData({ loading: false, publicTotal: cards.length });
      this.applyFilter();
    });
  },

  cardOf(a) {
    const venue = a.venueName || t("city");
    const km = ((a.distanceM || 0) / 1000).toFixed(1);
    return {
      id: a.id,
      title: a.title,
      venueName: venue,
      km: km,
      playType: a.playType || "plan",
      playName: t("playTypes." + (a.playType || "plan") + ".name"),
      plays: a.participantCount || 0,
      meta: venue + " · " + km + "km",
      tag: t("playTypes." + (a.playType || "plan") + ".name"),
      remote: !!a.remote,
    };
  },

  applyFilter() {
    const raw = (this.data.search || "").trim();
    const q = raw.toLowerCase();
    const filter = this.data.activeFilter;
    const match = (s) => !q || String(s || "").toLowerCase().indexOf(q) !== -1;
    const all = this._public || [];
    const list = all.filter(
      (x) => (filter === "all" || x.playType === filter) && (match(x.title) || match(x.venueName) || match(x.tag))
    );
    const created = (this._created || []).filter((x) => match(x.title));
    this.setData({
      public: list,
      created: created,
      showEmpty: !this.data.loading && !list.length,
      emptySearch: !!raw,
      emptyTitle: raw
        ? t("discover.emptySearchTitle", null, { q: raw })
        : t("discover.emptyFilterTitle"),
      emptySub: raw ? t("discover.emptySearchSub") : t("discover.emptyFilterSub"),
    });
  },

  // ---------- 搜索 ----------
  onSearchFocus() {
    this.setData({ panelOpen: true });
  },

  onSearchInput(e) {
    const v = e.detail.value || "";
    this.setData({ search: v, panelOpen: true });
    this.applyFilter();
  },

  addRecent(q) {
    const val = (q || "").trim();
    if (!val) return;
    recentSearches = [val].concat(recentSearches.filter((x) => x !== val)).slice(0, HISTORY_MAX);
    this.setData({ recent: recentSearches.slice() });
  },

  pickSearch(q) {
    const val = (q || "").trim();
    if (!val) return;
    this.addRecent(val);
    this.setData({ search: val, panelOpen: false, focus: false });
    this.applyFilter();
  },

  onSearchConfirm() {
    const val = (this.data.search || "").trim();
    this.addRecent(val);
    this.setData({ panelOpen: false, focus: false });
    this.applyFilter();
  },

  onHot(e) {
    this.pickSearch(e.currentTarget.dataset.q);
  },

  onRecent(e) {
    this.pickSearch(e.currentTarget.dataset.q);
  },

  onClearHistory() {
    recentSearches = [];
    this.setData({ recent: [] });
  },

  onClearSearch() {
    this.setData({ search: "", focus: true, panelOpen: true });
    this.applyFilter();
  },

  onBodyTap() {
    if (this.data.panelOpen) this.setData({ panelOpen: false });
  },

  noop() {},

  // ---------- 筛选/导航 ----------
  onFilter(e) {
    const id = e.currentTarget.dataset.id;
    if (!id || id === this.data.activeFilter) return;
    analytics.track("discover_filter", { filter: id });
    this.setData({ activeFilter: id, loading: true });
    this._public = [];
    this._page = 0;
    this.fetchPublic(true);
  },

  onRoute(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({ url: "/pages/activity/detail/index?id=" + id });
  },

  onCreate() {
    analytics.track("discover_create");
    wx.switchTab({ url: "/pages/create/template/index" });
  },

  onBack() {
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack();
    } else {
      wx.switchTab({ url: "/pages/home/index" });
    }
  },

  onReachBottom() {
    if (this.data.loading) return;
    if (!this._total || (this._public || []).length >= this._total) return;
    this.fetchPublic(false);
  },

  onPullDownRefresh() {
    this.loadCreated();
    this.fetchPublic(true);
    wx.stopPullDownRefresh();
  },
});
