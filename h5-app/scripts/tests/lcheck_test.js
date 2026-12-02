const BASE = require("path").join(__dirname, "..", "..", "miniprogram");
const mkSetData = (page) => function (d) {
  Object.keys(d).forEach((k) => {
    if (k.indexOf(".") >= 0) {
      const ps = k.split("."); let o = page.data;
      for (let i = 0; i < ps.length - 1; i++) { o[ps[i]] = o[ps[i]] || {}; o = o[ps[i]]; }
      o[ps[ps.length - 1]] = d[k];
    } else page.data[k] = d[k];
  });
};
function mkWx() {
  return {
    getStorageSync: (k) => (global.__s && global.__s[k]) || null,
    setStorageSync: (k, v) => { if (global.__s) global.__s[k] = v; },
    removeStorageSync: (k) => { if (global.__s) delete global.__s[k]; },
    getWindowInfo: () => ({ statusBarHeight: 20, windowWidth: 375 }),
    getMenuButtonBoundingClientRect: () => ({ top: 24, height: 32, left: 278 }),
    showToast: () => {}, vibrateShort: () => {}, showShareMenu: () => {},
    request: (o) => setTimeout(() => o.fail && o.fail({}), 0),
    getLocation: (o) => o.success && o.success({ latitude: 28.2, longitude: 113, accuracy: 10 }),
    createMapContext: () => ({ getCenterLocation: (o) => o.success({ latitude: 28.2, longitude: 113 }) }),
    navigateBack: () => {}, redirectTo: () => {}, navigateTo: () => {},
    onLocationChange: () => {}, startLocationUpdate: () => {}, offLocationChange: () => {},
  };
}
function bootPage(path) {
  global.__s = {}; global.wx = mkWx();
  let page = null; global.Page = (d) => { page = d; };
  require(BASE + path);
  page.setData = mkSetData(page);
  return page;
}
const show = (name, page, keys) =>
  console.log(name, "→", keys.map((k) => (page.data.L && page.data.L[k] !== undefined ? k : "✗")).join(" "));

// ① mine：onShow 组装 L
const mine = bootPage("/pages/mine/index.js");
mine.onShow && mine.onShow();
setTimeout(() => {
  show("/pages/mine/index.js   ", mine, ["created", "albumTitle", "privacy"]);
  // ② points：onLoad 组装 L
  const points = bootPage("/pages/create/points/index.js");
  points.onLoad && points.onLoad();
  setTimeout(() => {
    show("/pages/create/points/index.js", points, ["photoClue", "photoBtn", "photoUploading"]);
    // ③ clues
    const clues = bootPage("/pages/create/clues/index.js");
    clues.onLoad && clues.onLoad({});
    setTimeout(() => {
      show("/pages/create/clues/index.js ", clues, ["modeLabel", "modeSeq", "modeSeqSub", "modeRandom", "modeRandomSub"]);
      // ④ play：boot 组装 L（活动存在）
      const play = bootPage("/pages/play/index.js");
      global.__s["cb_activities"] = [{ id: "act_l1", playType: "onsite", pointCount: 2, points: [
        { order: 1, name: "a", pointType: "checkin", latitude: 28.2, longitude: 113 },
        { order: 2, name: "b", pointType: "checkin", latitude: 28.201, longitude: 113.001 },
      ], start: { latitude: 28.2, longitude: 113 }, createdAt: 1 }];
      play.data.activityId = "act_l1";
      play.boot();
      setTimeout(() => {
        show("/pages/play/index.js      ", play, ["randomTag", "randomKicker", "randomHint"]);
      }, 150);
    }, 150);
  }, 150);
}, 100);
