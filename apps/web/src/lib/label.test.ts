import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import type { OrderDetail, Shipment } from "@/lib/api/schemas";
import { fit, LABEL_SIZE, renderLabel } from "./label";

const shipment: Shipment = {
  id: 1,
  carrier: "Česká pošta",
  tracking_no: "DR123456789CZ",
  status: "label_created",
  last_event_at: null,
};
const order = {
  id: 10023,
  status: "packed",
  previous_status: null,
  customer_name: "Jiří Dvořák",
  address: {
    street: "Lipová 12",
    city: "Brno",
    postal_code: "602 00",
    country: "CZ",
  },
  created_at: "2026-12-08T10:00:00.000Z",
  updated_at: "2026-12-08T10:00:00.000Z",
  next_statuses: ["shipped", "exception"],
  items: [],
  shipment,
} satisfies OrderDetail & { shipment: Shipment };

describe("renderLabel", () => {
  it("is one 4x6 inch page that names its parcel", async () => {
    const pdf = await PDFDocument.load(
      await renderLabel(order, ["DOCK/OPS Books", "Praha"]),
    );
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getPage(0).getSize()).toEqual(LABEL_SIZE);
    expect(LABEL_SIZE).toEqual({ width: 288, height: 432 });
    expect(pdf.getTitle()).toBe("Label 10023 Ceska posta DR123456789CZ");
    expect(pdf.getSubject()).toBe("DR123456789CZ");
  });

  it("prints Czech names (without accents) and very long ones without failing", async () => {
    const long = {
      ...order,
      customer_name: "Ř".repeat(5) + " " + "Novák-".repeat(30),
    };
    await expect(
      renderLabel(long, ["Žluťoučký kůň s.r.o."]),
    ).resolves.toBeInstanceOf(Uint8Array);
  });
});

describe("fit", () => {
  it("keeps short small print whole and shrinks or cuts what is too wide", async () => {
    const font = await (
      await PDFDocument.create()
    ).embedFont(StandardFonts.Helvetica);
    expect(fit("FROM", font, 7, 260)).toEqual({ text: "FROM", size: 7 });
    expect(fit("Jakub Horak", font, 18, 260)).toEqual({
      text: "Jakub Horak",
      size: 18,
    });
    const long = fit("Novak-".repeat(30), font, 18, 260);
    expect(long.size).toBe(8);
    expect(long.text.endsWith("...")).toBe(true);
    expect(font.widthOfTextAtSize(long.text, 8)).toBeLessThanOrEqual(260);
  });
});
