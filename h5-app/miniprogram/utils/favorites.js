const auth = require("./auth.js");
const remote = require("./remote.js");
const store = require("./store.js");

// 保持服务端快照和用户点击的先后顺序，避免较早的读取覆盖新的收藏。
let pending = Promise.resolve();
function enqueue(operation) {
  const player = auth.playerId();
  const checkPlayer = () => {
    if (auth.playerId() !== player) throw new Error("玩家已切换");
  };
  const result = pending.then(() => {
    checkPlayer();
    return operation(player, checkPlayer);
  });
  pending = result.catch(() => {});
  return result;
}

function set(activity, on) {
  return enqueue(async (player, checkPlayer) => {
    const ids = await store.listFavorites(player);
    if (activity.remote) {
      checkPlayer();
      await (on ? remote.favorite(activity.id) : remote.unfavorite(activity.id));
    }
    checkPlayer();
    const next = ids.filter((id) => id !== activity.id);
    if (on) next.push(activity.id);
    await store.saveFavorites(next, player);
    return on;
  });
}

function refresh() {
  return enqueue(async (player, checkPlayer) => {
    const cloud = await remote.myFavorites();
    checkPlayer();
    const ids = new Set(await store.listFavorites(player));
    const activities = await store.listActivities();
    const local = activities.filter((a) => !a.remote && ids.has(a.id));
    const all = cloud.concat(local);
    await store.saveActivities(cloud);
    await store.saveFavorites(all.map((a) => a.id), player);
    return all;
  });
}

module.exports = { set, refresh };
