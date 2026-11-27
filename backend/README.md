# 城市寻宝新版后端

Go + MongoDB 后端，对应 `new_version` 中的完整 PRD，版本为 `1.0.0`。用户扫码、输入口令、浏览和游玩他人路线使用静默游客会话，不需要微信登录；创建任何公开或私密路线时才要求微信登录。

完整请求字段与接口清单见 [API.md](API.md)。当前服务只注册新版资源化接口。

## 本地启动

```bash
cp .env.example .env
docker compose up -d --build mongo api
curl http://127.0.0.1:8080/health
```

微信开发者工具联调时，可以在 `.env` 临时设置 `ENABLE_DEV_LOGIN=true`，调用 `POST /v1/auth/dev` 获取 token。生产环境必须关闭，并配置：

```dotenv
WECHAT_APP_ID=小程序AppID
WECHAT_APP_SECRET=小程序AppSecret
WECHAT_ENV_VERSION=release
SESSION_SECRET=至少32字节随机字符串
ENABLE_DEV_LOGIN=false
```

## 生产部署

```bash
docker compose --profile tls up -d --build
```

小程序的 request 合法域名必须使用已备案的 HTTPS 域名。后台入口为 `/admin/`；新版管理 API 支持路线下架、举报处理，以及首页轮播图的上传、排序和上下架。
