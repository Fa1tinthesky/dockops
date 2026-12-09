// Request and response shapes. Zod validates requests; the same schemas generate the OpenAPI spec and the TS types.
// JSON fields use the database column names (snake_case, like Stripe or GitHub), so rows need no mapping layer.
// Request schemas are strict: an unknown field such as "status" is a 422, not silently ignored.
import { z } from "zod";
import { isIsbn13 } from "@/lib/isbn";
import { ORDER_STATUSES } from "@/lib/order-state";
import { CARRIERS } from "@/lib/shipping";
import { EVENT_CODES } from "@/lib/tracking";

const Id = z.int().positive();
const Timestamp = z.iso.datetime();

export const ItemStatus = z
  .enum(["in_stock", "reserved", "sold", "withdrawn"])
  .meta({ id: "ItemStatus" });
export const OrderStatus = z.enum(ORDER_STATUSES).meta({ id: "OrderStatus" });
export const ShipmentStatus = z
  .enum([
    "label_created",
    "in_transit",
    "out_for_delivery",
    "delivered",
    "exception",
  ])
  .meta({ id: "ShipmentStatus" });

export const NewItem = z
  .strictObject({
    isbn: z
      .string()
      .refine(
        isIsbn13,
        "not a valid ISBN-13: 13 digits, 978 or 979 prefix, correct check digit",
      )
      .nullable()
      .default(null)
      .meta({
        description: "null for books printed before ISBNs (roughly pre-1970)",
        example: "9780132119177",
      }),
    title: z.string().trim().min(1).max(500),
    authors: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
    condition: z
      .int()
      .min(1)
      .max(4)
      .meta({ description: "1 like new, 2 very good, 3 good, 4 acceptable" }),
    shelf: z
      .string()
      .regex(/^[A-Z]-\d{2}-\d$/, "shelf is aisle-bay-level, e.g. B-07-3")
      .meta({ example: "B-07-3" }),
    price_cents: z
      .int()
      .min(0)
      .max(10_000_000)
      .meta({ description: "CZK in haléře (1/100)" }),
  })
  .meta({ id: "NewItem" });

export const Item = z
  .object({
    id: Id,
    isbn: z.string().nullable(),
    title: z.string(),
    authors: z.array(z.string()),
    condition: z.int(),
    shelf: z.string(),
    price_cents: z.int(),
    status: ItemStatus,
    created_at: Timestamp,
    updated_at: Timestamp,
  })
  .meta({ id: "Item" });

export const Address = z
  .strictObject({
    street: z.string().trim().min(1).max(200),
    city: z.string().trim().min(1).max(100),
    postal_code: z.string().trim().min(1).max(20),
    country: z.string().regex(/^[A-Z]{2}$/, "ISO 3166 alpha-2 code, e.g. CZ"),
  })
  .meta({ id: "Address" });

export const NewOrder = z
  .strictObject({
    customer_name: z.string().trim().min(1).max(200),
    address: Address,
    item_ids: z
      .array(Id)
      .min(1)
      .max(50)
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "item_ids must not repeat",
      ),
  })
  .meta({ id: "NewOrder" });

export const Order = z
  .object({
    id: Id,
    status: OrderStatus,
    previous_status: OrderStatus.nullable().meta({
      description: "set only in exception: where a requeue returns",
    }),
    customer_name: z.string(),
    address: Address,
    created_at: Timestamp,
    updated_at: Timestamp,
    next_statuses: z
      .array(OrderStatus)
      .meta({ description: "the transitions allowed from here" }),
  })
  .meta({ id: "Order" });

export const Shipment = z
  .object({
    id: Id,
    carrier: z.string(),
    tracking_no: z.string(),
    status: ShipmentStatus,
    last_event_at: Timestamp.nullable(),
  })
  .meta({ id: "Shipment" });

export const OrderDetail = Order.extend({
  items: z.array(Item),
  shipment: Shipment.nullable(),
}).meta({
  id: "OrderDetail",
});

export const Transition = z
  .strictObject({ to: OrderStatus })
  .meta({ id: "Transition" });

export const NewShipment = z
  .strictObject({ carrier: z.enum(CARRIERS) })
  .meta({ id: "NewShipment" });

export const PickLine = z
  .object({
    shelf: z.string(),
    item_id: Id,
    order_id: Id,
    isbn: z.string().nullable(),
    title: z.string(),
    authors: z.array(z.string()),
    condition: z.int(),
  })
  .meta({ id: "PickLine" });

