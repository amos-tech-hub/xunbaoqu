package api

import (
	"go.mongodb.org/mongo-driver/v2/bson"
	"math"
	"strconv"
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
	t.Run("physical point on virtual gameplay", func(t *testing.T) {
		r := validRouteRequest()
		r.Gameplay = 2
		r.Points[0].PointType = "physical"
		r.Points[0].RewardType = "none"
		if err := validateRoute(r); err == nil {
			t.Fatal("expected error")
		}
	})
	t.Run("bad point type", func(t *testing.T) {
		r := validRouteRequest()
		r.Points[0].PointType = "photo"
		if err := validateRoute(r); err == nil {
			t.Fatal("expected error")
		}
	})
}

func TestNormalizeRoute(t *testing.T) {
	r := validRouteRequest()
	r.Points[0].PointType = "physical"
	r.Points[0].RewardType = "none"
	r.Points[0].ItemID = "car_fragment"
	r.Points[0].FragmentQty = 1
	normalizeRoute(&r)
	if r.Points[0].RewardType != "physical" || r.Points[0].ItemID != "" || r.Points[0].FragmentQty != 0 {
		t.Fatalf("physical point not normalized: %+v", r.Points[0])
	}
	if r.Points[0].ItemName == "" {
		t.Fatal("physical point should get a default item name")
	}

	r = validRouteRequest()
	r.Points[0].PointType = ""
	normalizeRoute(&r)
	if r.Points[0].PointType != "checkin" {
		t.Fatalf("empty pointType = %q, want checkin", r.Points[0].PointType)
	}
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

func TestAssignedRandomPointMatchesMiniProgram(t *testing.T) {
	r := store.Route{ID: bson.ObjectID{11: 1}}
	for _, i := range []int{5, 3, 1, 4, 2} {
		r.Points = append(r.Points, store.RoutePoint{Order: i, ID: strconv.Itoa(i)})
	}
	if got := assignedRandomPoint(r, bson.ObjectID{11: 2}); got != "2" {
		t.Fatalf("assigned %s, want 2", got)
	}
}
