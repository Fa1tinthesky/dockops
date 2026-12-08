import { ApiError, readJson, readQuery, route } from "@/lib/api/http";
import { IdempotencyKey, NewOrder, OrderQuery } from "@/lib/api/schemas";
import { createOrder, listOrders } from "@/lib/orders";

export const GET = route(async (req) =>
  Response.json(await listOrders(readQuery(req, OrderQuery))),
);

export const POST = route(async (req) => {
  const input = await readJson(req, NewOrder);
  const rawKey = req.headers.get("idempotency-key");
  const key = rawKey === null ? null : IdempotencyKey.safeParse(rawKey);
  if (key && !key.success)
    throw new ApiError(400, "Invalid Idempotency-Key", {
      detail: "1 to 200 characters",
    });
  const { order, created } = await createOrder(input, key?.data ?? null);
  return Response.json(order, {
    status: created ? 201 : 200,
    headers: { Location: `/api/v1/orders/${order.id}` },
  });
});
