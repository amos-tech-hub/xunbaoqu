/**
 * 登录态：wx.login 换 token，失败回落 dev 登录（后端 ENABLE_DEV_LOGIN=true 时可用）。
 * 全程静默：不弹授权框、不阻塞首页；没网就继续用本地数据。
 */
const api = require("../config/api.js");

const USER_KEY = "cb_user";
const DEV_OPENID = "dev-001";

let current = null;

function cachedUser() {
  if (current) return current;
  try {
    current = wx.getStorageSync(USER_KEY) || null;
  } catch (e) {
    current = null;
  }
  return current;
}

function saveUser(user) {
  current = user || null;
  try {
    if (user) wx.setStorageSync(USER_KEY, user);
    else wx.removeStorageSync(USER_KEY);
  } catch (e) {}
  return current;
}

function wxCode() {
  return new Promise((resolve, reject) => {
    wx.login({
      success: (res) => (res.code ? resolve(res.code) : reject({ code: "no_code" })),
      fail: (e) => reject({ code: "login_fail", message: (e && e.errMsg) || "" }),
    });
  });
}

function loginWithWechat(code) {
  return api.request("/v1/auth/wechat", { method: "POST", data: { code } });
}

function loginWithDev() {
  return api.request("/v1/auth/dev", {
    method: "POST",
    data: { openId: DEV_OPENID, nickname: "测试用户", avatarUrl: "" },
  });
}

/** 游客登录（POST /v1/auth/guest）：参与类功能零登录可用的兜底身份 */
function deviceId() {
  let id = "";
  try {
    id = wx.getStorageSync("cb_device") || "";
  } catch (e) {}
  if (!id || id.length < 16) {
    id = "";
    const chars = "0123456789abcdef";
    for (let i = 0; i < 32; i++) id += chars[Math.floor(Math.random() * 16)];
    try {
      wx.setStorageSync("cb_device", id);
    } catch (e) {}
  }
  return id;
}

function loginAsGuest() {
  return api.request("/v1/auth/guest", {
    method: "POST",
    data: { deviceId: deviceId() },
  });
}

function apply(data) {
  api.setToken(data.token);
  return saveUser(data.user);
}

/** 静默登录：微信 → dev（开发期）→ 游客，全失败才算离线 */
function login() {
  return wxCode()
    .then((code) => loginWithWechat(code))
    .catch(() => loginWithDev())
    .catch(() => loginAsGuest())
    .then(apply);
}

/**
 * 创建路线前的强登录：游客/未登录都不行，必须是真登录（微信或 dev）。
 * 返回 Promise<boolean>，失败由调用方弹窗引导重试。
 */
function requireLogin() {
  const u = cachedUser();
  if (u && !u.isGuest && api.getToken()) return Promise.resolve(true);
  return login()
    .then((user) => !!(user && !user.isGuest))
    .catch(() => false);
}

/** 页面调用：有 token 就校验，没有就登录 */
function ensureLogin() {
  if (api.getToken()) {
    const user = cachedUser();
    if (user) return Promise.resolve(user);
    return api
      .request("/v1/me")
      .then(saveUser)
      .catch(() => {
        api.setToken("");
        return login();
      });
  }
  return login();
}

function getUserId() {
  const u = cachedUser();
  return (u && u.id) || "";
}

// 归属判断：creatorId 精确匹配优先；旧数据（无 creatorId）按 ownerType 兜底；
// 种子/官方路线（act_seed_ 前缀）永远不算「我创建的」
function isMine(activity) {
  if (!activity) return false;
  if (String(activity.id || "").indexOf("act_seed") === 0) return false;
  if (activity.creatorId) return activity.creatorId === getUserId();
  return activity.ownerType !== "platform";
}

function logout() {
  api.setToken("");
  return saveUser(null);
}

function isLoggedIn() {
  return !!api.getToken();
}

function playerId() {
  return getUserId() || deviceId();
}

module.exports = { playerId, login, ensureLogin, requireLogin, logout, getUserId, cachedUser, saveUser, isLoggedIn, isMine };
