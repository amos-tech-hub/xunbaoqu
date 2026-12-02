const assert = require("node:assert/strict");
const remote = require("../../miniprogram/utils/remote.js");
const store = require("../../miniprogram/utils/store.js");
const auth = require("../../miniprogram/utils/auth.js");

let page;
let storage = {};
let gps;
let connection;
global.Page = (definition) => { page = definition; };
global.wx = {
  getStorageSync: (key) => storage[key],
  setStorageSync: (key, value) => { storage[key] = value; },
  getLocation: (options) => { gps = options; },
  getNetworkType: (options) => options.success({ networkType: "none" }),
  onNetworkStatusChange: (callback) => { connection = callback; },
  showToast() {},
};
require("../../miniprogram/pages/play/index.js");
page.setData = (values) => Object.assign(page.data, values);

async function main() {
  auth.saveUser({ id: "alice" });
  const point = { id: "p2", order: 2, latitude: 30, longitude: 120 };
  const route = { id: "route", mode: "random", remote: true, points: [point], start: point };
  const run = { id: "run", activityId: route.id, randomPlayerId: "alice", status: "active" };
  Object.assign(page.data, { activity: route, run, currentPoint: point, currentOrder: 2 });
  await store.saveRun(run);
  page.locate();
  const oldGps = gps;
  page.onHide();
  oldGps.success({ latitude: 30, longitude: 120, accuracy: 5 });
  assert.equal(page._lastLoc, null);
  page._hidden = false;
  page._lastLoc = { lat: 30, lng: 120 };
  page.locate();
  gps.fail({ errMsg: "auth deny" });
  assert.equal(page._lastLoc, null);
  assert.equal(page.data.state, "denied");
  assert.equal((await page.remoteCheckin(point)).ok, false);

  let resolveProgress;
  remote.getProgress = async () => { throw Error("offline"); };
  await page.syncProgress(route);
  assert.equal(page._progressSynced, false);
  remote.getProgress = () => new Promise(resolve => { resolveProgress = resolve; });
  page.watchNetwork();
  connection({ isConnected: true });
  assert.equal(typeof resolveProgress, "function");
  const completed = { completedPointIds: ["p2"], startedAt: "2026-11-01T10:00:00Z", completedAt: "2026-11-01T10:01:00Z" };
  auth.saveUser({ id: "bob" });
  resolveProgress(completed);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal((await store.listRuns()).length, 0);
  auth.saveUser({ id: "alice" });
  assert.equal((await store.getLastRun(route.id)).status, "active");

  remote.getProgress = async () => completed;
  let redirects = 0;
  wx.redirectTo = () => { redirects++; };
  await page.syncProgress(route);
  const restored = await store.getLastRun(route.id);
  assert.equal(restored.finishedAt - restored.startedAt, 60000);
  assert.equal(restored.distanceM, 0);
  assert.deepEqual(restored.checkins, [{ order: 2 }]);
  assert.equal(redirects, 1);
  console.log("随机模式恢复测试通过：定位过期、断网重连、切换玩家、完成记录恢复");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
