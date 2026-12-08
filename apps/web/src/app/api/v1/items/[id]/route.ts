import { ApiError, parseId, route } from "@/lib/api/http";
import { getItem } from "@/lib/items";

export const GET = route(
  async (_req, ctx: RouteContext<"/api/v1/items/[id]">) => {
    const item = await getItem(parseId((await ctx.params).id, "Item"));
    if (!item) throw new ApiError(404, "Item not found");
    return Response.json(item);
  },
);
