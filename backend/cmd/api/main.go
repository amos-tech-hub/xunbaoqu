package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"cangbaojia/backend/internal/admin"
	"cangbaojia/backend/internal/api"
	"cangbaojia/backend/internal/config"
	"cangbaojia/backend/internal/store"
	"cangbaojia/backend/internal/webx"
)

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo})))
	cfg := config.Load()

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	st, err := store.Open(ctx, cfg.MongoURI, cfg.MongoDB)
	if err != nil {
		slog.Error("mongo connect failed", "err", err, "uri", maskURI(cfg.MongoURI))
		os.Exit(1)
	}
	defer func() { _ = st.Close(context.Background()) }()
	if err := st.EnsureIndexes(ctx); err != nil {
		slog.Error("ensure indexes failed", "err", err)
		os.Exit(1)
	}
	cancel()
	slog.Info("mongo ready", "db", cfg.MongoDB)

	lim := webx.NewLimiter()
	mux := http.NewServeMux()
	api.New(cfg, st, lim).Register(mux)

	adm, err := admin.New(cfg, st, lim)
	if err != nil {
		slog.Error("admin init failed", "err", err)
		os.Exit(1)
	}
	adm.Register(mux)

	// 兜底：未知路径返回 JSON，不吐 HTML
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		webx.Fail(w, http.StatusNotFound, "no_route", "没有这个接口")
	})

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           withLogging(withRecover(withAPIRateLimit(mux, lim, cfg)), cfg.TrustProxy),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      20 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		slog.Info("server listening", "port", cfg.Port, "version", cfg.Version, "admin", "/admin/")
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			slog.Error("listen failed", "err", err)
			os.Exit(1)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	slog.Info("shutting down")
	shutCtx, cancel2 := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel2()
	_ = srv.Shutdown(shutCtx)
}

func withRecover(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				slog.Error("panic recovered", "path", r.URL.Path, "rec", rec)
				webx.Fail(w, http.StatusInternalServerError, "internal", "服务端错误")
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func withAPIRateLimit(next http.Handler, lim *webx.Limiter, cfg config.Config) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasPrefix(r.URL.Path, "/v1/") {
			next.ServeHTTP(w, r)
			return
		}
		limit := cfg.APIReadRPM
		bucket := "api-read:"
		if r.Method != http.MethodGet {
			limit = cfg.APIWriteRPM
			bucket = "api-write:"
		}
		if strings.HasPrefix(r.URL.Path, "/v1/auth/") {
			limit = cfg.AuthRPM
			bucket = "api-auth:"
		}
		ip := webx.ClientIP(r, cfg.TrustProxy)
		if !lim.Allow(bucket+ip, limit) {
			webx.Fail(w, http.StatusTooManyRequests, "rate_limited", "请求太频繁，请稍后再试")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func withLogging(next http.Handler, trustProxy bool) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		t0 := time.Now()
		rec := &webx.StatusRecorder{ResponseWriter: w}
		next.ServeHTTP(rec, r)
		if rec.Status == 0 {
			rec.Status = 200
		}
		// 健康检查不刷屏
		if r.URL.Path == "/health" {
			return
		}
		slog.Info("http",
			"method", r.Method,
			"path", r.URL.Path,
			"status", rec.Status,
			"ms", time.Since(t0).Milliseconds(),
			"ip", webx.ClientIP(r, trustProxy),
		)
	})
}

func maskURI(uri string) string {
	// 只打 host，避免密码进日志
	for i := 0; i < len(uri); i++ {
		if uri[i] == '@' {
			start := 0
			for j := i; j >= 0; j-- {
				if uri[j] == '/' {
					start = j + 1
					break
				}
			}
			return uri[:start] + "***@" + uri[i+1:]
		}
	}
	return uri
}
