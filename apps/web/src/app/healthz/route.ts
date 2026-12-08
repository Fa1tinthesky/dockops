// Liveness only: answers if the Node process serves requests. A DB readiness check arrives with the schema (step 2).
export function GET() {
  return Response.json({ status: "ok" });
}
