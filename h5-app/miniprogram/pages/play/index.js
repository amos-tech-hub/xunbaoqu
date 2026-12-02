// pages/play/index.js 现场寻宝（新版本：点位状态色 / 进度卡 / 到达卡片 / 下一站距离）
// 状态机：locating → far | near | denied | timeout（打卡中为 submitting）
const store = require("../../utils/store.js");
const remote = require("../../utils/remote.js");
const auth = require("../../utils/auth.js");
const api = require("../../config/api.js");
const geo = require("../../utils/geo.js");
const analytics = require("../../utils/analytics.js");
const { t } = require("../../config/copy.js");
const { THEME } = require("../../config/theme.js");

const randomRoute = require("../../utils/random-route.js");

const RADIUS = geo.NEAR_RADIUS;
const POLL_MS = 2000;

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

const NAV = readNavMetrics();

Page({
  data: {
    L: {},
    activityId: "",
    activity: null,
    currentPoint: null,
    currentOrder: 1,
    mode: "sequential", // sequential 顺序闯关 | random 大众寻宝
    assignedOrder: 0,
    total: 0,
    collected: 0,
    progressText: "",
    progressPct: 0,
    state: "locating",
    offline: false,
    lowAccuracy: false,
    distanceText: "",
    dirDeg: 0,
    dirText: "",
    walkedText: "",
    arriveTitle: "",
    propHere: "",
    nextBar: "",
    markers: [],
    circles: [],
    polyline: [],
    team: null, // 玩法3：{currentHiderId, canRotate, members, hiderText}
    statusH: NAV.statusH,
    navH: NAV.navH,
    navTotal: NAV.navTotal,
    navRight: NAV.navRight,
  },

  onLoad(options) {
    this.setData(readNavMetrics());
    this.setData({ activityId: options.activityId || "" });
    this.watchNetwork();
    const app = getApp();
    Promise.resolve(app && app.ready && app.ready()).then(() => this.boot());
  },

  // 取消当次寻宝：确认后标记 cancelled 并回首页（进度不保留）
  onCancelRun() {
    const a = this.data.activity;
    if (!a || this._checking || this._redirecting) return;
    wx.showModal({
      title: t("play.cancelTitle"),
      content: t("play.cancelBody", null, { n: this.data.collected, total: this.data.mode === "random" ? 1 : this.data.total }),
      confirmText: this.data.L.cancelBtn,
      cancelText: this.data.L.cancelKeep,
      confirmColor: "#C05F00",
      success: (res) => {
        if (!res.confirm) return;
        this._leaving = true;
        this.stopPolling();
        store.cancelRun(a.id).then(() => {
          analytics.track("run_cancel", { activityId: a.id, collected: this.data.collected });
          wx.showToast({ title: t("play.cancelDone"), icon: "none" });
          setTimeout(() => wx.switchTab({ url: "/pages/home/index" }), 600);
        });
      },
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

  // 现场在地下室/山上常断网：打卡只依赖 GPS + 本机存储，断网也照走
  watchNetwork() {
    wx.getNetworkType({
      success: (res) => this.setData({ offline: res.networkType === "none" }),
    });
    this._netCb = (res) => {
      this.setData({ offline: res.isConnected === false });
      if (res.isConnected && this.data.activity && this.data.run) this.syncProgress(this.data.activity);
    };
    wx.onNetworkStatusChange(this._netCb);
  },

  boot() {
    return store.getActivity(this.data.activityId).then(async (a) => {
      if (a && /^act_seed_/.test(a.id)) {
        wx.redirectTo({ url: "/pages/activity/detail/index?id=" + encodeURIComponent(a.id) });
        return;
      }
      if (a && a.remote) await this.checkAvailability(a);
      if (this.data.routeStopped) return;
      if (this._hidden || this._leaving) return;
      if (!a) {
        wx.showToast({ title: t("mine.emptyCreated"), icon: "none", duration: 2000 });
        setTimeout(() => wx.navigateBack(), 800);
        return;
      }
      this.setData({
        activity: a,
        total: a.pointCount,
        L: {
          help: t("play.help"),
          running: t("play.running"),
          done: t("play.done"),
          locked: t("play.locked"),
          startMark: t("play.startMark"),
          progressCard: t("play.progressCard"),
          navigate: t("play.navigate"),
          btnCheckin: t("play.btnCheckin"),
          rewardBtn: t("play.rewardBtn"),
          physicalBtn: t("play.physicalBtn"),
          physicalHint: t("play.physicalHint"),

          clueTag: t("play.clueTag"),

          clueEmpty: t("play.clueEmpty"),

          arrived: t("play.arrived"),
          checkinHint: t("play.checkinHint"),
          physicalTag: t("play.physicalTag"),
          checkinTag: t("play.checkinTag"),
          randomTag: t("play.randomTag"),
          randomKicker: t("play.randomKicker"),
          randomHint: t("play.randomHint"),
          clueBtn: t("play.clueBtn"),
          btnFar: t("play.btnFar"),
          btnSubmitting: t("play.btnSubmitting"),
          btnDenied: t("play.btnDenied"),
          btnRetry: t("play.btnRetry"),
          btnLocating: t("play.btnLocating"),
          warnLowAccuracy: t("play.warnLowAccuracy"),
          warnDenied: t("play.warnDenied"),
          warnTimeout: t("play.warnTimeout"),
          manualTip: t("play.manualTip"),
          manualBtn: t("play.manualBtn"),
          footerPrivacy: t("play.footerPrivacy"),
          offline: a.remote && a.mode === "random" ? "当前离线，可查看线索。联网后可提交打卡" : t("play.offline"),
          cancelBtn: t("play.cancelBtn"),
          cancelTitle: t("play.cancelTitle"),
          cancelKeep: t("play.cancelKeep"),
          cancelDone: t("play.cancelDone"),
          rotateBtn: t("play.rotateBtn"),
        },
      });
      const previous = a.mode === "random" ? store.getLastRun(a.id) : store.getRun(a.id);
      return previous
        .then((run) => {
          if (run && run.status !== "cancelled") {
            this.applyRun(run);
          } else {
            const fresh = {
              id: "run_" + Date.now(),
              activityId: a.id,
              activityTitle: a.title,
              status: "active",
              collectedCount: 0,
              pointCount: a.pointCount,
              startedAt: Date.now(),
              checkins: [],
            };
            if (a.mode === "random") fresh.randomPlayerId = auth.playerId();
            return store.saveRun(fresh).then((r) => {
              analytics.track("run_start", { activityId: a.id });
              this.applyRun(r);
            });
          }
        })
        .then(() => {
          // 玩法3：拉一次队伍信息（成员/当前藏宝人）
          if (a.remote && a.playType === "team") this.loadTeam(a);
        });
    });
  },

  onShow() {
    const returning = this._hidden;
    this._hidden = false;
    if (returning && !this._leaving && !this._redirecting) {
      this._progressSynced = false;
      this.setData({ run: null, currentPoint: null, state: "locating" });
      this.boot();
    }
    this.startPolling();
  },

  onHide() {
    this._hidden = true;
    this._lastLoc = null;
    this._syncRequest = null;
    this.stopPolling();
  },

  onUnload() {
    this._leaving = true;
    this._syncRequest = null;
    this.stopPolling();
    if (this._netCb && wx.offNetworkStatusChange) wx.offNetworkStatusChange(this._netCb);
  },

  startPolling() {
    this.stopPolling();
    this._timer = setInterval(() => this.locate(true), POLL_MS);
    this._availabilityTimer = setInterval(() => this.checkAvailability(this.data.activity), 15000);
  },

  stopPolling() {
    this._locationRequest = null;
    clearInterval(this._availabilityTimer);
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  },

  applyRun(run) {
    if (this._hidden || this._leaving || this._redirecting) return;
    const total = this.data.total || (this.data.activity && this.data.activity.pointCount) || 0;
    const isRandom = (this.data.activity && this.data.activity.mode) === "random";
    const ptsAll = (this.data.activity && this.data.activity.points) || [];
    let assignedOrder = 0;
    let doneAssigned = false;
    if (isRandom && ptsAll.length) {
      // 大众寻宝：按 userId+activityId 确定性分配 1 个点；已打卡则保持
      assignedOrder = (run.checkins && run.checkins[0] && run.checkins[0].order) || randomRoute.assignedOrder(this.data.activity, auth.playerId());
      doneAssigned = (run.checkins || []).some((c) => c.order === assignedOrder);
      this.setData({ mode: "random", assignedOrder });
      if (doneAssigned) {
        if (this._redirecting) return;
        // 大众寻宝已完成：play 页无完成态 UI，直接进完成页
        this._redirecting = true;
        wx.redirectTo({ url: "/pages/play/finish/index?activityId=" + this.data.activityId });
        return;
      }
    }
    const collected = isRandom
      ? ((run.checkins || []).some((c) => c.order === assignedOrder) ? 1 : 0)
      : run.collectedCount || 0;
    const order = isRandom ? assignedOrder : Math.min(collected + 1, total);
    const a = this.data.activity;
    const pts = (a && a.points) || [];
    const startPt = (a && a.start) || pts[0];
    const touched = startPt ? [startPt].concat(pts.filter((p) => p.order < order)) : pts;
    const walkedKm = ((isRandom ? 0 : store.routeDistanceOf(touched)) / 1000).toFixed(1);
    this.setData({
      run,
      collected,
      currentOrder: order,
      progressText: isRandom ? t("play.randomProgress") : t("play.progress", null, { n: order, total }),
      progressPct: isRandom ? collected * 100 : total ? Math.round((collected / total) * 100) : 0,
      walkedText: t("play.walked", null, { km: walkedKm }),
      state: "locating",
    });
    this.renderMap(order);
    this.locate();
    // 云端路线：拉一次服务端进度（多设备/换手机也能接着走）
    if (!this._progressSynced) this.syncProgress(a);
  },

  syncProgress(a) {
    const current = this.data.run;
    if (!a || !a.remote || !current || this._hidden || this._leaving || this._redirecting || this._checking || this._syncRequest) return;
    const request = {};
    this._syncRequest = request;
    return remote.getProgress(a.id)
      .then((p) => {
        if (this._syncRequest !== request || this._hidden || this._leaving || this._redirecting || this._checking ||
            !this.data.run || this.data.run.id !== current.id ||
            (current.randomPlayerId && current.randomPlayerId !== auth.playerId())) return;
        this._progressSynced = true;
        const done = ((p && p.completedPointIds) || []).length;
        const run = this.data.run;
        if (!run || !done) return;
        if (a.mode === "random") {
          const point = a.points.find((x) => p.completedPointIds.includes(x.id));
          if (!point || (run.checkins || []).some((x) => x.order === point.order)) return;
          const completed = Object.assign({}, run, {
            checkins: [{ order: point.order }],
            collectedCount: 1,
            status: "finished",
            startedAt: Date.parse(p.startedAt) || run.startedAt,
            distanceM: store.routeDistanceOf([a.start, point].filter(Boolean)),
            finishedAt: Date.parse(p.completedAt || p.updatedAt) || Date.now(),
          });
          return store.saveRun(completed).then(() => this.applyRun(completed));
        }
        if (done <= (run.collectedCount || 0)) return;
        const next = Object.assign({}, run, {
          collectedCount: done,
          status: done >= (a.pointCount || 0) ? "finished" : "active",
        });
        return store.saveRun(next).then(() => this.applyRun(next));
      })
      .catch(() => { if (this._syncRequest === request) this._progressSynced = false; })
      .finally(() => { if (this._syncRequest === request) this._syncRequest = null; });
  },

  // 玩法3：成员列表 + 当前藏宝人（发起人或当前藏宝人才能读成员）
  loadTeam(a) {
    remote
      .getRoute(a.id)
      .then((fresh) => store.saveActivity(fresh))
      .then((act) => {
        const me = auth.getUserId();
        const team = {
          currentHiderId: act.currentHiderId || "",
          members: (this.data.team && this.data.team.members) || [],
        };
        team.canRotate =
          !!team.currentHiderId && (act.creatorId === me || team.currentHiderId === me);
        team.hiderText = this.hiderText(team);
        this.setData({ team });
        return remote.participants(act.id);
      })
      .then((users) => {
        const team = Object.assign({}, this.data.team, { members: users || [] });
        team.hiderText = this.hiderText(team);
        this.setData({ team });
      })
      .catch(() => {});
  },

  hiderText(team) {
    const cur = (team.members || []).find((m) => m.id === team.currentHiderId);
    return t("play.hiderNow", null, { name: cur ? cur.nickname || "?" : "…" });
  },

  // 轮换：从已加入的成员里挑下一位藏宝人
  onRotate() {
    const team = this.data.team || {};
    const others = (team.members || []).filter((m) => m.id !== team.currentHiderId);
    if (!others.length) return;
    wx.showActionSheet({
      itemList: others.map((m) => m.nickname || "成员"),
      success: (res) => {
        const next = others[res.tapIndex];
        remote
          .rotate(this.data.activity.id, next.id)
          .then(() => {
            analytics.track("team_rotate", { activityId: this.data.activityId, to: next.id });
            wx.showToast({
              title: t("play.rotateDone", null, { name: next.nickname || "" }),
              icon: "none",
            });
            return this.loadTeam(this.data.activity);
          })
          .catch(() => wx.showToast({ title: t("play.rotateFail"), icon: "none", duration: 2000 }));
      },
    });
  },

  // 地图：已打卡绿针 / 当前大针 / 未解锁灰针 + 已完成实线段 + 未来虚线段
  renderMap(order, loc) {
    const a = this.data.activity;
    if (!a || !a.points || !a.points.length) return;
    const isRandom = a.mode === "random";
    // 大众寻宝：地图只渲染分配点，其余点位一律不画（防止泄露）
    const shown = isRandom ? a.points.filter((x) => x.order === order) : a.points;
    const p = shown.find((x) => x.order === order);
    if (!p) return;
    const start = a.start || { latitude: a.points[0].latitude, longitude: a.points[0].longitude };
    const prop = p.propId ? store.getProp(p.propId) : null;

    const markers = [];
    if (!isRandom) markers.push({
      id: 0,
      latitude: start.latitude,
      longitude: start.longitude,
      iconPath: "/images/markers/dot_dark.png",
      width: 22,
      height: 22,
      label: {
        content: t("play.startMark"),
        color: THEME.ink2,
        bgColor: THEME.bg,
        borderRadius: 8,
        padding: 4,
        fontSize: 10,
      },
    });
    shown.forEach((x) => {
      const isCur = x.order === p.order;
      const isDone = x.order < p.order;
      const icon = isCur
        ? "/images/markers/dot_orange_big.png"
        : isDone
        ? "/images/markers/dot_orange_" + Math.min(x.order, 6) + ".png"
        : "/images/markers/dot_gray_" + Math.min(x.order, 6) + ".png";
      const m = {
        id: x.order,
        latitude: x.latitude,
        longitude: x.longitude,
        iconPath: icon,
        width: isCur ? 34 : 26,
        height: isCur ? 34 : 26,
      };
      if (!isCur) {
        m.label = {
          content: isDone ? t("play.done") : t("play.locked"),
          color: isDone ? THEME.primaryDeep : THEME.ink3,
          bgColor: THEME.bg,
          borderRadius: 8,
          padding: 4,
          fontSize: 10,
          anchorX: -20,
          anchorY: -26,
        };
      }
      markers.push(m);
    });

    const walkedPts = [start].concat(pointsBefore(shown, p.order));
    const aheadPts = [p].concat(shown.filter((x) => x.order > p.order));
    const polyline = [];
    if (walkedPts.length > 1) {
      polyline.push({
        points: walkedPts.map((x) => ({ latitude: x.latitude, longitude: x.longitude })),
        color: THEME.primary + "CC",
        width: 6,
      });
    }
    if (aheadPts.length > 1) {
      polyline.push({
        points: aheadPts.map((x) => ({ latitude: x.latitude, longitude: x.longitude })),
        color: THEME.primary + "55",
        width: 4,
        dottedLine: true,
      });
    }
    if (loc && (Math.abs(loc.lat - p.latitude) > 1e-7 || Math.abs(loc.lng - p.longitude) > 1e-7)) {
      // 人恰好站在点上时跳过这段连线：零长度线段会让 map 渲染层崩溃
      polyline.push({
        points: [
          { latitude: loc.lat, longitude: loc.lng },
          { latitude: p.latitude, longitude: p.longitude },
        ],
        color: THEME.ink3 + "AA",
        width: 3,
        dottedLine: true,
      });
    }

    const photoFull = p.photoUrl
      ? p.photoUrl.indexOf("http") === 0
        ? p.photoUrl
        : api.BASE_URL + p.photoUrl
      : "";
    this.setData({
      currentPoint: Object.assign({}, p, { photoUrl: photoFull }),
      arriveTitle: this.data.mode === "random" ? t("play.randomKicker") : t("play.arriveTitle", null, { n: p.order }),
      propHere: prop ? t("play.propHere", null, { emoji: prop.emoji, name: prop.name }) : p.rewardText || "",
      markers,
      polyline,
      circles: [
        {
          latitude: p.latitude,
          longitude: p.longitude,
          radius: RADIUS,
          color: THEME.primary + "66",
          fillColor: THEME.primary + "22",
          strokeWidth: 2,
        },
      ],
    });
  },

  locate(silent) {
    const target = this.data.currentPoint;
    if (!target) return;
    if (this._hidden || this._leaving || this._redirecting || this._checking || this.data.state === "submitting" || this._locationRequest) return;
    if (!silent) this.setData({ state: "locating" });

    // 实物点不依赖 GPS：找到实物后直接点按钮确认
    if (target.pointType === "physical") {
      this._dist = 0;
      this.setData({
        state: "near",
        lowAccuracy: false,
        distanceText: "",
        dirDeg: 0,
        dirText: "",
        nextBar: t("play.physicalNext"),
      });
      this.renderMap(target.order, null);
      return;
    }

    const request = {};
    this._locationRequest = request;
    const acceptLocation = () => {
      if (this._locationRequest !== request) return false;
      this._locationRequest = null;
      return !this._checking && !this._redirecting && this.data.currentOrder === target.order;
    };
    wx.getLocation({
      type: "gcj02",
      isHighAccuracy: true,
      highAccuracyExpireTime: 4000,
      success: (res) => {
        if (!acceptLocation()) return;
        const loc = { lat: res.latitude, lng: res.longitude, accuracy: res.accuracy || 0 };
        this._lastLoc = loc;
        const dist = geo.distance(loc.lat, loc.lng, target.latitude, target.longitude);
        const dir = geo.direction(loc.lat, loc.lng, target.latitude, target.longitude);
        const allowed = this.data.activity.remote && loc.accuracy > RADIUS && loc.accuracy <= 100 ? loc.accuracy : RADIUS;
        const near = dist <= allowed;
        if (near && this.data.state !== "near") {
          wx.vibrateShort({ type: "medium" });
          analytics.track("checkin_near", { pointId: target.order, distanceM: dist });
        }
        this._dist = dist;
        this.setData({
          state: near ? "near" : "far",
          lowAccuracy: loc.accuracy > 100,
          distanceText: geo.distanceLabel(dist),
          dirDeg: dir.deg,
          dirText: t("play.dir.d" + dir.deg),
          nextBar: near ? t("play.nextNear") : t("play.nextBar", null, { dist: geo.distanceLabel(dist) }),
        });
        this.renderMap(target.order, loc);
      },
      fail: (err) => {
        if (!acceptLocation()) return;
        this._lastLoc = null;
        const msg = (err && err.errMsg) || "";
        this.setData({
          state: msg.indexOf("auth") !== -1 || msg.indexOf("deny") !== -1 ? "denied" : "timeout",
        });
      },
    });
  },

  onRetry() {
    this.locate();
  },

  onOpenSetting() {
    wx.openSetting({
      success: (res) => {
        if (res.authSetting["scope.userLocation"]) this.locate();
      },
    });
  },

  // 拉起微信地图导航到当前点位
  onNavigate() {
    const p = this.data.currentPoint;
    if (!p) return;
    analytics.track("play_navigate", { pointId: p.order });
    wx.openLocation({
      latitude: p.latitude,
      longitude: p.longitude,
      name: p.name || t("play.markerLabel", null, { n: p.order }),
      scale: 18,
    });
  },

  onShowClue() {
    const p = this.data.currentPoint;
    if (!p) return;
    wx.showModal({
      title: t("play.clueTitle", null, { n: p.order }),
      content: (p.clueText || "") + (p.rewardText ? "\n🎁 " + p.rewardText : ""),
      showCancel: false,
      confirmText: t("common.confirm"),
    });
  },

  onCheckin() {
    if (this.data.state !== "near") return;
    const p = this.data.currentPoint;
    if (!p) return;
    if (p.pointType !== "physical" && !this._lastLoc) return;
    this.setData({ state: "submitting" });
    analytics.track("checkin_attempt", {
      pointId: this.data.currentOrder,
      distanceM: this._dist,
      method: p.pointType === "physical" ? "physical" : "gps",
    });
    this.recordCheckin(p.pointType === "physical" ? "physical" : "gps");
  },

  // 照片线索点击放大（远程全 URL 可用 previewImage）
  onPhotoPreview() {
    const url = this.data.currentPoint && this.data.currentPoint.photoUrl;
    if (!url) return;
    wx.previewImage({ urls: [url] });
  },

  onManualConfirm() {
    if (this.data.state === "submitting") return;
    const n = this.data.currentOrder;
    const isRandom = this.data.mode === "random";
    wx.showModal({
      title: isRandom ? t("play.randomManualTitle") : t("play.manualTitle"),
      content: isRandom ? t("play.randomManualBody") : t("play.manualBody", null, { n }),
      confirmText: t("play.manualConfirm"),
      cancelText: t("common.cancel"),
      success: (res) => {
        if (!res.confirm) return;
        analytics.track("checkin_manual", {
          pointId: n,
          accuracyM: this._lastLoc ? this._lastLoc.accuracy : 0,
        });
        this.setData({ state: "submitting" });
        this.recordCheckin("manual");
      },
    });
  },

  // 云端路线：打卡点先让服务端校验 20 米距离；实物点只落库，不校验距离
  stopRoute() {
    this.setData({ routeStopped: true, state: "stopped" });
    this.stopPolling();
  },

  async checkAvailability(activity) {
    if (!activity || !activity.remote || this.data.routeStopped) return;
    try {
      const fresh = await remote.getRoute(activity.id);
      if (fresh && ["pending_review", "offline"].includes(fresh.status)) this.stopRoute();
    } catch (err) {
      if (err && ["route_unavailable", "not_found"].includes(err.code)) this.stopRoute();
    }
  },

  remoteCheckin(point) {
    const act = this.data.activity;
    const loc = this._lastLoc;
    const physical = !!(point && point.pointType === "physical");
    if (!act || !act.remote) return Promise.resolve({ ok: true, reward: null });
    if (!physical && !loc) {
      if (act.mode !== "random") return Promise.resolve({ ok: true, reward: null });
      wx.showToast({ title: "获取位置后再打卡", icon: "none" });
      this.setData({ state: "timeout" });
      return Promise.resolve({ ok: false });
    }
    const pointId = (point && (point.id || "p" + point.order)) || "";
    return remote
      .checkIn(act.id, pointId, {
        latitude: loc ? loc.lat : 0,
        longitude: loc ? loc.lng : 0,
        accuracy: loc ? loc.accuracy : 0,
      })
      .then((res) => ({ ok: true, reward: (res && res.reward) || null }))
      .catch((err) => {
        if (err && ["route_unavailable", "not_found"].includes(err.code)) {
          this.stopRoute();
          return { ok: false };
        }
        // 服务端判定太远：以它为准，本地不记
        if (err && err.code === "too_far") {
          const d = (err.detail && err.detail.distanceMeters) || 0;
          wx.showToast({
            title: t("play.tooFar", null, { dist: Math.round(d) }) || "离点位太远",
            icon: "none",
          });
          this.setData({ state: "far" });
          return { ok: false };
        }
        if (act.mode !== "random" && err && err.code === "network") return { ok: true, reward: null };
        wx.showToast({ title: (err && err.message) || t("play.checkinFail"), icon: "none" });
        this.setData({ state: "near" });
        return { ok: false };
      });
  },

  recordCheckin(method) {
    const run = this.data.run;
    if (this.data.routeStopped || !run || this._checking || this._redirecting) return;
    this._checking = true;
    this._locationRequest = null;
    const order = this.data.currentOrder;
    const total = this.data.total;
    const isLast = this.data.mode === "random" ? true : order >= total;
    // 该点位是否有虚拟道具掉落（玩法2/4），打到就进背包
    const point = (this.data.activity.points || []).find((p) => p.order === order);
    const propId = (point && point.propId) || "";

    return this.remoteCheckin(point).then((res) => {
      if (!res || !res.ok) return null;
      // 参与规则：fragment/item=打卡范围内自动发放；physical=实物奖品（现场领取）
      const reward = (res && res.reward) || null;
      this._rewardType =
        reward && reward.type ? reward.type : propId ? "fragment" : point && point.rewardText ? "physical" : "";
      this._rewardName = (reward && reward.name) || (point && point.rewardText) || "";
      const next = Object.assign({}, run, {
        checkins: (run.checkins || []).concat([
          { order, method, distanceM: this._dist || 0, at: Date.now() },
        ]),
        collectedCount: this.data.mode === "random" ? 1 : Math.max(run.collectedCount || 0, order),
        status: isLast ? "finished" : "active",
      });
      if (isLast) {
        next.finishedAt = Date.now();
        const allPts = this.data.activity.points || [];
        next.distanceM =
          this.data.mode === "random"
            ? store.routeDistanceOf(
                [this.data.activity.start, allPts.find((x) => x.order === order)].filter(Boolean)
              )
            : store.routeDistanceOf(allPts);
      }
      const award = propId ? store.addFragment(propId).catch(() => null) : Promise.resolve(null);
      return this.finishCheckin(next, order, isLast, propId, award, method);
    }).finally(() => { this._checking = false; });
  },

  finishCheckin(next, order, isLast, propId, award, method) {

    return store
      .saveRun(next)
      .then(() => award)
      .then(() => {
        analytics.track("checkin_success", { pointId: order, distanceM: this._dist, method });
        const propQuery = propId ? "&propId=" + propId : "";
        const rewardQuery =
          this._rewardType === "physical" ? "&rewardType=physical&rewardName=" + encodeURIComponent(this._rewardName || "") : "";
        if (isLast) {
          this._redirecting = true;
          analytics.track("run_finish", {
            activityId: this.data.activityId,
            distanceM: next.distanceM,
          });
          wx.redirectTo({
            url: "/pages/play/finish/index?activityId=" + this.data.activityId + propQuery + rewardQuery,
          });
        } else {
          wx.navigateTo({
            url:
              "/pages/play/collect/index?activityId=" +
              this.data.activityId +
              "&order=" +
              order +
              propQuery +
              rewardQuery,
          });
        }
      })
      .catch(() => {
        this.setData({ state: "near" });
        wx.showToast({ title: t("play.checkinFail"), icon: "none", duration: 2000 });
      });
  },

  onHelp() {
    wx.showModal({
      title: t("play.help"),
      content: t("play.helpBody"),
      showCancel: false,
      confirmText: t("play.helpConfirm"),
    });
  },

  onShareAppMessage() {
    const a = this.data.activity || {};
    return {
      title: t("play.shareTitle", null, { title: a.title || "", n: a.pointCount || 0 }),
      path: "/pages/home/index?from=share&code=" + (a.joinCode || ""),
    };
  },
});

// 当前站点之前的点位（已打卡）
function pointsBefore(points, order) {
  return points.filter((x) => x.order < order);
}
