import type { Metadata } from "next";
import { listProposals } from "@/lib/audit";
import { AgentDesk } from "./agent-desk";

// Live proposals: render on every request, never at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Agent · DOCK/OPS" };

export default async function AgentPage() {
  // A work queue runs oldest first; the API lists newest first.
  const proposals = (await listProposals("proposed")).reverse();
  return <AgentDesk proposals={proposals} />;
}
