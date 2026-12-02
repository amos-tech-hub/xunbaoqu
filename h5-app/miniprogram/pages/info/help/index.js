const { t } = require("../../../config/copy.js");

Page({
  data: { questions: t("info.help"), expanded: 0 },
  toggle(e) {
    const index = Number(e.currentTarget.dataset.index);
    this.setData({ expanded: this.data.expanded === index ? -1 : index });
  },
});
