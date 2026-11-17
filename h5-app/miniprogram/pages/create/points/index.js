// pages/create/points/index.js 第 2/3 步：选点位（阶段②：长按加点 / 改名 / 改线索 / 删除 / 自动推荐）
const store = require("../../../utils/store.js");
const analytics = require("../../../utils/analytics.js");
const geo = require("../../../utils/geo.js");
const { t } = require("../../../config/copy.js");
const { THEME } = require("../../../config/theme.js");

const MAX_POINTS = 6;
const LEGACY = { park: "plan", birthday: "onsite", hike: "hike" };
// 实地打点的玩法（模式A）vs 远程布点（模式B）
const ONSITE_TYPES = ["onsite", "team"];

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
    playType: "onsite",
    isOnsite: true,
    props: [],
    points: [],
    startName: "",
    start: null,
    statText: "",
    markers: [],
    polyline: [],
    circles: [],
    includePoints: [],
  },

  onLoad() {
    this.setData(readNavMetrics());
    store.getDraft().then((draft) => {
      const raw = draft.playType || draft.template || "onsite";
      const playType = LEGACY[raw] || raw;
      const isOnsite = ONSITE_TYPES.indexOf(playType) !== -1;
      let points = draft.points;
      if (!points || !points.length) points = store.generatePoints(playType);
      const defStart = store.getStart(playType);
      const start = draft.start || { latitude: defStart.latitude, longitude: defStart.longitude };
      const startName = draft.startName || defStart.name || t("points.defaultStartName");
      this.setData({
        playType,
        isOnsite,
        props: store.PROPS.map((p) => ({ id: p.id, label: p.emoji + " " + p.name })),
      });
      return store
        .patchDraft({ template: playType, playType, points, startName, start })
        .then(() => this.applyData(points, startName, start));
    });
  },

  applyData(points, startName, start) {
    const st = start || this.data.start;
    const isOnsite = this.data.isOnsite;
    const km = (store.routeDistanceOf(points) / 1000).toFixed(1);
    const L = {
      next: t("points.next"),
      addHint: t("points.addHint"),
      add: t("points.add"),
      recommend: t("points.recommend"),
      relocateStart: t("points.relocateStart"),
      order: t("points.order"),
      start: t("points.start", null, { name: startName }),
      stat: t("points.stat", null, { count: points.length, km }),
      opName: t("points.opName"),
      opClue: t("points.opClue"),
      opDel: t("points.opDel"),
      opMove: t("points.opMove"),
      opProp: t("points.opProp"),
      opReward: t("points.opReward"),
      shiftAll: t("points.shiftAll"),
      modeLabel: isOnsite ? t("points.modeOnsite") : t("points.modePlan"),
      modeHint: isOnsite ? t("points.modeOnsiteHint") : t("points.modePlanHint"),
      synthHint: isOnsite ? "" : t("points.synthHint", null, { n: store.SYNTH_NEED }),
    };

    // 列表行：把 propId 转成可读标签
    const rows = points.map((p) => {
      const prop = p.propId ? store.getProp(p.propId) : null;
      return Object.assign({}, p, {
        propLabel: prop ? prop.emoji + " " + prop.name : "",
        rewardLabel: p.rewardText || "",
      });
    });

    const markers = [
      {
        id: 0,
        latitude: st.latitude,
        longitude: st.longitude,
        iconPath: "/images/markers/dot_dark.png",
        width: 24,
        height: 24,
        label: {
          content: L.start,
          color: THEME.ink,
          bgColor: THEME.bg,
          borderRadius: 10,
          padding: 6,
          fontSize: 11,
          anchorX: -62,
          anchorY: -38,
        },
      },
    ].concat(
      points.map((p, i) => ({
        id: i + 1,
        latitude: p.latitude,
        longitude: p.longitude,
        iconPath: "/images/markers/dot_orange_" + Math.min(p.order || i + 1, 6) + ".png",
        width: 30,
        height: 30,
      }))
    );

    const line = [{ latitude: st.latitude, longitude: st.longitude }].concat(
      points.map((p) => ({ latitude: p.latitude, longitude: p.longitude }))
    );

    this.setData({
      L,
      points,
      rows,
      startName,
      start: st,
      statText: L.stat,
      markers,
      includePoints: line,
      polyline: [
        {
          points: line,
          color: THEME.primary + "AA",
          width: 4,
          borderColor: THEME.primary,
          dottedLine: false,
        },
      ],
      circles: points.map((p) => ({
        latitude: p.latitude,
        longitude: p.longitude,
        radius: geo.NEAR_RADIUS,
        color: THEME.primary + "55",
        fillColor: THEME.primary + "22",
        strokeWidth: 2,
      })),
    });
  },

  // 模式B：给点位选掉落的虚拟道具/碎片
  onPickProp(e) {
    const idx = e.currentTarget.dataset.idx;
    const p = this.data.points[idx];
    const items = this.data.props.map((x) => x.label).concat([t("points.propNone")]);
    wx.showActionSheet({
      itemList: items,
      success: (res) => {
        const picked = this.data.props[res.tapIndex];
        const points = this.data.points.slice();
        points[idx] = Object.assign({}, p, { propId: picked ? picked.id : "" });
        analytics.track("point_prop", { order: p.order, propId: picked ? picked.id : "none" });
        this.persist(points);
      },
    });
  },

  // 模式A：给点位标注实物奖励
  onEditReward(e) {
    const idx = e.currentTarget.dataset.idx;
    const p = this.data.points[idx];
    wx.showModal({
      title: t("points.rewardTitle", null, { n: p.order }),
      editable: true,
      placeholderText: p.rewardText || t("points.rewardPlaceholder"),
      success: (res) => {
        if (!res.confirm) return;
        const points = this.data.points.slice();
        points[idx] = Object.assign({}, p, { rewardText: (res.content || "").trim().slice(0, 30) });
        this.persist(points);
      },
    });
  },

  persist(points) {
    const renumbered = points.map((p, i) => Object.assign({}, p, { order: i + 1 }));
    store.patchDraft({ points: renumbered }).then(() => {
      this.applyData(renumbered, this.data.startName, this.data.start);
    });
  },

  // 移位：用选点把某个点位校到实际位置
  onRelocate(e) {
    const idx = e.currentTarget.dataset.idx;
    const p = this.data.points[idx];
    wx.chooseLocation({
      success: (res) => {
        if (!res.latitude) return;
        const points = this.data.points.slice();
        points[idx] = Object.assign({}, p, { latitude: res.latitude, longitude: res.longitude });
        analytics.track("point_relocate", { order: p.order });
        this.persist(points);
        wx.showToast({ title: t("points.relocated"), icon: "none", duration: 2000 });
      },
    });
  },

  // 整体纠偏：把起点和所有点位按当前定位平移，点位相对位置不变
  onShiftAll() {
    const start = this.data.start;
    if (!start) return;
    wx.showModal({
      title: t("points.shiftAllTitle"),
      content: t("points.shiftAllBody"),
      confirmText: t("common.confirm"),
      cancelText: t("common.cancel"),
      success: (res) => {
        if (!res.confirm) return;
        wx.getLocation({
          type: "gcj02",
          isHighAccuracy: true,
          highAccuracyExpireTime: 4000,
          success: (loc) => {
            const dLat = loc.latitude - start.latitude;
            const dLng = loc.longitude - start.longitude;
            const points = this.data.points.map((p) =>
              Object.assign({}, p, {
                latitude: Number((p.latitude + dLat).toFixed(6)),
                longitude: Number((p.longitude + dLng).toFixed(6)),
              })
            );
            const nextStart = { latitude: loc.latitude, longitude: loc.longitude };
            analytics.track("points_shift_all", {
              count: points.length,
              meters: Math.round(geo.distance(start.latitude, start.longitude, loc.latitude, loc.longitude)),
            });
            store.patchDraft({ points, start: nextStart }).then(() => {
              this.applyData(points, this.data.startName, nextStart);
              wx.showToast({ title: t("points.shifted"), icon: "none", duration: 2000 });
            });
          },
          fail: () => wx.showToast({ title: t("points.shiftFail"), icon: "none", duration: 2000 }),
        });
      },
    });
  },

  // 起点校准
  onRelocateStart() {
    wx.chooseLocation({
      success: (res) => {
        if (!res.latitude) return;
        const start = { latitude: res.latitude, longitude: res.longitude };
        const startName = res.name ? res.name.slice(0, 12) : this.data.startName;
        store.patchDraft({ start, startName }).then(() => {
          this.applyData(this.data.points, startName, start);
          wx.showToast({ title: t("points.startRenamed"), icon: "none", duration: 2000 });
        });
      },
    });
  },

  // 长按地图加点（最多 6 个）
  onMapLongPress(e) {
    if (!e.detail || !e.detail.latitude) return;
    if (this.data.points.length >= MAX_POINTS) {
      wx.showToast({ title: t("points.maxToast"), icon: "none", duration: 2000 });
      return;
    }
    const order = this.data.points.length + 1;
    const p = {
      order,
      name: t("points.addName", null, { n: order }),
      latitude: e.detail.latitude,
      longitude: e.detail.longitude,
      clueText: t("points.addClue"),
      propId: this.data.isOnsite ? "" : store.PROPS[(order - 1) % store.PROPS.length].id,
    };
    analytics.track("points_add", { order, via: "longpress" });
    this.persist(this.data.points.concat([p]));
    wx.vibrateShort({ type: "light" });
  },

  // 显式「添加藏宝点」：实地走到藏宝处直接取当前位置/选点
  onAddPoint() {
    if (this.data.points.length >= MAX_POINTS) {
      wx.showToast({ title: t("points.maxToast"), icon: "none", duration: 2000 });
      return;
    }
    wx.chooseLocation({
      success: (res) => {
        if (!res.latitude) return;
        const order = this.data.points.length + 1;
        const p = {
          order,
          name: res.name ? res.name.slice(0, 20) : t("points.addName", null, { n: order }),
          latitude: res.latitude,
          longitude: res.longitude,
          clueText: t("points.addClue"),
          propId: this.data.isOnsite ? "" : store.PROPS[(order - 1) % store.PROPS.length].id,
        };
        analytics.track("points_add", { order, via: "choose_location" });
        this.persist(this.data.points.concat([p]));
      },
      fail: () => wx.showToast({ title: t("create.venueFail"), icon: "none", duration: 2000 }),
    });
  },

  // 改名称
  onRename(e) {
    const idx = e.currentTarget.dataset.idx;
    const p = this.data.points[idx];
    wx.showModal({
      title: t("points.renameTitle", null, { n: p.order }),
      editable: true,
      placeholderText: t("points.renamePlaceholder", null, { name: p.name }),
      success: (res) => {
        if (!res.confirm || !res.content || !res.content.trim()) return;
        const points = this.data.points.slice();
        points[idx] = Object.assign({}, p, { name: res.content.trim().slice(0, 20) });
        this.persist(points);
      },
    });
  },

  // 改线索
  onEditClue(e) {
    const idx = e.currentTarget.dataset.idx;
    const p = this.data.points[idx];
    wx.showModal({
      title: t("points.clueTitle", null, { n: p.order }),
      editable: true,
      placeholderText: p.clueText || t("points.cluePlaceholder"),
      success: (res) => {
        if (!res.confirm || !res.content || !res.content.trim()) return;
        const points = this.data.points.slice();
        points[idx] = Object.assign({}, p, { clueText: res.content.trim().slice(0, 60) });
        this.persist(points);
      },
    });
  },

  // 删除点位
  onDelete(e) {
    const idx = e.currentTarget.dataset.idx;
    const p = this.data.points[idx];
    wx.showModal({
      title: t("common.delete"),
      content: t("points.delConfirm", null, { n: p.order }),
      confirmText: t("common.delete"),
      cancelText: t("common.cancel"),
      success: (res) => {
        if (!res.confirm) return;
        const points = this.data.points.slice();
        points.splice(idx, 1);
        this.persist(points);
        wx.showToast({ title: t("points.delDone"), icon: "none", duration: 2000 });
      },
    });
  },

  // 自动推荐：按玩法重排点位（内置真实路线坐标）
  onRecommend() {
    const playType = this.data.playType;
    const points = store.generatePoints(playType);
    const defStart = store.getStart(playType);
    const startName = defStart.name || this.data.startName;
    analytics.track("points_recommend", { count: points.length, playType });
    store
      .patchDraft({ points, start: { latitude: defStart.latitude, longitude: defStart.longitude }, startName })
      .then(() => this.applyData(points, startName, defStart));
  },

  onBack() {
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack();
    } else {
      wx.switchTab({ url: "/pages/create/template/index" });
    }
  },

  onNext() {
    if (!this.data.points.length) {
      wx.showToast({ title: t("points.addHint"), icon: "none", duration: 2000 });
      return;
    }
    analytics.track("create_step", { step: 2, count: this.data.points.length });
    store.patchDraft({ points: this.data.points }).then(() => {
      wx.navigateTo({ url: "/pages/create/clues/index" });
    });
  },
});
