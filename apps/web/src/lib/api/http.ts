import { DatabaseError } from "pg";
import { z } from "zod";
import { allowedOrigins } from "./origins";
import { verify } from "./signature";
import { IdempotencyKey } from "./schemas";
import { log } from "@/lib/log";
import { httpDuration, routeLabel } from "@/lib/metrics";

/** Thrown anywhere under a route handler; route() turns it into a problem+json response. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly title: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(title);
  }
}

/** Error body in the standard shape (RFC 9457 problem details), so clients parse one format for every error. */
export function problem(
  status: number,
  title: string,
  extra: Record<string, unknown> = {},
): Response {
  return Response.json(
    { type: "about:blank", title, status, ...extra },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );
}

/** Wraps a route handler: known errors become problem responses, anything else a 500 without internals. */
export function route<C>(handler: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    const started = performance.now();
    const res = await handle(handler, req, ctx);
    const path = new URL(req.url).pathname;
    const seconds = (performance.now() - started) / 1000;
    httpDuration.observe(
      { method: req.method, route: routeLabel(path), status: res.status },
      seconds,
    );
    // One line per request: the path, never the body or query, which can carry customer data.
    log.info(
      {
        method: req.method,
        path,
        status: res.status,
        ms: Math.round(seconds * 1000),
      },
      "request",
    );
    return res;
  };
}

async function handle<C>(
  handler: (req: Request, ctx: C) => Promise<Response>,
  req: Request,
  ctx: C,
): Promise<Response> {
  try {
    return await handler(req, ctx);
  } catch (err) {
    if (err instanceof ApiError)
      return problem(err.status, err.title, err.extra);
    // The database is the last line of defence: the state machine trigger and unique constraints.
    if (
      err instanceof DatabaseError &&
      (err.code === "23514" || err.code === "23505")
    ) {
      return problem(409, "Conflict", { detail: err.message });
    }
    log.error({ err, path: new URL(req.url).pathname }, "unhandled API error");
    return problem(500, "Internal error");
  }
}

/**
 * Reads and validates a JSON body. Every write endpoint needs its body, so every write passes these checks.
 * There is no login (docs/adr/0001-no-login-localhost-only.md), so the browser is the attack path: any page the operator has open
 * can make the browser send requests to localhost. It cannot read the answers, but a write would still land.
 */
export async function readJson<S extends z.ZodType>(
  req: Request,
  schema: S,
): Promise<z.output<S>> {
  // Browsers attach Origin to every POST, including DNS-rebinding pages that pose as localhost.
  const origin = req.headers.get("origin");
  if (origin !== null && !allowedOrigins().includes(origin)) {
    throw new ApiError(403, "Origin not allowed", {
      detail: `requests from ${origin} are not accepted`,
    });
  }
  // A cross-site page can only send application/json after a CORS preflight, and this API never approves one.
  const type = req.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (type !== "application/json") {
    throw new ApiError(415, "Unsupported media type", {
      detail: "send Content-Type: application/json",
    });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ApiError(400, "Malformed JSON");
  }
  return validate(schema, body);
}

/**
 * Checks a server-to-server request (services/tracker) and returns its raw body. No browser is behind it,
 * so instead of the Origin and Host checks the sender proves itself with an HMAC signature over the body
 * (lib/api/signature.ts). A GET signs the empty body.
 */
export async function readSigned(req: Request): Promise<string> {
  // Browsers send Origin on every cross-site POST; the tracker never does. Refusing here, before the body
  // is read, stops any open web page from making us buffer a huge request just to fail its signature.
  if (req.headers.get("origin") !== null)
    throw new ApiError(403, "Origin not allowed", {
      detail: "tracker endpoints do not take browser requests",
    });
  const secret = process.env.TRACKER_WEBHOOK_SECRET;
  // Fail closed: without a configured secret nothing can be verified, so nothing is accepted.
  if (!secret)
    throw new ApiError(503, "Webhook not configured", {
      detail: "set TRACKER_WEBHOOK_SECRET",
    });
  const raw = await req.text();
  if (!verify(secret, req.headers.get("tracker-signature"), raw)) {
    throw new ApiError(401, "Bad signature", {
      detail: "Tracker-Signature is missing, wrong, or older than 5 minutes",
    });
  }
  return raw;
}

export async function readSignedJson<S extends z.ZodType>(
  req: Request,
  schema: S,
): Promise<z.output<S>> {
  const raw = await readSigned(req);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new ApiError(400, "Malformed JSON");
  }
  return validate(schema, body);
}

export function readQuery<S extends z.ZodType>(
  req: Request,
  schema: S,
): z.output<S> {
  return validate(schema, Object.fromEntries(new URL(req.url).searchParams));
}

function validate<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ApiError(422, "Validation failed", {
      errors: result.error.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    });
  }
  return result.data;
}

/** The optional Idempotency-Key header of a create request; null when absent. */
export function readIdempotencyKey(req: Request): string | null {
  const raw = req.headers.get("idempotency-key");
  if (raw === null) return null;
  const key = IdempotencyKey.safeParse(raw);
  if (!key.success)
    throw new ApiError(400, "Invalid Idempotency-Key", {
      detail: "1 to 200 characters",
    });
  return key.data;
}

/** Path ids: a malformed id cannot name a resource, so it is a 404 like any unknown id. */
export function parseId(raw: string, what: string): number {
  if (!/^[1-9]\d{0,15}$/.test(raw))
    throw new ApiError(404, `${what} not found`);
  return Number(raw);
}
