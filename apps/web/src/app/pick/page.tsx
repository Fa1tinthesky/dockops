import type { Metadata } from "next";
import { listPickList } from "@/lib/orders";
import { printedAt } from "@/lib/pick";
import { PickWalk } from "./pick-walk";

// Live warehouse state: render on every request, never at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Pick · DOCK/OPS" };

export default async function PickPage() {
  return <PickWalk lines={await listPickList()} printedAt={printedAt()} />;
}
