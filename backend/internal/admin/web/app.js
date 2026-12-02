const $ = (id) => document.getElementById(id);
let state = { page: 1, size: 20, q: "", total: 0, current: null };

async function api(path, opts = {}) {
  const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData;
  const headers = Object.assign({ "X-CBJ-Admin": "1" }, opts.body && !isForm ? { "Content-Type": "application/json" } : {});
  const res = await fetch(path, { credentials: "same-origin", headers, ...opts });
  let data = null; try { data = await res.json(); } catch (_) {}
  if (!res.ok) { if (res.status === 401 && !path.endsWith("/login")) showLogin(); throw new Error(data?.error?.message || `请求失败（${res.status}）`); }
  return data;
}
function escapeHtml(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c])); }
function fmtDate(s) { if (!s) return "—"; return new Date(s).toLocaleString("zh-CN", { hour12:false }); }
function toast(msg) { const el=$("toast"); el.textContent=msg; el.hidden=false; clearTimeout(el._t); el._t=setTimeout(()=>el.hidden=true,2200); }
function showLogin(){ $("app").hidden=true; $("login").hidden=false; $("password").focus(); }
function showApp(user){ $("login").hidden=true; $("app").hidden=false; $("who").textContent=user||""; loadOverview(); }
function gameplayName(v){ return {1:"现场实物",2:"远程碎片",3:"多人轮换",4:"虚拟徒步"}[v] || v; }
function statusPill(v){ return `<span class="pill ${v === "offline" ? "exp" : ""}">${v === "offline" ? "已下架" : v === "pending_review" ? "待审核" : "已上架"}</span>`; }

$("loginForm").addEventListener("submit", async (e)=>{e.preventDefault();$("loginErr").textContent="";try{const r=await api("/admin/api/login",{method:"POST",body:JSON.stringify({username:$("username").value.trim(),password:$("password").value})});showApp(r.user);}catch(err){$("loginErr").textContent=err.message;}});
$("logoutBtn").addEventListener("click",async()=>{try{await api("/admin/api/logout",{method:"POST"});}catch(_){}showLogin();});
document.querySelectorAll(".tab").forEach((btn)=>btn.addEventListener("click",()=>{document.querySelectorAll(".tab").forEach((b)=>b.classList.toggle("active",b===btn));const view=btn.dataset.view;["overview","acts","banners","reports","users","logs"].forEach((v)=>$("view-"+v).hidden=v!==view);if(view==="acts")loadActs();if(view==="banners")loadBanners();if(view==="reports")loadReports();if(view==="users")loadUsers();if(view==="logs")loadLogs();}));
document.querySelectorAll("[data-goto]").forEach((b)=>b.addEventListener("click",()=>document.querySelector(`.tab[data-view="${b.dataset.goto}"]`).click()));

async function loadOverview(){try{const {stats,recent}=await api("/admin/api/stats");$("s-total").textContent=stats.total;$("s-active").textContent=stats.published;$("s-expiring").textContent=stats.reportsPending;$("s-today").textContent=stats.users;$("chart").innerHTML=`<div class="empty">已上架 ${stats.published} · 已下架 ${stats.offline} · 待处理举报 ${stats.reportsPending}</div>`;$("chart-sum").textContent="";$("recent").innerHTML=recent.length?recent.map((r)=>`<div class="list-row" data-id="${r.id}"><span class="code">${escapeHtml(r.shareCode)}</span><span class="list-title">${escapeHtml(r.title)}</span><span class="muted">${r.points?.length||0} 个点</span>${statusPill(r.status)}</div>`).join(""):`<div class="empty">还没有路线</div>`;$("recent").querySelectorAll("[data-id]").forEach((row)=>row.addEventListener("click",()=>openDetail(row.dataset.id)));}catch(err){toast(err.message);}}

