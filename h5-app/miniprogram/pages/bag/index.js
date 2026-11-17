// pages/bag/index.js 背包 & 虚拟小世界（新版本玩法2/4：碎片 → 合成 → 摆放）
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
    tab: "fragments",
    fragments: [],
    props: [],
    world: [],
    synthReady: [], // 可合成的碎片项
    picked: "",
    shooting: false,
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

  load() {
    // 登录且后端可用时以云端库存/小世界为准，否则用本机
    Promise.all([store.listBag(), remote.inventory().catch(() => null), remote.getWorld().catch(() => null)]).then(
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
        picked: this.data.picked || (ready[0] && ready[0].id) || "",
      });
    }
  },

  onTab(e) {
    this.setData({ tab: e.currentTarget.dataset.tab });
  },

  onPickFrag(e) {
    this.setData({ picked: e.currentTarget.dataset.id });
  },

  onSynthesize() {
    const id = this.data.picked;
    if (!id) {
      wx.showToast({ title: this.data.L.pickOne, icon: "none", duration: 2000 });
      return;
    }
    const meta = store.getProp(id);
    const done = () => {
      analytics.track("bag_synthesize", { propId: id });
      wx.showToast({ title: t("bag.synthDone", null, { name: meta.name }), icon: "none", duration: 2000 });
      this.load();
    };
    const fail = () => wx.showToast({ title: t("bag.notEnough"), icon: "none", duration: 2000 });

    // 云端背包：合成要带 routeId（服务端按该路线的合成规则扣碎片）
    if (this._cloud) {
      this.findSynthesisRoute(id)
        .then((routeId) => {
          if (!routeId) throw { code: "no_route" };
          return remote.synthesize(routeId, id).then(done);
        })
        .catch(fail);
      return;
    }
    store.synthesize(id).then(done).catch(fail);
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

  // movable-view 拖动结束回写坐标（内存）
  onWorldMove(e) {
    const idx = e.currentTarget.dataset.idx;
    const world = this.data.world.slice();
    if (!world[idx]) return;
    world[idx] = Object.assign({}, world[idx], { x: e.detail.x, y: e.detail.y });
    this.setData({ world });
  },

  onSaveWorld() {
    const items = this.data.world.map((w) => ({ propId: w.propId, x: w.x, y: w.y }));
    // 本机先存一份，云端再同步；离线也能保留布局
    const local = store.saveWorld(items);
    const cloudSync = this._cloud ? remote.saveWorld(items).catch(() => null) : Promise.resolve(null);
    Promise.all([local, cloudSync]).then(() => {
      analytics.track("world_save", { count: items.length, cloud: !!this._cloud });
      wx.showToast({ title: t("bag.savedWorld"), icon: "none", duration: 2000 });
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
