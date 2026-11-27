// utils/store.js 数据层 v3（新 PRD：4 玩法 / 公开私密 / 背包碎片合成 / 收藏举报）
// 不用云开发，wx.setStorageSync 存储，方法全部返回 Promise；换后端只改这一层
const geo = require("./geo.js");

const KEY_ACT = "cb_activities";
const KEY_RUN = "cb_runs";
const KEY_DRAFT = "cb_draft";
const KEY_PENDING = "cb_pending_uploads";
const KEY_SEED_VER = "cb_seed_version";
const KEY_BAG = "cb_bag";
const KEY_FAV = "cb_favorites";
const KEY_REPORT = "cb_reports";

// 种子版本：数据模型变更后递增，触发迁移（自建活动保留并补字段）
const SEED_VERSION = 3;

// ---------- 内置推荐路线（腾讯地图 POI，GCJ-02，2026-11 校准） ----------
const ROUTES = {
  lieshi: {
    start: { name: "烈士公园南门", lat: 28.20375, lng: 112.99275 },
    points: [
      { name: "年嘉湖栈道东口", lat: 28.2062, lng: 112.9945, clueText: "找到湖边的大栈道，看看栈道口一共有几级台阶" },
      { name: "红色凉亭", lat: 28.2088, lng: 112.9955, clueText: "找到红色凉亭，看看柱子上刻着什么字" },
      { name: "湖心岛石桥", lat: 28.2102, lng: 112.9942, clueText: "数一数桥下的水里有几条鱼，把答案告诉家长" },
      { name: "儿童乐园大门", lat: 28.2112, lng: 112.9962, clueText: "找到儿童乐园的大门，看看门口的卡通是什么动物" },
      { name: "纪念塔草坪", lat: 28.2138, lng: 112.9992, clueText: "在这里拍一张全家福，才算拿到碎片" },
    ],
  },
  yanghu: {
    start: { name: "洋湖湿地主入口", lat: 28.125013, lng: 112.936847 },
    points: [
      { name: "湿地科普长廊", lat: 28.1272, lng: 112.9345, clueText: "找到科普长廊，看看长廊的牌子上画着哪种鸟" },
      { name: "芦苇栈道口", lat: 28.129, lng: 112.933, clueText: "数一数芦苇丛边有几只鸭子，把答案告诉家长" },
      { name: "白鹭洲观景台", lat: 28.1302, lng: 112.9315, clueText: "在这里和湖水拍一张合影，才算拿到碎片" },
      { name: "绿道东桥", lat: 28.1292, lng: 112.9295, clueText: "找到绿道上最高的桥，看看桥栏杆是什么颜色" },
      { name: "风车草坪", lat: 28.1272, lng: 112.9282, clueText: "数一数草坪上有几个风车，把答案告诉家长" },
      { name: "湖畔大草地", lat: 28.1248, lng: 112.9288, clueText: "在这里跳一下拍一张跳起来的照片，才算拿到碎片" },
    ],
  },
  community: {
    start: { name: "月湖公园北门", lat: 28.240415, lng: 113.029239 },
    points: [
      { name: "儿童沙池", lat: 28.2392, lng: 113.0305, clueText: "找到儿童沙池，看看沙池边的滑梯是什么颜色" },
      { name: "香樟树小径", lat: 28.238, lng: 113.0317, clueText: "数一数这条路两边有几棵大树，把答案告诉家长" },
      { name: "环湖木平台", lat: 28.2368, lng: 113.033, clueText: "在这里拍一张全家福，才算拿到碎片" },
      { name: "大草坪凉亭", lat: 28.2356, lng: 113.0335, clueText: "找到草坪尽头的凉亭，看看凉亭顶是什么形状" },
    ],
  },
};

function getRoute(key) {
  return ROUTES[key] || ROUTES.lieshi;
}

// 玩法 → 路线（PRD 四玩法：onsite 现场实物 / plan 虚拟碎片 / team 多人轮换 / hike 纯虚拟徒步）
const PLAYTYPE_ROUTE = { onsite: "lieshi", plan: "yanghu", team: "community", hike: "lieshi" };
// 旧模板 → 新玩法（迁移用）
const TEMPLATE_PLAYTYPE = { park: "plan", birthday: "onsite", hike: "hike" };

function getStart(playType) {
  const r = getRoute(PLAYTYPE_ROUTE[playType] || "lieshi");
  return { name: r.start.name, latitude: r.start.lat, longitude: r.start.lng };
}

