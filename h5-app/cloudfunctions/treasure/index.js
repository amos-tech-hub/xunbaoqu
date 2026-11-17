// cloudfunctions/treasure/index.js
// 寻宝趣业务云函数。集合：activity / run / track
// 数据模型见 docs/界面与功能设计.md §7：点位内嵌在 activity 文档中（MVP 规模够用）
const cloud = require("wx-server-sdk");
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

// ---------- 工具 ----------

function ctxOpenid() {
  return cloud.getWXContext().OPENID || "";
}

function now() {
  return Date.now();
}

function ok(data) {
  return Object.assign({ success: true }, data || {});
}

function fail(errMsg) {
  return { success: false, errMsg };
}

// 6 位数字口令（线下口述用）
function genJoinCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function uniqueJoinCode() {
  for (let i = 0; i < 5; i++) {
    const code = genJoinCode();
    const hit = await db.collection("activity").where({ joinCode: code, status: _.neq("deleted") }).count();
    if (hit.total === 0) return code;
  }
  return genJoinCode(); // 极端情况直接用，概率极低
}

function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const RAD = Math.PI / 180;
  const dLat = (lat2 - lat1) * RAD;
  const dLng = (lng2 - lng1) * RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

// ---------- openid ----------

async function getOpenid() {
  return ok({ openid: ctxOpenid() });
}

// ---------- 活动 ----------

// 创建活动（含点位），生成 6 位口令
async function createActivity(event) {
  const d = event.data || {};
  const openid = ctxOpenid();
  if (!openid) return fail("无法获取用户身份");
  const points = Array.isArray(d.points) ? d.points : [];
  if (points.length < 4 || points.length > 6) return fail("点位数量必须在 4—6 个之间");
  const joinCode = await uniqueJoinCode();
  const doc = {
    title: String(d.title || "").slice(0, 30) || "一场寻宝",
    template: d.template || "park",
    routeKey: d.routeKey || "",
    city: d.city || "长沙",
    cover: d.cover || "",
    creatorOpenid: openid,
    pointCount: points.length,
    distanceM: Number(d.distanceM) || 0,
    rewardText: String(d.rewardText || "").slice(0, 60),
    collectibleTheme: d.collectibleTheme || "fragment",
    status: "created", // created | running | finished
    joinCode,
    points: points.map((p, i) => ({
      order: i + 1,
      name: String(p.name || "").slice(0, 30),
      clueText: String(p.clueText || "").slice(0, 200),
      clueImage: p.clueImage || "",
      lat: Number(p.lat),
      lng: Number(p.lng),
      radiusM: Number(p.radiusM) || 50,
      collectible: d.collectibleTheme || "fragment",
    })),
    createdAt: now(),
    deleted: false,
  };
  const res = await db.collection("activity").add({ data: doc });
  return ok({ id: res._id, joinCode });
}

// 我创建的活动列表
async function listMyActivities() {
  const openid = ctxOpenid();
  const res = await db
    .collection("activity")
    .where({ creatorOpenid: openid, deleted: _.neq(true) })
    .orderBy("createdAt", "desc")
    .limit(50)
    .get();
  return ok({ list: res.data });
}

// 活动详情
async function getActivity(event) {
  const id = event.id;
  if (!id) return fail("缺少活动 id");
  const res = await db.collection("activity").doc(id).get().catch(() => null);
  if (!res || !res.data || res.data.deleted) return fail("活动不存在或已被删除");
  return ok({ activity: res.data });
}

// 通过 6 位口令找活动
async function getActivityByCode(event) {
  const code = String(event.code || "").trim();
  if (!/^\d{6}$/.test(code)) return fail("请输入 6 位数字口令");
  const res = await db.collection("activity").where({ joinCode: code, deleted: _.neq(true) }).limit(1).get();
  if (!res.data.length) return fail("口令不存在，问问组织者对不对");
  return ok({ activity: res.data[0] });
}

