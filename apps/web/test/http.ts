// Builds Requests for calling route handlers directly, as the browser on localhost:3000 would.
export const BASE = "http://localhost:3000";

export const get = (path: string) => new Request(`${BASE}${path}`);

export const post = (
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) =>
  new Request(`${BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE, ...headers },
    body: JSON.stringify(body),
  });

export const params = <T extends Record<string, string>>(p: T) => ({
  params: Promise.resolve(p),
});
