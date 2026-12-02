package admin

import (
	"embed"
	"encoding/json"
	"io/fs"
	"net/http"
	"strconv"
	"strings"
	"time"

	"cangbaojia/backend/internal/config"
	"cangbaojia/backend/internal/store"
	"cangbaojia/backend/internal/webx"
	"go.mongodb.org/mongo-driver/v2/bson"
	"golang.org/x/crypto/bcrypt"
)

//go:embed web
var uiFS embed.FS

type Admin struct {
	cfg      config.Config
	st       *store.Store
	lim      *webx.Limiter
	passHash []byte
	ui       http.Handler
}

func New(cfg config.Config, st *store.Store, lim *webx.Limiter) (*Admin, error) {
	var hash []byte
	switch {
	case cfg.AdminHash != "":
		hash = []byte(cfg.AdminHash)
	case cfg.AdminPass != "":
		h, err := bcrypt.GenerateFromPassword([]byte(cfg.AdminPass), bcrypt.DefaultCost)
		if err != nil {
			return nil, err
		}
		hash = h
	}
	sub, err := fs.Sub(uiFS, "web")
	if err != nil {
		return nil, err
	}
	return &Admin{cfg: cfg, st: st, lim: lim, passHash: hash, ui: http.FileServer(http.FS(sub))}, nil
}

func (a *Admin) Register(mux *http.ServeMux) {
	ui := http.StripPrefix("/admin", a.ui)
	mux.Handle("GET /admin/", ui)
	mux.Handle("GET /admin/{file}", ui)
	mux.HandleFunc("POST /admin/api/login", a.login)
	mux.HandleFunc("POST /admin/api/logout", a.logout)
	mux.HandleFunc("GET /admin/api/session", a.session)
	mux.HandleFunc("GET /admin/api/logs", a.authed(a.logs))
	mux.HandleFunc("GET /admin/api/stats", a.authed(a.routeStats))
	mux.HandleFunc("GET /admin/api/routes", a.authed(a.routes))
	mux.HandleFunc("GET /admin/api/routes/{id}", a.authed(a.routeDetail))
	mux.HandleFunc("PATCH /admin/api/routes/{id}/status", a.authed(a.routeStatus))
	mux.HandleFunc("GET /admin/api/reports", a.authed(a.reports))
	mux.HandleFunc("PATCH /admin/api/reports/{id}", a.authed(a.reportStatus))
	mux.HandleFunc("GET /admin/api/users", a.authed(a.users))
	mux.HandleFunc("GET /admin/api/users/{id}", a.authed(a.userDetail))
	mux.HandleFunc("GET /admin/api/banners", a.authed(a.banners))
	mux.HandleFunc("POST /admin/api/banners", a.authed(a.createBanner))
	mux.HandleFunc("POST /admin/api/banners/upload", a.authed(a.uploadBanner))
	mux.HandleFunc("PATCH /admin/api/banners/{id}", a.authed(a.updateBanner))
	mux.HandleFunc("DELETE /admin/api/banners/{id}", a.authed(a.deleteBanner))
	mux.HandleFunc("PUT /admin/api/banners/order", a.authed(a.reorderBanners))
}

func (a *Admin) users(w http.ResponseWriter, r *http.Request) {
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	size, _ := strconv.Atoi(r.URL.Query().Get("size"))
	items, total, err := a.st.ListUsers(r.Context(), strings.TrimSpace(r.URL.Query().Get("q")), page, size)
	if err != nil {
		webx.Fail(w, 500, "internal", err.Error())
		return
	}
	webx.JSON(w, 200, map[string]any{"items": items, "total": total, "page": max(page, 1)})
}
func (a *Admin) userDetail(w http.ResponseWriter, r *http.Request) {
	id, err := bson.ObjectIDFromHex(r.PathValue("id"))
	if err != nil {
		webx.Fail(w, 404, "not_found", "用户不存在")
		return
	}
	out, err := a.st.UserAdminDetail(r.Context(), id)
	if err != nil {
		webx.Fail(w, 404, "not_found", "用户不存在")
		return
	}
	webx.JSON(w, 200, out)
}