// 编辑活动（标题 / 奖励 / 线索点位），仅创建者
async function updateActivity(event) {
  const openid = ctxOpenid();
  const id = event.id;
  const doc = await db.collection("activity").doc(id).get().catch(() => null);
  if (!doc || !doc.data) return fail("活动不存在");
  if (doc.data.creatorOpenid !== openid) return fail("只有创建者可以编辑");
  const patch = {};
  if (event.title != null) patch.title = String(event.title).slice(0, 30);
  if (event.rewardText != null) patch.rewardText = String(event.rewardText).slice(0, 60);
  if (Array.isArray(event.points)) {
    patch.points = doc.data.points.map((p, i) => {
      const np = event.points[i] || {};
      const merged = Object.assign({}, p);
      if (np.name != null) merged.name = String(np.name).slice(0, 30);
      if (np.clueText != null) merged.clueText = String(np.clueText).slice(0, 200);
      return merged;
    });
  }
  await db.collection("activity").doc(id).update({ data: patch });
  return ok();
}

// 删除活动（同时删除点位与所有进度），仅创建者
async function deleteActivity(event) {
  const openid = ctxOpenid();
  const id = event.id;
  const doc = await db.collection("activity").doc(id).get().catch(() => null);
  if (!doc || !doc.data) return fail("活动不存在");
  if (doc.data.creatorOpenid !== openid) return fail("只有创建者可以删除");
  await db.collection("activity").doc(id).update({ data: { deleted: true, status: "deleted" } });
  await db.collection("run").where({ activityId: id }).update({ data: { deleted: true } });
  return ok();
}

// ---------- 寻宝进度 run ----------

// 开始（或恢复）一场寻宝：同一活动同一人有未完成 run 则续玩
async function startRun(event) {
  const openid = ctxOpenid();
  const activityId = event.activityId;
  if (!openid || !activityId) return fail("参数不完整");

  const activity = await db.collection("activity").doc(activityId).get().catch(() => null);
  if (!activity || !activity.data || activity.data.deleted) return fail("活动不存在或已被删除");

  const existing = await db
    .collection("run")
    .where({ activityId, playerOpenid: openid, status: "active", deleted: _.neq(true) })
    .limit(1)
    .get();
  if (existing.data.length) {
    return ok({ run: existing.data[0], resumed: true });
  }

  const run = {
    activityId,
    playerOpenid: openid,
    startedAt: now(),
    finishedAt: 0,
    status: "active", // active | finished
    collectedCount: 0,
    distanceM: 0,
    collected: [], // {pointOrder, ts, method, accuracyM, lat, lng}
    deleted: false,
  };
  const res = await db.collection("run").add({ data: run });
  run._id = res._id;
  await db.collection("activity").doc(activityId).update({ data: { status: "running" } });
  return ok({ run, resumed: false });
}

// 我在某活动下的最新 run
async function getMyRun(event) {
  const openid = ctxOpenid();
  const res = await db
    .collection("run")
    .where({ activityId: event.activityId, playerOpenid: openid, deleted: _.neq(true) })
    .orderBy("startedAt", "desc")
    .limit(1)
    .get();
  return ok({ run: res.data[0] || null });
}

// 我的参与记录
async function listMyRuns() {
  const openid = ctxOpenid();
  const res = await db
    .collection("run")
    .where({ playerOpenid: openid, deleted: _.neq(true) })
    .orderBy("startedAt", "desc")
    .limit(50)
    .get();
  // 附带活动标题
  const ids = [...new Set(res.data.map((r) => r.activityId))];
  const acts = {};
  await Promise.all(
    ids.map((id) =>
      db.collection("activity").doc(id).get().then((d) => (acts[id] = d.data)).catch(() => {})
    )
  );
  const list = res.data.map((r) => ({
    _id: r._id,
    activityId: r.activityId,
    activityTitle: (acts[r.activityId] || {}).title || "一场寻宝",
    pointCount: (acts[r.activityId] || {}).pointCount || 0,
    status: r.status,
    collectedCount: r.collectedCount,
    distanceM: r.distanceM,
    startedAt: r.startedAt,
    finishedAt: r.finishedAt,
  }));
  return ok({ list });
}

