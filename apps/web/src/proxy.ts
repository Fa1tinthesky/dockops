import { allowedHosts } from "@/lib/api/origins";

// The tracker's endpoints (signed with TRACKER_WEBHOOK_SECRET, lib/api/http.ts readSigned).
const TRACKER_PATHS = [
  "/api/v1/tracking-events",
  "/api/v1/shipments/in-flight",
];

/** Names other services use for us, such as web:3000 inside compose. Never browser origins. */
const internalHosts = () =>
  (process.env.INTERNAL_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

/**
 * DNS rebinding guard. A malicious page can re-point its own domain at 127.0.0.1; the browser then treats
 * its requests to us as same-origin and lets it read the answers (customer names and addresses).
 * Its requests still carry its own name in Host, so anything not addressed to us by name is refused.
 */
export function proxy(req: Request) {
  const host = req.headers.get("host")?.toLowerCase();
  if (host && allowedHosts().includes(host)) return;
  // The tracker calls by service name, and only on its own signed paths: a page that somehow got a browser
  // to address us as web:3000 still reads no customer data, and needs the secret to forge an event.
  const path = new URL(req.url).pathname;
  if (host && internalHosts().includes(host) && TRACKER_PATHS.includes(path))
    return;
  return Response.json(
    {
      type: "about:blank",
      title: "Unknown host",
      status: 421,
      detail: "this server does not answer to that name",
    },
    { status: 421, headers: { "Content-Type": "application/problem+json" } },
  );
}

// Probes and scrapers address the container by IP or service name (Prometheus uses web:3000), so the ops
// endpoints skip the check; they expose no customer data.
export const config = { matcher: ["/((?!healthz|readyz|metrics).*)"] };