func (a *Admin) routeStats(w http.ResponseWriter, r *http.Request) {
	stats, err := a.st.RouteStats(r.Context())
	if err != nil {
		webx.Fail(w, 500, "internal", err.Error())
		return
	}
	recent, _, err := a.st.ListRoutes(r.Context(), bson.M{}, 1, 5)
	if err != nil {
		webx.Fail(w, 500, "internal", err.Error())
		return
	}
	webx.JSON(w, 200, map[string]any{"stats": stats, "recent": recent})
}
func (a *Admin) routeDetail(w http.ResponseWriter, r *http.Request) {
	id, err := bson.ObjectIDFromHex(r.PathValue("id"))
	if err != nil {
		webx.Fail(w, 404, "not_found", "路线不存在")
		return
	}
	route, err := a.st.RouteByID(r.Context(), id)
	if err != nil {
		webx.Fail(w, 404, "not_found", "路线不存在")
		return
	}
	webx.JSON(w, 200, route)
}

func (a *Admin) routes(w http.ResponseWriter, r *http.Request) {
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	size, _ := strconv.Atoi(r.URL.Query().Get("size"))
	filter := bson.M{}
	if v := r.URL.Query().Get("visibility"); v != "" {
		filter["visibility"] = v
	}
	if v := r.URL.Query().Get("status"); v != "" {
		filter["status"] = v
	}
	if q := strings.TrimSpace(r.URL.Query().Get("q")); q != "" {
		filter["$or"] = []bson.M{{"title": bson.M{"$regex": q, "$options": "i"}}, {"share_code": bson.M{"$regex": strings.ToUpper(q)}}}
	}
	items, total, err := a.st.ListRoutes(r.Context(), filter, page, size)
	if err != nil {
		webx.Fail(w, 500, "internal", err.Error())
		return
	}
	webx.JSON(w, 200, map[string]any{"items": items, "total": total, "page": max(page, 1)})
}

func (a *Admin) routeStatus(w http.ResponseWriter, r *http.Request) {
	id, err := bson.ObjectIDFromHex(r.PathValue("id"))
	if err != nil {
		webx.Fail(w, 404, "not_found", "路线不存在")
		return
	}
	var req struct {
		Status     string    `json:"status"`
		ReviewedAt time.Time `json:"reviewedAt"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&req) != nil || (req.Status != "published" && req.Status != "offline") {
		webx.Fail(w, 422, "bad_status", "status 必须是 published 或 offline")
		return
	}
	if req.Status == "published" && req.ReviewedAt.IsZero() {
		webx.Fail(w, 422, "review_required", "请打开路线详情后确认上架")
		return
	}
	route, err := a.st.ModerateRoute(r.Context(), id, req.Status, req.ReviewedAt)
	if err != nil {
		webx.Fail(w, 409, "route_changed", "路线已变更，请重新打开详情")
		return
	}
	a.st.Log(r.Context(), store.LogEntry{User: userOf(r), Action: "moderate_route", Code: id.Hex(), Detail: req.Status, IP: webx.ClientIP(r, a.cfg.TrustProxy)})
	webx.JSON(w, 200, route)
}

func (a *Admin) reports(w http.ResponseWriter, r *http.Request) {
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	size, _ := strconv.Atoi(r.URL.Query().Get("size"))
	items, total, err := a.st.Reports(r.Context(), r.URL.Query().Get("status"), page, size)
	if err != nil {
		webx.Fail(w, 500, "internal", err.Error())
		return
	}
	webx.JSON(w, 200, map[string]any{"items": items, "total": total, "page": max(page, 1)})
}

func (a *Admin) reportStatus(w http.ResponseWriter, r *http.Request) {
	id, err := bson.ObjectIDFromHex(r.PathValue("id"))
	if err != nil {
		webx.Fail(w, 404, "not_found", "举报不存在")
		return
	}
	var req struct {
		Status string `json:"status"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&req) != nil || (req.Status != "resolved" && req.Status != "rejected") {
		webx.Fail(w, 422, "bad_status", "status 必须是 resolved 或 rejected")
		return
	}
	if err := a.st.ResolveReport(r.Context(), id, req.Status); err != nil {
		webx.Fail(w, 404, "not_found", "举报不存在")
		return
	}
	a.st.Log(r.Context(), store.LogEntry{User: userOf(r), Action: "resolve_report", Code: id.Hex(), Detail: req.Status, IP: webx.ClientIP(r, a.cfg.TrustProxy)})
	webx.JSON(w, 200, map[string]any{"ok": true})
}

