/**
 * 新版后端客户端（backend/API.md）。
 * 只做「调接口 + 字段映射」，业务判断留在页面；失败统一 reject { code, message }。
 *
 * 映射约定：
 *   服务端 gameplay 1/2/3/4  ↔ 本地 playType onsite/plan/team/hike
 *   服务端 itemId "car_fragment" ↔ 本地 propId "car"（碎片）
 *   服务端 location{lat,lng} ↔ 本地 latitude/longitude
 */
const api = require("../config/api.js");
const store = require("./store.js");

const GAMEPLAY = { onsite: 1, plan: 2, team: 3, hike: 4 };
const PLAY_TYPE = { 1: "onsite", 2: "plan", 3: "team", 4: "hike" };

function fragmentId(propId) {
  return propId ? propId + "_fragment" : "";
}

function propIdOf(itemId) {
  return String(itemId || "").replace(/_fragment$/, "");
}

function toMs(v) {
  if (!v) return 0;
  const n = typeof v === "number" ? v : Date.parse(v);
  return isNaN(n) ? 0 : n;
}

/** 服务端路线 → 本地活动（页面直接可用） */
function toLocal(route, myId) {
  if (!route || !route.id) return null;
  const points = (route.points || [])
    .slice()
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((p) => {
      const loc = p.location || {};
      const propId = p.rewardType === "fragment" || p.rewardType === "item" ? propIdOf(p.itemId) : "";
      return {
        id: p.id || "p" + p.order,
        order: p.order || 1,
        name: p.name || "",
        clueText: p.clue || "",
        latitude: loc.latitude,
        longitude: loc.longitude,
        propId,
        itemId: p.itemId || "",
        rewardText: p.rewardType === "physical" ? p.itemName || "" : "",
        rewardType: p.rewardType || "none",
      };
    });
  const distanceM = points.length > 1 ? store.routeDistanceOf(points) : 0;
  const isMine = !!(myId && route.creatorId === myId);

  return {
    id: route.id,
    remote: true,
    title: route.title || "",
    playType: PLAY_TYPE[route.gameplay] || "plan",
    template: PLAY_TYPE[route.gameplay] || "plan",
    intro: route.description || "",
    venueName: route.placeName || "",
    city: route.city || "",
    visibility: route.visibility || "private",
    status: route.status === "published" ? "created" : route.status || "created",
    joinCode: route.shareCode || "",
    shareCode: route.shareCode || "",
    coverUrl: route.coverUrl || "",
    tags: route.tags || [],
    createdAt: toMs(route.createdAt),
    start: points[0]
      ? { latitude: points[0].latitude, longitude: points[0].longitude }
      : route.center || null,
    startName: route.placeName || "",
    points,
    pointCount: points.length,
    distanceM,
    rewardText: (points.find((p) => p.rewardText) || {}).rewardText || "",
    collectibleTheme: "shard",
    scope: "private",
    audience: "family",
    ownerType: isMine ? "user" : "platform",
    creatorId: route.creatorId || "",
    currentHiderId: route.currentHiderId || "",
    participantCount: route.participantCount || 0,
    favoriteCount: route.favoriteCount || 0,
    synthesisRules: route.synthesisRules || [],
    safetyAgreed: !!route.agreementAccepted,
  };
}

/** 本地活动 → 创建/更新路线的请求体 */
function toRemoteBody(activity) {
  const playType = activity.playType || activity.template || "plan";
  const propIds = [];
  const points = (activity.points || []).map((p, i) => {
    const propId = p.propId || "";
    if (propId && propIds.indexOf(propId) === -1) propIds.push(propId);
    const isPhysical = !propId && !!p.rewardText;
    const meta = propId ? store.getProp(propId) : null;
    return {
      id: p.id || "p" + (i + 1),
      order: p.order || i + 1,
      name: p.name || "",
      clue: p.clueText || "",
      location: {
        latitude: Number(p.latitude),
        longitude: Number(p.longitude),
      },
      rewardType: propId ? "fragment" : isPhysical ? "physical" : "none",
      itemId: propId ? fragmentId(propId) : "",
      itemName: propId ? (meta ? meta.name + "碎片" : "碎片") : p.rewardText || "",
      fragmentQty: propId ? 1 : 0,
    };
  });
  const start = activity.start || (points[0] && points[0].location) || null;

  return {
    title: activity.title || "",
    description: activity.intro || "",
    gameplay: GAMEPLAY[playType] || 2,
    visibility: activity.visibility === "public" ? "public" : "private",
    city: activity.city || "长沙市",
    placeName: activity.venueName || activity.startName || "",
    center: start ? { latitude: Number(start.latitude), longitude: Number(start.longitude) } : { latitude: 0, longitude: 0 },
    tags: activity.tags || [],
    agreementAccepted: activity.safetyAgreed !== false,
    points,
    synthesisRules: propIds.map((id) => {
      const meta = store.getProp(id);
      return {
        fragmentItemId: fragmentId(id),
        targetItemId: id,
        targetItemName: meta ? meta.name : id,
        required: store.SYNTH_NEED,
      };
    }),
  };
}

// ---------- 用户 ----------
const me = () => api.request("/v1/me");
const updateMe = (data) => api.request("/v1/me", { method: "PATCH", data });