let searchTimer=null;$("q").addEventListener("input",(e)=>{state.q=e.target.value.trim();clearTimeout(searchTimer);searchTimer=setTimeout(()=>{state.page=1;loadActs();},250);});
$("refreshBtn").addEventListener("click",loadActs);$("prevBtn").addEventListener("click",()=>{if(state.page>1){state.page--;loadActs();}});$("nextBtn").addEventListener("click",()=>{if(state.page*state.size<state.total){state.page++;loadActs();}});
async function loadActs(){try{const r=await api(`/admin/api/routes?q=${encodeURIComponent(state.q)}&page=${state.page}&size=${state.size}`);state.total=r.total;$("actsBody").innerHTML=r.items.length?r.items.map((a)=>`<tr data-id="${a.id}"><td class="code">${escapeHtml(a.shareCode)}</td><td>${escapeHtml(a.title)}</td><td>${gameplayName(a.gameplay)}</td><td class="num">${a.points?.length||0}</td><td class="muted">${fmtDate(a.createdAt)}</td><td>${statusPill(a.status)}</td></tr>`).join(""):`<tr><td colspan="6"><div class="empty">没有匹配的路线</div></td></tr>`;$("actsBody").querySelectorAll("tr[data-id]").forEach((tr)=>tr.addEventListener("click",()=>openDetail(tr.dataset.id)));const from=state.total?(state.page-1)*state.size+1:0,to=Math.min(state.page*state.size,state.total);$("pageInfo").textContent=`${from}–${to} / 共 ${state.total} 条`;$("prevBtn").disabled=state.page<=1;$("nextBtn").disabled=state.page*state.size>=state.total;}catch(err){toast(err.message);}}

async function openDetail(id){try{const a=await api(`/admin/api/routes/${id}`);state.current=a;$("d-title").textContent=a.title||"（无标题）";$("d-meta").textContent=`分享码 ${a.shareCode} · ${gameplayName(a.gameplay)} · ${a.points?.length||0} 个点 · ${a.status}`;$("d-json").textContent=JSON.stringify(a,null,2);$("extendBtn").hidden=false;$("deleteBtn").hidden=false;$("extendBtn").textContent=a.status==="pending_review"?"审核通过并上架":"恢复上架";$("deleteBtn").textContent="下架路线";$("mask").hidden=false;$("drawer").hidden=false;}catch(err){toast(err.message);}}
function closeDrawer(){$("mask").hidden=true;$("drawer").hidden=true;state.current=null;}$("closeDrawer").addEventListener("click",closeDrawer);$("mask").addEventListener("click",closeDrawer);document.addEventListener("keydown",(e)=>{if(e.key==="Escape")closeDrawer();});
async function setStatus(status){if(!state.current)return;try{await api(`/admin/api/routes/${state.current.id}/status`,{method:"PATCH",body:JSON.stringify({status,reviewedAt:state.current.updatedAt})});toast(status==="offline"?"已下架":"已恢复上架");closeDrawer();loadActs();loadOverview();}catch(err){toast(err.message);}}
$("extendBtn").addEventListener("click",()=>setStatus("published"));$("deleteBtn").addEventListener("click",()=>{if(confirm("确认下架这条路线？"))setStatus("offline");});

async function loadReports(){try{const r=await api("/admin/api/reports?page=1&size=100");$("reportsBody").innerHTML=r.items.length?r.items.map((x)=>`<tr><td class="muted">${fmtDate(x.createdAt)}</td><td class="code">${x.routeId}</td><td>${escapeHtml(x.reason)} <button class="btn ghost sm" data-review-route="${x.routeId}">查看路线</button></td><td class="muted">${escapeHtml(x.detail)}</td><td>${escapeHtml(x.status)}</td><td>${x.status==="pending"?`<button class="btn ghost sm" data-report="${x.id}" data-status="resolved">通过</button> <button class="btn danger sm" data-report="${x.id}" data-status="rejected">驳回</button>`:"—"}</td></tr>`).join(""):`<tr><td colspan="6"><div class="empty">暂无举报</div></td></tr>`;$("reportsBody").querySelectorAll("[data-review-route]").forEach(b=>b.onclick=()=>openDetail(b.dataset.reviewRoute));$("reportsBody").querySelectorAll("[data-report]").forEach((b)=>b.addEventListener("click",async()=>{try{await api(`/admin/api/reports/${b.dataset.report}`,{method:"PATCH",body:JSON.stringify({status:b.dataset.status})});toast("举报已处理");loadReports();loadOverview();}catch(err){toast(err.message);}}));}catch(err){toast(err.message);}}
$("reportsRefresh").addEventListener("click",loadReports);