/* ---------------- 登录 ---------------- */

func (a *Admin) login(w http.ResponseWriter, r *http.Request) {
	ip := webx.ClientIP(r, a.cfg.TrustProxy)
	if !a.lim.Allow("login:"+ip, a.cfg.LoginRPM) {
		webx.Fail(w, http.StatusTooManyRequests, "rate_limited", "尝试太频繁，一分钟后再试")
		return
	}
	if len(a.passHash) == 0 {
		webx.Fail(w, http.StatusServiceUnavailable, "no_password", "服务端没有配置后台密码")
		return
	}
	var req struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4<<10)).Decode(&req); err != nil {
		webx.Fail(w, http.StatusBadRequest, "bad_json", "请求格式不对")
		return
	}
	if req.Username != a.cfg.AdminUser ||
		bcrypt.CompareHashAndPassword(a.passHash, []byte(req.Password)) != nil {
		a.st.Log(r.Context(), store.LogEntry{User: req.Username, Action: "login_failed", IP: ip})
		webx.Fail(w, http.StatusUnauthorized, "bad_credentials", "账号或密码不对")
		return
	}
	a.setCookie(w, req.Username)
	a.st.Log(r.Context(), store.LogEntry{User: req.Username, Action: "login", IP: ip})
	webx.JSON(w, http.StatusOK, map[string]any{"ok": true, "user": req.Username})
}

func (a *Admin) logout(w http.ResponseWriter, r *http.Request) {
	if user, ok := a.currentUser(r); ok {
		a.st.Log(r.Context(), store.LogEntry{User: user, Action: "logout", IP: webx.ClientIP(r, a.cfg.TrustProxy)})
	}
	a.clearCookie(w)
	webx.JSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (a *Admin) session(w http.ResponseWriter, r *http.Request) {
	user, ok := a.currentUser(r)
	if !ok {
		webx.Fail(w, http.StatusUnauthorized, "unauthorized", "未登录")
		return
	}
	webx.JSON(w, http.StatusOK, map[string]any{"user": user})
}

/* ---------------- 鉴权与 CSRF ---------------- */

func (a *Admin) authed(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		user, ok := a.currentUser(r)
		if !ok {
			webx.Fail(w, http.StatusUnauthorized, "unauthorized", "登录已过期，请重新登录")
			return
		}
		// 写操作要求自定义头，挡住跨站表单
		if r.Method != http.MethodGet && r.Header.Get("X-CBJ-Admin") != "1" {
			webx.Fail(w, http.StatusForbidden, "csrf", "缺少请求头")
			return
		}
		r = r.WithContext(contextWithUser(r.Context(), user))
		next(w, r)
	}
}

func (a *Admin) logs(w http.ResponseWriter, r *http.Request) {
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	items, err := a.st.Logs(r.Context(), limit)
	if err != nil {
		webx.Fail(w, http.StatusInternalServerError, "internal", err.Error())
		return
	}
	webx.JSON(w, http.StatusOK, map[string]any{"items": items})
}

func max(a, b int) int {
	if a > b {
		return a
	}
	return b
}
