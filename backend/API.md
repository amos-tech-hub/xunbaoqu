# 城市寻宝新版接口

本文档对应新版 PRD。除健康检查、微信登录、公开广场和分享入口外，接口均需携带：

```http
Authorization: Bearer <token>
Content-Type: application/json
```

成功响应直接返回业务对象；失败统一为：

```json
{"error":{"code":"错误码","message":"中文提示"}}
```

## 1 登录和用户

### `POST /v1/auth/guest`

静默游客会话。小程序首次启动生成并持久化一个随机 `deviceId`，后台调用此接口获取游客 Token，全程不展示登录弹窗。

```json
{"deviceId":"客户端生成的16至128字符随机ID"}
```

游客可以输入口令、扫码、浏览和游玩他人路线。创建任何公开或私密路线时，服务端返回 `login_required`，此时才引导用户微信登录。

### `POST /v1/auth/wechat`

用 `wx.login()` 得到的临时 code 登录或注册。

```json
{"code":"wx-code","nickname":"小明","avatarUrl":"https://..."}
```

返回：`{"token":"...","user":{...}}`。

### `POST /v1/auth/dev`

仅当 `ENABLE_DEV_LOGIN=true` 时可用，供微信开发者工具联调。

```json
{"openId":"dev-001","nickname":"测试用户","avatarUrl":""}
```

### `GET /v1/me`

获取当前用户。

### `PATCH /v1/me`

```json
{"nickname":"新昵称","avatarUrl":"https://..."}
```

## 2 路线

### `POST /v1/media`

上传路线封面、线索图片或海报。使用 `multipart/form-data` 的 `file` 字段，支持 JPEG、PNG、WebP，单张最大 5MB。返回：

```json
{"url":"/media/文件名.png","name":"文件名.png","contentType":"image/png"}
```

返回的相对 URL 可以直接填写到 `coverUrl`、`imageUrls` 或海报的 `imageUrl`。图片文件保存在 Docker 的 `media_data` 持久卷中。

### `GET /v1/routes`

公开路线广场。查询参数：`city`、`gameplay=1|2|3|4`、`page`、`size`。

### `POST /v1/routes`

创建并发布路线。玩法：1 现场实物；2 远程碎片；3 多人轮换实物；4 纯虚拟徒步。玩法 3 只能为私密路线。

登录规则：创建任何路线都必须使用微信登录用户 Token，游客 Token 只能浏览和游玩他人路线。

```json
{
  "title":"烈士公园寻宝",
  "description":"适合亲子周末游玩",
  "gameplay":2,
  "visibility":"public",
  "city":"长沙市",
  "placeName":"烈士公园",
  "center":{"latitude":28.2135,"longitude":113.007},
  "coverUrl":"https://...",
  "tags":["亲子寻宝"],
  "agreementAccepted":true,
  "points":[{
    "id":"p1","order":1,"name":"第一站","clue":"找到湖边的亭子",
    "imageUrls":["https://..."],
    "location":{"latitude":28.2135,"longitude":113.007},
    "rewardType":"fragment","itemId":"car_fragment","itemName":"汽车碎片","fragmentQty":1
  }],
  "synthesisRules":[{
    "fragmentItemId":"car_fragment","targetItemId":"car","targetItemName":"小汽车","required":3
  }]
}
```

`visibility` 为 `public` 或 `private`；`rewardType` 为 `physical`、`item`、`fragment` 或 `none`。返回路线对象，其中 `id` 是路线 ID，`shareCode` 用于私密分享。

### `GET /v1/routes/{id}`

获取公开路线详情；创建者携带 token 后也可读取自己的私密路线。

### `PATCH /v1/routes/{id}`

更新本人路线。请求体与创建路线一致。

### `DELETE /v1/routes/{id}`

删除本人路线。

### `GET /v1/share/{shareCode}`

通过分享码获取公开或私密路线，无需登录。分享页面进入后，打卡仍需登录。

### `GET /v1/me/routes`

我创建的路线。查询参数：`page`、`size`。

### `GET /v1/me/participations`

我参与过的路线。查询参数：`page`、`size`。

## 3 定位打卡和进度

### `POST /v1/routes/{id}/join`

