// pages/create/points/index.js 第 2/3 步：选点位（阶段②：长按加点 / 改名 / 改线索 / 删除 / 自动推荐）
const store = require("../../../utils/store.js");
const analytics = require("../../../utils/analytics.js");
const geo = require("../../../utils/geo.js");
const { t } = require("../../../config/copy.js");
const { THEME } = require("../../../config/theme.js");
const api = require("../../../config/api.js");
const remote = require("../../../utils/remote.js");

const MAX_POINTS = 6;
const LEGACY = { park: "plan", birthday: "onsite", hike: "hike" };
// 实地打点的玩法（模式A）vs 远程布点（模式B）
const ONSITE_TYPES = ["onsite", "team"];


Page({
  data: {
    mapLat: 28.1971,
    mapLng: 112.9791,
    mapScale: 18,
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
    store.getDraft().then((draft) => {
      const raw = draft.playType || draft.template || "onsite";
      const playType = LEGACY[raw] || raw;
      const isOnsite = ONSITE_TYPES.indexOf(playType) !== -1;
      // 新建：点位留空，由用户自己长按地图加点（示例点位只在「自动推荐」时带入）
      const points = draft.points || [];
      const start = draft.start || { latitude: 28.1971, longitude: 112.9791 };
      const startName = draft.startName || t("points.defaultStartName");
      // 地图初始视野：定位到第 1 步所选地点并放大，方便直接标点
      this._venue = draft.venue || null;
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
      opPhysical: t("points.opPhysical"),
      sheetName: t("points.sheetName"),
      sheetNamePh: t("points.sheetNamePh"),
      sheetClue: t("points.sheetClue"),
      sheetCluePh: t("points.sheetCluePh"),
      sheetType: t("points.sheetType"),
      sheetReward: t("points.sheetReward"),
      sheetRewardPh: t("points.sheetRewardPh"),
      sheetDone: t("points.sheetDone"),
      photoClue: t("points.photoClue"),
      photoBtn: t("points.photoBtn"),
      photoUploading: t("points.photoUploading"),
      clueEmpty: t("points.clueEmpty"),
      typeHint: isOnsite ? t("points.typeHint") : t("points.typeHintPlan"),
      typeOnsiteOnly: t("points.typeOnsiteOnly"),
      typeCheckin: t("points.typeCheckin"),
      typePhysical: t("points.typePhysical"),
      physicalDefault: t("points.physicalDefault"),
      shiftAll: t("points.shiftAll"),
      modeLabel: isOnsite ? t("points.modeOnsite") : t("points.modePlan"),
      modeHint: isOnsite ? t("points.modeOnsiteHint") : t("points.modePlanHint"),
      synthHint: isOnsite ? "" : t("points.synthHint", null, { n: store.SYNTH_NEED }),
    };

    // 列表行：每个点二选一「打卡 / 实物」
    const rows = points.map((p) => {
      const pointType = p.pointType === "physical" ? "physical" : "checkin";
      const prop = pointType === "checkin" && p.propId ? store.getProp(p.propId) : null;
      return Object.assign({}, p, {
        pointType,
        typeLabel: pointType === "physical" ? L.typePhysical : L.typeCheckin,
        propImg: prop ? prop.img : "",
        propName: prop ? prop.name : "",
        rewardLabel: pointType === "physical" ? p.rewardText || L.physicalDefault : "",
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

    // 折线只在有 >=2 个不重复坐标时渲染：单个点或零长度线段会让 map 渲染层崩溃
    //（RangeError: Invalid typed array length: -3）
    const dedup = [line[0]];
    for (let i = 1; i < line.length; i++) {
      const a = dedup[dedup.length - 1];
      const b = line[i];
      if (Math.abs(a.latitude - b.latitude) > 1e-7 || Math.abs(a.longitude - b.longitude) > 1e-7) {
        dedup.push(b);
      }
    }
    const pline = dedup.length >= 2
      ? [
          {
            points: dedup,
            color: THEME.primary + "AA",
            width: 4,
            borderColor: THEME.primary,
            dottedLine: false,
          },
        ]
      : [];

    // 地图视野：默认聚焦所选地点/起点（scale 17 街区级）；有 >=2 个分散点才自动适配全貌
    const center = this._venue || st;
    const firstFit = !this._centered;
    this._centered = true;
    const mapLat = firstFit ? center.latitude : this.data.mapLat;
    const mapLng = firstFit ? center.longitude : this.data.mapLng;
    const mapScale = points.length >= 2 ? 15 : firstFit ? 18 : this.data.mapScale;

    this.setData({
      L,
      points,
      rows,
      startName,
      start: st,
      statText: L.stat,
      markers,
      mapLat,
      mapLng,
      mapScale,
      includePoints: dedup,
      polyline: pline,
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

  // 每个点二选一：打卡（20 米内）或 实物（找到后确认）
  onToggleType(e) {
    const idx = e.currentTarget.dataset.idx;
    const p = this.data.points[idx];
    if (!p) return;
    if (p.pointType !== "physical" && !this.data.isOnsite) {
      wx.showToast({ title: this.data.L.typeOnsiteOnly, icon: "none", duration: 2000 });
      return;
    }
    if (p.pointType === "physical") {
      const points = this.data.points.slice();
      points[idx] = Object.assign({}, p, { pointType: "checkin", propId: "", rewardText: "" });
      analytics.track("point_type", { order: p.order, type: "checkin" });
      this.persist(points);
      return;
    }
    this.promptPhysicalName(idx, (name) => {
      const points = this.data.points.slice();
      points[idx] = Object.assign({}, p, { pointType: "physical", propId: "", rewardText: name });
      analytics.track("point_type", { order: p.order, type: "physical" });
      this.persist(points);
    });
  },

  // 打卡点：选掉落的道具/碎片；实物点：改实物名称
  onPointReward(e) {
    const idx = e.currentTarget.dataset.idx;
    const p = this.data.points[idx];
    if (!p) return;
    if (p.pointType === "physical") {
      this.promptPhysicalName(idx, (name) => {
        const points = this.data.points.slice();
        points[idx] = Object.assign({}, p, { pointType: "physical", propId: "", rewardText: name });
        this.persist(points);
      });
      return;
    }
    this.pickPropFor(idx);
  },

  promptPhysicalName(idx, done) {
    const p = this.data.points[idx];
    wx.showModal({
      title: t("points.rewardTitle", null, { n: p.order }),
      editable: true,
      placeholderText: p.rewardText || t("points.rewardPlaceholder"),
      success: (res) => {
        if (!res.confirm) return;
        const name = (res.content || "").trim().slice(0, 30) || t("points.physicalDefault");
        done(name);
        analytics.track("point_physical", { order: p.order });
      },
    });
  },

  pickPropFor(idx) {
    const p = this.data.points[idx];
    const items = this.data.props.map((x) => x.label).concat([t("points.propNone")]);
    wx.showActionSheet({
      itemList: items,
      success: (res) => {
        const picked = this.data.props[res.tapIndex];
        const points = this.data.points.slice();
        points[idx] = Object.assign({}, p, {
          pointType: "checkin",
          propId: picked ? picked.id : "",
          rewardText: "",
        });
        analytics.track("point_prop", { order: p.order, propId: picked ? picked.id : "none" });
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
    const p = (this.data.points || [])[idx] || (this.data.rows || [])[idx];
    if (!p) return;
    wx.chooseLocation({
      latitude: p.latitude,
      longitude: p.longitude,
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
    const center = this._venue || this.data.start || null;
    wx.chooseLocation({
      latitude: center ? center.latitude : undefined,
      longitude: center ? center.longitude : undefined,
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

  // 显式「添加藏宝点」：实地走到藏宝处直接取当前位置/选点
  // 显式「添加藏宝点」：页内地图已是所选地点+放大视野，直接在地图中心落点
  //（wx.chooseLocation 无法控制缩放，换成页内落点后位置可用长按/移位微调）
  // 显式「添加藏宝点」：读取当前地图中心（中心图钉所指位置）落点
  onAddPoint() {
    if (this.data.points.length >= MAX_POINTS) {
      wx.showToast({ title: t("points.maxToast"), icon: "none", duration: 2000 });
      return;
    }
    const place = (lat, lng) => {
      if (!lat || !lng) return;
      const order = this.data.points.length + 1;
      const p = {
        order,
        name: t("points.addName", null, { n: order }),
        latitude: lat,
        longitude: lng,
        clueText: "",
        propId: this.data.isOnsite ? "" : store.PROPS[(order - 1) % store.PROPS.length].id,
      };
      analytics.track("points_add", { order, via: "map_center" });
      this.persist(this.data.points.concat([p]));
      this.openSheet(order - 1, p);
    };
    const mc = wx.createMapContext("ptsMap");
    mc.getCenterLocation({
      success: (res) => place(res.latitude, res.longitude),
      fail: () => place(this.data.mapLat, this.data.mapLng),
    });
  },

  // ---- 半屏点位信息栏（新增点位自动弹出） ----
  openSheet(idx, preset) {
    const p = preset || (this.data.points || [])[idx] || (this.data.rows || [])[idx];
    if (!p) return;
    this.setData({
      sheet: {
        idx,
        title: t("points.sheetTitle", null, { n: p.order || idx + 1 }),
        name: p.name || "",
        clue: p.clueText || "",
        type: p.pointType === "physical" ? "physical" : "checkin",
        reward: p.rewardText || "",
        photoUrl: p.photoUrl || "",
        photoView: p.photoUrl ? (p.photoUrl.indexOf("http") === 0 ? p.photoUrl : api.BASE_URL + p.photoUrl) : "",
        photoTemp: "",
        photoBusy: false,
      },
    });
  },

  onSheetName(e) { this.setData({ "sheet.name": e.detail.value }); },
  onSheetClue(e) { this.setData({ "sheet.clue": e.detail.value }); },
  onSheetReward(e) { this.setData({ "sheet.reward": e.detail.value }); },
  // 照片线索（实物点位可选）：拍照/相册 → 上传 /v1/media → 存服务端地址
  onSheetPhoto() {
    const sh = this.data.sheet;
    if (!sh || sh.photoBusy) return;
    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["camera", "album"],
      sizeType: ["compressed"],
      success: (res) => {
        const temp = res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath;
        if (!temp) return;
        this.setData({ "sheet.photoBusy": true, "sheet.photoTemp": temp });
        remote
          .uploadMedia(temp)
          .then((url) => {
            this.setData({
              "sheet.photoBusy": false,
              "sheet.photoUrl": url.indexOf("http") === 0 ? url.slice(api.BASE_URL.length) : url,
              "sheet.photoView": url.indexOf("http") === 0 ? url : api.BASE_URL + url,
            });
          })
          .catch(() => {
            this.setData({ "sheet.photoBusy": false, "sheet.photoTemp": "" });
            wx.showToast({ title: t("points.photoFail"), icon: "none", duration: 2000 });
          });
      },
    });
  },

  onSheetPhotoRemove() {
    this.setData({ "sheet.photoUrl": "", "sheet.photoTemp": "", "sheet.photoView": "" });
  },
  onSheetType(e) { this.setData({ "sheet.type": e.currentTarget.dataset.type }); },
  onSheetStop() {},
  onSheetClose() { this.setData({ sheet: null }); },

  onSheetDone() {
    const sh = this.data.sheet;
    if (!sh) return;
    const points = (this.data.points || []).slice();
    const p = points[sh.idx];
    if (!p) { this.setData({ sheet: null }); return; }
    points[sh.idx] = Object.assign({}, p, {
      name: (sh.name || "").trim().slice(0, 20) || p.name,
      clueText: (sh.clue || "").trim().slice(0, 60),
      pointType: sh.type,
      rewardText: sh.type === "physical" ? (sh.reward || "").trim().slice(0, 20) : "",
      photoUrl: sh.type === "physical" ? (sh.photoUrl || "").replace(api.BASE_URL, "") : "",
    });
    this.setData({ sheet: null });
    this.persist(points);
    wx.showToast({ title: t("points.sheetSaved"), icon: "none", duration: 1500 });
  },

  onSheetDel() {
    const idx = this.data.sheet.idx;
    this.setData({ sheet: null });
    this.onDelete({ currentTarget: { dataset: { idx } } });
  },

  // 改名称
  onRename(e) {
    const idx = e.currentTarget.dataset.idx;
    const p = (this.data.points || [])[idx] || (this.data.rows || [])[idx];
    if (!p) return;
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
    const p = (this.data.points || [])[idx] || (this.data.rows || [])[idx];
    if (!p) return;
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
    const p = (this.data.points || [])[idx] || (this.data.rows || [])[idx];
    if (!p) return;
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
  // 自动推荐：仅当第 1 步选了地点时可用；示例点位整体平移到所选地点附近
  onRecommend() {
    store.getDraft().then((draft) => {
      const v = draft.venue;
      if (!v || !v.latitude) {
        wx.showToast({ title: t("points.recommendNeedVenue"), icon: "none", duration: 2200 });
        return;
      }
      const playType = this.data.playType;
      const base = store.getStart(playType);
      const dLat = v.latitude - base.latitude;
      const dLng = v.longitude - base.longitude;
      const points = store.generatePoints(playType).map((p) =>
        Object.assign({}, p, {
          latitude: Number((p.latitude + dLat).toFixed(6)),
          longitude: Number((p.longitude + dLng).toFixed(6)),
        })
      );
      const startName = draft.venueName || this.data.startName;
      analytics.track("points_recommend", { count: points.length, playType, hasVenue: true });
      store
        .patchDraft({ points, start: { latitude: v.latitude, longitude: v.longitude }, startName })
        .then(() => this.applyData(points, startName, { latitude: v.latitude, longitude: v.longitude }));
    });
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