// 打卡：GPS 或家长手动确认。校验顺序（按顺序解锁）与距离
async function checkin(event) {
  const openid = ctxOpenid();
  const { runId, pointOrder, lat, lng, accuracyM, method } = event;
  if (!openid || !runId || !pointOrder) return fail("参数不完整");

  const runRes = await db.collection("run").doc(runId).get().catch(() => null);
  const run = runRes && runRes.data;
  if (!run || run.playerOpenid !== openid || run.status !== "active") return fail("寻宝进度不可用");

  const actRes = await db.collection("activity").doc(run.activityId).get().catch(() => null);
  const activity = actRes && actRes.data;
  if (!activity) return fail("活动不存在");

  // 按顺序解锁：只能打当前站
  if (pointOrder !== run.collectedCount + 1) return fail("请先完成前一站");

  const point = activity.points.find((p) => p.order === pointOrder);
  if (!point) return fail("点位不存在");

  const m = method === "manual" ? "manual" : "gps";
  let distanceM = null;
  if (m === "gps") {
    if (typeof lat !== "number" || typeof lng !== "number") return fail("缺少定位信息");
    distanceM = haversine(lat, lng, point.lat, point.lng);
    // GPS 打卡放宽到半径 3 倍（现场实测前的保守处理），超出则要求手动确认
    if (distanceM > point.radiusM * 3) {
      return fail("距离宝藏点太远，请由家长手动确认");
    }
  }

  const record = {
    pointOrder,
    ts: now(),
    method: m,
    accuracyM: Number(accuracyM) || 0,
    lat: typeof lat === "number" ? lat : null,
    lng: typeof lng === "number" ? lng : null,
    distanceM,
  };

  const collected = (run.collected || []).concat([record]);
  const finished = collected.length >= activity.pointCount;
  await db.collection("run").doc(runId).update({
    data: {
      collected,
      collectedCount: collected.length,
      status: finished ? "finished" : "active",
      finishedAt: finished ? now() : 0,
      distanceM: finished ? Number(event.distanceM) || run.distanceM || 0 : run.distanceM || 0,
    },
  });
  if (finished) {
    await db.collection("activity").doc(run.activityId).update({ data: { status: "finished" } });
  }
  return ok({ finished, collectedCount: collected.length });
}

// 完成时补充里程（打卡走完后由前端汇总）
async function finishRun(event) {
  const openid = ctxOpenid();
  const runRes = await db.collection("run").doc(event.runId).get().catch(() => null);
  const run = runRes && runRes.data;
  if (!run || run.playerOpenid !== openid) return fail("进度不存在");
  const patch = {};
  if (event.distanceM) patch.distanceM = Number(event.distanceM);
  if (run.status !== "finished") {
    patch.status = "finished";
    patch.finishedAt = now();
    await db.collection("run").doc(event.runId).update({ data: patch });
    await db.collection("activity").doc(run.activityId).update({ data: { status: "finished" } });
  } else if (Object.keys(patch).length) {
    await db.collection("run").doc(event.runId).update({ data: patch });
  }
  return ok();
}

// ---------- 埋点 ----------

async function track(event) {
  try {
    await db.collection("track").add({
      data: {
        event: String(event.event || "").slice(0, 40),
        params: event.params || {},
        openid: ctxOpenid(),
        ts: now(),
      },
    });
  } catch (e) {
    // 埋点失败静默
  }
  return ok();
}

// ---------- 入口 ----------

const ACTIONS = {
  getOpenid,
  createActivity,
  listMyActivities,
  getActivity,
  getActivityByCode,
  updateActivity,
  deleteActivity,
  startRun,
  getMyRun,
  listMyRuns,
  checkin,
  finishRun,
  track,
};

exports.main = async (event) => {
  const action = event && event.action;
  const handler = ACTIONS[action];
  if (!handler) return fail("未知操作: " + action);
  try {
    return await handler(event);
  } catch (e) {
    console.error(action, e);
    return fail((e && e.errMsg) || (e && e.message) || "服务异常");
  }
};
