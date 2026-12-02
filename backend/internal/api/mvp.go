package api

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"hash/fnv"
	"io"
	"math"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"time"

	"cangbaojia/backend/internal/media"
	"cangbaojia/backend/internal/store"
	"cangbaojia/backend/internal/webx"
	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
)

type userKey struct{}

func (s *Server) registerMVP(mux *http.ServeMux) {
	mux.HandleFunc("POST /v1/auth/wechat", s.wechatLogin)
	mux.HandleFunc("POST /v1/auth/guest", s.guestLogin)
	mux.HandleFunc("POST /v1/auth/dev", s.devLogin)
	mux.HandleFunc("GET /v1/me", s.auth(s.getMe))
	mux.HandleFunc("PATCH /v1/me", s.auth(s.updateMe))
	mux.HandleFunc("GET /v1/routes", s.listPublicRoutes)
	mux.HandleFunc("GET /v1/banners", s.listBanners)
	mux.HandleFunc("POST /v1/routes", s.auth(s.createRoute))
	mux.HandleFunc("GET /v1/routes/{id}", s.optionalAuth(s.getRoute))
	mux.HandleFunc("PATCH /v1/routes/{id}", s.auth(s.updateRoute))
	mux.HandleFunc("PATCH /v1/routes/{id}/share-code", s.auth(s.regenerateShareCode))
	mux.HandleFunc("DELETE /v1/routes/{id}", s.auth(s.deleteRoute))
	mux.HandleFunc("GET /v1/share/{code}", s.optionalAuth(s.getSharedRoute))
	mux.HandleFunc("GET /v1/me/routes", s.auth(s.myRoutes))
	mux.HandleFunc("GET /v1/me/participations", s.auth(s.myParticipations))
	mux.HandleFunc("GET /v1/routes/{id}/progress", s.auth(s.getProgress))
	mux.HandleFunc("POST /v1/routes/{id}/join", s.auth(s.joinRoute))
	mux.HandleFunc("GET /v1/routes/{id}/participants", s.auth(s.participants))
	mux.HandleFunc("POST /v1/routes/{id}/rotation", s.auth(s.rotateHider))
	mux.HandleFunc("POST /v1/routes/{id}/points/{pointId}/check-ins", s.auth(s.checkIn))
	mux.HandleFunc("PUT /v1/routes/{id}/favorite", s.auth(s.favorite))
	mux.HandleFunc("DELETE /v1/routes/{id}/favorite", s.auth(s.unfavorite))
	mux.HandleFunc("GET /v1/me/favorites", s.auth(s.myFavorites))
	mux.HandleFunc("GET /v1/me/inventory", s.auth(s.inventory))
	mux.HandleFunc("POST /v1/me/inventory/synthesize", s.auth(s.synthesize))
	mux.HandleFunc("POST /v1/routes/{id}/reports", s.auth(s.reportRoute))
	mux.HandleFunc("POST /v1/routes/{id}/poster", s.auth(s.posterSpec))
	mux.HandleFunc("GET /v1/routes/{id}/mini-program-code", s.auth(s.miniProgramCode))
	mux.HandleFunc("GET /v1/me/posters", s.auth(s.posters))
	mux.HandleFunc("GET /v1/me/world", s.auth(s.getWorld))
	mux.HandleFunc("PUT /v1/me/world", s.auth(s.saveWorld))
	mux.HandleFunc("POST /v1/media", s.auth(s.uploadMedia))
	mux.HandleFunc("GET /media/{name}", s.getMedia)
}

func (s *Server) auth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u, ok := s.userFromRequest(r)
		if !ok {
			webx.Fail(w, 401, "unauthorized", "请先登录")
			return
		}
		next(w, r.WithContext(context.WithValue(r.Context(), userKey{}, u)))
	}
}
func (s *Server) optionalAuth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if u, ok := s.userFromRequest(r); ok {
			r = r.WithContext(context.WithValue(r.Context(), userKey{}, u))
		}
		next(w, r)
	}
}
func userOfRequest(r *http.Request) (store.User, bool) {
	u, ok := r.Context().Value(userKey{}).(store.User)
	return u, ok
}

