package api

import (
	"math"
	"testing"

	"cangbaojia/backend/internal/store"
)

func validRouteRequest() routeReq {
	return routeReq{Title: "测试路线", Gameplay: 1, Visibility: "public", AgreementAccepted: true, Points: []store.RoutePoint{{ID: "p1", Location: store.GeoPoint{Latitude: 28.2, Longitude: 113.0}, RewardType: "physical"}}}
}

func TestValidateRoute(t *testing.T) {
	t.Run("valid", func(t *testing.T) {
		if err := validateRoute(validRouteRequest()); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
	})
	t.Run("agreement required", func(t *testing.T) {
		r := validRouteRequest()
		r.AgreementAccepted = false
		if err := validateRoute(r); err == nil {
			t.Fatal("expected error")
		}
	})
	t.Run("team route private", func(t *testing.T) {
		r := validRouteRequest()
		r.Gameplay = 3
		if err := validateRoute(r); err == nil {
			t.Fatal("expected error")
		}
	})
	t.Run("duplicate point", func(t *testing.T) {
		r := validRouteRequest()
		r.Points = append(r.Points, r.Points[0])
		if err := validateRoute(r); err == nil {
			t.Fatal("expected error")
		}
	})
	t.Run("invalid virtual reward", func(t *testing.T) {
		r := validRouteRequest()
		r.Gameplay = 2
		r.Points[0].RewardType = "physical"
		if err := validateRoute(r); err == nil {
			t.Fatal("expected error")
		}
	})
}

func TestDistanceMeters(t *testing.T) {
	a := store.GeoPoint{Latitude: 28.2, Longitude: 113}
	if got := distanceMeters(a, a); got != 0 {
		t.Fatalf("same location = %v", got)
	}
	b := store.GeoPoint{Latitude: 28.2001, Longitude: 113}
	got := distanceMeters(a, b)
	if math.Abs(got-11.12) > 0.5 {
		t.Fatalf("distance = %v", got)
	}
}
