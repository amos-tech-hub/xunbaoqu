// utils/location.js 城市定位：静默定位+逆地理编码 / chooseLocation 选点 → 本地缓存
// 未开启定位 / 未选择过时，默认长沙
const KEY = "cb_city";
const DEFAULT_CITY = "长沙";
const { reverseGeocode } = require("../config/map.js");

function current() {
  try {
    return wx.getStorageSync(KEY) || null;
  } catch (e) {
    return null;
  }
}

// 始终返回一个可用城市：没存过/没定位授权 → 长沙
function resolveCity() {
  const loc = current();
  return (loc && loc.city) || DEFAULT_CITY;
}

function save(loc) {
  try {
    wx.setStorageSync(KEY, loc);
  } catch (e) {}
  return loc;
}

// 从 chooseLocation 返回的 address 中解析城市名（如「湖南省长沙市岳麓区…」→「长沙市」）
function parseCity(address, fallback) {
  const s = address || "";
  const m = s.match(/([^省自治区]+?(?:市|州|盟|地区))/);
  if (m) return m[1];
  // 直辖市：以「市」结尾截取开头
  const d = s.match(/^([^省]+?(?:北京|上海|天津|重庆))/);
  if (d) return d[1] + "市";
  return fallback || "";
}

/**
 * 弹出地图选点（用户可搜索/拖动到目标城市），返回 {city, latitude, longitude}。
 * 取消/失败返回 null。需位置权限（app.json 已声明 chooseLocation）。
 */
function pick(defaultCity) {
  const def = defaultCity || DEFAULT_CITY;
  return new Promise((resolve) => {
    wx.chooseLocation({
      success(res) {
        const city = parseCity(res.address || res.name, def) || def;
        resolve(save({ city, latitude: res.latitude, longitude: res.longitude, name: res.name || "" }));
      },
      fail() {
        resolve(null);
      },
    });
  });
}

/**
 * 静默定位识别：wx.getLocation → 逆地理编码 → 城市名。
 * 成功且解析出城市 → 返回城市及坐标；
 * 未授权/定位关闭/网络失败 → resolve(null)，调用方保持默认长沙。
 */
function detect() {
  return new Promise((resolve) => {
    if (typeof wx.getLocation !== "function") {
      resolve(null);
      return;
    }
    wx.getLocation({
      type: "gcj02",
      success(res) {
        reverseGeocode(res.latitude, res.longitude).then((city) => {
          if (city) {
            resolve({ city, latitude: res.latitude, longitude: res.longitude });
          } else {
            resolve(null);
          }
        });
      },
      fail() {
        resolve(null);
      },
    });
  });
}

module.exports = { current, save, pick, parseCity, resolveCity, detect, DEFAULT_CITY };
