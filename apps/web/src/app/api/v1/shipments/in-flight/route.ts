import { readSigned, route } from "@/lib/api/http";
import { listInFlight } from "@/lib/shipments";

// Signed like the webhook: tracking numbers let anyone look the parcel up at the carrier.
export const GET = route(async (req) => {
  await readSigned(req);
  return Response.json(await listInFlight());
});
