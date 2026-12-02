// pages/play/finish/index.js 完成/结果卡（1080×1440 竖版，只画路线示意，不含底图/姓名/坐标）
const store = require("../../../utils/store.js");
const remote = require("../../../utils/remote.js");
const auth = require("../../../utils/auth.js");
const geo = require("../../../utils/geo.js");
const analytics = require("../../../utils/analytics.js");
const { t } = require("../../../config/copy.js");
const { THEME } = require("../../../config/theme.js");

const W = 1080;
const H = 1440;


Page({
  data: {
    L: {},
    activityId: "",
    title: "",
    code: "",
    dateText: "",
    kmText: "0",
    fragmentCount: 0,
    durationText: "",
    saving: false,
    rewardType: "",
    rewardName: "",
  },

  onLoad(options) {
    let rewardName = options.rewardName || "";
    try {
      rewardName = decodeURIComponent(rewardName);
    } catch (e) {}
    this.setData({
      activityId: options.activityId || "",
      rewardType: options.rewardType || "",
      rewardName: rewardName,
    });
    this.load();
  },

  load() {
    Promise.all([
      store.getActivity(this.data.activityId),
      store.getLastRun(this.data.activityId),
    ]).then(
      (loaded) => {
        const act = loaded[0];
        const run = loaded[1];
        if (!act) {
          wx.showToast({ title: t("finish.loadFail"), icon: "none", duration: 2000 });
          return;
        }
        const r = run || {};
        const distanceM = r.distanceM != null ? r.distanceM : act.distanceM || 0;
        const durationSec = r.finishedAt && r.startedAt ? (r.finishedAt - r.startedAt) / 1000 : 0;
        const d = new Date(r.finishedAt || Date.now());
        const checked = (r.checkins || [])[0];
        this._points = (act.points || []).filter((p) => act.mode !== "random" || (checked && p.order === checked.order));
        this._act = act;
        this.setData({
          L: {
            save: t("finish.save"),
            share: t("finish.share"),
            recreate: t("finish.recreate"),
            recreateTip: t("finish.recreateTip"),
            codeLabel: t("finish.codeLabel"),
            copyCode: t("finish.copyCode"),
            celebrate: t("finish.celebrate"),
            physicalHint: t("finish.physicalHint"),
          },
          title: act.title,
          code: act.joinCode || "",
          dateText: t("finish.date", null, {
            y: d.getFullYear(),
            m: d.getMonth() + 1,
            d: d.getDate(),
          }),
          kmText: (distanceM / 1000).toFixed(1),
          fragmentCount: act.mode === "random" ? Number(!!(r.collectedCount || (r.checkins || []).length)) : r.collectedCount || act.pointCount,
          durationText: geo.formatDuration(durationSec),
        });
        setTimeout(() => this.drawPoster(), 300);
        // 云端路线：顺带取小程序码，画进海报右下角（本地路线 404 忽略）
        if (act.remote) this.loadPosterCode(act.id);
      }
    );
  },

  drawPoster() {
    const query = wx.createSelectorQuery();
    query
      .select("#poster")
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0] || !res[0].node) return;
        const canvas = res[0].node;
        this._canvasNode = canvas;
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext("2d");
        const pts = this._points || [];

        // 圆角矩形（基础库不保证 roundRect，手绘路径）
        const rr = (x, y, w, h, r) => {
          ctx.beginPath();
          ctx.moveTo(x + r, y);
          ctx.arcTo(x + w, y, x + w, y + h, r);
          ctx.arcTo(x + w, y + h, x, y + h, r);
          ctx.arcTo(x, y + h, x, y, r);
          ctx.arcTo(x, y, x + w, y, r);
          ctx.closePath();
        };

        // 背景：暖白渐变 + 两个品牌色装饰圆
        const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
        bgGrad.addColorStop(0, "#FFFFFF");
        bgGrad.addColorStop(1, "#FBF4E8");
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.globalAlpha = 0.07;
        ctx.fillStyle = THEME.primary;
        ctx.beginPath(); ctx.arc(-80, 120, 220, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(W + 60, 320, 180, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        // 品牌 logo（顶部居中）
        const logo = canvas.createImage();
        logo.onload = () => ctx.drawImage(logo, W / 2 - 60, 44, 120, 120);
        logo.src = "/images/logo.png";

        ctx.textAlign = "center";
        ctx.fillStyle = THEME.primary;
        ctx.font = "600 44px sans-serif";
        ctx.fillText(t("finish.brandLine"), W / 2, 212);

        ctx.fillStyle = THEME.ink;
        ctx.font = "600 68px sans-serif";
        ctx.fillText((this.data.title || "寻宝完成").slice(0, 12), W / 2, 300);

        // 日期胶囊
        const dateTxt = this.data.dateText;
        ctx.font = "34px sans-serif";
        const dw = ctx.measureText(dateTxt).width + 72;
        ctx.fillStyle = THEME.primaryTint || "#FBE3D8";
        rr(W / 2 - dw / 2, 332, dw, 64, 32);
        ctx.fill();
        ctx.fillStyle = THEME.ink2;
        ctx.fillText(dateTxt, W / 2, 375);

        // 路线示意图（白色圆角卡承载）
        ctx.save();
        ctx.shadowColor = "rgba(62, 42, 32, 0.08)";
        ctx.shadowBlur = 24;
        ctx.shadowOffsetY = 8;
        ctx.fillStyle = "#FFFFFF";
        rr(80, 396, W - 160, 488, 40);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = THEME.line;
        ctx.lineWidth = 2;
        rr(80, 396, W - 160, 488, 40);
        ctx.stroke();

        const box = { x: 140, y: 420, w: 800, h: 440 };
        if (pts.length) {
          const lats = pts.map((p) => p.latitude);
          const lngs = pts.map((p) => p.longitude);
          const minLat = Math.min.apply(null, lats);
          const maxLat = Math.max.apply(null, lats);
          const minLng = Math.min.apply(null, lngs);
          const maxLng = Math.max.apply(null, lngs);
          const spanLat = Math.max(maxLat - minLat, 0.0001);
          const spanLng = Math.max(maxLng - minLng, 0.0001);
          const pad = 60;
          const toXY = (p) => ({
            x: box.x + pad + ((p.longitude - minLng) / spanLng) * (box.w - pad * 2),
            y: box.y + pad + (1 - (p.latitude - minLat) / spanLat) * (box.h - pad * 2),
          });

          ctx.strokeStyle = THEME.primary;
          ctx.lineWidth = 10;
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          ctx.beginPath();
          pts.forEach((p, i) => {
            const xy = pts.length === 1 ? { x: box.x + box.w / 2, y: box.y + box.h / 2 } : toXY(p);
            if (i === 0) ctx.moveTo(xy.x, xy.y);
            else ctx.lineTo(xy.x, xy.y);
          });
          ctx.stroke();

          pts.forEach((p, i) => {
            const xy = pts.length === 1 ? { x: box.x + box.w / 2, y: box.y + box.h / 2 } : toXY(p);
            ctx.fillStyle = THEME.primary;
            ctx.beginPath();
            ctx.arc(xy.x, xy.y, 18, 0, Math.PI * 2);
            ctx.fill();
            if (i === pts.length - 1) {
              ctx.strokeStyle = THEME.danger;
              ctx.lineWidth = 10;
              ctx.beginPath();
              ctx.moveTo(xy.x - 22, xy.y - 22);
              ctx.lineTo(xy.x + 22, xy.y + 22);
              ctx.moveTo(xy.x + 22, xy.y - 22);
              ctx.lineTo(xy.x - 22, xy.y + 22);
              ctx.stroke();
            }
          });
        }

        // 双统计卡
        const statCard = (cx, num, label) => {
          ctx.save();
          ctx.shadowColor = "rgba(34, 48, 31, 0.08)";
          ctx.shadowBlur = 20;
          ctx.shadowOffsetY = 6;
          ctx.fillStyle = "#FFFFFF";
          rr(cx - 165, 950, 330, 210, 36);
          ctx.fill();
          ctx.restore();
          ctx.strokeStyle = THEME.line;
          ctx.lineWidth = 2;
          rr(cx - 165, 950, 330, 210, 36);
          ctx.stroke();
          ctx.fillStyle = THEME.primary;
          ctx.font = "600 92px sans-serif";
          ctx.fillText(num, cx, 1070);
          ctx.fillStyle = THEME.ink2;
          ctx.font = "34px sans-serif";
          ctx.fillText(label, cx, 1124);
        };
        statCard(W / 2 - 195, this.data.kmText, t("finish.kmUnit"));
        statCard(W / 2 + 195, String(this.data.fragmentCount), this._act.mode === "random" ? "个寻宝点" : t("finish.fragmentUnit"));

        // 时长胶囊
        const durTxt = t("finish.duration", null, { d: this.data.durationText });
        ctx.font = "600 40px sans-serif";
        const uw = ctx.measureText(durTxt).width + 88;
        ctx.fillStyle = THEME.primaryTint;
        rr(W / 2 - uw / 2, 1200, uw, 76, 38);
        ctx.fill();
        ctx.fillStyle = THEME.ink2;
        ctx.fillText(durTxt, W / 2, 1248);

        if (this.data.code) {
          ctx.fillStyle = THEME.ink2;
          ctx.font = "600 40px sans-serif";
          ctx.fillText(t("finish.codeLine", null, { code: this.data.code }), W / 2, 1300);
        }

        ctx.fillStyle = THEME.ink3;
        ctx.font = "32px sans-serif";
        ctx.fillText(t("finish.slogan"), W / 2, 1360);

        // 小程序码：左下角（避让统计卡），截图/保存后别人扫码直达路线
        if (this._qrPath) {
          const size = 200;
          const x = 80;
          const y = H - size - 80;
          const img = canvas.createImage();
          img.onload = () => {
            ctx.fillStyle = "#FFFFFF";
            rr(x - 16, y - 16, size + 32, size + 32, 28);
            ctx.fill();
            ctx.strokeStyle = THEME.line;
            ctx.lineWidth = 2;
            rr(x - 16, y - 16, size + 32, size + 32, 28);
            ctx.stroke();
            ctx.drawImage(img, x, y, size, size);
            ctx.fillStyle = THEME.ink3;
            ctx.font = "26px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(t("finish.scanHint"), x + size / 2, y + size + 44);
          };
          img.src = this._qrPath;
        }
      });
  },

  // 后端生成无限小程序码（生产需配置 WECHAT_APP_ID/SECRET），失败就当没有
  loadPosterCode(activityId) {
    remote
      .miniProgramCode(activityId)
      .then((path) => {
        this._qrPath = path;
        if (this._canvasNode) this.drawPoster();
      })
      .catch(() => {});
  },

  // 海报入云端相册：POST /v1/media 上传图片 → POST /v1/routes/{id}/poster 落库
  syncPoster(tempPath) {
    remote
      .uploadMedia(tempPath)
      .then((url) => remote.posterSpec(this._act.id, { imageUrl: url, template: "route-achievement-v1" }))
      .then(() => analytics.track("poster_sync", { activityId: this._act.id }))
      .catch(() => {});
  },

  onSave() {
    if (this.data.saving) return;
    if (!this._canvasNode) {
      wx.showToast({ title: t("finish.loadFail"), icon: "none", duration: 2000 });
      return;
    }
    this.setData({ saving: true });
    wx.canvasToTempFilePath({
      canvas: this._canvasNode,
      fileType: "png",
      success: (res) => {
        wx.saveImageToPhotosAlbum({
          filePath: res.tempFilePath,
          success: () => {
            analytics.track("poster_save");
            wx.showToast({ title: t("finish.saved") });
            this.setData({ saving: false });
            // 云端路线：海报上传进云端相册（失败不影响本机保存）
            if (this._act && this._act.remote) this.syncPoster(res.tempFilePath);
          },
          fail: () => {
            this.setData({ saving: false });
            wx.showModal({
              title: t("finish.albumTitle"),
              content: t("finish.albumBody"),
              confirmText: t("finish.goSetting"),
              cancelText: t("common.cancel"),
              success: (r) => {
                if (r.confirm) wx.openSetting({});
              },
            });
          },
        });
      },
      fail: () => this.setData({ saving: false }),
    });
  },

  // 再创建一场：沿用原活动点位，直接进选点位页
  onReCreate() {
    analytics.track("re_create", { from: this.data.activityId });
    store
      .getActivity(this.data.activityId)
      .then((a) => {
        const playType = (a && (a.playType || a.template)) || "onsite";
        const points = a && a.mode === "random" && !auth.isMine(a) ? this._points : a && a.points;
        const patch = {
          startedAtMs: Date.now(),
          template: playType, // 兼容旧字段
          playType,
          mode: (a && a.mode) || "sequential",
          visibility: a ? a.visibility : "private",
          title: a ? a.title : "",
          intro: a ? a.intro || "" : "",
          venueName: a ? a.venueName || "" : "",
          safetyAgreed: false,
          points: points && points.length ? points.map((p, i) => Object.assign({}, p, { order: i + 1 })) : store.generatePoints(playType),
          city: (a && a.city) || t("city"),
        };
        if (a && a.mode === "random" && !auth.isMine(a) && points && points.length) patch.start = points[0];
        else if (a && a.start) patch.start = a.start;
        if (a && a.startName) patch.startName = a.startName;
        return store
          .patchDraft(patch)
          .then(() => wx.redirectTo({ url: "/pages/create/points/index" }));
      })
      .catch(() => {
        wx.redirectTo({ url: "/pages/create/template/index" });
      });
  },

  onCopyCode() {
    if (!this.data.code) return;
    wx.setClipboardData({
      data: this.data.code,
      success: () => {
        analytics.track("poster_code_copy");
        wx.showToast({ title: t("finish.copied"), icon: "none", duration: 2000 });
      },
    });
  },

  onBack() {
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack();
    } else {
      wx.switchTab({ url: "/pages/home/index" });
    }
  },

  onShareAppMessage() {
    analytics.track("invite_share", { channel: "finish" });
    return {
      title: t("finish.shareTitle", null, {
        km: this.data.kmText,
        n: this.data.fragmentCount,
      }),
      imageUrl: "/images/share_card.png",
      path: "/pages/home/index?code=" + (this.data.code || ""),
    };
  },
});
