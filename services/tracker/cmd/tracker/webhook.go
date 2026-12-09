package main

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

var (
	eventsSent = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "tracker_events_sent_total",
		Help: "Carrier events sent to web, by code and result (recorded, duplicate, rejected, error).",
	}, []string{"code", "result"})
	webhookDuration = promauto.NewHistogram(prometheus.HistogramOpts{
		Name: "tracker_webhook_duration_seconds",
		Help: "How long web took to answer one webhook.",
	})
	parcelsInFlight = promauto.NewGauge(prometheus.GaugeOpts{
		Name: "tracker_parcels_in_flight",
		Help: "Parcels web reported in flight at the last poll.",
	})
	polls = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "tracker_polls_total",
		Help: "Polls of web's in-flight list, by result (ok, error).",
	}, []string{"result"})
)

// parcel is one entry of GET /api/v1/shipments/in-flight.
type parcel struct {
	Carrier    string    `json:"carrier"`
	TrackingNo string    `json:"tracking_no"`
	LastCode   string    `json:"last_code"` // null in JSON leaves it "": no event yet
	Since      time.Time `json:"since"`
}

// event is the body of POST /api/v1/tracking-events.
type event struct {
	Carrier    string `json:"carrier"`
	TrackingNo string `json:"tracking_no"`
	Code       string `json:"code"`
	OccurredAt string `json:"occurred_at"`
}

// sim plays the carriers. It keeps no state: every poll reads where each parcel is from web,
// so a restart, or an event whose answer got lost, just picks up from what web recorded.
type sim struct {
	web    string        // web's base URL
	secret string        // shared with web, signs each webhook
	step   time.Duration // how long a parcel waits between two scans
	client *http.Client
	now    func() time.Time
}

// tick is one poll: fetch the parcels in flight and send each one its next event once it is due.
// A failed send is only counted and logged; the parcel is still in flight at the next poll, so it is retried.
func (s *sim) tick(ctx context.Context) error {
	parcels, err := s.inFlight(ctx)
	if err != nil {
		polls.WithLabelValues("error").Inc()
		return err
	}
	polls.WithLabelValues("ok").Inc()
	parcelsInFlight.Set(float64(len(parcels)))

	now := s.now().UTC().Truncate(time.Second)
	for _, p := range parcels {
		code := nextCode(p.TrackingNo, p.LastCode)
		if code == "" || now.Before(p.Since.Add(s.step)) {
			continue
		}
		e := event{Carrier: p.Carrier, TrackingNo: p.TrackingNo, Code: code, OccurredAt: now.Format(time.RFC3339)}
		eventsSent.WithLabelValues(code, s.send(ctx, e)).Inc()
	}
	return nil
}

func (s *sim) inFlight(ctx context.Context) ([]parcel, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, s.web+"/api/v1/shipments/in-flight", nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Tracker-Signature", sign(s.secret, nil, s.now().Unix())) // a GET signs the empty body
	res, err := s.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("in-flight list: %s", res.Status)
	}
	var parcels []parcel
	if err := json.NewDecoder(res.Body).Decode(&parcels); err != nil {
		return nil, fmt.Errorf("in-flight list: %w", err)
	}
	return parcels, nil
}

// send posts one signed event and says how it went, for the metric label.
func (s *sim) send(ctx context.Context, e event) string {
	body, err := json.Marshal(e)
	if err != nil {
		return "error"
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.web+"/api/v1/tracking-events", bytes.NewReader(body))
	if err != nil {
		return "error"
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Tracker-Signature", sign(s.secret, body, s.now().Unix()))

	start := time.Now()
	res, err := s.client.Do(req)
	webhookDuration.Observe(time.Since(start).Seconds())
	if err != nil {
		slog.Warn("webhook failed", "tracking_no", e.TrackingNo, "code", e.Code, "err", err)
		return "error"
	}
	defer res.Body.Close()
	switch {
	case res.StatusCode == http.StatusCreated:
		slog.Info("event sent", "carrier", e.Carrier, "tracking_no", e.TrackingNo, "code", e.Code)
		return "recorded"
	case res.StatusCode == http.StatusOK:
		return "duplicate"
	default:
		problem, _ := io.ReadAll(io.LimitReader(res.Body, 1024))
		slog.Warn("webhook refused", "tracking_no", e.TrackingNo, "code", e.Code,
			"status", res.StatusCode, "problem", string(problem))
		if res.StatusCode < 500 {
			return "rejected"
		}
		return "error"
	}
}

// sign makes the Tracker-Signature header web checks (apps/web/src/lib/api/signature.ts):
// t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>">. The timestamp is signed too, so an old request
// cannot be replayed with a new one.
func sign(secret string, body []byte, t int64) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(strconv.FormatInt(t, 10) + "."))
	mac.Write(body)
	return fmt.Sprintf("t=%d,v1=%s", t, hex.EncodeToString(mac.Sum(nil)))
}