func (s *Server) signUser(id bson.ObjectID) string {
	exp := time.Now().Add(s.cfg.AuthTTL).Unix()
	payload := id.Hex() + "." + strconv.FormatInt(exp, 10)
	mac := hmac.New(sha256.New, s.cfg.SessionKey)
	_, _ = mac.Write([]byte(payload))
	return base64.RawURLEncoding.EncodeToString([]byte(payload)) + "." + hex.EncodeToString(mac.Sum(nil))
}
func (s *Server) userFromRequest(r *http.Request) (store.User, bool) {
	h := strings.TrimSpace(strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer "))
	parts := strings.Split(h, ".")
	if len(parts) != 2 {
		return store.User{}, false
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return store.User{}, false
	}
	payload := string(raw)
	p := strings.Split(payload, ".")
	if len(p) != 2 {
		return store.User{}, false
	}
	exp, err := strconv.ParseInt(p[1], 10, 64)
	if err != nil || time.Now().Unix() > exp {
		return store.User{}, false
	}
	mac := hmac.New(sha256.New, s.cfg.SessionKey)
	_, _ = mac.Write(raw)
	sig, err := hex.DecodeString(parts[1])
	if err != nil || !hmac.Equal(sig, mac.Sum(nil)) {
		return store.User{}, false
	}
	id, err := bson.ObjectIDFromHex(p[0])
	if err != nil {
		return store.User{}, false
	}
	u, err := s.st.UserByID(r.Context(), id)
	return u, err == nil
}

func (s *Server) wechatLogin(w http.ResponseWriter, r *http.Request) {
	if s.cfg.WeChatAppID == "" || s.cfg.WeChatSecret == "" {
		webx.Fail(w, 503, "wechat_not_configured", "服务端未配置微信登录：请填写 WECHAT_APP_ID/WECHAT_APP_SECRET；本地联调可开启 ENABLE_DEV_LOGIN 走 dev 登录")
		return
	}
	var req struct{ Code, Nickname, AvatarURL string }
	if !decode(w, r, &req, 8<<10) {
		return
	}
	q := url.Values{"appid": {s.cfg.WeChatAppID}, "secret": {s.cfg.WeChatSecret}, "js_code": {req.Code}, "grant_type": {"authorization_code"}}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	request, _ := http.NewRequestWithContext(ctx, http.MethodGet, "https://api.weixin.qq.com/sns/jscode2session?"+q.Encode(), nil)
	resp, err := http.DefaultClient.Do(request)
	if err != nil {
		webx.Fail(w, 502, "wechat_unavailable", "微信登录暂时不可用")
		return
	}
	defer resp.Body.Close()
	var wx struct {
		OpenID  string `json:"openid"`
		ErrCode int    `json:"errcode"`
		ErrMsg  string `json:"errmsg"`
	}
	if json.NewDecoder(resp.Body).Decode(&wx) != nil || wx.OpenID == "" {
		webx.Fail(w, 401, "wechat_login_failed", "微信登录凭证无效")
		return
	}
	u, err := s.st.UpsertUser(r.Context(), wx.OpenID, req.Nickname, req.AvatarURL)
	if err != nil {
		internal(w)
		return
	}
	webx.JSON(w, 200, map[string]any{"token": s.signUser(u.ID), "user": u})
}
func (s *Server) devLogin(w http.ResponseWriter, r *http.Request) {
	if !s.cfg.DevLogin {
		webx.Fail(w, 404, "no_route", "没有这个接口")
		return
	}
	var req struct{ OpenID, Nickname, AvatarURL string }
	if !decode(w, r, &req, 8<<10) {
		return
	}
	if strings.TrimSpace(req.OpenID) == "" {
		req.OpenID = "dev-user"
	}
	u, err := s.st.UpsertUser(r.Context(), "dev:"+req.OpenID, req.Nickname, req.AvatarURL)
	if err != nil {
		internal(w)
		return
	}
	webx.JSON(w, 200, map[string]any{"token": s.signUser(u.ID), "user": u})
}
func (s *Server) guestLogin(w http.ResponseWriter, r *http.Request) {
	var req struct {
		DeviceID string `json:"deviceId"`
	}
	if !decode(w, r, &req, 4<<10) {
		return
	}
	id := strings.TrimSpace(req.DeviceID)
	if len(id) < 16 || len(id) > 128 {
		webx.Fail(w, 422, "invalid_device_id", "deviceId 长度必须是 16—128 个字符")
		return
	}
	sum := sha256.Sum256([]byte(id))
	u, err := s.st.UpsertGuest(r.Context(), hex.EncodeToString(sum[:]))
	if err != nil {
		internal(w)
		return
	}
	webx.JSON(w, 200, map[string]any{"token": s.signUser(u.ID), "user": u})
}
func (s *Server) getMe(w http.ResponseWriter, r *http.Request) {
	u, _ := userOfRequest(r)
	webx.JSON(w, 200, u)
}
func (s *Server) updateMe(w http.ResponseWriter, r *http.Request) {
	u, _ := userOfRequest(r)
	var req struct{ Nickname, AvatarURL string }
	if !decode(w, r, &req, 8<<10) {
		return
	}
	u, err := s.st.UpdateUser(r.Context(), u.ID, strings.TrimSpace(req.Nickname), strings.TrimSpace(req.AvatarURL))
	if err != nil {
		internal(w)
		return
	}
	webx.JSON(w, 200, u)
}

type routeReq struct {
	Title, Description, RewardText, Mode, Visibility, City, PlaceName, CoverURL string
	Gameplay                                                                    int
	Center                                                                      store.GeoPoint
	Tags                                                                        []string
	AgreementAccepted                                                           bool
	Points                                                                      []store.RoutePoint
	SynthesisRules                                                              []store.SynthesisRule
}

func normalizeRoute(req *routeReq) {
	for i := range req.Points {
		p := &req.Points[i]
		p.PointType = strings.ToLower(strings.TrimSpace(p.PointType))
		if p.PointType == "" {
			// 老数据/老客户端没有 pointType：沿用原来的打卡 + 可选奖励
			p.PointType = "checkin"
		}
		if p.PointType == "physical" {
			p.RewardType = "physical"
			if strings.TrimSpace(p.ItemName) == "" {
				p.ItemName = "实物奖品"
			}
			p.ItemID = ""
			p.FragmentQty = 0
		}
	}
}

func validateRoute(req routeReq) error {
	req.Title = strings.TrimSpace(req.Title)
	if req.Title == "" || len([]rune(req.Title)) > 40 {
		return errors.New("路线名称必填且不能超过 40 字")
	}
	if len([]rune(req.RewardText)) > 40 {
		return errors.New("终点奖励不能超过 40 字")
	}
	if req.Gameplay < 1 || req.Gameplay > 4 {
		return errors.New("gameplay 必须是 1—4")
	}
	req.Mode = strings.ToLower(strings.TrimSpace(req.Mode))
	if req.Mode == "" {
		req.Mode = "sequential"
	}
	if req.Mode != "sequential" && req.Mode != "random" {
		req.Mode = "sequential"
	}
	if req.Visibility != "public" && req.Visibility != "private" {
		return errors.New("visibility 必须是 public 或 private")
	}
	if req.Gameplay == 3 && req.Visibility != "private" {
		return errors.New("多人轮换玩法只能设为 private")
	}
	if !req.AgreementAccepted {
		return errors.New("发布前必须同意安全协议")
	}
	if len(req.Points) < 1 || len(req.Points) > 50 {
		return errors.New("点位数量必须是 1—50")
	}
	seen := map[string]bool{}
	for i, p := range req.Points {
		if p.ID == "" || seen[p.ID] {
			return errors.New("点位 id 缺失或重复")
		}
		seen[p.ID] = true
		if p.Location.Latitude < -90 || p.Location.Latitude > 90 || p.Location.Longitude < -180 || p.Location.Longitude > 180 {
			return errors.New("第 " + strconv.Itoa(i+1) + " 个点坐标无效")
		}
		if p.PointType != "" && p.PointType != "checkin" && p.PointType != "physical" {
			return errors.New("点位完成方式只能是 checkin 或 physical")
		}
		if p.PointType == "physical" && (req.Gameplay == 2 || req.Gameplay == 4) {
			return errors.New("虚拟玩法不能设置实物点位")
		}
		// 参与规则：虚拟玩法(2/4) 只能自动发放 item/fragment/none；
		// 现场玩法(1/3) 额外允许 physical（打卡范围内 + 实物奖品现场领取）
		if (req.Gameplay == 2 || req.Gameplay == 4) && p.RewardType != "item" && p.RewardType != "fragment" && p.RewardType != "none" {
			return errors.New("虚拟玩法 rewardType 必须是 item、fragment 或 none")
		}
	}
	return nil
}
func randomCode() string {
	var b [6]byte
	_, _ = rand.Read(b[:])
	const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	for i := range b {
		b[i] = chars[int(b[i])%len(chars)]
	}
	return string(b[:])
}
func (s *Server) createRoute(w http.ResponseWriter, r *http.Request) {
	u, _ := userOfRequest(r)
	var req routeReq
	if !decode(w, r, &req, s.cfg.MaxPayload) {
		return
	}
	if req.Visibility == "public" {
		webx.Fail(w, 422, "public_routes_disabled", "目前只支持口令邀请路线")
		return
	}
	normalizeRoute(&req)
	if err := validateRoute(req); err != nil {
		webx.Fail(w, 422, "invalid_route", err.Error())
		return
	}
	if u.IsGuest {
		webx.Fail(w, 401, "login_required", "创建路线需要微信登录")
		return
	}
	publishKey := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if len(publishKey) > 128 {
		webx.Fail(w, 422, "invalid_publish_key", "发布请求标识过长")
		return
	}
	route := store.Route{PublishKey: publishKey, CreatorID: u.ID, ShareCode: randomCode(), Title: strings.TrimSpace(req.Title), Description: req.Description, RewardText: strings.TrimSpace(req.RewardText), Gameplay: req.Gameplay, Mode: req.Mode, Visibility: req.Visibility, City: req.City, PlaceName: req.PlaceName, Center: req.Center, CoverURL: req.CoverURL, Tags: req.Tags, AgreementAccepted: true, Points: req.Points, SynthesisRules: req.SynthesisRules}
	if req.Gameplay == 3 {
		route.CurrentHiderID = &u.ID
	}
	out, err := s.st.CreateRoute(r.Context(), route)
	if err != nil {
		internal(w)
		return
	}
	// 玩法3：发起人就是第一位藏宝人，先把创建者加入进度表，成员列表才不会漏掉他
	if req.Gameplay == 3 {
		if _, e := s.st.JoinRoute(r.Context(), u.ID, out.ID); e == nil {
			out.ParticipantCount = 1
		}
	}
	webx.JSON(w, 201, out)
}
func routeID(w http.ResponseWriter, r *http.Request) (bson.ObjectID, bool) {
	id, err := bson.ObjectIDFromHex(r.PathValue("id"))
	if err != nil {
		webx.Fail(w, 404, "not_found", "路线不存在")
		return bson.NilObjectID, false
	}
	return id, true
}
func (s *Server) canRead(ctx context.Context, r store.Route, u store.User, hasUser bool) bool {
	if r.Status != "published" {
		return false
	}
	if r.Visibility == "public" {
		return true
	}
	if !hasUser {
		return false
	}
	if r.CreatorID == u.ID {
		return true
	}
	// 私密路线允许已加入的成员读取，玩法3轮换/多设备续玩都依赖这个
	_, err := s.st.Progress(ctx, u.ID, r.ID)
	return err == nil
}
func (s *Server) getRoute(w http.ResponseWriter, rq *http.Request) {
	id, ok := routeID(w, rq)
	if !ok {
		return
	}
	r, err := s.st.RouteByID(rq.Context(), id)
	if err != nil {
		webx.Fail(w, 404, "not_found", "路线不存在")
		return
	}
	u, has := userOfRequest(rq)
	if r.Status != "published" && !(has && u.ID == r.CreatorID) {
		webx.Fail(w, 409, "route_unavailable", "路线正在审核或已停用")
		return
	}
	if r.Status == "published" && !s.canRead(rq.Context(), r, u, has) {
		webx.Fail(w, 403, "forbidden", "无权查看这条私密路线，请使用分享链接")
		return
	}
	webx.JSON(w, 200, r)
}
func (s *Server) getSharedRoute(w http.ResponseWriter, r *http.Request) {
	route, err := s.st.RouteByShareCode(r.Context(), strings.ToUpper(r.PathValue("code")))
	if err != nil {
		webx.Fail(w, 404, "not_found", "分享链接无效")
		return
	}
	webx.JSON(w, 200, route)
}
func (s *Server) listPublicRoutes(w http.ResponseWriter, r *http.Request) {
	webx.JSON(w, 200, map[string]any{"items": []store.Route{}, "total": 0})
}
func (s *Server) myRoutes(w http.ResponseWriter, r *http.Request) {
	u, _ := userOfRequest(r)
	s.listByFilter(w, r, bson.M{"creator_id": u.ID})
}
func (s *Server) myParticipations(w http.ResponseWriter, r *http.Request) {
	u, _ := userOfRequest(r)
	ids, err := s.st.ParticipatedRouteIDs(r.Context(), u.ID)
	if err != nil {
		internal(w)
		return
	}
	s.listByIDs(w, r, ids)
}
func (s *Server) updateRoute(w http.ResponseWriter, r *http.Request) {
	id, ok := routeID(w, r)
	if !ok {
		return
	}
	u, _ := userOfRequest(r)
	var req routeReq
	if !decode(w, r, &req, s.cfg.MaxPayload) {
		return
	}
	if req.Visibility == "public" {
		webx.Fail(w, 422, "public_routes_disabled", "目前只支持口令邀请路线")
		return
	}
	normalizeRoute(&req)
	if err := validateRoute(req); err != nil {
		webx.Fail(w, 422, "invalid_route", err.Error())
		return
	}
	set := bson.M{"title": strings.TrimSpace(req.Title), "description": req.Description, "reward_text": strings.TrimSpace(req.RewardText), "gameplay": req.Gameplay, "mode": req.Mode, "visibility": req.Visibility, "city": req.City, "place_name": req.PlaceName, "center": req.Center, "cover_url": req.CoverURL, "tags": req.Tags, "agreement_accepted": true, "points": req.Points, "synthesis_rules": req.SynthesisRules}
	out, err := s.st.UpdateRoute(r.Context(), id, u.ID, set)
	if err != nil {
		webx.Fail(w, 404, "not_found", "路线不存在或不属于你")
		return
	}
	webx.JSON(w, 200, out)
}

// regenerateShareCode 换一个 6 位口令；新口令与现有路线冲突时重试。
func (s *Server) regenerateShareCode(w http.ResponseWriter, r *http.Request) {
	id, ok := routeID(w, r)
	if !ok {
		return
	}
	u, _ := userOfRequest(r)
	route, err := s.st.RouteByID(r.Context(), id)
	if err != nil {
		webx.Fail(w, 404, "not_found", "路线不存在")
		return
	}
	if route.CreatorID != u.ID {
		webx.Fail(w, 403, "forbidden", "只有路线创建者可以更换口令")
		return
	}
	for i := 0; i < 10; i++ {
		code := randomCode()
		if _, err := s.st.RouteByShareCode(r.Context(), code); !errors.Is(err, store.ErrNotFound) {
			continue
		}
		out, err := s.st.UpdateRoute(r.Context(), id, u.ID, bson.M{"share_code": code})
		if err == nil {
			webx.JSON(w, 200, out)
			return
		}
		if !mongo.IsDuplicateKeyError(err) {
			webx.Fail(w, 500, "internal", "更换口令失败")
			return
		}
	}
	webx.Fail(w, 500, "internal", "生成新口令失败，请重试")
}

func (s *Server) deleteRoute(w http.ResponseWriter, r *http.Request) {
	id, ok := routeID(w, r)
	if !ok {
		return
	}
	u, _ := userOfRequest(r)
	if err := s.st.DeleteRoute(r.Context(), id, u.ID); err != nil {
		webx.Fail(w, 404, "not_found", "路线不存在或不属于你")
		return
	}
	webx.JSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) getProgress(w http.ResponseWriter, r *http.Request) {
	id, ok := routeID(w, r)
	if !ok {
		return
	}
	u, _ := userOfRequest(r)
	p, err := s.st.Progress(r.Context(), u.ID, id)
	if errors.Is(err, store.ErrNotFound) {
		webx.JSON(w, 200, map[string]any{"routeId": id.Hex(), "completedPointIds": []string{}})
		return
	}
	if err != nil {
		internal(w)
		return
	}
	if err := s.st.SettleRandomAward(r.Context(), p); err != nil {
		internal(w)
		return
	}
	webx.JSON(w, 200, p)
}
func (s *Server) joinRoute(w http.ResponseWriter, r *http.Request) {
	id, ok := routeID(w, r)
	if !ok {
		return
	}
	u, _ := userOfRequest(r)
	route, err := s.st.RouteByID(r.Context(), id)
	if err == nil && route.Status != "published" {
		webx.Fail(w, 409, "route_unavailable", "路线正在审核或已停用")
		return
	}
	if err != nil {
		webx.Fail(w, 404, "not_found", "路线不存在")
		return
	}
	p, err := s.st.JoinRoute(r.Context(), u.ID, id)
	if err != nil {
		internal(w)
		return
	}
	webx.JSON(w, 200, p)
}
func (s *Server) participants(w http.ResponseWriter, r *http.Request) {
	id, ok := routeID(w, r)
	if !ok {
		return
	}
	u, _ := userOfRequest(r)
	route, err := s.st.RouteByID(r.Context(), id)
	if err != nil {
		webx.Fail(w, 404, "not_found", "路线不存在")
		return
	}
	if route.Gameplay != 3 {
		webx.Fail(w, 403, "forbidden", "只有组队玩法可以查看成员")
		return
	}
	allowed := route.CreatorID == u.ID || (route.CurrentHiderID != nil && *route.CurrentHiderID == u.ID)
	if !allowed {
		// 普通队员也能看到队伍名单，轮换面板/成员昵称依赖这个
		if _, err := s.st.Progress(r.Context(), u.ID, id); err == nil {
			allowed = true
		}
	}
	if !allowed {
		webx.Fail(w, 403, "forbidden", "请先加入这条队伍路线")
		return
	}
	items, err := s.st.Participants(r.Context(), id)
	if err != nil {
		internal(w)
		return
	}
	webx.JSON(w, 200, map[string]any{"items": items})
}
func (s *Server) rotateHider(w http.ResponseWriter, r *http.Request) {
	id, ok := routeID(w, r)
	if !ok {
		return
	}
	u, _ := userOfRequest(r)
	var req struct {
		NextUserID string `json:"nextUserId"`
	}
	if !decode(w, r, &req, 4<<10) {
		return
	}
	next, err := bson.ObjectIDFromHex(req.NextUserID)
	if err != nil {
		webx.Fail(w, 422, "invalid_user", "nextUserId 无效")
		return
	}
	if _, err = s.st.Progress(r.Context(), next, id); err != nil {
		webx.Fail(w, 422, "not_participant", "下一位用户尚未加入队伍")
		return
	}
	route, err := s.st.RotateHider(r.Context(), id, u.ID, next)
	if err != nil {
		webx.Fail(w, 403, "forbidden", "只有发起人或当前藏宝人可以轮换")
		return
	}
	webx.JSON(w, 200, route)
}
func distanceMeters(a, b store.GeoPoint) float64 {
	const radius = 6371000.
	lat1 := a.Latitude * math.Pi / 180
	lat2 := b.Latitude * math.Pi / 180
	dlat := (b.Latitude - a.Latitude) * math.Pi / 180
	dlon := (b.Longitude - a.Longitude) * math.Pi / 180
	x := math.Sin(dlat/2)*math.Sin(dlat/2) + math.Cos(lat1)*math.Cos(lat2)*math.Sin(dlon/2)*math.Sin(dlon/2)
	return radius * 2 * math.Atan2(math.Sqrt(x), math.Sqrt(1-x))
}

// Match the mini program's FNV-1a over the ASCII route and user ObjectIDs.
func assignedRandomPoint(route store.Route, user bson.ObjectID) string {
	points := append([]store.RoutePoint(nil), route.Points...)
	if len(points) == 0 {
		return ""
	}
	sort.SliceStable(points, func(i, j int) bool { return points[i].Order < points[j].Order })
	h := fnv.New32a()
	_, _ = h.Write([]byte(route.ID.Hex() + ":" + user.Hex()))
	return points[h.Sum32()%uint32(len(points))].ID
}

func (s *Server) checkIn(w http.ResponseWriter, r *http.Request) {
	id, ok := routeID(w, r)
	if !ok {
		return
	}
	u, _ := userOfRequest(r)
	route, err := s.st.RouteByID(r.Context(), id)
	if err == nil && route.Status != "published" {
		webx.Fail(w, 409, "route_unavailable", "路线正在审核或已停用")
		return
	}
	if err != nil {
		webx.Fail(w, 404, "not_found", "路线不存在")
		return
	}
	var req struct{ Latitude, Longitude, Accuracy float64 }
	if !decode(w, r, &req, 4<<10) {
		return
	}
	var point *store.RoutePoint
	for i := range route.Points {
		if route.Points[i].ID == r.PathValue("pointId") {
			point = &route.Points[i]
			break
		}
	}
	if point == nil {
		webx.Fail(w, 404, "not_found", "点位不存在")
		return
	}
	if route.Mode == "random" && assignedRandomPoint(route, u.ID) != point.ID {
		webx.Fail(w, 409, "wrong_point", "路线已更新，请重新打开并前往分配的藏宝点")
		return
	}
	if _, err := s.st.JoinRoute(r.Context(), u.ID, id); err != nil {
		internal(w)
		return
	}
	d := 0.0
	// 实物点靠“找到实物”确认，不做 20 米距离校验；打卡点沿用原规则
	if point.PointType != "physical" {
		d = distanceMeters(store.GeoPoint{Latitude: req.Latitude, Longitude: req.Longitude}, point.Location)
		threshold := 20.
		if req.Accuracy > 20 && req.Accuracy <= 100 {
			threshold = req.Accuracy
		}
		if d > threshold {
			webx.JSON(w, 422, map[string]any{"error": map[string]any{"code": "too_far", "message": "距离点位太远", "distanceMeters": math.Round(d), "allowedMeters": math.Round(threshold)}})
			return
		}
	}
	p, complete, err := s.st.CheckIn(r.Context(), u.ID, route, *point)
	if errors.Is(err, store.ErrDifferentPoint) {
		webx.Fail(w, 409, "already_completed", "本次随机寻宝已经完成")
		return
	}
	if err != nil {
		internal(w)
		return
	}
	if route.Mode != "random" && point.RewardType == "item" {
		_ = s.st.AddInventory(r.Context(), u.ID, point.ItemID, point.ItemName, "item", maxInt(point.FragmentQty, 1))
	}
	if route.Mode != "random" && point.RewardType == "fragment" {
		_ = s.st.AddInventory(r.Context(), u.ID, point.ItemID, point.ItemName, "fragment", maxInt(point.FragmentQty, 1))
	}
	// 显式奖励结构：fragment/item=自动发放；physical=实物奖品（现场领取，不进虚拟背包）
	reward := map[string]any{"type": point.RewardType, "name": point.ItemName}
	if point.RewardType == "physical" {
		reward["hint"] = "实物奖品请到现场领取"
	}
	webx.JSON(w, 200, map[string]any{"ok": true, "distanceMeters": math.Round(d), "pointType": point.PointType, "progress": p, "routeCompleted": complete, "reward": reward})
}

func (s *Server) favorite(w http.ResponseWriter, r *http.Request)   { s.setFavorite(w, r, true) }
func (s *Server) unfavorite(w http.ResponseWriter, r *http.Request) { s.setFavorite(w, r, false) }
func (s *Server) setFavorite(w http.ResponseWriter, r *http.Request, on bool) {
	id, ok := routeID(w, r)
	if !ok {
		return
	}
	u, _ := userOfRequest(r)
	if on {
		route, err := s.st.RouteByID(r.Context(), id)
		if err != nil && !errors.Is(err, store.ErrNotFound) {
			internal(w)
			return
		}
		if err != nil || !s.canRead(r.Context(), route, u, true) {
			webx.Fail(w, 404, "not_found", "路线不可查看")
			return
		}
	}
	if err := s.st.SetFavorite(r.Context(), u.ID, id, on); err != nil {
		internal(w)
		return
	}
	webx.JSON(w, 200, map[string]any{"favorited": on})
}
func (s *Server) myFavorites(w http.ResponseWriter, r *http.Request) {
	u, _ := userOfRequest(r)
	ids, err := s.st.FavoriteRouteIDs(r.Context(), u.ID)
	if err != nil {
		internal(w)
		return
	}
	if len(ids) == 0 {
		s.listByIDs(w, r, ids)
		return
	}
	joined, err := s.st.ParticipatedRouteIDs(r.Context(), u.ID)
	if err != nil {
		internal(w)
		return
	}
	visible := bson.A{bson.M{"visibility": "public"}, bson.M{"creator_id": u.ID}}
	if len(joined) > 0 {
		visible = append(visible, bson.M{"_id": bson.M{"$in": joined}})
	}
	s.listByFilter(w, r, bson.M{"_id": bson.M{"$in": ids}, "status": "published", "$or": visible})
}
func (s *Server) inventory(w http.ResponseWriter, r *http.Request) {
	u, _ := userOfRequest(r)
	items, err := s.st.Inventory(r.Context(), u.ID)
	if err != nil {
		internal(w)
		return
	}
	webx.JSON(w, 200, map[string]any{"items": items})
}
func (s *Server) synthesize(w http.ResponseWriter, r *http.Request) {
	u, _ := userOfRequest(r)
	var req struct{ RouteID, TargetItemID string }
	if !decode(w, r, &req, 4<<10) {
		return
	}
	rid, err := bson.ObjectIDFromHex(req.RouteID)
	if err != nil {
		webx.Fail(w, 422, "invalid_route", "routeId 无效")
		return
	}
	route, err := s.st.RouteByID(r.Context(), rid)
	if err != nil {
		webx.Fail(w, 404, "not_found", "路线不存在")
		return
	}
	var rule *store.SynthesisRule
	for i := range route.SynthesisRules {
		if route.SynthesisRules[i].TargetItemID == req.TargetItemID {
			rule = &route.SynthesisRules[i]
			break
		}
	}
	if rule == nil {
		webx.Fail(w, 404, "rule_not_found", "合成规则不存在")
		return
	}
	item, err := s.st.Synthesize(r.Context(), u.ID, *rule)
	if errors.Is(err, store.ErrNotFound) {
		webx.Fail(w, 422, "not_enough_fragments", "碎片不足")
		return
	}
	if err != nil {
		internal(w)
		return
	}
	webx.JSON(w, 200, item)
}
func (s *Server) reportRoute(w http.ResponseWriter, r *http.Request) {
	id, ok := routeID(w, r)
	if !ok {
		return
	}
	u, _ := userOfRequest(r)
	var req struct{ Reason, Detail string }
	if !decode(w, r, &req, 8<<10) {
		return
	}
	if strings.TrimSpace(req.Reason) == "" {
		webx.Fail(w, 422, "reason_required", "请选择举报原因")
		return
	}
	out, err := s.st.AddReport(r.Context(), store.Report{ReporterID: u.ID, RouteID: id, Reason: req.Reason, Detail: req.Detail})
	if err != nil {
		internal(w)
		return
	}
	webx.JSON(w, 201, out)
}
func (s *Server) posterSpec(w http.ResponseWriter, r *http.Request) {
	id, ok := routeID(w, r)
	if !ok {
		return
	}
	u, _ := userOfRequest(r)
	route, err := s.st.RouteByID(r.Context(), id)
	if err != nil {
		webx.Fail(w, 404, "not_found", "路线不存在")
		return
	}
	p, err := s.st.Progress(r.Context(), u.ID, id)
	if err != nil {
		webx.Fail(w, 422, "not_started", "尚未参与这条路线")
		return
	}
	var req struct {
		ImageURL string `json:"imageUrl"`
		Template string `json:"template"`
	}
	_ = json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10)).Decode(&req)
	if req.Template == "" {
		req.Template = "route-achievement-v1"
	}
	var saved any
	if req.ImageURL != "" {
		poster, saveErr := s.st.AddPoster(r.Context(), store.Poster{UserID: u.ID, RouteID: route.ID, ImageURL: req.ImageURL, Template: req.Template})
		if saveErr != nil {
			internal(w)
			return
		}
		saved = poster
	}
	webx.JSON(w, 200, map[string]any{"template": req.Template, "poster": saved, "route": map[string]any{"id": route.ID, "title": route.Title, "coverUrl": route.CoverURL, "placeName": route.PlaceName, "pointCount": len(route.Points)}, "user": map[string]any{"nickname": u.Nickname, "avatarUrl": u.AvatarURL}, "achievement": map[string]any{"completed": len(p.CompletedPoint), "total": len(route.Points), "completedAt": p.CompletedAt}, "miniProgram": map[string]any{"page": "pages/home/index", "scene": "code=" + route.ShareCode}})
}

