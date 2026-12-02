/**
 * 后端地址与统一请求（对应 backend/API.md）。
 *
 *   开发者工具（本机）  http://127.0.0.1:8080
 *   真机预览（同 Wi-Fi）http://<电脑局域网IP>:8080   ← 手机上的 127.0.0.1 是手机自己
 *   上线                https://api.你的域名.com     ← 必须 HTTPS + 已备案
 *
 * 失败统一 reject { code, status?, message? }：
 *   unauthorized / not_found / too_far / not_enough_fragments / network / http_<status>
 */
// 本地开发：模拟器用 127.0.0.1，真机调试换成 Mac 的局域网 IP（ifconfig 查询，需同一 Wi-Fi）
// 上线前换成正式 https 域名并加入小程序后台 request/uploadFile 合法域名
const BASE_URL = "http://192.168.31.103:8080";
const TIMEOUT = 8000;
const TOKEN_KEY = "cb_token";

let memoryToken = "";

function setToken(token) {
  memoryToken = token || "";
  try {
    if (token) wx.setStorageSync(TOKEN_KEY, token);
    else wx.removeStorageSync(TOKEN_KEY);
  } catch (e) {}
}

function getToken() {
  if (memoryToken) return memoryToken;
  try {
    memoryToken = wx.getStorageSync(TOKEN_KEY) || "";
  } catch (e) {
    memoryToken = "";
  }
  return memoryToken;
}

function buildHeader(extra) {
  const header = Object.assign({ "content-type": "application/json" }, extra || {});
  const token = getToken();
  if (token) header.Authorization = "Bearer " + token;
  return header;
}

function failOf(status, body) {
  const err = (body && body.error) || {};
  return {
    code: err.code || "http_" + status,
    status,
    message: err.message || "",
    detail: err,
  };
}

/** 统一请求：成功只回 body */
function request(path, opts) {
  const { method = "GET", data, header } = opts || {};
  return new Promise((resolve, reject) => {
    wx.request({
      url: BASE_URL + path,
      method,
      data,
      timeout: TIMEOUT,
      header: buildHeader(header),
      success(res) {
        const body = res.data || {};
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(body);
          return;
        }
        const err = failOf(res.statusCode, body);
        if (res.statusCode === 401) {
          setToken("");
          err.code = "unauthorized";
        }
        reject(err);
      },
      fail(e) {
        reject({ code: "network", message: (e && e.errMsg) || "网络不给力" });
      },
    });
  });
}

/** 下载二进制（小程序码 png）：落到临时文件，返回 tempFilePath */
function download(path, opts) {
  const header = buildHeader();
  return new Promise((resolve, reject) => {
    wx.downloadFile({
      url: BASE_URL + path,
      header,
      timeout: TIMEOUT,
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.tempFilePath);
          return;
        }
        let message = "";
        try {
          message = JSON.parse(res.data || "{}").error.message || "";
        } catch (e) {}
        reject({ code: "http_" + res.statusCode, status: res.statusCode, message });
      },
      fail(e) {
        reject({ code: "network", message: (e && e.errMsg) || "下载失败" });
      },
    });
  });
}

/** 上传文件（multipart，字段 file）：POST /v1/media，返回服务端 url（/media/xxx.png） */
function upload(filePath) {
  return new Promise((resolve, reject) => {
    wx.uploadFile({
      url: BASE_URL + "/v1/media",
      filePath: filePath,
      name: "file",
      header: buildHeader(),
      timeout: TIMEOUT,
      success(res) {
        let data = {};
        try {
          data = JSON.parse(res.data || "{}");
        } catch (e) {}
        if (res.statusCode >= 200 && res.statusCode < 300 && data.url) {
          resolve(data.url);
          return;
        }
        const err = (data && data.error) || {};
        reject({
          code: err.code || "upload_fail",
          status: res.statusCode,
          message: err.message || "上传失败",
        });
      },
      fail(e) {
        reject({ code: "network", message: (e && e.errMsg) || "上传失败" });
      },
    });
  });
}

module.exports = { BASE_URL, TIMEOUT, TOKEN_KEY, request, download, upload, setToken, getToken };
