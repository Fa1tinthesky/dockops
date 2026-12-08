// Liveness only: answers if the Node process serves requests. A DB readiness check arrives with the API and its database client (step 3).
export function GET() {
  return Response.json({ status: "ok" });
}