function generatePoints(playType) {
  const r = getRoute(PLAYTYPE_ROUTE[playType] || "lieshi");
  return r.points.map(function (p, i) {
    return {
      order: i + 1,
      name: p.name,
      latitude: p.lat,
      longitude: p.lng,
      clueText: p.clueText || "",
      propId: "", // 玩法2/4：该点位掉落的虚拟道具/碎片
    };
  });
}

function routeDistanceOf(points) {
  var meters = 0;
  for (var i = 1; i < points.length; i++) {
    meters += geo.distance(
      points[i - 1].latitude,
      points[i - 1].longitude,
      points[i].latitude,
      points[i].longitude
    );
  }
  return Math.round(meters);
}

// ---------- 虚拟道具与碎片（玩法2：集齐 N 个同类碎片合成 1 个完整道具） ----------
const PROPS = [
  { id: "robot", name: "机器人", emoji: "🤖", img: "/images/props/robot.jpg" },
  { id: "car", name: "小汽车", emoji: "🚗", img: "/images/props/car.jpg" },
  { id: "plane", name: "飞机", emoji: "✈️", img: "/images/props/plane.jpg" },
  { id: "house", name: "房子", emoji: "🏠", img: "/images/props/house.jpg" },
  { id: "plant", name: "绿植", emoji: "🌱", img: "/images/props/plant.jpg" },
  { id: "battery", name: "能量电池", emoji: "🔋", img: "/images/props/battery.jpg" },
  { id: "badge", name: "徽章", emoji: "🎖", img: "/images/props/badge.jpg" },
];
const SYNTH_NEED = 3;

function getProp(id) {
  for (var i = 0; i < PROPS.length; i++) {
    if (PROPS[i].id === id) return PROPS[i];
  }
  return null;
}

function emptyBag() {
  return { fragments: {}, props: {}, world: [] };
}

function listBag() {
  return read(KEY_BAG, null).then(function (bag) {
    return bag || emptyBag();
  });
}

function saveBag(bag) {
  return write(KEY_BAG, bag);
}

// 打卡收集：该点位掉 1 个碎片
function addFragment(propId) {
  if (!getProp(propId)) return Promise.reject(new Error("bad prop"));
  return listBag().then(function (bag) {
    bag.fragments[propId] = (bag.fragments[propId] || 0) + 1;
    return saveBag(bag).then(function () {
      return bag;
    });
  });
}

// 合成：同类碎片 SYNTH_NEED 个 → 1 个完整道具
function synthesize(propId) {
  return listBag().then(function (bag) {
    const have = bag.fragments[propId] || 0;
    if (have < SYNTH_NEED) throw new Error("not enough");
    bag.fragments[propId] = have - SYNTH_NEED;
    bag.props[propId] = (bag.props[propId] || 0) + 1;
    return saveBag(bag).then(function () {
      return bag;
    });
  });
}

// 虚拟小世界摆放（轻量：只存 {propId, x, y}）
function saveWorld(items) {
  return listBag().then(function (bag) {
    bag.world = items || [];
    return saveBag(bag);
  });
}

// ---------- 收藏 ----------
function listFavorites() {
  return read(KEY_FAV, []);
}

function toggleFavorite(activityId) {
  return listFavorites().then(function (list) {
    var has = list.indexOf(activityId) !== -1;
    var next = has
      ? list.filter(function (x) {
          return x !== activityId;
        })
      : list.concat([activityId]);
    return write(KEY_FAV, next).then(function () {
      return !has; // 返回收藏后的状态
    });
  });
}

// ---------- 举报（公开路线） ----------
function reportActivity(activityId, reason) {
  return read(KEY_REPORT, []).then(function (list) {
    list.unshift({ activityId: activityId, reason: reason || "", at: Date.now() });
    return write(KEY_REPORT, list);
  });
}

// ---------- 基础读写 ----------
function read(key, fallback) {
  return new Promise(function (resolve) {
    const v = wx.getStorageSync(key);
    resolve(v === "" || v === undefined || v === null ? fallback : v);
  });
}

function write(key, value) {
  return new Promise(function (resolve) {
    wx.setStorageSync(key, value);
    resolve(value);
  });
}

// ---------- 活动 ----------
function listActivities() {
  return read(KEY_ACT, []).then(function (list) {
    return list.slice().sort(function (a, b) {
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  });
}

function listPublicActivities() {
  return listActivities().then(function (list) {
    return list.filter(function (a) {
      return a.visibility === "public";
    });
  });
}

function getActivity(id) {
  return listActivities().then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  });
}

