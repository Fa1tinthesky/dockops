import { ApiError, parseId, route } from "@/lib/api/http";
import { renderLabel } from "@/lib/label";
import { getOrder } from "@/lib/orders";
import { shipFrom } from "@/lib/shipping";

export const GET = route(
  async (_req, ctx: RouteContext<"/api/v1/orders/[id]/label.pdf">) => {
    const order = await getOrder(parseId((await ctx.params).id, "Order"));
    if (!order) throw new ApiError(404, "Order not found");
    const { shipment } = order;
    if (!shipment)
      throw new ApiError(404, "No label yet", {
        detail: `POST /api/v1/orders/${order.id}/shipment first`,
      });
    const pdf = await renderLabel({ ...order, shipment }, shipFrom());
    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        // inline: the browser opens it in its PDF viewer, one Ctrl+P from the label printer
        "Content-Disposition": `inline; filename="label-${order.id}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  },
);
