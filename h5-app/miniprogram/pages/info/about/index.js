const { t } = require("../../../config/copy.js");

Page({
  data: {
    brand: t("brand"), version: t("mine.version"), intro: t("info.aboutIntro"),
    safety: t("info.safetyTitle"),
    heading: t("info.modesTitle"), modes: t("info.modes"), help: t("mine.help"), privacy: t("mine.privacy"),
  },
});
