import { route } from "@/lib/api/http";
import { listInFlight } from "@/lib/shipments";

export const GET = route(async () => Response.json(await listInFlight()));
