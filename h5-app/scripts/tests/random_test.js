const assert = require("node:assert/strict");
let stored = {};
global.wx = {
  getStorageSync: (k) => stored[k] || null, setStorageSync: (k,v) => { stored[k]=v; },
  removeStorageSync: (k) => { delete stored[k]; },
  getWindowInfo: () => ({ statusBarHeight: 20, windowWidth: 375 }),
  getMenuButtonBoundingClientRect: () => ({ top: 24, height: 32, left: 278 }),
  showToast: () => {}, vibrateShort: () => {}, showModal: () => {},
  request: (o) => setTimeout(() => o.fail && o.fail({ errMsg: "mock" }), 0),
  createMapContext: () => ({ getCenterLocation: (o) => o.success({ latitude: 28.2, longitude: 113 }) }),
  onLocationChange: () => {}, startLocationUpdate: () => {}, offLocationChange: () => {},
  navigateTo: () => {}, openLocation: () => {},
  getLocation: (o) => o.success({ latitude: 28.2, longitude: 113, accuracy: 10 }),
  redirectTo: (o) => { global.__redirect = o.url; },
  onLocationChangeError: () => {}, stopLocationUpdate: () => {},
};
let page = null;
global.Page = (d) => { page = d; };
const remote = require("../../miniprogram/utils/remote.js");
const auth = require("../../miniprogram/utils/auth.js");
require("../../miniprogram/pages/play/index.js");
page.setData = function (d) {
  Object.keys(d).forEach((k) => {
    if (k.indexOf(".") >= 0) {
      const parts = k.split("."); let o = page.data;
      for (let i = 0; i < parts.length - 1; i++) { o[parts[i]] = o[parts[i]] || {}; o = o[parts[i]]; }
      o[parts[parts.length - 1]] = d[k];
    } else page.data[k] = d[k];
  });
};
// 10 点路线
const mk = (n) => Array.from({ length: n }, (_, i) => ({ order: i + 1, name: "点" + (i + 1), pointType: "checkin", latitude: 28.2 + i * 0.001, longitude: 113 + i * 0.001, clueText: "线索" + (i + 1) }));
const act = { id: "act_r1", mode: "random", remote: false, playType: "onsite", pointCount: 10, points: mk(10), start: { latitude: 28.2, longitude: 113 } };
const run = { checkins: [], collectedCount: 0, status: "active" };
page.data.activity = act;
page.data.run = run;
page.data.total = 10;
page.applyRun(run);
const A = page.data.assignedOrder;
assert.deepEqual(page.data.markers.map(m => m.id), [A]);
console.log("1) 玩家A 分配点:", A, "| mode:", page.data.mode, "| currentOrder:", page.data.currentOrder, "| 进度:", page.data.progressText, "| state:", page.data.state);
// 稳定性：重算同 seed
page.applyRun(run);
console.log("2) 重进分配不变:", page.data.assignedOrder === A);
// 另一玩家
stored["cb_user"] = { id: "userB" };
page.applyRun(run);
console.log("3) 玩家B 分配点:", page.data.assignedOrder, "(可与 A 不同)");
stored["cb_user"] = null;
// 分配点打卡 → isLast → finished
page.data.currentPoint = act.points[A - 1];
page.data.currentOrder = A;
page.data._dist = 3;
page.data.state = "near";
const runA = { checkins: [], collectedCount: 0, status: "active" };
page.data.run = runA;
const p = page.recordCheckin("gps");
Promise.resolve(p).then(() => setTimeout(() => {
  const runs = stored["cb_runs"] || {};
  const rr = Object.values(runs).find((x) => x && x.activityId === act.id) || runs[Object.keys(runs)[0]];
  console.log("4) 打卡后 storage run status:", rr && rr.status, "(应=finished) | redirect:", global.__redirect || "(未触发)");
  assert.equal(rr.status, "finished");
  assert.equal(rr.collectedCount, 1);
  assert.deepEqual(rr.checkins.map(c => c.order), [A]);
  console.log("5) storage checkins:", rr ? JSON.stringify(rr.checkins.map(c => c.order)) : "无", "(应=[" + A + "])");
  // mode 往返
  const body = remote.toRemoteBody(Object.assign({}, act, { visibility: "private" }));
  console.log("6) toRemoteBody mode:", body.mode);
  const local = remote.toLocal({ id: "r1", mode: "random", gameplay: 1, points: [], city: "长沙", placeName: "x" });
  console.log("7) toLocal mode:", local.mode);
  // 顺序模式不受影响
  const act2 = Object.assign({}, act, { mode: "sequential" });
  page._redirecting = false;
  page.data.activity = act2; page.data.total = 10; page.data.mode = "sequential";
  page.applyRun({ checkins: [], collectedCount: 0, status: "active" });
  assert.equal(page.data.currentOrder, 1);
  console.log("8) 顺序模式 currentOrder:", page.data.currentOrder, "(应=1) | state:", page.data.state, "| mode:", page.data.mode);
}, 60));