async function loadUsers(){try{const q=encodeURIComponent($("userQ").value.trim());const r=await api(`/admin/api/users?q=${q}&page=1&size=100`);$("usersBody").innerHTML=r.items.length?r.items.map((u)=>`<tr data-user="${u.id}"><td>${u.avatarUrl?`<img src="${escapeHtml(u.avatarUrl)}" alt="" width="32" height="32" style="border-radius:50%;object-fit:cover">`:"—"}</td><td>${escapeHtml(u.nickname||"未设置")}</td><td class="code">${u.id}</td><td class="muted">${fmtDate(u.createdAt)}</td><td class="muted">${fmtDate(u.updatedAt)}</td></tr>`).join(""):`<tr><td colspan="5"><div class="empty">暂无用户</div></td></tr>`;$("usersBody").querySelectorAll("[data-user]").forEach((row)=>row.addEventListener("click",()=>openUser(row.dataset.user)));}catch(err){toast(err.message);}}
async function openUser(id){try{const x=await api(`/admin/api/users/${id}`);state.current=null;$("d-title").textContent=x.user.nickname||"未设置昵称";$("d-meta").textContent=`创建路线 ${x.createdRoutes} · 参与路线 ${x.participatedRoutes} · 背包种类 ${x.inventoryKinds} · 海报 ${x.posters}`;$("d-json").textContent=JSON.stringify(x,null,2);$("extendBtn").hidden=true;$("deleteBtn").hidden=true;$("mask").hidden=false;$("drawer").hidden=false;}catch(err){toast(err.message);}}
$("usersRefresh").addEventListener("click",loadUsers);$("userQ").addEventListener("input",()=>{clearTimeout($("userQ")._t);$("userQ")._t=setTimeout(loadUsers,250);});

/* ---------------- 轮播图 ---------------- */
const bannerState = { items: [], routes: [], routesLoaded: false, editing: null, image: "" };

