import { readSignedJson, route } from "@/lib/api/http";
import { TrackingEvent } from "@/lib/api/schemas";
import { recordTrackingEvent } from "@/lib/shipments";

// The carrier webhook (services/tracker plays the carrier). 201 records the event; 200 means it was already recorded.
export const POST = route(async (req) => {
  const { shipment, created } = await recordTrackingEvent(
    await readSignedJson(
      req,
      TrackingEvent,
      process.env.TRACKER_WEBHOOK_SECRET,
    ),
  );
  return Response.json(shipment, { status: created ? 201 : 200 });
});
