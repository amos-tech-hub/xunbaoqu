// pages/bag/index.js 背包 & 虚拟小世界（新版本玩法2/4：碎片 → 合成 → 摆放）
const store = require("../../utils/store.js");
const remote = require("../../utils/remote.js");
const analytics = require("../../utils/analytics.js");
const { t } = require("../../config/copy.js");


Page({
  data: {
    L: {},
    tab: "fragments",
    fragments: [],
    props: [],
    world: [],
    worldEnabled: false,
    synthReady: [], // 可合成的碎片项
    picked: "",
    shooting: false,
    synthesizing: false,
    synthPop: false, // 合成成功庆祝弹窗
    synthPopText: "",
    canvasScale: 1, // 小世界画布缩放（视图变换，不进存档）
    panX: 0,
    panY: 0,
  },

  onLoad() {
  },

  onShow() {
    this.load();
  },

  load() {
    // 登录且后端可用时以云端库存/小世界为准，否则用本机
    return Promise.all([store.listBag(), remote.inventory().catch(() => null), this.data.worldEnabled ? remote.getWorld().catch(() => null) : null]).then(
      (loaded) => {
        const local = loaded[0];
        const cloud = loaded[1];
        const cloudWorld = loaded[2];
        this._cloud = !!cloud;
        const worldItems =
          cloudWorld && cloudWorld.items && cloudWorld.items.length ? cloudWorld.items : local.world || [];
        const bag = {
          fragments: (cloud && cloud.fragments) || local.fragments,
          props: (cloud && cloud.props) || local.props,
          world: worldItems,
        };
        this.render(bag);
      }
    );
  },

  render(bag) {
    {
      const L = {
        title: t("bag.title"),
        tabFragments: t("bag.tabFragments"),
        tabProps: t("bag.tabProps"),
        tabSynth: t("bag.tabSynth"),
        emptyFragments: t("bag.emptyFragments"),
        emptyProps: t("bag.emptyProps"),
        collectHint: t("bag.collectHint"),
        gotoDiscover: t("bag.gotoDiscover"),
        clearTitle: t("bag.clearTitle"),
        clearConfirm: t("bag.clearConfirm"),
        clearYes: t("common.confirm"),
        synthTitle: t("bag.synthTitle"),
        synthHint: t("bag.synthHint", null, { n: store.SYNTH_NEED }),
        synthBtn: t("bag.synthBtn"),
        pickOne: t("bag.pickOne"),
        worldTitle: t("bag.worldTitle"),
        worldHint: t("bag.worldHint"),
        addToWorld: t("bag.addToWorld"),
        saveWorld: t("bag.saveWorld"),
        worldEmpty: t("bag.worldEmpty"),
        shot: t("bag.shot"),
        shooting: t("bag.shooting"),
      };
      const frags = [];
      const ready = [];
      store.PROPS.forEach((meta) => {
        const n = (bag.fragments && bag.fragments[meta.id]) || 0;
        if (!n) return;
        const item = {
          id: meta.id,
          img: meta.img,
          emoji: meta.emoji,
          name: meta.name,
          count: n,
          countText: t("bag.count", null, { n }),
          canSynth: n >= store.SYNTH_NEED,
          canText: t("bag.canSynth"),
        };
        frags.push(item);
        if (item.canSynth) ready.push(item);
      });
      const props = [];
      store.PROPS.forEach((meta) => {
        const n = (bag.props && bag.props[meta.id]) || 0;
        if (!n) return;
        props.push({
          id: meta.id,
          img: meta.img,
          emoji: meta.emoji,
          name: meta.name,
          count: n,
          countText: t("bag.count", null, { n }),
        });
      });
      const world = (bag.world || []).map((w) => {
        const meta = store.getProp(w.propId) || { emoji: "❓", name: "" };
        return {
          key: w.propId + "_" + w.x + "_" + w.y,
          propId: w.propId,
          img: meta.img || "",
          emoji: meta.emoji,
          name: meta.name,
          x: w.x,
          y: w.y,
        };
      });
      this.setData({
        L,
        fragments: frags,
        props,
        world,
        synthReady: ready,
        picked: ready.some((item) => item.id === this.data.picked) ? this.data.picked : (ready[0] && ready[0].id) || "",
      });
    }
  },

  // 集齐徽标一键去合成：切到合成页并预选该道具
  noop() {},

  onGoSynth(e) {
    const id = e.currentTarget.dataset.id;
    analytics.track("bag_go_synth", { propId: id });
    this.setData({ tab: "synth", picked: id || null });
  },

  onTab(e) {
    this.setData({ tab: e.currentTarget.dataset.tab });
  },

  onPickFrag(e) {
    this.setData({ picked: e.currentTarget.dataset.id });
  },

  onSynthesize() {
    if (this.data.synthesizing) return;
    const id = this.data.picked;
    if (!this.data.synthReady.some((item) => item.id === id)) {
      wx.showToast({ title: this.data.L.pickOne, icon: "none", duration: 2000 });
      return;
    }
    this.setData({ synthesizing: true });
    const meta = store.getProp(id);
    const done = () => {
      analytics.track("bag_synthesize", { propId: id });
      // 庆祝弹窗（PRD：合成成功动画提示），1.4s 自动关闭
      this.setData({ synthPop: true, synthPopText: t("bag.synthDone", null, { name: meta.name }) });
      clearTimeout(this._popTimer);
      this._popTimer = setTimeout(() => this.setData({ synthPop: false }), 1400);
      return this.load();
    };
    const fail = () => wx.showToast({ title: t("bag.notEnough"), icon: "none", duration: 2000 });

    // 云端背包：合成要带 routeId（服务端按该路线的合成规则扣碎片）
    const synthesis = this._cloud
      ? this.findSynthesisRoute(id).then((routeId) => {
          if (!routeId) throw { code: "no_route" };
          return remote.synthesize(routeId, id);
        })
      : store.synthesize(id);
    return synthesis.then(done, fail).finally(() => this.setData({ synthesizing: false }));
  },

  // 找一条带该碎片合成规则的云端路线
  findSynthesisRoute(propId) {
    const fragmentItemId = remote.fragmentId(propId);
    return store.listActivities().then((list) => {
      const hit = list.find(
        (a) =>
          a.remote &&
          (a.synthesisRules || []).some((r) => r.fragmentItemId === fragmentItemId)
      );
      return hit ? hit.id : "";
    });
  },

  // 摆放：从已拥有道具里挑一个放进小世界
  onAddToWorld() {
    const owned = this.data.props;
    if (!owned.length) {
      wx.showToast({ title: this.data.L.emptyProps, icon: "none", duration: 2000 });
      return;
    }
    wx.showActionSheet({
      itemList: owned.map((p) => p.emoji + " " + p.name + " " + p.countText),
      success: (res) => {
        const p = owned[res.tapIndex];
        const world = this.data.world.concat([
          {
            key: p.id + "_" + Date.now(),
            propId: p.id,
            emoji: p.emoji,
            name: p.name,
            x: 40 + (this.data.world.length % 3) * 90,
            y: 40 + Math.floor(this.data.world.length / 3) * 80,
          },
        ]);
        this.setData({ world });
        analytics.track("world_add", { propId: p.id });
      },
    });
  },

  // ---------- 小世界手势层：单指拖道具 / 单指空白平移 / 双指缩放 ----------
  // 坐标一律存「逻辑 px」（与旧 movable 版一致），缩放/平移只是视图变换
  _ensureAreaSize() {
    if (this._areaW) return Promise.resolve();
    if (this._areaSizeP) return this._areaSizeP;
    this._areaSizeP = new Promise((resolve) => {
      wx.createSelectorQuery()
        .select(".world-area")
        .fields({ size: true })
        .exec((res) => {
          const r = res && res[0];
          this._areaW = r ? r.width : 320;
          this._areaH = r ? r.height : 200;
          resolve();
        });
    });
    return this._areaSizeP;
  },

  _hitItem(px, py, s) {
    const box = 48; // 道具命中盒（px，约 76rpx）
    for (let i = this.data.world.length - 1; i >= 0; i--) {
      const it = this.data.world[i];
      const cx = this.data.panX + it.x * s + box / 2;
      const cy = this.data.panY + it.y * s + box / 2;
      if (Math.abs(px - cx) <= box / 2 + 10 && Math.abs(py - cy) <= box / 2 + 10) return i;
    }
    return null;
  },

  onWorldTouchStart(e) {
    this._ensureAreaSize();
    const ts = e.touches;
    if (ts.length >= 2) {
      const a = ts[0];
      const b = ts[1];
      this._g = {
        mode: "pinch",
        d0: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1,
        s0: this.data.canvasScale,
        mid0: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 },
        pan0: { x: this.data.panX, y: this.data.panY },
      };
      return;
    }
    const t0 = ts[0];
    const s = this.data.canvasScale;
    const hit = this._hitItem(t0.clientX, t0.clientY, s);
    if (hit !== null) {
      const it = this.data.world[hit];
      this._g = {
        mode: "drag",
        idx: hit,
        offX: t0.clientX - (this.data.panX + it.x * s),
        offY: t0.clientY - (this.data.panY + it.y * s),
      };
    } else {
      this._g = { mode: "pan", lastX: t0.clientX, lastY: t0.clientY };
    }
  },

  onWorldTouchMove(e) {
    const g = this._g;
    if (!g) return;
    const ts = e.touches;
    if (g.mode === "pinch") {
      if (ts.length < 2) return;
      const a = ts[0];
      const b = ts[1];
      const d1 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
      const s1 = Math.round(Math.max(0.5, Math.min(2.5, g.s0 * (d1 / g.d0))) * 100) / 100;
      const mid = { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
      const k = s1 / g.s0;
      // 双指中点为锚点缩放，画面不飘
      this.setData({
        canvasScale: s1,
        panX: mid.x - (g.mid0.x - g.pan0.x) * k,
        panY: mid.y - (g.mid0.y - g.pan0.y) * k,
      });
    } else if (g.mode === "drag") {
      const s = this.data.canvasScale;
      const it = this.data.world[g.idx];
      if (!it) return;
      const x = Math.max(0, Math.min((this._areaW || 320) - 48, (e.touches[0].clientX - this.data.panX - g.offX) / s));
      const y = Math.max(0, Math.min((this._areaH || 200) - 48, (e.touches[0].clientY - this.data.panY - g.offY) / s));
      const world = this.data.world.slice();
      world[g.idx] = Object.assign({}, it, { x: Math.round(x), y: Math.round(y) });
      this.setData({ world });
    } else if (g.mode === "pan") {
      const t0 = e.touches[0];
      this.setData({
        panX: this.data.panX + (t0.clientX - g.lastX),
        panY: this.data.panY + (t0.clientY - g.lastY),
      });
      g.lastX = t0.clientX;
      g.lastY = t0.clientY;
    }
  },

  onWorldTouchEnd(e) {
    const g = this._g;
    if (!g) return;
    if (g.mode === "drag") this._autoSaveWorld(); // 拖完自动保存（PRD：自动存档）
    if (e.touches.length === 0) {
      this._g = null;
    } else if (g.mode === "pinch" && e.touches.length === 1) {
      // 双指收起一根 → 退化为平移
      const t0 = e.touches[0];
      this._g = { mode: "pan", lastX: t0.clientX, lastY: t0.clientY };
    }
  },

  _autoSaveWorld() {
    clearTimeout(this._worldSaveTimer);
    this._worldSaveTimer = setTimeout(() => this._saveWorld(true), 900);
  },

  onSaveWorld() {
    this._saveWorld(false);
  },

  _saveWorld(silent) {
    const items = this.data.world.map((w) => ({ propId: w.propId, x: w.x, y: w.y }));
    // 本机先存一份，云端再同步；离线也能保留布局
    const local = store.saveWorld(items);
    const cloudSync = this._cloud ? remote.saveWorld(items).catch(() => null) : Promise.resolve(null);
    Promise.all([local, cloudSync]).then(() => {
      analytics.track(silent ? "world_autosave" : "world_save", { count: items.length, cloud: !!this._cloud });
      if (!silent) wx.showToast({ title: t("bag.savedWorld"), icon: "none", duration: 2000 });
    });
  },

  onClearWorld() {
    wx.showModal({
      title: t("bag.clearTitle"),
      content: t("bag.clearConfirm"),
      confirmText: t("bag.clearYes"),
      cancelText: t("bag.cancel"),
      confirmColor: "#4CAF50",
      success: (res) => {
        if (!res.confirm) return;
        store.saveWorld([]).then(() => this.load());
        analytics.track("world_clear");
      },
    });
  },

  // 空状态引导：去路线广场（路线页已降级为普通页，用 navigateTo）
  onGoDiscover() {
    analytics.track("bag_go_discover");
    wx.navigateTo({ url: "/pages/discover/index" });
  },

  // 小世界截图：canvas 2d 画一张海报（标题 + 道具 + 水印），存进相册
  onShot() {
    if (this.data.shooting) return;
    const world = this.data.world;
    if (!world.length) {
      wx.showToast({ title: this.data.L.worldEmpty, icon: "none", duration: 2000 });
      return;
    }
    this.setData({ shooting: true });

    const W = 600;
    const H = 760;
    wx.createSelectorQuery()
      .select("#worldCanvas")
      .fields({ node: true, size: true })
      .exec((res) => {
        const node = res && res[0] && res[0].node;
        if (!node) {
          this.setData({ shooting: false });
          wx.showToast({ title: t("bag.shotFail"), icon: "none", duration: 2000 });
          return;
        }
        const canvas = node;
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext("2d");

        // 背景
        const grad = ctx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, "#F7F2E4");
        grad.addColorStop(1, "#F2EDDA");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);

        // 品牌 logo（左上角）
        const logo = canvas.createImage();
        logo.onload = () => ctx.drawImage(logo, 36, 36, 76, 76);
        logo.src = "/images/logo.png";

        // 标题
        ctx.fillStyle = "#096540";
        ctx.textAlign = "center";
        ctx.font = "600 40px sans-serif";
        ctx.fillText("我的虚拟小世界", W / 2, 92);
        ctx.fillStyle = "#6F6B55";
        ctx.font = "26px sans-serif";
        ctx.fillText("寻宝趣 · " + world.length + " 件收藏", W / 2, 140);

        // 草地
        ctx.fillStyle = "#DCEBD4";
        ctx.beginPath();
        ctx.arc(W / 2, H + 120, W * 0.9, Math.PI, 0);
        ctx.fill();

        // 道具：按保存的坐标等比映射
        const sys = wx.getSystemInfoSync();
        const areaW = sys.windowWidth - 48; // 与世界区宽度近似
        const areaH = 210; // 420rpx ≈ 210px
        const scale = (W - 80) / areaW;
        const offsetX = 40;
        const offsetY = 220;
        world.forEach((w) => {
          const x = offsetX + Math.max(0, Math.min(areaW - 44, w.x)) * scale;
          const y = offsetY + Math.max(0, Math.min(areaH - 44, w.y)) * scale;
          ctx.beginPath();
          ctx.fillStyle = "#FFFFFF";
          ctx.arc(x + 22, y + 22, 34, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = "44px sans-serif";
          ctx.fillStyle = "#22301F";
          ctx.fillText(w.emoji, x + 22, y + 38);
        });

        // 水印
        ctx.fillStyle = "#9AA894";
        ctx.font = "24px sans-serif";
        ctx.fillText("来寻宝趣，一起把碎片拼成宝藏", W / 2, H - 40);

        wx.canvasToTempFilePath({
          canvas,
          success: (r) => {
            wx.saveImageToPhotosAlbum({
              filePath: r.tempFilePath,
              success: () => {
                analytics.track("world_shot", { count: world.length });
                wx.showToast({ title: t("bag.shotDone"), icon: "none", duration: 2000 });
                this.setData({ shooting: false });
              },
              fail: () => {
                // 首次拒绝后引导去设置页开启相册权限
                this.setData({ shooting: false });
                wx.showModal({
                  title: t("bag.shotPermTitle"),
                  content: t("bag.shotPermBody"),
                  confirmText: t("bag.goSetting"),
                  cancelText: t("common.cancel"),
                  success: (r) => {
                    if (r.confirm) wx.openSetting({});
                  },
                });
              },
            });
          },
          fail: () => {
            this.setData({ shooting: false });
            wx.showToast({ title: t("bag.shotFail"), icon: "none", duration: 2000 });
          },
        });
      });
  },
});
