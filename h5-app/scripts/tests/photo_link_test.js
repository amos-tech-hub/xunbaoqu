let stored = {};
let redirects = [];
global.wx = {
  getStorageSync: (k) => stored[k] || null, setStorageSync: (k,v) => { stored[k]=v; },
  removeStorageSync: (k) => { delete stored[k]; },
  getWindowInfo: () => ({ statusBarHeight: 20, windowWidth: 375 }),
  getMenuButtonBoundingClientRect: () => ({ top: 24, height: 32, left: 278 }),
  showToast: () => {}, vibrateShort: () => {}, showModal: () => {},
  chooseMedia: (o) => o.success({ tempFiles: [{ tempFilePath: "/tmp/p.jpg" }] }),
  uploadFile: (o) => setTimeout(() => o.success({ statusCode: 201, data: JSON.stringify({ url: "/media/ph9.jpg" }) }), 10),
  createMapContext: () => ({ getCenterLocation: (o) => o.success({ latitude: 28.2, longitude: 113 }) }),
  getLocation: (o) => o.success({ latitude: 28.2, longitude: 113, accuracy: 10 }),
  redirectTo: (o) => redirects.push(o.url),
  navigateTo: () => {}, request: (o) => setTimeout(() => o.fail && o.fail({}), 0),
  onLocationChange: () => {}, startLocationUpdate: () => {}, offLocationChange: () => {},
};
// —— 链路 A：points 页拍照 → 落盘相对路径 ——
const mkSetData = (page) => function (d) { Object.keys(d).forEach((k) => { if (k.indexOf(".") >= 0) { const ps = k.split("."); let o = page.data; for (let i = 0; i < ps.length - 1; i++) { o[ps[i]] = o[ps[i]] || {}; o = o[ps[i]]; } o[ps[ps.length-1]] = d[k]; } else page.data[k] = d[k]; }); };
let pg = null; global.Page = (d) => { pg = d; };
require("/Users/adam/code/apple/CityTreasureHunt/h5-app/miniprogram/pages/create/points/index.js");
pg.setData = mkSetData(pg);
pg.data.points = [{ order: 1, name: "盒子", pointType: "physical", clueText: "", rewardText: "礼物", latitude: 28.2, longitude: 113 }];
pg.data.start = { latitude: 28.2, longitude: 113 };
stored["cb_draft"] = { playType: "onsite", points: pg.data.points, start: { latitude: 28.2, longitude: 113 }, startName: "起点" };
pg.openSheet(0);
setTimeout(() => {
  pg.onSheetPhoto();
  setTimeout(() => {
    pg.onSheetDone();
    setTimeout(() => {
      const p = pg.data.points[0];
      console.log("A1) 点位 photoUrl(相对):", p.photoUrl, "| sheet 预览(全URL):", pg.data.sheet ? "-" : "(sheet 已关)");
      // —— 链路 B：clues 页 map → 发布 activity ——
      let pc = null; global.Page = (d) => { pc = d; };
      const remote = require("/Users/adam/code/apple/CityTreasureHunt/h5-app/miniprogram/utils/remote.js");
      require("/Users/adam/code/apple/CityTreasureHunt/h5-app/miniprogram/pages/create/clues/index.js");
      pc.setData = mkSetData(pc);
      pc.onLoad({});
      setTimeout(() => {
        console.log("B1) clues 页 points:", pc.data.points.length, "| photoUrl:", pc.data.points.length ? pc.data.points[0].photoUrl : "-");
        const body = remote.toRemoteBody({ points: pc.data.points, playType: "onsite", visibility: "private", mode: "random" });
        console.log("B2) imageUrls(相对):", JSON.stringify(body.points[0].imageUrls), "| mode:", body.mode);
        const local = remote.toLocal({ id: "r1", mode: "random", gameplay: 1, points: body.points, city: "长沙", placeName: "x" });
        console.log("B3) toLocal photoUrl(全URL):", local.points[0].photoUrl);
        // —— 链路 C：random 已完成重进 → 直接跳完成页 ——
        let pp = null; global.Page = (d) => { pp = d; };
        require("/Users/adam/code/apple/CityTreasureHunt/h5-app/miniprogram/pages/play/index.js");
        pp.setData = mkSetData(pp);
        const mk = (n) => Array.from({ length: n }, (_, i) => ({ order: i + 1, name: "点" + (i+1), pointType: "checkin", latitude: 28.2 + i * 0.001, longitude: 113 + i * 0.001 }));
        pp.data.activity = { id: "act_r9", mode: "random", remote: false, playType: "onsite", pointCount: 10, points: mk(10), start: { latitude: 28.2, longitude: 113 } };
        pp.data.activityId = "act_r9";
        pp.data.total = 10;
        // 先按玩家 A 的分配找到已打卡点
        const seedA = pp.data.activity.id + ":" + (stored["cb_user"] && stored["cb_user"].id || "");
        // 先分配，再按真实分配点构造"已完成"进度
        pp.applyRun({ checkins: [], collectedCount: 0, status: "active" });
        const asg = pp.data.assignedOrder;
        pp.applyRun({ checkins: [{ order: asg, method: "gps", at: 1 }], collectedCount: asg, status: "finished" });
        setTimeout(() => {
          console.log("C1) 已完成重进 redirect:", redirects.length ? redirects[redirects.length-1].slice(0,40) : "(无)");
        }, 60);
      }, 300);
    }, 60);
  }, 100);
}, 50);
