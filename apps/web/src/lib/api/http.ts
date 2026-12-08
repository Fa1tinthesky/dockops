import { DatabaseError } from "pg";
import { z } from "zod";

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
      console.error("unhandled API error", err); // shortcut: console until pino arrives in step 8
      return problem(500, "Internal error");
    }
  };
}

const allowedOrigins = () =>
  (process.env.ALLOWED_ORIGINS ?? "http://localhost:3000,http://127.0.0.1:3000")
    .split(",")
    .map((o) => o.trim());

/**
 * Reads and validates a JSON body. Every write endpoint needs its body, so every write passes these checks.
 * There is no login (ADR: localhost only), so the browser is the attack path: any page the operator has open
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

/** Path ids: a malformed id cannot name a resource, so it is a 404 like any unknown id. */
export function parseId(raw: string, what: string): number {
  if (!/^[1-9]\d{0,15}$/.test(raw))
    throw new ApiError(404, `${what} not found`);
  return Number(raw);
}