func (s *Server) wechatAccessToken(ctx context.Context) (string, error) {
	s.wxMu.Lock()
	defer s.wxMu.Unlock()
	if s.wxToken != "" && time.Now().Before(s.wxTokenExpires) {
		return s.wxToken, nil
	}
	if s.cfg.WeChatAppID == "" || s.cfg.WeChatSecret == "" {
		return "", errors.New("wechat credentials not configured")
	}
	q := url.Values{"grant_type": {"client_credential"}, "appid": {s.cfg.WeChatAppID}, "secret": {s.cfg.WeChatSecret}}
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, "https://api.weixin.qq.com/cgi-bin/token?"+q.Encode(), nil)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	var out struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int    `json:"expires_in"`
		ErrCode     int    `json:"errcode"`
		ErrMsg      string `json:"errmsg"`
	}
	if err = json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&out); err != nil {
		return "", err
	}
	if out.AccessToken == "" {
		return "", fmt.Errorf("wechat token error %d: %s", out.ErrCode, out.ErrMsg)
	}
	ttl := time.Duration(out.ExpiresIn-300) * time.Second
	if ttl <= 0 {
		ttl = 90 * time.Minute
	}
	s.wxToken = out.AccessToken
	s.wxTokenExpires = time.Now().Add(ttl)
	return out.AccessToken, nil
}

