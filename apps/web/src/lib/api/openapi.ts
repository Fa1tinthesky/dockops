// The OpenAPI document, generated from the same Zod schemas the routes validate with, so it cannot drift from them.
import {
  OpenAPIRegistry,
  OpenApiGeneratorV31,
  type ResponseConfig,
} from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  AgentMessage,
  BookInfo,
  Decision,
  IdempotencyKey,
  InFlightShipment,
  Item,
  ItemQuery,
  NewItem,
  NewOrder,
  NewShipment,
  OrderDetail,
  OrderQuery,
  Order,
  pageOf,
  PickLine,
  Proposal,
  ProposalQuery,
  Problem,
  Shipment,
  TrackingEvent,
  Transition,
  Withdraw,
} from "./schemas";

const json = <T extends z.ZodType>(
  description: string,
  schema: T,
): ResponseConfig => ({
  description,
  content: { "application/json": { schema } },
});
const problem = (description: string): ResponseConfig => ({
  description,
  content: { "application/problem+json": { schema: Problem } },
});
const body = <T extends z.ZodType>(schema: T) => ({
  body: { required: true, content: { "application/json": { schema } } },
});
const idParam = z.object({ id: z.string().regex(/^\d+$/) });
const writeErrors = {
  403: problem("Origin not allowed (cross-site request)"),
  415: problem("Content-Type is not application/json"),
  422: problem("Validation failed; errors lists each problem"),
};