function bannerLinkText(b) {
  if (b.linkType === "route") {
    const route = bannerState.routes.find((x) => x.id === b.linkValue);
    return "路线 · " + (route ? route.title : b.linkValue.slice(0, 8) + "…");
  }
  if (b.linkType === "page") return "页面 · " + b.linkValue;
  return "不跳转";
}
function setBannerPreview(url) {
  const img = $("bannerPreview");
  img.hidden = !url;
  if (url) img.src = url; else img.removeAttribute("src");
  $("bannerPickHint").hidden = !!url;
  if (!url) $("bannerPickHint").textContent = "点击上传图片";
}
function fillBannerRouteOptions(selected) {
  const sel = $("bannerRoute");
  const want = selected !== undefined ? selected : sel.value;
  const rows = bannerState.routes;
  sel.innerHTML = rows.length
    ? `<option value="">选择路线…</option>` + rows.map((r) => `<option value="${r.id}">${escapeHtml(r.title)}（${escapeHtml(r.shareCode)}）</option>`).join("")
    : `<option value="">暂无路线，先去「路线」看看</option>`;
  if (want && !rows.some((r) => r.id === want)) {
    sel.insertAdjacentHTML("beforeend", `<option value="${want}">当前路线 ${escapeHtml(want.slice(0, 8))}…</option>`);
  }
  sel.value = want || "";
}
async function loadBannerRoutes() {
  if (bannerState.routesLoaded) return;
  try {
    const r = await api("/admin/api/routes?page=1&size=50");
    bannerState.routes = r.items || [];
    bannerState.routesLoaded = true;
    fillBannerRouteOptions();
  } catch (_) {}
}
async function loadBanners() {
  try {
    await loadBannerRoutes();
    const r = await api("/admin/api/banners");
    bannerState.items = r.items || [];
    renderBanners();
  } catch (err) { toast(err.message); }
}
function renderBanners() {
  const items = bannerState.items;
  $("bannerCount").textContent = items.length;
  const body = $("bannersBody");
  if (!items.length) {
    body.innerHTML = `<tr><td colspan="6"><div class="empty">还没有轮播图，先上传一张</div></td></tr>`;
    return;
  }
  body.innerHTML = items.map((b, i) => `
    <tr data-id="${b.id}">
      <td><img class="banner-thumb" src="${escapeHtml(b.imageUrl)}" alt=""></td>
      <td>${escapeHtml(b.title || "—")}</td>
      <td class="muted">${escapeHtml(bannerLinkText(b))}</td>
      <td class="num">${b.sort}</td>
      <td>${statusPill(b.status)}</td>
      <td><div class="row-actions">
        <button class="btn ghost sm" data-act="up" ${i === 0 ? "disabled" : ""}>上移</button>
        <button class="btn ghost sm" data-act="down" ${i === items.length - 1 ? "disabled" : ""}>下移</button>
        <button class="btn ghost sm" data-act="edit">编辑</button>
        <button class="btn ghost sm" data-act="toggle">${b.status === "offline" ? "上架" : "下架"}</button>
        <button class="btn danger sm" data-act="del">删除</button>
      </div></td>
    </tr>`).join("");
}
function syncBannerLinkFields(value) {
  const type = $("bannerLinkType").value;
  $("bannerRouteWrap").hidden = type !== "route";
  $("bannerPageWrap").hidden = type !== "page";
  if (type === "route") fillBannerRouteOptions(value || "");
  if (type === "page") $("bannerPage").value = value || "";
}
function resetBannerForm() {
  bannerState.editing = null;
  bannerState.image = "";
  $("bannerFormTitle").textContent = "新增轮播图";
  $("bannerSubmit").textContent = "添加轮播图";
  $("bannerCancel").hidden = true;
  $("bannerTitle").value = "";
  $("bannerLinkType").value = "none";
  $("bannerPage").value = "";
  $("bannerSort").value = "";
  $("bannerStatus").value = "published";
  setBannerPreview("");
  syncBannerLinkFields("");
}
function editBanner(b) {
  bannerState.editing = b.id;
  bannerState.image = b.imageUrl;
  $("bannerFormTitle").textContent = "编辑轮播图";
  $("bannerSubmit").textContent = "保存修改";
  $("bannerCancel").hidden = false;
  $("bannerTitle").value = b.title || "";
  $("bannerLinkType").value = b.linkType || "none";
  $("bannerSort").value = b.sort;
  $("bannerStatus").value = b.status || "published";
  setBannerPreview(b.imageUrl);
  syncBannerLinkFields(b.linkValue || "");
  $("bannerPick").scrollIntoView({ behavior: "smooth", block: "center" });
}