func (s *Server) miniProgramCode(w http.ResponseWriter, r *http.Request) {
	id, ok := routeID(w, r)
	if !ok {
		return
	}
	u, _ := userOfRequest(r)
	route, err := s.st.RouteByID(r.Context(), id)
	if err != nil {
		webx.Fail(w, 404, "not_found", "路线不存在")
		return
	}
	allowed := route.Visibility == "public" || route.CreatorID == u.ID
	if !allowed {
		_, err = s.st.Progress(r.Context(), u.ID, id)
		allowed = err == nil
	}
	if !allowed {
		webx.Fail(w, 403, "forbidden", "请先加入这条私密路线")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()
	token, err := s.wechatAccessToken(ctx)
	if err != nil {
		webx.Fail(w, 502, "wechat_unavailable", "获取微信小程序码失败")
		return
	}
	body, _ := json.Marshal(map[string]any{"scene": "code=" + route.ShareCode, "page": "pages/home/index", "check_path": false, "env_version": s.cfg.WeChatEnv, "width": 430})
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, "https://api.weixin.qq.com/wxa/getwxacodeunlimit?access_token="+url.QueryEscape(token), bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		webx.Fail(w, 502, "wechat_unavailable", "生成微信小程序码失败")
		return
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, 3<<20))
	if err != nil {
		webx.Fail(w, 502, "wechat_unavailable", "读取微信小程序码失败")
		return
	}
	if strings.Contains(resp.Header.Get("Content-Type"), "json") || len(data) < 100 {
		var wxErr struct {
			ErrCode int    `json:"errcode"`
			ErrMsg  string `json:"errmsg"`
		}
		_ = json.Unmarshal(data, &wxErr)
		webx.Fail(w, 502, "wechat_qrcode_failed", fmt.Sprintf("微信小程序码生成失败（%d）", wxErr.ErrCode))
		return
	}
	w.Header().Set("Content-Type", "image/png")
	w.Header().Set("Cache-Control", "private, max-age=3600")
	w.WriteHeader(200)
	_, _ = w.Write(data)
}

