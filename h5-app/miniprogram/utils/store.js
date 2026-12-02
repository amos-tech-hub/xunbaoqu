// utils/store.js 数据层 v3（新 PRD：4 玩法 / 公开私密 / 背包碎片合成 / 收藏举报）
// 不用云开发，wx.setStorageSync 存储，方法全部返回 Promise；换后端只改这一层
const auth = require("./auth.js");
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
const SEED_VERSION = 7;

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

function generatePoints(playType, routeKey) {
  const r = getRoute(routeKey || PLAYTYPE_ROUTE[playType] || "lieshi");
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
function favoriteKey(player) {
  return KEY_FAV + ":" + player;
}

async function listFavorites(player = auth.playerId()) {
  const key = favoriteKey(player);
  const saved = wx.getStorageSync(key);
  if (Array.isArray(saved)) return saved;
  const legacy = wx.getStorageSync(KEY_FAV);
  if (!Array.isArray(legacy)) return [];
  wx.setStorageSync(key, legacy);
  wx.removeStorageSync(KEY_FAV);
  return legacy;
}

function saveFavorites(ids, player = auth.playerId()) {
  return write(favoriteKey(player), Array.from(new Set(ids)));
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
      return /^act_seed_/.test(a.id);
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

async function saveActivities(activities) {
  if (!activities.length) return;
  const ids = new Set(activities.map((a) => a.id));
  const existing = wx.getStorageSync(KEY_ACT) || [];
  wx.setStorageSync(KEY_ACT, activities.concat(existing.filter((a) => !ids.has(a.id))));
}

async function saveActivity(activity) {
  await saveActivities([activity]);
  return activity;
}

function deleteActivity(id) {
  return read(KEY_ACT, []).then(function (list) {
    var next = list.filter(function (a) {
      return a.id !== id;
    });
    return write(KEY_ACT, next).then(function () {
      return listFavorites().then(function (favs) {
        return saveFavorites(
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
  const player = auth.playerId();
  return read(KEY_RUN, []).then((runs) => runs.filter((r) => !r.randomPlayerId || r.randomPlayerId === player));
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
  return read(KEY_RUN, []).then(function (list) {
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
  return read(KEY_RUN, []).then(function (list) {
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
        return !/^act_seed_/.test(a.id) && a.joinCode === code;
      })
    );
    return code;
  });
}

// ---------- 种子数据（版本迁移） ----------
function makeSeed(id, title, playType, code, status, visibility, venueName) {
  const routeKey = { act_seed_1: "lieshi", act_seed_2: "community", act_seed_3: "yanghu" }[id];
  var points = generatePoints(playType, routeKey);
  const pin = getRoute(routeKey).start;
  const start = { name: pin.name, latitude: pin.lat, longitude: pin.lng };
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

function cityTemplate(id, city, venue, theme, checklist) {
  return {
    id, title: venue + " · " + theme, city, venueName: venue,
    playType: "plan", mode: "sequential", status: "created", visibility: "private",
    ownerType: "platform", points: [], pointCount: 0, checklist,
    intro: "复制后，请按现场开放情况在地图上选择安全点位。可参考以下观察任务。",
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
        makeSeed("act_seed_1", "烈士公园 · 亲子骑行寻宝", "plan", "", "created", "public", "烈士公园"),
        makeSeed("act_seed_2", "月湖公园 · 亲子观察", "plan", "", "created", "private", "月湖公园"),
        cityTemplate("act_seed_sh_century", "上海", "世纪公园", "城市自然观察", [
          "在开放步道旁找一块地图牌，说出你所在的位置。",
          "在公共观景区观察湖面，记下两种颜色。",
          "沿步道寻找两种形状不同的叶子，用照片记录。",
        ]),
        cityTemplate("act_seed_sh_forest", "上海", "共青森林公园", "林间观察", [
          "沿开放步道寻找树种标牌，记下一种树的名字。",
          "在开阔处安静听一分钟，记录两种声音。",
          "观察树皮的纹路，比较两棵树的不同。",
        ]),
        cityTemplate("act_seed_sh_changfeng", "上海", "长风公园", "公园寻景", [
          "在入口导览牌上找出一个开放的公共区域。",
          "在公共步道观察一座建筑或雕塑，描述它的形状。",
          "从安全观景位置找出三种不同的景物。",
        ]),
        cityTemplate("act_seed_hz_huagang", "杭州", "花港观鱼", "水岸观察", [
          "在开放观景处找一处能看到水面的位置，记录倒影的颜色。",
          "观察一块景点导览牌，选出图上一个下一站候选。",
          "在公共步道寻找两种不同形状的叶子。",
        ]),
        cityTemplate("act_seed_hz_taiziwan", "杭州", "太子湾公园", "园景寻踪", [
          "沿开放步道寻找一处自然与人工景观相接的地方。",
          "观察花坛，在不采摘的情况下记录两种颜色或纹理。",
          "选一个开阔处，用三句话描述眼前的景色。",
        ]),
        cityTemplate("act_seed_hz_botanical", "杭州", "杭州植物园", "植物观察", [
          "在开放区域找一块植物标牌，记下植物名称。",
          "比较两种植物的叶形，用照片或画图记录。",
          "沿步道观察一棵树，描述它的树皮和树冠。",
        ]),
        makeSeed("act_seed_3", "洋湖湿地 · 轻徒步打卡", "hike", "", "created", "public", "洋湖湿地公园"),
      ];
      return write(KEY_ACT, seeds.concat(kept))
        .then(async function () {
          const runs = await read(KEY_RUN, []);
          const keptRuns = runs.filter((run) => run.id !== "run_seed_1");
          if (keptRuns.length !== runs.length) await write(KEY_RUN, keptRuns);
          return write(KEY_SEED_VER, SEED_VERSION);
        });
    });
  });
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
  saveFavorites,
  saveActivities,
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
