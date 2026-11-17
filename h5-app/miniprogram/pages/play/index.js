// pages/play/index.js 现场寻宝（新版本：点位状态色 / 进度卡 / 到达卡片 / 下一站距离）
// 状态机：locating → far | near | denied | timeout（打卡中为 submitting）
const store = require("../../utils/store.js");
const remote = require("../../utils/remote.js");
const auth = require("../../utils/auth.js");
const geo = require("../../utils/geo.js");
const analytics = require("../../utils/analytics.js");
const { t } = require("../../config/copy.js");
const { THEME } = require("../../config/theme.js");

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
    this.boot();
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
    this._netCb = (res) => this.setData({ offline: res.isConnected === false });
    wx.onNetworkStatusChange(this._netCb);
  },

  boot() {
    store.getActivity(this.data.activityId).then((a) => {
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
          offline: t("play.offline"),
          rotateBtn: t("play.rotateBtn"),
        },
      });
      return store
        .getRun(a.id)
        .then((run) => {
          if (run) {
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
            store.saveRun(fresh).then((r) => {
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
    if (this.data.activity) {
      store.getRun(this.data.activity.id).then((run) => {
        if (run) this.applyRun(run);
      });
    }
    this.startPolling();
  },

  onHide() {
    this.stopPolling();
  },

  onUnload() {
    this.stopPolling();
    if (this._netCb && wx.offNetworkStatusChange) wx.offNetworkStatusChange(this._netCb);
  },

  startPolling() {
    this.stopPolling();
    this._timer = setInterval(() => this.locate(true), POLL_MS);
  },

  stopPolling() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  },

  applyRun(run) {
    const total = this.data.total || (this.data.activity && this.data.activity.pointCount) || 0;
    const collected = run.collectedCount || 0;
    const order = Math.min(collected + 1, total);
    const a = this.data.activity;
    const pts = (a && a.points) || [];
    const startPt = (a && a.start) || pts[0];
    const touched = startPt ? [startPt].concat(pts.filter((p) => p.order < order)) : pts;
    const walkedKm = (store.routeDistanceOf(touched) / 1000).toFixed(1);
    this.setData({
      run,
      collected,
      currentOrder: order,
      progressText: t("play.progress", null, { n: order, total }),
      progressPct: total ? Math.round((collected / total) * 100) : 0,
      walkedText: t("play.walked", null, { km: walkedKm }),
      state: "locating",
    });
    this.renderMap(order);
    this.locate();
    // 云端路线：拉一次服务端进度（多设备/换手机也能接着走）
    if (a && a.remote && !this._progressSynced) {
      this._progressSynced = true;
      this.syncProgress(a);
    }
  },

  syncProgress(a) {
    remote
      .getProgress(a.id)
      .then((p) => {
        const done = ((p && p.completedPointIds) || []).length;
        const run = this.data.run;
        if (!run || !done || done <= (run.collectedCount || 0)) return;
        const next = Object.assign({}, run, {
          collectedCount: done,
          status: done >= (a.pointCount || 0) ? "finished" : "active",
        });
        store.saveRun(next).then(() => this.applyRun(next));
      })
      .catch(() => {});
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
    const p = a.points.find((x) => x.order === order) || a.points[0];
    const start = a.start || { latitude: a.points[0].latitude, longitude: a.points[0].longitude };
    const prop = p.propId ? store.getProp(p.propId) : null;

    const markers = [];
    markers.push({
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
    a.points.forEach((x) => {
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

    const walkedPts = [start].concat(pointsBefore(a.points, p.order));
    const aheadPts = [p].concat(a.points.filter((x) => x.order > p.order));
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
    if (loc) {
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

    this.setData({
      currentPoint: p,
      arriveTitle: t("play.arriveTitle", null, { n: p.order }),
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
    if (this.data.state === "submitting") return;
    if (!silent) this.setData({ state: "locating" });

    wx.getLocation({
      type: "gcj02",
      isHighAccuracy: true,
      highAccuracyExpireTime: 4000,
      success: (res) => {
        const loc = { lat: res.latitude, lng: res.longitude, accuracy: res.accuracy || 0 };
        this._lastLoc = loc;
        const dist = geo.distance(loc.lat, loc.lng, target.latitude, target.longitude);
        const dir = geo.direction(loc.lat, loc.lng, target.latitude, target.longitude);
        const near = dist <= RADIUS;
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
    if (!this._lastLoc) return;
    this.setData({ state: "submitting" });
    analytics.track("checkin_attempt", {
      pointId: this.data.currentOrder,
      distanceM: this._dist,
    });
    this.recordCheckin("gps");
  },

  onManualConfirm() {
    if (this.data.state === "submitting") return;
    const n = this.data.currentOrder;
    wx.showModal({
      title: t("play.manualTitle"),
      content: t("play.manualBody", null, { n }),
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

  // 云端路线：先让服务端校验距离并落库，成功后本地镜像一份；没网就本地照常记
  remoteCheckin(point) {
    const act = this.data.activity;
    const loc = this._lastLoc;
    if (!act || !act.remote || !loc) return Promise.resolve(true);
    const pointId = (point && (point.id || "p" + point.order)) || "";
    return remote
      .checkIn(act.id, pointId, {
        latitude: loc.lat,
        longitude: loc.lng,
        accuracy: loc.accuracy,
      })
      .then(() => true)
      .catch((err) => {
        // 服务端判定太远：以它为准，本地不记
        if (err && err.code === "too_far") {
          const d = (err.detail && err.detail.distanceMeters) || 0;
          wx.showToast({
            title: t("play.tooFar", null, { dist: Math.round(d) }) || "离点位太远",
            icon: "none",
          });
          this.setData({ state: "near" });
          return false;
        }
        return true; // 断网/服务异常 → 退回离线打卡
      });
  },

  recordCheckin(method) {
    const run = this.data.run;
    if (!run) return;
    const order = this.data.currentOrder;
    const total = this.data.total;
    const isLast = order >= total;
    // 该点位是否有虚拟道具掉落（玩法2/4），打到就进背包
    const point = (this.data.activity.points || []).find((p) => p.order === order);

    return this.remoteCheckin(point).then((ok) => {
      if (!ok) return null;
      const next = Object.assign({}, run, {
        checkins: (run.checkins || []).concat([
          { order, method, distanceM: this._dist || 0, at: Date.now() },
        ]),
        collectedCount: Math.max(run.collectedCount || 0, order),
        status: isLast ? "finished" : "active",
      });
      if (isLast) {
        next.finishedAt = Date.now();
        next.distanceM = store.routeDistanceOf(this.data.activity.points);
      }
      const propId = (point && point.propId) || "";
      const award = propId ? store.addFragment(propId).catch(() => null) : Promise.resolve(null);
      return this.finishCheckin(next, order, isLast, propId, award, method);
    });
  },

  finishCheckin(next, order, isLast, propId, award, method) {

    return store
      .saveRun(next)
      .then(() => award)
      .then(() => {
        analytics.track("checkin_success", { pointId: order, distanceM: this._dist, method });
        const propQuery = propId ? "&propId=" + propId : "";
        if (isLast) {
          analytics.track("run_finish", {
            activityId: this.data.activityId,
            distanceM: next.distanceM,
          });
          wx.redirectTo({
            url: "/pages/play/finish/index?activityId=" + this.data.activityId + propQuery,
          });
        } else {
          wx.navigateTo({
            url:
              "/pages/play/collect/index?activityId=" +
              this.data.activityId +
              "&order=" +
              order +
              propQuery,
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
