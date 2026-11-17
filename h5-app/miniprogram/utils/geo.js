// utils/geo.js 距离与方向计算（docs §5：haversine，显示取整到 10 米）
const { t } = require("../config/copy.js");

const R = 6371000; // 地球半径（米）
const RAD = Math.PI / 180;

// 两点间直线距离（米）
function distance(lat1, lng1, lat2, lng2) {
  const dLat = (lat2 - lat1) * RAD;
  const dLng = (lng2 - lng1) * RAD;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

// 路线总长度（米）：按顺序连接所有点
function routeDistance(points) {
  let sum = 0;
  for (let i = 1; i < points.length; i++) {
    sum += distance(points[i - 1].lat, points[i - 1].lng, points[i].lat, points[i].lng);
  }
  return sum;
}

// 从北方向顺时针的角度
function bearing(lat1, lng1, lat2, lng2) {
  const y = Math.sin((lng2 - lng1) * RAD) * Math.cos(lat2 * RAD);
  const x =
    Math.cos(lat1 * RAD) * Math.sin(lat2 * RAD) -
    Math.sin(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.cos((lng2 - lng1) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

const DIRECTIONS = [
  { max: 22.5, deg: 0 },
  { max: 67.5, deg: 45 },
  { max: 112.5, deg: 90 },
  { max: 157.5, deg: 135 },
  { max: 202.5, deg: 180 },
  { max: 247.5, deg: 225 },
  { max: 292.5, deg: 270 },
  { max: 337.5, deg: 315 },
  { max: 361, deg: 0 },
];

// 方向箭头角度 + 文案（文案走 copy，页面也可自行取 dir.d{{deg}}）
function direction(lat1, lng1, lat2, lng2) {
  const b = bearing(lat1, lng1, lat2, lng2);
  const d = DIRECTIONS.find((x) => b < x.max) || DIRECTIONS[0];
  return { deg: d.deg, text: t("play.dir.d" + d.deg) };
}

// 距离文案：取整到 10 米；超过 1 公里用公里
function formatDistance(m) {
  if (m == null || isNaN(m)) return "--";
  if (m < 1000) {
    const v = Math.max(10, Math.round(m / 10) * 10);
    return t("geo.meter", null, { m: v });
  }
  return t("geo.km", null, { km: (m / 1000).toFixed(1) });
}

// 现场距离文案（新 PRD：10-20 米解锁打卡，取 20；漂移时仍有「家长手动确认」兜底）
const NEAR_RADIUS = 20;
function distanceLabel(m) {
  if (m == null || isNaN(m)) return "";
  if (m <= NEAR_RADIUS) return t("geo.near");
  return t("geo.far", null, { m: Math.max(10, Math.round(m / 10) * 10) });
}

// 时长文案（秒）
function formatDuration(sec) {
  if (!sec || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return t("geo.hourMinute", null, { h, m: m % 60 });
  return t("geo.minute", null, { m });
}

module.exports = {
  distance,
  routeDistance,
  bearing,
  direction,
  formatDistance,
  formatDuration,
  distanceLabel,
  NEAR_RADIUS,
};