function saveActivity(activity) {
  return read(KEY_ACT, []).then(function (list) {
    var found = false;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === activity.id) {
        list[i] = activity;
        found = true;
        break;
      }
    }
    if (!found) list.unshift(activity);
    return write(KEY_ACT, list).then(function () {
      return activity;
    });
  });
}

function deleteActivity(id) {
  return read(KEY_ACT, []).then(function (list) {
    var next = list.filter(function (a) {
      return a.id !== id;
    });
    return write(KEY_ACT, next).then(function () {
      return listFavorites().then(function (favs) {
        return write(
          KEY_FAV,
          favs.filter(function (x) {
            return x !== id;
          })
        );
      }).then(function () {
        return deleteRunsByActivity(id);
      });
    });
  });
}

// ---------- 点位 ----------
function listPoints(activityId) {
  return getActivity(activityId).then(function (a) {
    return a && a.points ? a.points : [];
  });
}

function savePoints(activityId, points) {
  return getActivity(activityId).then(function (a) {
    if (!a) throw new Error("activity not found");
    a.points = points;
    a.pointCount = points.length;
    a.distanceM = routeDistanceOf(points);
    return saveActivity(a);
  });
}

// ---------- 打卡/参与记录 ----------
function listRuns() {
  return read(KEY_RUN, []);
}

function getRun(activityId) {
  return listRuns().then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].activityId === activityId && list[i].status === "active") return list[i];
    }
    return null;
  });
}

function getLastRun(activityId) {
  return listRuns().then(function (list) {
    var own = list.filter(function (r) {
      return r.activityId === activityId;
    });
    own.sort(function (a, b) {
      return (b.startedAt || 0) - (a.startedAt || 0);
    });
    return own.length ? own[0] : null;
  });
}

function saveRun(run) {
  return listRuns().then(function (list) {
    var found = false;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === run.id) {
        list[i] = run;
        found = true;
        break;
      }
    }
    if (!found) list.unshift(run);
    return write(KEY_RUN, list).then(function () {
      return run;
    });
  });
}

// 取消当次寻宝：仅把进行中的 run 标记为 cancelled（历史保留，各处按 status==="active" 过滤）
function cancelRun(activityId) {
  return getRun(activityId).then(function (run) {
    if (!run) return null;
    run.status = "cancelled";
    run.cancelledAt = Date.now();
    return saveRun(run);
  });
}

function deleteRunsByActivity(activityId) {
  return listRuns().then(function (list) {
    var next = list.filter(function (r) {
      return r.activityId !== activityId;
    });
    return write(KEY_RUN, next);
  });
}

// ---------- 创建向导草稿 ----------
function getDraft() {
  return read(KEY_DRAFT, {});
}

function patchDraft(patch) {
  return getDraft().then(function (draft) {
    var next = {};
    for (var k in draft) next[k] = draft[k];
    for (var k2 in patch) next[k2] = patch[k2];
    return write(KEY_DRAFT, next);
  });
}

function clearDraft() {
  return write(KEY_DRAFT, {});
}

// ---------- 待上传队列 ----------
function listPendingUploads() {
  return read(KEY_PENDING, []);
}

function addPendingUpload(item) {
  return listPendingUploads().then(function (list) {
    var next = list.filter(function (x) {
      return x.code !== item.code;
    });
    next.unshift(item);
    return write(KEY_PENDING, next);
  });
}

function removePendingUpload(code) {
  return listPendingUploads().then(function (list) {
    return write(
      KEY_PENDING,
      list.filter(function (x) {
        return x.code !== code;
      })
    );
  });
}

// ---------- 6 位口令 ----------
function genCode() {
  return listActivities().then(function (list) {
    var code = "";
    do {
      code = String(Math.floor(100000 + Math.random() * 900000));
    } while (
      list.some(function (a) {
        return a.joinCode === code;
      })
    );
    return code;
  });
}

