import { parseId, readJson, route } from "@/lib/api/http";
import { Transition } from "@/lib/api/schemas";
import { transitionOrder } from "@/lib/orders";

// POST a transition rather than PATCH the status: the client asks for a step, the server decides if it is legal.
export const POST = route(
  async (req, ctx: RouteContext<"/api/v1/orders/[id]/transitions">) => {
    const id = parseId((await ctx.params).id, "Order");
    const { to } = await readJson(req, Transition);
    return Response.json(await transitionOrder(id, to));
  },
);