func (s *Server) posters(w http.ResponseWriter, r *http.Request) {
	u, _ := userOfRequest(r)
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	size, _ := strconv.Atoi(r.URL.Query().Get("size"))
	items, total, err := s.st.Posters(r.Context(), u.ID, page, size)
	if err != nil {
		internal(w)
		return
	}
	webx.JSON(w, 200, map[string]any{"items": items, "total": total, "page": maxInt(page, 1), "size": normalizedSize(size)})
}
func (s *Server) getWorld(w http.ResponseWriter, r *http.Request) {
	u, _ := userOfRequest(r)
	world, err := s.st.World(r.Context(), u.ID)
	if errors.Is(err, store.ErrNotFound) {
		webx.JSON(w, 200, store.World{Items: []store.WorldItem{}})
		return
	}
	if err != nil {
		internal(w)
		return
	}
	webx.JSON(w, 200, world)
}
func (s *Server) saveWorld(w http.ResponseWriter, r *http.Request) {
	u, _ := userOfRequest(r)
	var req struct {
		Background string            `json:"background"`
		Items      []store.WorldItem `json:"items"`
	}
	if !decode(w, r, &req, 64<<10) {
		return
	}
	if len(req.Items) > 200 {
		webx.Fail(w, 422, "too_many_items", "最多摆放 200 个道具")
		return
	}
	world, err := s.st.SaveWorld(r.Context(), store.World{UserID: u.ID, Background: req.Background, Items: req.Items})
	if err != nil {
		internal(w)
		return
	}
	webx.JSON(w, 200, world)
}

