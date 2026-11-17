// config/map.js 腾讯位置服务（WebService API）
// 注意：正式版需在小程序后台把 https://apis.map.qq.com 加入 request 合法域名，
// 并在 lbs.qq.com 控制台将该 KEY 绑定小程序 AppID（开启 WebServiceAPI 授权）
const KEY = "EMHBZ-PGIL3-PH23U-OC75K-EY6EZ-OZFVN";

// 逆地理编码：坐标 → 城市名（如「长沙市」）；失败 resolve("")，不抛错
function reverseGeocode(latitude, longitude) {
  return new Promise((resolve) => {
    wx.request({
      url:
        "https://apis.map.qq.com/ws/geocoder/v1/?location=" +
        latitude +
        "," +
        longitude +
        "&key=" +
        KEY +
        "&get_poi=0",
      timeout: 6000,
      success(res) {
        if (res.data && res.data.status === 0) {
          const ad = (res.data.result && res.data.result.ad_info) || {};
          resolve(ad.city || "");
        } else {
          console.warn("geocoder fail:", res.data && res.data.status);
          resolve("");
        }
      },
      fail() {
        resolve("");
      },
    });
  });
}

module.exports = { KEY, reverseGeocode };
