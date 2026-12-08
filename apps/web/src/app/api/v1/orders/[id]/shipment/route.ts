import { parseId, readJson, route } from "@/lib/api/http";
import { NewShipment } from "@/lib/api/schemas";
import { createShipment } from "@/lib/orders";

// Buying the label is its own resource: one shipment per order, so a repeat returns it instead of a second label.
export const POST = route(
  async (req, ctx: RouteContext<"/api/v1/orders/[id]/shipment">) => {
    const id = parseId((await ctx.params).id, "Order");
    const { order, created } = await createShipment(
      id,
      await readJson(req, NewShipment),
    );
    return Response.json(order, { status: created ? 201 : 200 });
  },
);