/** A carrier webhook. The parcel is named the way the carrier knows it: carrier plus tracking number. */
export const TrackingEvent = z
  .strictObject({
    carrier: z.enum(CARRIERS),
    tracking_no: z.string().min(1).max(40),
    code: z.enum(EVENT_CODES), // shortcut: unknown codes are a 422; a real carrier's new code would need adding here
    occurred_at: Timestamp,
    payload: z.record(z.string(), z.unknown()).default({}),
  })
  .meta({ id: "TrackingEvent" });

/** A parcel the carrier still has: its order is shipped and it is neither delivered nor failed. */
export const InFlightShipment = z
  .object({
    carrier: z.string(),
    tracking_no: z.string(),
    last_code: z.string().nullable(),
    since: Timestamp.meta({
      description:
        "When the last event happened, or when the order shipped if none has",
    }),
  })
  .meta({ id: "InFlightShipment" });
export type InFlightShipment = z.infer<typeof InFlightShipment>;

export const AuditStatus = z
  .enum(["proposed", "approved", "rejected", "executed"])
  .meta({ id: "AuditStatus" });

/** Something the ops agent asks a supervisor to approve. Nothing happens to the order until then. */
export const Proposal = z
  .object({
    id: Id,
    action: z.enum(["exception", "requeue"]),
    order_id: Id,
    to: OrderStatus.meta({
      description: "The status approving moves the order to",
    }),
    reason: z.string(),
    status: AuditStatus,
    created_at: Timestamp,
    updated_at: Timestamp,
    order_status: OrderStatus.meta({ description: "The order's status now" }),
    customer_name: z.string(),
  })
  .meta({ id: "Proposal" });
export type Proposal = z.infer<typeof Proposal>;

export const ProposalQuery = z.strictObject({
  status: AuditStatus.default("proposed"),
});

/**
 * One question to the ops agent, with the conversation so far as Gemini returned it. The page keeps the
 * history; a client could send a made-up one, but the agent still only proposes, and a person approves.
 */
export const AgentMessage = z
  .strictObject({
    message: z.string().trim().min(1).max(2000),
    history: z
      .array(
        z.object({
          role: z.enum(["user", "model"]),
          parts: z.array(z.record(z.string(), z.unknown())).min(1).max(50),
        }),
      )
      .max(200),
  })
  .meta({ id: "AgentMessage" });

/** Approve and reject take an empty JSON body: it is what puts them through the Origin check. */
export const Decision = z.strictObject({}).meta({ id: "Decision" });

const pageQuery = {
  after: z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .meta({ description: "next_after from the previous page" }),
  limit: z.coerce.number().int().min(1).max(200).default(50),
};

export const ItemQuery = z.object({
  status: ItemStatus.optional(),
  q: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .optional()
    .meta({ description: "title or author contains, or exact ISBN" }),
  ...pageQuery,
});

export const OrderQuery = z.object({
  status: OrderStatus.optional(),
  ...pageQuery,
});

export const IdempotencyKey = z.string().min(1).max(200);

export const Problem = z
  .object({
    type: z.string(),
    title: z.string(),
    status: z.int(),
    detail: z.string().optional(),
    errors: z
      .array(z.object({ path: z.string(), message: z.string() }))
      .optional(),
  })
  .meta({ id: "Problem" });

export const BookInfo = z
  .object({
    isbn: z.string(),
    title: z.string(),
    authors: z.array(z.string()),
    publish_date: z.string().nullable().meta({
      description: "as Open Library gives it, e.g. 1999 or Oct 20, 1999",
    }),
    cover_url: z.url().nullable(),
  })
  .meta({ id: "BookInfo" });

// Withdrawing takes no options; the empty body still goes through readJson, so the CSRF checks apply.
export const Withdraw = z.strictObject({}).meta({ id: "Withdraw" });

export const pageOf = <T extends z.ZodType>(schema: T) =>
  z.object({ data: z.array(schema), next_after: Id.nullable() });

export type Item = z.infer<typeof Item>;
export type Order = z.infer<typeof Order>;
export type OrderDetail = z.infer<typeof OrderDetail>;
export type Shipment = z.infer<typeof Shipment>;
export type BookInfo = z.infer<typeof BookInfo>;
export type PickLine = z.infer<typeof PickLine>;
