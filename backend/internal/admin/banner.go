package admin

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"

	"cangbaojia/backend/internal/media"
	"cangbaojia/backend/internal/store"
	"cangbaojia/backend/internal/webx"
	"go.mongodb.org/mongo-driver/v2/bson"
)

// 首页轮播最多 30 张，够运营排期，也避免首屏一次拉太多图。
const maxBanners = 30

// bannerBody 新增/修改共用；指针用来区分「没传」和「传了空值」。
type bannerBody struct {
	Title     *string `json:"title"`
	ImageURL  *string `json:"imageUrl"`
	LinkType  *string `json:"linkType"`
	LinkValue *string `json:"linkValue"`
	Sort      *int    `json:"sort"`
	Status    *string `json:"status"`
}

func (a *Admin) banners(w http.ResponseWriter, r *http.Request) {
	items, err := a.st.ListBanners(r.Context())
	if err != nil {
		webx.Fail(w, 500, "internal", err.Error())
		return
	}
	webx.JSON(w, 200, map[string]any{"items": items, "total": len(items)})
}

func (a *Admin) uploadBanner(w http.ResponseWriter, r *http.Request) {
	name, mime, ok := media.Save(w, r, a.cfg.MediaDir)
	if !ok {
		return
	}
	a.st.Log(r.Context(), store.LogEntry{User: userOf(r), Action: "banner_upload", Code: name, IP: webx.ClientIP(r, a.cfg.TrustProxy)})
	webx.JSON(w, 201, map[string]any{"url": "/media/" + name, "name": name, "contentType": mime})
}

func (a *Admin) createBanner(w http.ResponseWriter, r *http.Request) {
	req, ok := decodeBanner(w, r)
	if !ok {
		return
	}
	items, err := a.st.ListBanners(r.Context())
	if err != nil {
		webx.Fail(w, 500, "internal", err.Error())
		return
	}
	if len(items) >= maxBanners {
		webx.Fail(w, 422, "too_many_banners", "最多只能配置 30 张轮播图")
		return
	}

	b := store.Banner{}
	applyBanner(&b, req)
	if req.Sort == nil {
		sort, err := a.st.NextBannerSort(r.Context())
		if err != nil {
			webx.Fail(w, 500, "internal", err.Error())
			return
		}
		b.Sort = sort
	}
	if err = normalizeBanner(&b); err != nil {
		webx.Fail(w, 422, "bad_banner", err.Error())
		return
	}
	b, err = a.st.CreateBanner(r.Context(), b)
	if err != nil {
		webx.Fail(w, 500, "internal", err.Error())
		return
	}
	a.st.Log(r.Context(), store.LogEntry{User: userOf(r), Action: "banner_create", Code: b.ID.Hex(), Detail: b.Title, IP: webx.ClientIP(r, a.cfg.TrustProxy)})
	webx.JSON(w, 201, b)
}

func (a *Admin) updateBanner(w http.ResponseWriter, r *http.Request) {
	id, err := bson.ObjectIDFromHex(r.PathValue("id"))
	if err != nil {
		webx.Fail(w, 404, "not_found", "轮播图不存在")
		return
	}
	req, ok := decodeBanner(w, r)
	if !ok {
		return
	}
	b, err := a.st.BannerByID(r.Context(), id)
	if err != nil {
		webx.Fail(w, 404, "not_found", "轮播图不存在")
		return
	}
	applyBanner(&b, req)
	if err = normalizeBanner(&b); err != nil {
		webx.Fail(w, 422, "bad_banner", err.Error())
		return
	}
	b, err = a.st.UpdateBanner(r.Context(), id, bson.M{
		"title":      b.Title,
		"image_url":  b.ImageURL,
		"link_type":  b.LinkType,
		"link_value": b.LinkValue,
		"sort":       b.Sort,
		"status":     b.Status,
	})
	if err != nil {
		webx.Fail(w, 404, "not_found", "轮播图不存在")
		return
	}
	action := "banner_update"
	if req.Status != nil && req.ImageURL == nil && req.Title == nil && req.LinkType == nil && req.LinkValue == nil && req.Sort == nil {
		action = "banner_status"
	}
	a.st.Log(r.Context(), store.LogEntry{User: userOf(r), Action: action, Code: b.ID.Hex(), Detail: b.Status, IP: webx.ClientIP(r, a.cfg.TrustProxy)})
	webx.JSON(w, 200, b)
}

