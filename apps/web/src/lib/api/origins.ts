// Where the console is served from. One setting drives both browser-attack checks:
// the Origin check on writes (lib/api/http.ts) and the Host check on every request (proxy.ts).
export const allowedOrigins = () =>
  (process.env.ALLOWED_ORIGINS ?? "http://localhost:3000,http://127.0.0.1:3000")
    .split(",")
    .map((o) => o.trim());

export const allowedHosts = () => allowedOrigins().map((o) => new URL(o).host);
