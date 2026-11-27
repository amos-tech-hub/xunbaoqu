let stored = {};
let uploads = 0;
global.wx = {
  getStorageSync: (k) => stored[k] || null, setStorageSync: (k,v) => { stored[k]=v; },
  removeStorageSync: (k) => { delete stored[k]; },
  getWindowInfo: () => ({ statusBarHeight: 20, windowWidth: 375 }),
  getMenuButtonBoundingClientRect: () => ({ top: 24, height: 32, left: 278 }),
  showToast: () => {}, vibrateShort: () => {},
  chooseMedia: (o) => { o.success({ tempFiles: [{ tempFilePath: "/tmp/wxfile/p.jpg" }] }); },
  uploadFile: (o) => { uploads++; setTimeout(() => o.success({ statusCode: 201, data: JSON.stringify({ url: "/media/abc123.jpg" }) }), 10); },
};
let page = null;
global.Page = (d) => { page = d; };
const remote = require("/Users/adam/code/apple/CityTreasureHunt/h5-app/miniprogram/utils/remote.js");
require("/Users/adam/code/apple/CityTreasureHunt/h5-app/miniprogram/pages/create/points/index.js");
page.setData = function (d) {
  Object.keys(d).forEach((k) => {
    if (k.indexOf(".") >= 0) {
      const parts = k.split("."); let o = page.data;
      for (let i = 0; i < parts.length - 1; i++) { o[parts[i]] = o[parts[i]] || {}; o = o[parts[i]]; }
      o[parts[parts.length - 1]] = d[k];
    } else page.data[k] = d[k];
  });
};
// 预置一个实物点位 → sheet → 拍照上传 → 完成
page.data.start = { latitude: 28.1971, longitude: 112.9791 };
page.data.points = [{ order: 1, name: "凉亭下的盒子", pointType: "physical", clueText: "", rewardText: "礼物盒", latitude: 28.1971, longitude: 112.9791 }];
stored["cb_draft"] = { playType: "onsite", points: page.data.points, startName: "起点", start: { latitude: 28.1971, longitude: 112.9791 } };
page.openSheet(0);
setTimeout(() => {
  page.onSheetPhoto();
  setTimeout(() => {
    page.onSheetDone();
    setTimeout(() => {
      const p = page.data.points[0];
      console.log("1) 落盘 photoUrl:", p.photoUrl);
      const body = remote.toRemoteBody({ points: page.data.points, playType: "onsite", visibility: "private" });
      console.log("2) toRemoteBody imageUrls:", JSON.stringify(body.points[0].imageUrls));
      const local = remote.toLocal({ id: "r1", points: body.points });
      console.log("3) toLocal 还原 photoUrl:", local.points[0].photoUrl);
      console.log("4) toLocal pointType:", local.points[0].pointType, "| itemName:", local.points[0].rewardText);
    }, 80);
  }, 120);
}, 50);
