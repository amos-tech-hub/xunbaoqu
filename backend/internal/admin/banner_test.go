package admin

import (
	"strings"
	"testing"

	"cangbaojia/backend/internal/store"
)

func validBanner() store.Banner {
	return store.Banner{
		Title:     "国庆寻宝季",
		ImageURL:  "/media/0123456789abcdef0123456789abcdef.png",
		LinkType:  "route",
		LinkValue: "65f0c2a8f1b2c3d4e5f60718",
	}
}

func TestNormalizeBanner(t *testing.T) {
	t.Run("valid route", func(t *testing.T) {
		b := validBanner()
		if err := normalizeBanner(&b); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if b.Status != "published" {
			t.Fatalf("status = %q", b.Status)
		}
	})
	t.Run("https image", func(t *testing.T) {
		b := validBanner()
		b.ImageURL = "https://cdn.example.com/banner.png"
		b.LinkType = "none"
		b.LinkValue = "should-clear"
		if err := normalizeBanner(&b); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if b.LinkValue != "" {
			t.Fatalf("linkValue = %q, want empty", b.LinkValue)
		}
	})
	t.Run("image required", func(t *testing.T) {
		b := validBanner()
		b.ImageURL = ""
		if err := normalizeBanner(&b); err == nil {
			t.Fatal("expected error")
		}
	})
	t.Run("reject traversal", func(t *testing.T) {
		b := validBanner()
		b.ImageURL = "/media/../secret.png"
		if err := normalizeBanner(&b); err == nil {
			t.Fatal("expected error")
		}
	})
	t.Run("bad link type", func(t *testing.T) {
		b := validBanner()
		b.LinkType = "external"
		if err := normalizeBanner(&b); err == nil {
			t.Fatal("expected error")
		}
	})
	t.Run("route id required", func(t *testing.T) {
		b := validBanner()
		b.LinkValue = "not-an-object-id"
		if err := normalizeBanner(&b); err == nil {
			t.Fatal("expected error")
		}
	})
	t.Run("page path must be internal", func(t *testing.T) {
		b := validBanner()
		b.LinkType = "page"
		b.LinkValue = "https://example.com"
		if err := normalizeBanner(&b); err == nil {
			t.Fatal("expected error")
		}
		b.LinkValue = "/pages/discover/index"
		if err := normalizeBanner(&b); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
	})
	t.Run("title max 40 runes", func(t *testing.T) {
		b := validBanner()
		b.Title = strings.Repeat("寻", 41)
		if err := normalizeBanner(&b); err == nil {
			t.Fatal("expected error")
		}
	})
	t.Run("bad status", func(t *testing.T) {
		b := validBanner()
		b.Status = "draft"
		if err := normalizeBanner(&b); err == nil {
			t.Fatal("expected error")
		}
	})
}
