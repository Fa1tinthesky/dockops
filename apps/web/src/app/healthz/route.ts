// Liveness only: answers if the Node process serves requests. /readyz also checks the database.
export function GET() {
  return Response.json({ status: "ok" });
}
