// utils/analytics.js 埋点（规范五配套）：console.log + 本机留存最近 50 条
const KEY = "cb_track_log";
const MAX = 50;

function track(event, params) {
  var item = {
    event: event,
    params: params || {},
    ts: Date.now(),
  };
  console.log("[track]", event, item.params);
  try {
    var log = wx.getStorageSync(KEY) || [];
    log.push(item);
    if (log.length > MAX) log = log.slice(log.length - MAX);
    wx.setStorageSync(KEY, log);
  } catch (e) {
    // 埋点失败不影响主流程
  }
  return item;
}

function recent() {
  return new Promise(function (resolve) {
    resolve(wx.getStorageSync(KEY) || []);
  });
}

module.exports = { track: track, recent: recent };
