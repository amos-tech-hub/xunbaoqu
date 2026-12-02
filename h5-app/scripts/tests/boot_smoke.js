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
global.getApp = () => ({ ready: () => Promise.resolve(null) });
global.__s = {};
global.wx = {
  getStorageSync: (k) => global.__s[k] || null,
  setStorageSync: (k, v) => { global.__s[k] = v; },
  removeStorageSync: (k) => { delete global.__s[k]; },
  getWindowInfo: () => ({ statusBarHeight: 20, windowWidth: 375 }),
  getMenuButtonBoundingClientRect: () => ({ top: 24, height: 32, left: 278 }),
  showToast: () => {}, vibrateShort: () => {}, showShareMenu: () => {},
  request: (o) => setTimeout(() => o.fail && o.fail({}), 0),
  getLocation: (o) => o.success && o.success({ latitude: 28.2, longitude: 113, accuracy: 10 }),
  createMapContext: () => ({ getCenterLocation: (o) => o.success({ latitude: 28.2, longitude: 113 }), includePoints: () => {} }),
  navigateBack: () => {}, navigateTo: () => {}, redirectTo: () => {},
  onLocationChange: () => {}, startLocationUpdate: () => {}, offLocationChange: () => {},
  stopLocationUpdate: () => {}, onLocationChangeError: () => {},
  setNavigationBarTitle: () => {}, previewImage: () => {},
  createSelectorQuery: function () {
    const anyFn = function () { return anyObj; };
    const anyObj = new Proxy(function () {}, {
      get: function (t, k) {
        if (k === 'node') return anyObj;
        if (k === 'width') return 300;
        if (k === 'height') return 400;
        if (k === Symbol.toPrimitive) return function () { return 0; };
        return anyFn;
      },
      apply: function () { return anyObj; },
    });
    const sel = new Proxy({}, {
      get: function (t, k) {
        if (k === 'exec') return function (cb) { setTimeout(function () { cb && cb([{ node: anyObj }]); }, 0); };
        return function () { return sel; };
      },
    });
    return { select: function () { return sel; }, in: function () { return sel; } };
  },


  chooseMedia: () => {}, uploadFile: () => {},
  getNetworkType: (o) => o.success && o.success({ networkType: "wifi" }),
  onNetworkStatusChange: () => {},
  offNetworkStatusChange: () => {},
  stopCompass: () => {}, onCompassChange: () => {},
  makePhoneCall: () => {}, setClipboardData: () => {},
  showModal: (o) => o.success && o.success({ confirm: false }),
  vibrateShort: () => {},
  setClipboardData: () => {},
  getClipboardData: (o) => o.success && o.success({ data: "" }),
  canvasToTempFilePath: (o) => o.success && o.success({ tempFilePath: "/tmp/x.png" }),
  createCanvasContext: () => ({}),
  canvasGetImageData: (o) => o.success && o.success({}),
  downloadFile: (o) => o.success && o.success({ tempFilePath: "/tmp/x" }),
  saveImageToPhotosAlbum: (o) => o.success && o.success({}),
  showShareImageMenu: (o) => o.success && o.success({}),
};
global.__s["cb_activities"] = [{ id: "act_s1", title: "测试路线", playType: "onsite", pointCount: 2, points: [
  { order: 1, name: "a", pointType: "checkin", latitude: 28.2, longitude: 113 },
  { order: 2, name: "b", pointType: "checkin", latitude: 28.201, longitude: 113.001 },
], start: { latitude: 28.2, longitude: 113 }, createdAt: 1 }];
const seq = [
  ["/pages/bag/index.js",            "onLoad", {}],
  ["/pages/routes/index.js",         "onLoad", {}],
  ["/pages/profile/index.js",        "onLoad", {}],
  ["/pages/activity/detail/index.js","onLoad", { id: "act_s1" }],
  ["/pages/play/collect/index.js",   "onLoad", {}],
  ["/pages/play/finish/index.js",    "onLoad", { activityId: "act_s1" }],
  ["/pages/create/template/index.js","onLoad", {}],
  ["/pages/create/points/index.js",  "onLoad", {}],
  ["/pages/create/clues/index.js",   "onLoad", {}],
  ["/pages/home/index.js",           "onShow", null],
  ["/pages/discover/index.js",       "onLoad", {}],
  ["/pages/mine/index.js",           "onShow", null],
  ["/pages/play/index.js",           "onLoad", { activityId: "act_s1" }],
  ["/pages/info/help/index.js", "onLoad", {}],
  ["/pages/info/privacy/index.js", "onLoad", {}],
  ["/pages/info/safety/index.js", "onLoad", {}],
  ["/pages/info/about/index.js", "onLoad", {}],
  ["/pages/collection/index.js",     "onLoad", {}],
];
let i = 0;
function run() {
  if (i >= seq.length) { console.log(seq.length + " 页 boot 冒烟全过 ✓"); return; }
  const [path, fn, args] = seq[i];
  global.__page = null;
  global.Page = (d) => { global.__page = d; };
  jest_like(path, fn, args, () => { i++; run(); });
}
function jest_like(path, fn, args, done) {
  require(BASE + path);
  const page = global.__page;
  if (!page) { console.log("✗ " + path + " Page 未注册"); process.exit(1); }
  page.setData = mkSetData(page);
  try {
    page[fn] && page[fn].call(page, args);
  } catch (e) {
    console.log("✗ " + path + " → " + e.message);
    process.exit(1);
  }
  setTimeout(done, 120);
}
run();
