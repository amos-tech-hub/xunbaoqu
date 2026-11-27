let stored = {};
global.wx = {
  getStorageSync: (k) => stored[k] || null,
  setStorageSync: (k,v) => { stored[k]=v; },
  removeStorageSync: (k) => { delete stored[k]; },
  getWindowInfo: () => ({ statusBarHeight: 20, windowWidth: 375 }),
  getMenuButtonBoundingClientRect: () => ({ top: 24, height: 32, left: 278 }),
  showToast: () => {}, vibrateShort: () => {},
  request: (o) => setTimeout(() => o.fail && o.fail({ errMsg: "mock" }), 0),
  getLocation: () => {},
};
let page = null;
global.Page = (d) => { page = d; };
require("/Users/adam/code/apple/CityTreasureHunt/h5-app/miniprogram/pages/home/index.js");
page.setData = function (d) {
  Object.keys(d).forEach((k) => {
    if (k.indexOf(".") >= 0) {
      const parts = k.split("."); let o = page.data;
      for (let i = 0; i < parts.length - 1; i++) { o[parts[i]] = o[parts[i]] || {}; o = o[parts[i]]; }
      o[parts[parts.length - 1]] = d[k];
    } else page.data[k] = d[k];
  });
};
console.log("1) 初始 cityLabel:", page.data.L.cityLabel, "| cityKey:", page.data.cityKey);
// 模拟自动定位成「长沙市」后开弹层
page.data.L.cityLabel = "长沙市";
page.onCityTap();
console.log("2) 长沙市 → cityKey:", page.data.cityKey, "(应=长沙) | 弹层:", page.data.citySheet);
// 手动选「上海」
page.applyCity("上海");
console.log("3) 选上海 → cityKey:", page.data.cityKey, "| cityLabel:", page.data.L.cityLabel);
// 自定义带后缀城市
page.applyCity("阿坝州");
console.log("4) 阿坝州 → cityKey:", page.data.cityKey, "(应=阿坝)");