func (s *Server) uploadMedia(w http.ResponseWriter, r *http.Request) {
	name, mime, ok := media.Save(w, r, s.cfg.MediaDir)
	if !ok {
		return
	}
	webx.JSON(w, 201, map[string]any{"url": "/media/" + name, "name": name, "contentType": mime})
}
func (s *Server) getMedia(w http.ResponseWriter, r *http.Request) {
	media.Serve(w, r, s.cfg.MediaDir)
}

// listBanners 公开轮播图：运营后台配置、仅返回已上架，按排序值升序。
// 无需登录，首页首屏即可请求；imageUrl 为相对地址时前端需拼上 API 域名。
func (s *Server) listBanners(w http.ResponseWriter, r *http.Request) {
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if limit <= 0 {
		limit = 10
	}
	if limit > 20 {
		limit = 20
	}
	items, err := s.st.PublicBanners(r.Context(), limit)
	if err != nil {
		internal(w)
		return
	}
	webx.JSON(w, 200, map[string]any{"items": items, "total": len(items)})
}

func (s *Server) listByFilter(w http.ResponseWriter, r *http.Request, f bson.M) {
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	size, _ := strconv.Atoi(r.URL.Query().Get("size"))
	items, total, err := s.st.ListRoutes(r.Context(), f, page, size)
	if err != nil {
		internal(w)
		return
	}
	webx.JSON(w, 200, map[string]any{"items": items, "total": total, "page": maxInt(page, 1), "size": normalizedSize(size)})
}
func (s *Server) listByIDs(w http.ResponseWriter, r *http.Request, ids []bson.ObjectID) {
	if len(ids) == 0 {
		webx.JSON(w, 200, map[string]any{"items": []store.Route{}, "total": 0})
		return
	}
	s.listByFilter(w, r, bson.M{"_id": bson.M{"$in": ids}})
}
func decode(w http.ResponseWriter, r *http.Request, out any, max int64) bool {
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, max))
	dec.DisallowUnknownFields()
	if err := dec.Decode(out); err != nil {
		webx.Fail(w, 400, "bad_json", "请求 JSON 格式不正确: "+err.Error())
		return false
	}
	return true
}
func internal(w http.ResponseWriter) {
	webx.Fail(w, 500, "internal", "服务端错误，请稍后再试")
}
func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}
func normalizedSize(v int) int {
	if v < 1 || v > 50 {
		return 20
	}
	return v
}
