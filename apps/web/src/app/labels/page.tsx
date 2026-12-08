import type { Metadata } from "next";
import { waited } from "@/lib/order-board";
import { listBoardOrders } from "@/lib/orders";
import { LabelsDesk } from "./labels-desk";

// Live warehouse state: render on every request, never at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Labels · DOCK/OPS" };

// shortcut: the 200 packed orders that have waited longest, as on Orders.
const LIMIT = 200;

export default async function LabelsPage() {
  const orders = (await listBoardOrders("packed", LIMIT)).map(
    ({ updated_at, ...o }) => ({ ...o, waiting: waited(updated_at) }),
  );
  return <LabelsDesk orders={orders} />;
}
