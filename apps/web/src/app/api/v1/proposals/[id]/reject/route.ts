import { parseId, readJson, route } from "@/lib/api/http";
import { Decision } from "@/lib/api/schemas";
import { decide } from "@/lib/audit";

export const POST = route(
  async (req, ctx: RouteContext<"/api/v1/proposals/[id]/reject">) => {
    const id = parseId((await ctx.params).id, "Proposal");
    await readJson(req, Decision);
    return Response.json(await decide(id, "reject"));
  },
);
