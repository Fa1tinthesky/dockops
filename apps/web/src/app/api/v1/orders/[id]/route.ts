import { ApiError, parseId, route } from "@/lib/api/http";
import { getOrder } from "@/lib/orders";

export const GET = route(
  async (_req, ctx: RouteContext<"/api/v1/orders/[id]">) => {
    const order = await getOrder(parseId((await ctx.params).id, "Order"));
    if (!order) throw new ApiError(404, "Order not found");
    return Response.json(order);
  },
);