显式加入路线，返回当前进度；重复调用不会重复计数。普通玩法也可调用，首次打卡时服务端会自动加入。

### `GET /v1/routes/{id}/participants`

玩法 3 的成员列表。仅组队发起人或当前藏宝人可以读取。

### `POST /v1/routes/{id}/rotation`

玩法 3 轮换下一位藏宝人：

```json
{"nextUserId":"用户 ObjectID"}
```

下一位必须已经调用加入接口；只有发起人或当前藏宝人可以轮换。

### `GET /v1/routes/{id}/progress`

当前用户在路线中的进度。未开始时返回空的 `completedPointIds`。

### `POST /v1/routes/{id}/points/{pointId}/check-ins`

```json
{"latitude":28.21351,"longitude":113.00701,"accuracy":12}
```

服务端用 Haversine 距离校验。默认允许 20 米；当客户端定位精度为 20–100 米时，以 accuracy 作为容差。成功后自动发放虚拟道具或碎片，并返回 `routeCompleted`。

## 4 收藏

### `PUT /v1/routes/{id}/favorite`

收藏路线，幂等。

### `DELETE /v1/routes/{id}/favorite`

取消收藏，幂等。

### `GET /v1/me/favorites`

我的收藏路线。查询参数：`page`、`size`。

## 5 背包和合成

### `GET /v1/me/inventory`

返回当前用户的完整道具与碎片，`kind` 为 `item` 或 `fragment`。

### `POST /v1/me/inventory/synthesize`

```json
{"routeId":"MongoDB ObjectID","targetItemId":"car"}
```

服务端读取路线合成规则，扣除碎片并增加完整道具。碎片不足返回 `not_enough_fragments`。

## 6 举报和海报

### `GET /v1/me/world`

获取当前用户的虚拟小世界布局。

### `PUT /v1/me/world`

保存布局，最多 200 个摆件：

```json
{"background":"city","items":[{"itemId":"car","x":120,"y":300,"scale":1,"rotation":0,"zIndex":1}]}
```

### `POST /v1/routes/{id}/reports`

```json
{"reason":"危险区域","detail":"点位在施工围挡内"}
```

### `POST /v1/routes/{id}/poster`

请求体可为空；返回海报渲染数据：路线、用户、完成进度、小程序页面路径和 scene。微信端用 Canvas 合成并上传图片后，可再次调用并传 `{"imageUrl":"https://...","template":"route-achievement-v1"}` 存入海报相册。

### `GET /v1/routes/{id}/mini-program-code`

直接返回 `image/png` 格式的微信无限小程序码，用于 Canvas 海报合成。公开路线可直接生成；私密路线需创建者或已经加入路线的成员访问。生产环境需要配置 `WECHAT_APP_ID`、`WECHAT_APP_SECRET` 和 `WECHAT_ENV_VERSION=release`。

### `GET /v1/me/posters`

我的海报相册。查询参数：`page`、`size`。

## 7 运维和管理后台

### `GET /health`

服务健康检查。

后台登录使用 Cookie；所有后台写接口额外传 `X-CBJ-Admin: 1`。

- `POST /admin/api/login`：后台登录
- `POST /admin/api/logout`：退出
- `GET /admin/api/session`：当前会话
- `GET /admin/api/routes?visibility=&status=&page=&size=`：路线列表
- `PATCH /admin/api/routes/{id}/status`：上架或下架，body 为 `{"status":"published|offline"}`
- `GET /admin/api/reports?status=&page=&size=`：举报列表
- `PATCH /admin/api/reports/{id}`：处理举报，body 为 `{"status":"resolved|rejected"}`
- `GET /admin/api/users?q=&page=&size=`：用户列表
- `GET /admin/api/users/{id}`：用户详情及路线、参与、背包、海报统计
- `GET /admin/api/logs`：管理操作日志

## 8 环境变量

生产环境新增必填：`WECHAT_APP_ID`、`WECHAT_APP_SECRET`、`SESSION_SECRET`。可选：`AUTH_TTL_DAYS=30`。生产环境务必保持 `ENABLE_DEV_LOGIN=false`。

小程序 API 默认按客户端 IP 限流：读取 `API_READ_RPM=180`、写入 `API_WRITE_RPM=60`、登录 `AUTH_RPM=20`，可以通过环境变量调整。