func (a *Admin) deleteBanner(w http.ResponseWriter, r *http.Request) {
	id, err := bson.ObjectIDFromHex(r.PathValue("id"))
	if err != nil {
		webx.Fail(w, 404, "not_found", "轮播图不存在")
		return
	}
	if err = a.st.DeleteBanner(r.Context(), id); err != nil {
		webx.Fail(w, 404, "not_found", "轮播图不存在")
		return
	}
	a.st.Log(r.Context(), store.LogEntry{User: userOf(r), Action: "banner_delete", Code: id.Hex(), IP: webx.ClientIP(r, a.cfg.TrustProxy)})
	webx.JSON(w, 200, map[string]any{"ok": true})
}

func (a *Admin) reorderBanners(w http.ResponseWriter, r *http.Request) {
	var req struct {
		IDs []string `json:"ids"`
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		webx.Fail(w, 400, "bad_json", "请求格式不对")
		return
	}
	if len(req.IDs) == 0 || len(req.IDs) > 100 {
		webx.Fail(w, 422, "bad_order", "ids 不能为空")
		return
	}
	ids := make([]bson.ObjectID, 0, len(req.IDs))
	seen := make(map[bson.ObjectID]bool, len(req.IDs))
	for _, raw := range req.IDs {
		id, err := bson.ObjectIDFromHex(raw)
		if err != nil || seen[id] {
			webx.Fail(w, 422, "bad_order", "ids 里有重复或非法的轮播图")
			return
		}
		seen[id] = true
		ids = append(ids, id)
	}
	if err := a.st.ReorderBanners(r.Context(), ids); err != nil {
		webx.Fail(w, 500, "internal", err.Error())
		return
	}
	a.st.Log(r.Context(), store.LogEntry{User: userOf(r), Action: "banner_reorder", Detail: "共 " + strconv.Itoa(len(ids)) + " 张", IP: webx.ClientIP(r, a.cfg.TrustProxy)})
	webx.JSON(w, 200, map[string]any{"ok": true})
}

func decodeBanner(w http.ResponseWriter, r *http.Request) (bannerBody, bool) {
	var req bannerBody
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		webx.Fail(w, 400, "bad_json", "请求 JSON 格式不对")
		return req, false
	}
	return req, true
}

// applyBanner 只覆盖请求里出现的字段，PATCH 可以只改状态或排序。
func applyBanner(b *store.Banner, req bannerBody) {
	if req.Title != nil {
		b.Title = *req.Title
	}
	if req.ImageURL != nil {
		b.ImageURL = *req.ImageURL
	}
	if req.LinkType != nil {
		b.LinkType = *req.LinkType
	}
	if req.LinkValue != nil {
		b.LinkValue = *req.LinkValue
	}
	if req.Sort != nil {
		b.Sort = *req.Sort
	}
	if req.Status != nil {
		b.Status = *req.Status
	}
}

// normalizeBanner 去空格、补默认值并校验，返回给运营看的中文错误。
func normalizeBanner(b *store.Banner) error {
	b.Title = strings.TrimSpace(b.Title)
	b.ImageURL = strings.TrimSpace(b.ImageURL)
	b.LinkType = strings.ToLower(strings.TrimSpace(b.LinkType))
	b.LinkValue = strings.TrimSpace(b.LinkValue)
	b.Status = strings.ToLower(strings.TrimSpace(b.Status))

	if b.ImageURL == "" {
		return errors.New("请先上传轮播图图片")
	}
	if utf8.RuneCountInString(b.Title) > 40 {
		return errors.New("标题最多 40 个字")
	}
	if !validBannerImage(b.ImageURL) {
		return errors.New("图片地址不合法，请重新上传")
	}
	if b.LinkType == "" {
		b.LinkType = "none"
	}
	switch b.LinkType {
	case "none":
		b.LinkValue = ""
	case "route":
		if _, err := bson.ObjectIDFromHex(b.LinkValue); err != nil {
			return errors.New("请选择要跳转的路线")
		}
	case "page":
		if !strings.HasPrefix(b.LinkValue, "/pages/") || strings.Contains(b.LinkValue, "://") || len(b.LinkValue) > 512 {
			return errors.New("页面路径需以 /pages/ 开头，且不能是外部链接")
		}
	default:
		return errors.New("跳转类型只能是 none、route 或 page")
	}
	if b.Status == "" {
		b.Status = "published"
	}
	if b.Status != "published" && b.Status != "offline" {
		return errors.New("状态只能是 published 或 offline")
	}
	if b.Sort < 0 || b.Sort > 9999 {
		return errors.New("排序值需在 0—9999 之间")
	}
	return nil
}

func validBannerImage(v string) bool {
	if strings.HasPrefix(v, "/media/") {
		return media.ValidName(strings.TrimPrefix(v, "/media/"))
	}
	if strings.HasPrefix(v, "https://") || strings.HasPrefix(v, "http://") {
		return len(v) <= 2048
	}
	return false
}
