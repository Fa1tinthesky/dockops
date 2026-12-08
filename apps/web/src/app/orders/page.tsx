import type { Metadata } from "next";
import { OrderStatus } from "@/lib/api/schemas";
import { boardSign, waited } from "@/lib/order-board";
import { listBoardOrders, orderCounts } from "@/lib/orders";
import { OrdersBoard } from "./orders-board";

// Live warehouse state: render on every request, never at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Orders · DOCK/OPS" };

// shortcut: the queue shows the 200 orders that have waited longest; page it if a status ever holds more.
const LIMIT = 200;

export default async function OrdersPage({
  searchParams,
}: PageProps<"/orders">) {
  const counts = await orderCounts();
  const sign = boardSign(counts);
  const asked = OrderStatus.safeParse((await searchParams).status);
  const status = asked.success ? asked.data : sign.status;
  const orders = (await listBoardOrders(status, LIMIT)).map(
    ({ updated_at, ...o }) => ({ ...o, waiting: waited(updated_at) }),
  );

  // key: a new status is a new queue, so the selection starts again at its oldest order.
  return (
    <OrdersBoard
      key={status}
      status={status}
      counts={counts}
      sign={sign}
      orders={orders}
    />
  );
}
