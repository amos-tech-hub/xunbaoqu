// app.js 寻宝趣入口（本地存储优先，登录后端后可用广场/云端进度）
const store = require("./utils/store.js");
const auth = require("./utils/auth.js");

App({
  onLaunch() {
    // 首次启动写入种子数据
    store.seedIfEmpty();
    // 静默登录：失败（没网/后端未起）就继续用本地数据，不打扰用户
    this.loginTask = auth
      .ensureLogin()
      .then((user) => {
        this.globalData.user = user;
        this.globalData.online = true;
        return user;
      })
      .catch(() => {
        this.globalData.online = false;
        return null;
      });
  },

  /** 页面需要联网数据前可 await 一下；失败返回 null 而不是抛错 */
  ready() {
    return this.loginTask || Promise.resolve(null);
  },

  globalData: {
    city: "长沙",
    user: null,
    online: false,
  },
});
