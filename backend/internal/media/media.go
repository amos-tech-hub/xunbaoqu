// Package media 统一处理运营后台与小程序上传的图片：落到 MEDIA_DIR，
// 用随机名对外暴露 /media/{name}，读写两端共用同一套校验。
package media

import (
	"crypto/rand"
	"encoding/hex"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"

	"cangbaojia/backend/internal/webx"
)

// MaxImageBytes 单张图片上限；multipart 包体多留 1MB 给表单头。
const MaxImageBytes = 5 << 20

const maxBodyBytes = MaxImageBytes + (1 << 20)

// NameRE 只允许本服务生成的图片名，挡住路径穿越。
var NameRE = regexp.MustCompile(`^[a-f0-9]{32}\.(jpg|png|webp)$`)

// legacyNameRE 兼容早期后台按时间戳命名的轮播图，已上传的文件继续可读。
var legacyNameRE = regexp.MustCompile(`^banner-\d{14}\.(jpg|jpeg|png|webp|gif)$`)

var extByMIME = map[string]string{
	"image/jpeg": "jpg",
	"image/png":  "png",
	"image/webp": "webp",
}

// ValidName 判断 name 是否是允许对外读取的图片名。
func ValidName(name string) bool { return NameRE.MatchString(name) || legacyNameRE.MatchString(name) }

// Save 读取 multipart 的 file 字段，校验并写入 dir。
// 失败时已写好统一 JSON 错误响应，ok=false；成功返回文件名与 MIME。
func Save(w http.ResponseWriter, r *http.Request, dir string) (name, mime string, ok bool) {
	r.Body = http.MaxBytesReader(w, r.Body, maxBodyBytes)
	if err := r.ParseMultipartForm(maxBodyBytes); err != nil {
		webx.Fail(w, http.StatusRequestEntityTooLarge, "file_too_large", "图片不能超过 5MB")
		return "", "", false
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		webx.Fail(w, http.StatusBadRequest, "file_required", "请使用 file 字段上传图片")
		return "", "", false
	}
	defer file.Close()
	if header.Size > MaxImageBytes {
		webx.Fail(w, http.StatusRequestEntityTooLarge, "file_too_large", "图片不能超过 5MB")
		return "", "", false
	}

	head := make([]byte, 512)
	n, err := io.ReadFull(file, head)
	if err != nil && err != io.ErrUnexpectedEOF {
		webx.Fail(w, http.StatusBadRequest, "bad_file", "无法读取图片")
		return "", "", false
	}
	head = head[:n]
	mime = http.DetectContentType(head)
	ext := extByMIME[mime]
	if ext == "" {
		webx.Fail(w, http.StatusUnsupportedMediaType, "unsupported_image", "只支持 JPEG、PNG、WebP")
		return "", "", false
	}

	var id [16]byte
	if _, err = rand.Read(id[:]); err != nil {
		internal(w)
		return "", "", false
	}
	name = hex.EncodeToString(id[:]) + "." + ext
	if err = os.MkdirAll(dir, 0750); err != nil {
		internal(w)
		return "", "", false
	}
	path := filepath.Join(dir, name)
	out, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0640)
	if err != nil {
		internal(w)
		return "", "", false
	}
	defer out.Close()
	if _, err = out.Write(head); err == nil {
		_, err = io.Copy(out, io.LimitReader(file, MaxImageBytes))
	}
	if err != nil {
		_ = os.Remove(path)
		internal(w)
		return "", "", false
	}
	return name, mime, true
}

// Serve 输出 MEDIA_DIR 下的图片；文件名不合法按 404 处理。
func Serve(w http.ResponseWriter, r *http.Request, dir string) {
	name := r.PathValue("name")
	if !ValidName(name) {
		webx.Fail(w, http.StatusNotFound, "not_found", "图片不存在")
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	http.ServeFile(w, r, filepath.Join(dir, name))
}

func internal(w http.ResponseWriter) {
	webx.Fail(w, http.StatusInternalServerError, "internal", "服务端错误，请稍后再试")
}
