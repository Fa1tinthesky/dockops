import { readIdempotencyKey, readJson, readQuery, route } from "@/lib/api/http";
import { ItemQuery, NewItem } from "@/lib/api/schemas";
import { createItem, listItems } from "@/lib/items";

export const GET = route(async (req) =>
  Response.json(await listItems(readQuery(req, ItemQuery))),
);

export const POST = route(async (req) => {
  const input = await readJson(req, NewItem);
  const { item, created } = await createItem(input, readIdempotencyKey(req));
  return Response.json(item, {
    status: created ? 201 : 200,
    headers: { Location: `/api/v1/items/${item.id}` },
  });
});
