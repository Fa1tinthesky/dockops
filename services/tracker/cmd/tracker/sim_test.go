package main

import (
	"context"
	"crypto/hmac"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"
)

func TestNextCode(t *testing.T) {
	tests := []struct {
		name, trackingNo, last, want string
	}{
		{"new parcel is picked up", "12345678905", "", "picked_up"},
		{"label_created counts as new", "12345678905", "label_created", "picked_up"},
		{"2-9 goes on to delivery", "12345678905", "in_transit", "out_for_delivery"},
		{"delivered is the end", "12345678905", "delivered", ""},
		{"0 stops after in_transit", "12345678900", "in_transit", ""},
		{"1 fails at the address", "12345678901", "in_transit", "address_unknown"},
		{"Česká pošta: the digit before CZ", "DR123456780CZ", "in_transit", ""},
		{"an event off the route is left alone", "12345678905", "address_unknown", ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := nextCode(tt.trackingNo, tt.last); got != tt.want {
				t.Errorf("nextCode(%q, %q) = %q, want %q", tt.trackingNo, tt.last, got, tt.want)
			}
		})
	}
}

func TestSignMatchesWeb(t *testing.T) {
	// The same vector is in apps/web/src/lib/api/signature.test.ts: both sides must agree byte for byte.
	got := sign("test-secret", []byte(`{"code":"delivered"}`), 1800000000)
	want := "t=1800000000,v1=50a68a4bf3a5179ee73cb597f4ef138bc0a50363721c1068bcd71a50704c4580"
	if !hmac.Equal([]byte(got), []byte(want)) {
		t.Errorf("sign = %s, want %s", got, want)
	}
}

func TestTickSendsOnlyDueEvents(t *testing.T) {
	now := time.Date(2026, 12, 9, 12, 0, 0, 0, time.UTC)
	inFlight := []parcel{
		{Carrier: "GLS", TrackingNo: "11111111115", LastCode: "in_transit", Since: now.Add(-time.Minute)},     // due
		{Carrier: "GLS", TrackingNo: "11111111116", Since: now.Add(-time.Minute)},                             // new, due
		{Carrier: "GLS", TrackingNo: "11111111117", LastCode: "in_transit", Since: now.Add(-5 * time.Second)}, // not yet
		{Carrier: "GLS", TrackingNo: "11111111110", LastCode: "in_transit", Since: now.Add(-time.Hour)},       // stuck
	}

	var mu sync.Mutex
	var got []event
	web := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.Method + " " + r.URL.Path {
		case "GET /api/v1/shipments/in-flight":
			if r.Header.Get("Tracker-Signature") != sign("secret", nil, now.Unix()) {
				http.Error(w, "bad signature", http.StatusUnauthorized)
				return
			}
			_ = json.NewEncoder(w).Encode(inFlight)
		case "POST /api/v1/tracking-events":
			body, _ := io.ReadAll(r.Body)
			if r.Header.Get("Tracker-Signature") != sign("secret", body, now.Unix()) {
				http.Error(w, "bad signature", http.StatusUnauthorized)
				return
			}
			var e event
			_ = json.Unmarshal(body, &e)
			mu.Lock()
			got = append(got, e)
			mu.Unlock()
			w.WriteHeader(http.StatusCreated)
		default:
			http.NotFound(w, r)
		}
	}))
	defer web.Close()

	s := &sim{web: web.URL, secret: "secret", step: 20 * time.Second, client: web.Client(), now: func() time.Time { return now }}
	if err := s.tick(context.Background()); err != nil {
		t.Fatal(err)
	}
	want := []event{
		{Carrier: "GLS", TrackingNo: "11111111115", Code: "out_for_delivery", OccurredAt: "2026-12-09T12:00:00Z"},
		{Carrier: "GLS", TrackingNo: "11111111116", Code: "picked_up", OccurredAt: "2026-12-09T12:00:00Z"},
	}
	if len(got) != len(want) {
		t.Fatalf("sent %v, want %v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("event %d = %+v, want %+v", i, got[i], want[i])
		}
	}
}

func TestTickReportsWebDown(t *testing.T) {
	web := httptest.NewServer(http.NotFoundHandler())
	web.Close() // nothing listens any more
	s := &sim{web: web.URL, secret: "secret", step: time.Second, client: http.DefaultClient, now: time.Now}
	if err := s.tick(context.Background()); err == nil {
		t.Error("tick with web down returned no error")
	}
}
