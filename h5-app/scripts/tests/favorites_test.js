const assert = require("node:assert/strict");
const data = new Map();
global.wx = {
  getStorageSync: (key) => data.get(key),
  setStorageSync: (key, value) => data.set(key, value),
  removeStorageSync: (key) => data.delete(key),
};
const store = require("../../miniprogram/utils/store.js");
const remote = require("../../miniprogram/utils/remote.js");
const api = require("../../miniprogram/config/api.js");
const auth = require("../../miniprogram/utils/auth.js");
const favorites = require("../../miniprogram/utils/favorites.js");

async function main() {
  auth.saveUser({ id: "alice" });
  data.set("cb_favorites", ["local"]);
  await store.saveActivity({ id: "local" });
  let pages = [];
  api.request = async (url) => {
    const page = Number(url.match(/page=(\d+)/)[1]);
    pages.push(page);
    return { total: 51, items: Array.from({ length: page === 1 ? 50 : 1 }, (_, i) => ({ id: "r" + ((page - 1) * 50 + i) })) };
  };
  const all = await favorites.refresh();
  assert.deepEqual(pages, [1, 2]);
  assert.equal(all.length, 52);
  assert.equal((await store.getActivity("r50")).id, "r50");
  remote.unfavorite = async () => { throw Error("offline"); };
  await assert.rejects(favorites.set(all[0], false));
  assert.ok((await store.listFavorites()).includes(all[0].id));
  remote.myFavorites = async () => [];
  assert.deepEqual((await favorites.refresh()).map(a => a.id), ["local"]);
  auth.saveUser({ id: "bob" });
  assert.deepEqual(await store.listFavorites(), []);
  await favorites.set({ id: "other" }, true);
  auth.saveUser({ id: "alice" });
  assert.deepEqual(await store.listFavorites(), ["local"]);
  console.log("收藏分页、旧缓存迁移、同步失败、空列表和账号隔离验证通过");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
