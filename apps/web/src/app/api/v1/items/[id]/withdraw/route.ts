import { parseId, readJson, route } from "@/lib/api/http";
import { Withdraw } from "@/lib/api/schemas";
import { withdrawItem } from "@/lib/items";

export const POST = route(
  async (req, ctx: RouteContext<"/api/v1/items/[id]/withdraw">) => {
    const id = parseId((await ctx.params).id, "Item");
    await readJson(req, Withdraw);
    return Response.json(await withdrawItem(id));
  },
);