$("bannerPick").addEventListener("click", () => $("bannerFile").click());
$("bannerFile").addEventListener("change", async (e) => {
  const file = (e.target.files || [])[0];
  e.target.value = "";
  if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { toast("只支持 JPEG / PNG / WebP"); return; }
  if (file.size > 5 * 1024 * 1024) { toast("图片不能超过 5MB"); return; }
  const fd = new FormData();
  fd.append("file", file);
  $("bannerPickHint").hidden = false;
  $("bannerPickHint").textContent = "上传中…";
  $("bannerPick").classList.add("loading");
  try {
    const r = await api("/admin/api/banners/upload", { method: "POST", body: fd });
    bannerState.image = r.url;
    setBannerPreview(r.url);
    toast("图片已上传");
  } catch (err) {
    $("bannerPickHint").textContent = "点击上传图片";
    toast(err.message);
  } finally {
    $("bannerPick").classList.remove("loading");
  }
});
$("bannerLinkType").addEventListener("change", () => {
  const type = $("bannerLinkType").value;
  if (type === "route") syncBannerLinkFields($("bannerRoute").value);
  else if (type === "page") syncBannerLinkFields($("bannerPage").value);
  else syncBannerLinkFields("");
});
$("bannerCancel").addEventListener("click", resetBannerForm);
$("bannerSubmit").addEventListener("click", async () => {
  if (!bannerState.image) { toast("请先上传轮播图图片"); return; }
  const linkType = $("bannerLinkType").value;
  let linkValue = "";
  if (linkType === "route") {
    linkValue = $("bannerRoute").value;
    if (!linkValue) { toast("请选择要跳转的路线"); return; }
  } else if (linkType === "page") {
    linkValue = $("bannerPage").value.trim();
    if (linkValue.indexOf("/pages/") !== 0) { toast("页面路径需以 /pages/ 开头"); return; }
  }
  const payload = { title: $("bannerTitle").value.trim(), imageUrl: bannerState.image, linkType, linkValue, status: $("bannerStatus").value };
  const sortRaw = $("bannerSort").value.trim();
  if (sortRaw !== "") {
    const n = Number(sortRaw);
    if (!Number.isInteger(n) || n < 0 || n > 9999) { toast("排序需是 0—9999 的整数"); return; }
    payload.sort = n;
  }
  const editing = !!bannerState.editing;
  $("bannerSubmit").disabled = true;
  try {
    if (editing) await api(`/admin/api/banners/${bannerState.editing}`, { method: "PATCH", body: JSON.stringify(payload) });
    else await api("/admin/api/banners", { method: "POST", body: JSON.stringify(payload) });
    toast(editing ? "已保存" : "已添加轮播图");
    resetBannerForm();
    await loadBanners();
  } catch (err) {
    toast(err.message);
  } finally {
    $("bannerSubmit").disabled = false;
  }
});
$("bannersBody").addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const tr = btn.closest("tr[data-id]");
  if (!tr) return;
  const id = tr.dataset.id;
  const idx = bannerState.items.findIndex((x) => x.id === id);
  const b = bannerState.items[idx];
  if (!b) return;
  const act = btn.dataset.act;
  try {
    if (act === "edit") { editBanner(b); return; }
    if (act === "up" || act === "down") {
      const ids = bannerState.items.map((x) => x.id);
      const j = act === "up" ? idx - 1 : idx + 1;
      if (j < 0 || j >= ids.length) return;
      const tmp = ids[idx]; ids[idx] = ids[j]; ids[j] = tmp;
      await api("/admin/api/banners/order", { method: "PUT", body: JSON.stringify({ ids }) });
      toast("排序已更新");
      await loadBanners();
      return;
    }
    if (act === "toggle") {
      const status = b.status === "offline" ? "published" : "offline";
      await api(`/admin/api/banners/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      toast(status === "published" ? "已上架" : "已下架");
      if (bannerState.editing === id) $("bannerStatus").value = status;
      await loadBanners();
      return;
    }
    if (act === "del") {
      if (!confirm(`确认删除轮播图「${b.title || "未命名"}」？`)) return;
      await api(`/admin/api/banners/${id}`, { method: "DELETE" });
      toast("已删除");
      if (bannerState.editing === id) resetBannerForm();
      await loadBanners();
    }
  } catch (err) { toast(err.message); }
});

async function loadLogs(){try{const r=await api("/admin/api/logs?limit=50");$("logsBody").innerHTML=r.items.length?r.items.map((l)=>`<tr><td class="muted">${fmtDate(l.at)}</td><td>${escapeHtml(l.user)}</td><td>${escapeHtml({login:"登录",login_failed:"登录失败",logout:"退出",moderate_route:"路线上下架",resolve_report:"处理举报",banner_upload:"上传轮播图",banner_create:"新增轮播图",banner_update:"修改轮播图",banner_status:"轮播上下架",banner_delete:"删除轮播图",banner_reorder:"轮播排序"}[l.action]||l.action)}</td><td class="code">${escapeHtml(l.code||"—")}</td><td class="muted">${escapeHtml(l.detail)}</td><td class="muted">${escapeHtml(l.ip)}</td></tr>`).join(""):`<tr><td colspan="6"><div class="empty">还没有操作记录</div></td></tr>`;}catch(err){toast(err.message);}}
(async function boot(){try{const r=await api("/admin/api/session");showApp(r.user);}catch(_){showLogin();}})();
