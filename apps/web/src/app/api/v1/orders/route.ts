import { readIdempotencyKey, readJson, readQuery, route } from "@/lib/api/http";
import { NewOrder, OrderQuery } from "@/lib/api/schemas";
import { createOrder, listOrders } from "@/lib/orders";

export const GET = route(async (req) =>
  Response.json(await listOrders(readQuery(req, OrderQuery))),
);

export const POST = route(async (req) => {
  const input = await readJson(req, NewOrder);
  const { order, created } = await createOrder(input, readIdempotencyKey(req));
  return Response.json(order, {
    status: created ? 201 : 200,
    headers: { Location: `/api/v1/orders/${order.id}` },
  });
});
