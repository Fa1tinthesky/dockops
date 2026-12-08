import { readJson, readQuery, route } from "@/lib/api/http";
import { ItemQuery, NewItem } from "@/lib/api/schemas";
import { createItem, listItems } from "@/lib/items";

export const GET = route(async (req) =>
  Response.json(await listItems(readQuery(req, ItemQuery))),
);

export const POST = route(async (req) => {
  const item = await createItem(await readJson(req, NewItem));
  return Response.json(item, {
    status: 201,
    headers: { Location: `/api/v1/items/${item.id}` },
  });
});
