// 大众寻宝：确定性随机——同一玩家对同一路线永远分到同一个点
function assignedOrder(activity, userId) {
  const points = activity.points || [];
  if (!points.length) return 0;
  let h = 2166136261 >>> 0;
  const str = activity.id + ":" + userId;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return points[h % points.length].order;
}

module.exports = { assignedOrder };
