// The ops agent's tools. Read tools call the same functions the API routes use, so the agent can see nothing
// the API cannot. The two write tools only add proposals; a supervisor decides (lib/audit.ts).
// Each tool's Zod schema is written once: it becomes the declaration Gemini sees and the check its input
// must pass before anything runs.
import type { FunctionDeclaration } from "@google/genai";
import { z } from "zod";
import type { Proposal } from "@/lib/api/schemas";
import { logToolCall, propose } from "@/lib/audit";
import { ORDER_STATUSES } from "@/lib/order-state";
import { getOrder, listBoardOrders } from "@/lib/orders";
import { listStuckParcels, orderScans } from "@/lib/shipments";

export type ToolResult = {
  output: unknown;
  summary: string; // one line for the chat, e.g. "3 parcels"; codes in backticks, which the chat sets in mono
  proposal?: Proposal;
};

type Tool<S extends z.ZodType> = {
  description: string;
  schema: S;
  run: (args: z.output<S>) => Promise<ToolResult>;
};

const tool = <S extends z.ZodType>(t: Tool<S>) => t;

const OrderId = z.int().positive().describe("Order number, e.g. 10013");
const Reason = z
  .string()
  .min(10)
  .max(500)
  .describe(
    "Why, with the evidence from a tool result, e.g. 'no carrier scan since 2 Dec (7 days)'",
  );

// Customer data stays minimal: name and city, never the street address. The model does not need it.
export const TOOLS = {
  find_orders: tool({
    description:
      "Orders in one status, longest waiting first, with their parcel and its last scan.",
    schema: z.strictObject({
      status: z.enum(ORDER_STATUSES),
      limit: z.int().min(1).max(50).default(20),
    }),
    run: async ({ status, limit }) => {
      const orders = await listBoardOrders(status, limit);
      const output = orders.map((o) => ({
        order_id: o.id,
        status: o.status,
        previous_status: o.previous_status,
        customer_name: o.customer_name,
        city: o.address.city,
        waiting_since: o.updated_at,
        copies: o.items.length,
        parcel: o.shipment && {
          carrier: o.shipment.carrier,
          status: o.shipment.status,
          last_scan: o.shipment.events[0] ?? null,
        },
      }));
      return {
        output,
        summary: `${output.length} ${status} ${output.length === 1 ? "order" : "orders"}`,
      };
    },
  }),

  get_order: tool({
    description:
      "One order in full: status, the status it failed from if in exception, copies, parcel and every carrier scan.",
    schema: z.strictObject({ order_id: OrderId }),
    run: async ({ order_id }) => {
      const o = await getOrder(order_id);
      if (!o) return { output: null, summary: `no order \`${order_id}\`` };
      const output = {
        order_id: o.id,
        status: o.status,
        previous_status: o.previous_status,
        allowed_next: o.next_statuses,
        customer_name: o.customer_name,
        city: o.address.city,
        updated_at: o.updated_at,
        copies: o.items.map((i) => ({
          title: i.title,
          shelf: i.shelf,
          status: i.status,
        })),
        parcel: o.shipment && {
          carrier: o.shipment.carrier,
          tracking_no: o.shipment.tracking_no,
          status: o.shipment.status,
          scans: await orderScans(o.id),
        },
      };
      return { output, summary: `order \`${o.id}\`, ${o.status}` };
    },
  }),

  stuck_parcels: tool({
    description:
      "Shipped orders whose parcel needs a person: no carrier scan for at least `hours` hours, or a failed delivery.",
    schema: z.strictObject({
      hours: z.int().min(1).max(720).default(48),
    }),
    run: async ({ hours }) => {
      const output = await listStuckParcels(hours);
      return {
        output,
        summary: `${output.length} ${output.length === 1 ? "parcel" : "parcels"}`,
      };
    },
  }),

  propose_exception: tool({
    description:
      "Ask the supervisor to mark an order as an exception. Changes nothing until they approve.",
    schema: z.strictObject({ order_id: OrderId, reason: Reason }),
    run: async ({ order_id, reason }) => {
      const proposal = await propose("exception", order_id, reason);
      return {
        output: {
          proposal_id: proposal.id,
          status: "waiting for the supervisor",
        },
        summary: `proposal \`${proposal.id}\``,
        proposal,
      };
    },
  }),

  propose_requeue: tool({
    description:
      "Ask the supervisor to send an order in exception back to the status it failed from. Changes nothing until they approve.",
    schema: z.strictObject({ order_id: OrderId, reason: Reason }),
    run: async ({ order_id, reason }) => {
      const proposal = await propose("requeue", order_id, reason);
      return {
        output: {
          proposal_id: proposal.id,
          status: "waiting for the supervisor",
        },
        summary: `proposal \`${proposal.id}\``,
        proposal,
      };
    },
  }),
} satisfies Record<string, Tool<z.ZodType>>;

export type ToolName = keyof typeof TOOLS;
export const READ_TOOLS: ToolName[] = [
  "find_orders",
  "get_order",
  "stuck_parcels",
];

/** The declarations Gemini sees, generated from the same schemas the inputs are checked against. */
export const declarations = (): FunctionDeclaration[] =>
  Object.entries(TOOLS).map(([name, t]) => {
    // io "input": the schema as callers send it, so fields with a default are optional.
    const { $schema: _, ...parametersJsonSchema } = z.toJSONSchema(t.schema, {
      io: "input",
    });
    return { name, description: t.description, parametersJsonSchema };
  });

/** Runs a read tool and logs the call; proposals are logged by propose() itself. */
export async function runTool(
  name: ToolName,
  args: unknown,
): Promise<ToolResult> {
  const t = TOOLS[name] as Tool<z.ZodType>;
  const result = await t.run(args);
  if (READ_TOOLS.includes(name)) await logToolCall(name, args, result.output);
  return result;
}
