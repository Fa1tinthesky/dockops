// Command tracker plays the carriers: it moves shipped parcels along their route and reports each scan
// to web as a signed webhook, the way PPL or DPD would. Some parcels get stuck or fail on purpose,
// so the ops agent has real problems to find.
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/prometheus/client_golang/prometheus/promhttp"
)

// pollEvery is how often the tracker asks web what is in flight. Well under TRACKER_STEP, so a scan
// is sent at most a few seconds after it is due.
const pollEvery = 5 * time.Second

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, nil)))

	secret := os.Getenv("TRACKER_WEBHOOK_SECRET")
	if secret == "" {
		slog.Error("TRACKER_WEBHOOK_SECRET is not set; web would refuse every event")
		os.Exit(1)
	}
	step, err := time.ParseDuration(env("TRACKER_STEP", "20s"))
	if err != nil || step <= 0 {
		slog.Error("TRACKER_STEP must be a positive duration such as 20s or 6h", "value", os.Getenv("TRACKER_STEP"))
		os.Exit(1)
	}
	s := &sim{
		web:    env("TRACKER_WEB_URL", "http://localhost:3000"),
		secret: secret,
		step:   step,
		client: &http.Client{Timeout: 5 * time.Second}, // the default client waits forever on a hung web
		now:    time.Now,
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	srv := &http.Server{
		Addr:              env("TRACKER_ADDR", ":8080"),
		Handler:           newMux(),
		ReadHeaderTimeout: 5 * time.Second, // without it a slow client can hold a connection open forever
	}
	go func() {
		slog.Info("tracker listening", "addr", srv.Addr, "web", s.web, "step", step.String())
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			slog.Error("server stopped", "err", err)
			os.Exit(1)
		}
	}()

	run(ctx, s)

	// Kubernetes and compose send SIGTERM; finish in-flight scrapes before exiting.
	shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = srv.Shutdown(shutdown)
}

// run polls until ctx is cancelled. web being down is normal at startup, so a failed poll only logs.
func run(ctx context.Context, s *sim) {
	t := time.NewTicker(pollEvery)
	defer t.Stop()
	for {
		if err := s.tick(ctx); err != nil && ctx.Err() == nil {
			slog.Warn("poll failed", "err", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-t.C:
		}
	}
}

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func newMux() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	})
	mux.Handle("GET /metrics", promhttp.Handler())
	return mux
}
