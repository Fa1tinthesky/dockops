import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/v1/openapi.json/route";

describe("GET /api/v1/openapi.json", () => {
  it("serves an OpenAPI 3.1 document covering every route", async () => {
    const doc = await GET().json();
    expect(doc.openapi).toBe("3.1.0");
    expect(Object.keys(doc.paths).sort()).toEqual([
      "/api/v1/agent/messages",
      "/api/v1/isbn/{isbn}",
      "/api/v1/items",
      "/api/v1/items/{id}",
      "/api/v1/items/{id}/withdraw",
      "/api/v1/orders",
      "/api/v1/orders/{id}",
      "/api/v1/orders/{id}/label.pdf",
      "/api/v1/orders/{id}/shipment",
      "/api/v1/orders/{id}/transitions",
      "/api/v1/pick-list",
      "/api/v1/proposals",
      "/api/v1/proposals/{id}/approve",
      "/api/v1/proposals/{id}/reject",
      "/api/v1/shipments/in-flight",
      "/api/v1/tracking-events",
    ]);
    expect(doc.components.schemas).toHaveProperty("OrderDetail");
    expect(
      doc.paths["/api/v1/orders/{id}/transitions"].post.responses,
    ).toHaveProperty("409");
  });
});
