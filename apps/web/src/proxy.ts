import { allowedHosts } from "@/lib/api/origins";

/**
 * DNS rebinding guard. A malicious page can re-point its own domain at 127.0.0.1; the browser then treats
 * its requests to us as same-origin and lets it read the answers (customer names and addresses).
 * Its requests still carry its own name in Host, so anything not addressed to us by name is refused.
 */
export function proxy(req: Request) {
  const host = req.headers.get("host")?.toLowerCase();
  if (host && allowedHosts().includes(host)) return;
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