// ---------- 种子数据（版本迁移） ----------
function makeSeed(id, title, playType, code, status, visibility, venueName) {
  var points = generatePoints(playType);
  var start = getStart(playType);
  // 演示：plan 玩法的点位掉落道具碎片
  var propIds = ["robot", "car", "plane", "house", "plant", "battery"];
  return {
    id: id,
    title: title,
    playType: playType,
    template: playType, // 兼容旧页面字段
    audience: "family",
    city: "长沙",
    venueName: venueName || "",
    intro: "",
    status: status,
    visibility: visibility,
    joinCode: code,
    createdAt: Date.now(),
    startName: start.name,
    start: { latitude: start.latitude, longitude: start.longitude },
    rewardText: playType === "onsite" ? "终点有实物小奖励" : "",
    collectibleTheme: "shard",
    scope: "private",
    ownerType: "platform",
    venueId: null,
    themeId: "default",
    safetyAgreed: true,
    points: points,
    pointCount: points.length,
    distanceM: routeDistanceOf(points),
    pointPropIds: points.map(function (p, i) {
      return playType === "plan" || playType === "hike" ? propIds[i % propIds.length] : "";
    }),
  };
}

function migrateActivity(a) {
  // 旧数据补齐 v3 字段
  if (!a.playType) a.playType = TEMPLATE_PLAYTYPE[a.template] || "plan";
  if (!a.visibility) a.visibility = "private";
  if (a.safetyAgreed === undefined) a.safetyAgreed = true;
  if (!a.venueName) a.venueName = "";
  if (!a.intro) a.intro = "";
  return a;
}

function seedIfEmpty() {
  return read(KEY_SEED_VER, 0).then(function (ver) {
    if (ver === SEED_VERSION) return listActivities();
    return listActivities().then(function (list) {
      var kept = list
        .filter(function (a) {
          return !/^act_seed_/.test(a.id);
        })
        .map(migrateActivity);
      var seeds = [
        makeSeed("act_seed_1", "烈士公园 · 亲子骑行寻宝", "plan", "135246", "created", "public", "烈士公园"),
        makeSeed("act_seed_2", "月湖公园 · 生日惊喜", "onsite", "778899", "finished", "private", "月湖公园"),
        makeSeed("act_seed_3", "洋湖湿地 · 轻徒步打卡", "hike", "246810", "created", "public", "洋湖湿地公园"),
      ];
      return write(KEY_ACT, seeds.concat(kept))
        .then(function () {
          return write(KEY_SEED_VER, SEED_VERSION);
        })
        .then(function () {
          return deleteRunsByActivity("act_seed_1").then(function () {
            return deleteRunsByActivity("act_seed_2").then(function () {
              return deleteRunsByActivity("act_seed_3").then(function () {
                return write(KEY_RUN, seedRuns()).then(function () {
                  // 演示背包：机器人碎片 x3，正好可合成
                  return listBag().then(function (bag) {
                    if (!bag.fragments.robot && !bag.props.robot) {
                      bag.fragments.robot = 3;
                      return saveBag(bag);
                    }
                  });
                });
              });
            });
          });
        });
    });
  });
}

function seedRuns() {
  return [
    {
      id: "run_seed_1",
      activityId: "act_seed_2",
      activityTitle: "月湖公园 · 生日惊喜",
      status: "finished",
      collectedCount: 4,
      pointCount: 4,
      startedAt: Date.now() - 86400000,
      finishedAt: Date.now() - 86400000 + 2400000,
    },
  ];
}

module.exports = {
  SEED_VERSION: SEED_VERSION,
  PROPS: PROPS,
  SYNTH_NEED: SYNTH_NEED,
  getProp: getProp,
  emptyBag: emptyBag,
  listBag: listBag,
  addFragment: addFragment,
  synthesize: synthesize,
  saveWorld: saveWorld,
  listFavorites: listFavorites,
  toggleFavorite: toggleFavorite,
  reportActivity: reportActivity,
  getStart: getStart,
  generatePoints: generatePoints,
  routeDistanceOf: routeDistanceOf,
  listActivities: listActivities,
  listPublicActivities: listPublicActivities,
  getActivity: getActivity,
  saveActivity: saveActivity,
  deleteActivity: deleteActivity,
  listPoints: listPoints,
  savePoints: savePoints,
  listRuns: listRuns,
  getRun: getRun,
  getLastRun: getLastRun,
  saveRun: saveRun,
  deleteRunsByActivity: deleteRunsByActivity,
  cancelRun: cancelRun,
  getDraft: getDraft,
  patchDraft: patchDraft,
  clearDraft: clearDraft,
  genCode: genCode,
  listPendingUploads: listPendingUploads,
  addPendingUpload: addPendingUpload,
  removePendingUpload: removePendingUpload,
  seedIfEmpty: seedIfEmpty,
};
