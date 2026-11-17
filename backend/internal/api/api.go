package api

import (
	"context"
	"net/http"
	"sync"
	"time"

	"cangbaojia/backend/internal/config"
	"cangbaojia/backend/internal/store"
	"cangbaojia/backend/internal/webx"
)

type Server struct {
	cfg            config.Config
	st             *store.Store
	lim            *webx.Limiter
	wxMu           sync.Mutex
	wxToken        string
	wxTokenExpires time.Time
}

func New(cfg config.Config, st *store.Store, lim *webx.Limiter) *Server {
	return &Server{cfg: cfg, st: st, lim: lim}
}

func (s *Server) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /health", s.health)
	s.registerMVP(mux)
}

func (s *Server) health(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	if err := s.st.Ping(ctx); err != nil {
		webx.JSON(w, http.StatusServiceUnavailable, map[string]any{"ok": false, "error": "database unavailable"})
		return
	}
	webx.JSON(w, http.StatusOK, map[string]any{"ok": true, "version": s.cfg.Version})
}