// ---------- 路线 ----------
function listRoutes(params) {
  const q = params || {};
  const query = [];
  if (q.city) query.push("city=" + encodeURIComponent(q.city));
  if (q.gameplay) query.push("gameplay=" + q.gameplay);
  query.push("page=" + (q.page || 1));
  query.push("size=" + (q.size || 20));
  return api.request("/v1/routes?" + query.join("&")).then((r) => ({
    items: (r.items || []).map((x) => toLocal(x)),
    total: r.total || 0,
  }));
}

function createRoute(activity) {
  return api.request("/v1/routes", { method: "POST", data: toRemoteBody(activity) }).then((r) =>
    toLocal(r)
  );
}

function getRoute(id) {
  return api.request("/v1/routes/" + id).then((r) => toLocal(r));
}

function updateRoute(id, activity) {
  return api.request("/v1/routes/" + id, { method: "PATCH", data: toRemoteBody(activity) }).then((r) =>
    toLocal(r)
  );
}

function deleteRoute(id) {
  return api.request("/v1/routes/" + id, { method: "DELETE" });
}

/** 分享码取路线（不需要登录，打卡时再说） */
function getSharedRoute(code) {
  return api.request("/v1/share/" + encodeURIComponent(code)).then((r) => toLocal(r));
}

function myRoutes() {
  return api.request("/v1/me/routes?page=1&size=50").then((r) => (r.items || []).map((x) => toLocal(x)));
}

function myParticipations() {
  return api
    .request("/v1/me/participations?page=1&size=50")
    .then((r) => (r.items || []).map((x) => toLocal(x)));
}

// ---------- 进度 / 打卡 ----------
function joinRoute(id) {
  return api.request("/v1/routes/" + id + "/join", { method: "POST" });
}

function getProgress(id) {
  return api.request("/v1/routes/" + id + "/progress");
}

function checkIn(id, pointId, loc) {
  return api.request("/v1/routes/" + id + "/points/" + pointId + "/check-ins", {
    method: "POST",
    data: {
      latitude: loc.latitude,
      longitude: loc.longitude,
      accuracy: loc.accuracy || 0,
    },
  });
}

function participants(id) {
  return api.request("/v1/routes/" + id + "/participants").then((r) => r.items || []);
}

function rotate(id, nextUserId) {
  return api.request("/v1/routes/" + id + "/rotation", {
    method: "POST",
    data: { nextUserId },
  });
}

// ---------- 收藏 ----------
const favorite = (id) => api.request("/v1/routes/" + id + "/favorite", { method: "PUT" });
const unfavorite = (id) => api.request("/v1/routes/" + id + "/favorite", { method: "DELETE" });
const myFavorites = () =>
  api.request("/v1/me/favorites?page=1&size=50").then((r) => (r.items || []).map((x) => toLocal(x)));

// ---------- 背包 / 合成 / 小世界 ----------
function inventory() {
  return api.request("/v1/me/inventory").then((r) => {
    const bag = { fragments: {}, props: {}, world: [] };
    (r.items || []).forEach((it) => {
      const id = propIdOf(it.itemId);
      if (it.kind === "fragment") bag.fragments[id] = (bag.fragments[id] || 0) + (it.quantity || 0);
      else bag.props[id] = (bag.props[id] || 0) + (it.quantity || 0);
    });
    return bag;
  });
}

function synthesize(routeId, targetItemId) {
  return api.request("/v1/me/inventory/synthesize", {
    method: "POST",
    data: { routeId, targetItemId },
  });
}

function getWorld() {
  return api.request("/v1/me/world").then((r) => ({
    background: r.background || "city",
    items: (r.items || []).map((x) => ({
      propId: propIdOf(x.itemId),
      x: x.x,
      y: x.y,
    })),
  }));
}

function saveWorld(items, background) {
  return api.request("/v1/me/world", {
    method: "PUT",
    data: {
      background: background || "city",
      items: (items || []).map((w, i) => ({
        itemId: w.propId,
        x: w.x,
        y: w.y,
        scale: 1,
        rotation: 0,
        zIndex: i + 1,
      })),
    },
  });
}

// ---------- 举报 / 海报 ----------
const reportRoute = (id, reason, detail) =>
  api.request("/v1/routes/" + id + "/reports", { method: "POST", data: { reason, detail: detail || "" } });

const posterSpec = (id, extra) =>
  api.request("/v1/routes/" + id + "/poster", { method: "POST", data: extra || {} });

const miniProgramCode = (id) => api.download("/v1/routes/" + id + "/mini-program-code");

/** 上传图片到 POST /v1/media，返回服务端相对地址（/media/xxx.png） */
const uploadMedia = (filePath) => api.upload(filePath);

const myPosters = () => api.request("/v1/me/posters?page=1&size=50").then((r) => r.items || []);

module.exports = {
  GAMEPLAY,
  PLAY_TYPE,
  fragmentId,
  propIdOf,
  toLocal,
  toRemoteBody,
  me,
  updateMe,
  listRoutes,
  createRoute,
  getRoute,
  updateRoute,
  deleteRoute,
  getSharedRoute,
  myRoutes,
  myParticipations,
  joinRoute,
  getProgress,
  checkIn,
  participants,
  rotate,
  favorite,
  unfavorite,
  myFavorites,
  inventory,
  synthesize,
  getWorld,
  saveWorld,
  reportRoute,
  posterSpec,
  uploadMedia,
  miniProgramCode,
  myPosters,
};