export function openApiDocument() {
  const r = new OpenAPIRegistry();

  r.registerPath({
    method: "get",
    path: "/api/v1/items",
    summary: "List copies, oldest first",
    request: { query: ItemQuery },
    responses: {
      200: json("A page of items", pageOf(Item)),
      422: problem("Invalid query"),
    },
  });
  r.registerPath({
    method: "post",
    path: "/api/v1/items",
    summary: "Add a copy to stock",
    request: {
      ...body(NewItem),
      headers: z.object({
        "Idempotency-Key": IdempotencyKey.optional().meta({
          description:
            "Retries with the same key return the first copy (200) instead of shelving another",
        }),
      }),
    },
    responses: {
      201: json("Created", Item),
      200: json(
        "Replay of an earlier request with the same Idempotency-Key",
        Item,
      ),
      ...writeErrors,
    },
  });
  r.registerPath({
    method: "get",
    path: "/api/v1/items/{id}",
    summary: "One copy",
    request: { params: idParam },
    responses: { 200: json("The item", Item), 404: problem("No such item") },
  });
  r.registerPath({
    method: "post",
    path: "/api/v1/items/{id}/withdraw",
    summary:
      "Take an in-stock copy out of stock (damaged, lost, or added by mistake)",
    request: { params: idParam, ...body(Withdraw) },
    responses: {
      200: json("The withdrawn item", Item),
      ...writeErrors,
      404: problem("No such item"),
      409: problem("The copy is not in stock or belongs to an order"),
    },
  });
  r.registerPath({
    method: "get",
    path: "/api/v1/isbn/{isbn}",
    summary: "Book details from Open Library, cached",
    description:
      "Accepts ISBN-13, ISBN-10 and hyphenated forms. Found books are cached for 30 days, unknown ISBNs for 1 day.",
    request: { params: z.object({ isbn: z.string() }) },
    responses: {
      200: json("Book details", BookInfo),
      404: problem("Open Library does not know this ISBN"),
      422: problem("Not an ISBN"),
      504: problem(
        "Open Library did not answer in time; enter the details by hand",
      ),
    },
  });
  r.registerPath({
    method: "get",
    path: "/api/v1/orders",
    summary: "List orders, oldest first",
    request: { query: OrderQuery },
    responses: {
      200: json("A page of orders", pageOf(Order)),
      422: problem("Invalid query"),
    },
  });
  r.registerPath({
    method: "post",
    path: "/api/v1/orders",
    summary: "Place an order for in-stock copies",
    request: {
      ...body(NewOrder),
      headers: z.object({
        "Idempotency-Key": IdempotencyKey.optional().meta({
          description:
            "Retries with the same key return the first order (200) instead of creating another",
        }),
      }),
    },
    responses: {
      201: json("Created", OrderDetail),
      200: json(
        "Replay of an earlier request with the same Idempotency-Key",
        OrderDetail,
      ),
      ...writeErrors,
      409: problem(
        "A copy is missing, not in stock, or already in another order",
      ),
    },
  });
  r.registerPath({
    method: "get",
    path: "/api/v1/orders/{id}",
    summary: "One order with its items (in shelf order) and shipment",
    request: { params: idParam },
    responses: {
      200: json("The order", OrderDetail),
      404: problem("No such order"),
    },
  });
  r.registerPath({
    method: "post",
    path: "/api/v1/orders/{id}/transitions",
    summary: "Move an order one step through the state machine",
    description:
      "received → listed → reserved → picked → packed → shipped → delivered; any state → exception; " +
      "exception → the state it came from. Reserving marks the copies reserved; shipping marks them sold.",
    request: { params: idParam, ...body(Transition) },
    responses: {
      200: json("The order after the transition", OrderDetail),
      ...writeErrors,
      404: problem("No such order"),
      409: problem(
        "Illegal transition (allowed lists the legal ones), stock changed, or shipping without a label",
      ),
    },
  });
  r.registerPath({
    method: "post",
    path: "/api/v1/orders/{id}/shipment",
    summary: "Buy the shipping label for a packed order",
    description:
      "Creates the order's one shipment with a tracking number in the carrier's format (simulated; no carrier API). " +
      "Asking again returns the existing shipment with 200.",
    request: { params: idParam, ...body(NewShipment) },
    responses: {
      201: json("The order with its new shipment", OrderDetail),
      200: json("The order already had a shipment", OrderDetail),
      ...writeErrors,
      404: problem("No such order"),
      409: problem("The order is not packed"),
    },
  });
  r.registerPath({
    method: "get",
    path: "/api/v1/orders/{id}/label.pdf",
    summary: "The 4x6 inch shipping label as a PDF",
    request: { params: idParam },
    responses: {
      200: {
        description: "One 4x6 inch page with a Code 128 tracking barcode",
        content: {
          "application/pdf": { schema: z.string().meta({ format: "binary" }) },
        },
      },
      404: problem("No such order, or no shipment yet"),
    },
  });
  r.registerPath({
    method: "get",
    path: "/api/v1/pick-list",
    summary: "Copies to pick, in shelf order",
    description:
      "Every copy in a reserved order, sorted by shelf (aisle, bay, level) so one walk collects them all.",
    responses: { 200: json("Pick lines in walking order", z.array(PickLine)) },
  });
  r.registerPath({
    method: "post",
    path: "/api/v1/tracking-events",
    summary: "Carrier webhook: one tracking event for a parcel",
    description:
      "Server to server, so no Origin check: the sender signs the raw body. Header Tracker-Signature: " +
      't=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>"> with TRACKER_WEBHOOK_SECRET, at most 5 minutes old. ' +
      "Only an event newer than the parcel's last one changes its status; delivered also moves a shipped order to delivered.",
    request: {
      headers: z.object({ "tracker-signature": z.string() }),
      ...body(TrackingEvent),
    },
    responses: {
      201: json("Recorded; the parcel as it now stands", Shipment),
      200: json("Already recorded (a resend); nothing changed", Shipment),
      400: problem("Malformed JSON"),
      401: problem("Signature missing, wrong or too old"),
      404: problem("No parcel with that carrier and tracking number"),
      422: problem("Validation failed; errors lists each problem"),
      503: problem("TRACKER_WEBHOOK_SECRET is not set"),
    },
  });
  r.registerPath({
    method: "get",
    path: "/api/v1/shipments/in-flight",
    summary: "Parcels the carrier still has",
    description:
      "Shipments of shipped orders that are neither delivered nor failed, with their last event. The tracker simulation polls this.",
    request: { headers: z.object({ "tracker-signature": z.string() }) },
    responses: {
      200: json("Parcels in flight", z.array(InFlightShipment)),
      401: problem("Signature missing, wrong or too old (sign the empty body)"),
      503: problem("TRACKER_WEBHOOK_SECRET is not set"),
    },
  });

  r.registerPath({
    method: "post",
    path: "/api/v1/agent/messages",
    summary: "Ask the ops agent (Gemini) one question",
    description:
      "Streams JSON lines: text as it is written, each tool call, each proposal it adds, then done with the history to send with the next question. The agent can read orders and parcels and add proposals; it cannot change an order.",
    request: body(AgentMessage),
    responses: {
      200: {
        description: "One event per line, ending with a done event",
        content: { "application/x-ndjson": { schema: z.string() } },
      },
      ...writeErrors,
      503: problem("GEMINI_API_KEY is not set"),
    },
  });
  r.registerPath({
    method: "get",
    path: "/api/v1/proposals",
    summary: "What the ops agent asks a supervisor to approve",
    description:
      "The agent cannot change an order. Its write tools only add proposals here; nothing happens until one is approved.",
    request: { query: ProposalQuery },
    responses: {
      200: json("Proposals in that status, newest first", z.array(Proposal)),
    },
  });
  for (const [verb, what] of [
    [
      "approve",
      "Runs the order's state-machine step and closes the proposal in one transaction (status executed). If the step is no longer legal, nothing changes and the proposal stays open.",
    ],
    [
      "reject",
      "Closes the proposal without touching the order (status rejected).",
    ],
  ]) {
    r.registerPath({
      method: "post",
      path: `/api/v1/proposals/{id}/${verb}`,
      summary: `${verb[0].toUpperCase()}${verb.slice(1)} a proposal`,
      description: what,
      request: { params: idParam, ...body(Decision) },
      responses: {
        200: json("The proposal as it now stands", Proposal),
        ...writeErrors,
        404: problem("No such proposal"),
        409: problem(
          verb === "approve"
            ? "Already decided, or the order moved and the step is no longer legal"
            : "Already decided",
        ),
      },
    });
  }

  return new OpenApiGeneratorV31(r.definitions).generateDocument({
    openapi: "3.1.0",
    info: {
      title: "DOCK/OPS API",
      version: "0.1.0",
      description:
        "Warehouse console API. Errors use application/problem+json (RFC 9457).",
    },
  });
}
