import { readQuery, route } from "@/lib/api/http";
import { ProposalQuery } from "@/lib/api/schemas";
import { listProposals } from "@/lib/audit";

export const GET = route(async (req) => {
  const { status } = readQuery(req, ProposalQuery);
  return Response.json(await listProposals(status));
});
