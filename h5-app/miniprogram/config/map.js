// config/map.js 腾讯位置服务（WebService API）
// KEY：API key；SK：Secret key（WebServiceAPI 开启 SN/签名校验时生成）
// 签名规则（https://lbs.qq.com/faq/serverFaq/webServiceKey）：
//   sig = md5( 请求路径 + "?" + 按参数名升序的「原始未编码」参数串 + SK )
//   —— 计算 sig 用原始值；发送请求时才对参数值做 url 编码（小写 md5）
const KEY = "EMHBZ-PGIL3-PH23U-OC75K-EY6EZ-OZFVN";
const SK = "bGeD6Kl1wKlRdn4x3n7z5AafUegLEKKC";
const BASE = "https://apis.map.qq.com";

const { md5 } = require("../utils/md5.js");

// 生成带 sig 的完整 URL
// path: 如 "/ws/geocoder/v1"（签名与实际请求路径必须一致）
// params: 业务参数（不含 sig；值为「原始未编码」字符串）
function signedUrl(path, params) {
  const keys = Object.keys(params).sort();
  const rawQuery = keys.map((k) => k + "=" + params[k]).join("&");
  const sig = md5(path + "?" + rawQuery + SK);
  const encodedQuery = keys
    .map((k) => k + "=" + encodeURIComponent(params[k]))
    .join("&");
  return BASE + path + "?" + encodedQuery + "&sig=" + sig;
}

// 逆地理编码：坐标 → 城市名（如「长沙市」）；失败 resolve("")，不抛错
function reverseGeocode(latitude, longitude) {
  return new Promise((resolve) => {
    wx.request({
      url: signedUrl("/ws/geocoder/v1", {
        location: latitude + "," + longitude,
        key: KEY,
        get_poi: "0",
      }),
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

module.exports = { KEY, SK, signedUrl, reverseGeocode };
