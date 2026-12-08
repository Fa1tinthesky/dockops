import { route } from "@/lib/api/http";
import { listPickList } from "@/lib/orders";

export const GET = route(async () => Response.json(await listPickList()));
