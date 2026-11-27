// pages/profile/index.js — 资料补录：微信头像（chooseAvatar）+ 昵称（type=nickname 安全键盘）
const remote = require("../../utils/remote.js");
const auth = require("../../utils/auth.js");
const analytics = require("../../utils/analytics.js");
const { t } = require("../../config/copy.js");
// 与其他页面同款导航度量
Page({
  data: {
    L: {},
    avatarUrl: "",
    nickname: "",
    dirty: false,
  },

  onLoad() {
    this.setData({
      L: {
        title: t("profile.title"),
        avatarLabel: t("profile.avatarLabel"),
        avatarChange: t("profile.avatarChange"),
        nickLabel: t("profile.nickLabel"),
        nickPlaceholder: t("profile.nickPlaceholder"),
        tip: t("profile.tip"),
        save: t("profile.save"),
        saved: t("profile.saved"),
        saveFail: t("profile.saveFail"),
      },
    });
  },

  onShow() {
    const u = auth.cachedUser();
    if (!u || u.isGuest) {
      // 未登录/游客直接回「我的」，onProfileTap 已做过登录引导
      wx.navigateBack();
      return;
    }
    this.setData({ avatarUrl: u.avatarUrl || "", nickname: u.nickname || "" });
    this._origin = { avatarUrl: u.avatarUrl || "", nickname: u.nickname || "" };
  },


  // 微信官方头像选择：返回临时路径，需上传到服务端拿持久 URL
  onChooseAvatar(e) {
    const tempPath = e.detail.avatarUrl;
    if (!tempPath) return;
    this.setData({ avatarUrl: tempPath, dirty: true });
    this._avatarTemp = tempPath;
  },

  onClearNick() {
    this.setData({ nickname: "", dirty: (this._origin.nickname || "") !== "" || !!this._avatarTemp });
  },

  onNickInput(e) {
    const v = (e.detail.value || "").trim();
    this.setData({ nickname: v, dirty: v !== this._origin.nickname });
  },

  onNickBlur(e) {
    const v = (e.detail.value || "").trim();
    this.setData({ nickname: v, dirty: v !== this._origin.nickname || !!this._avatarTemp });
  },

  onSave() {
    if (!this.data.dirty) return;
    const nickname = this.data.nickname.trim();
    if (!nickname) {
      wx.showToast({ title: t("profile.nickEmpty"), icon: "none" });
      return;
    }

    // 头像临时文件先上传到 /v1/media 换持久 URL（失败不阻塞昵称保存）
    const uploadAvatar = this._avatarTemp
      ? remote
          .uploadMedia(this._avatarTemp)
          .then((url) => {
            this.setData({ avatarUrl: url });
            return url;
          })
          .catch(() => Promise.reject({ code: "upload_fail" }))
      : Promise.resolve(this._origin.avatarUrl);

    uploadAvatar
      .then((avatarUrl) => remote.updateMe({ nickname, avatarUrl }))
      .then((u) => {
        auth.saveUser(u);
        this._avatarTemp = "";
        this._origin = { avatarUrl: u.avatarUrl || "", nickname: u.nickname || "" };
        this.setData({ dirty: false });
        analytics.track("profile_saved");
        wx.showToast({ title: t("profile.saved"), icon: "success" });
        setTimeout(() => wx.navigateBack(), 600);
      })
      .catch(() => wx.showToast({ title: t("profile.saveFail"), icon: "none", duration: 2200 }));
  },
});
