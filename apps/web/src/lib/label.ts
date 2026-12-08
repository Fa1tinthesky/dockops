import { code128 } from "bwip-js/node";
import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import type { OrderDetail, Shipment } from "@/lib/api/schemas";

// 4x6 inch, the standard thermal shipping label, in PDF points (72 per inch). Portrait.
export const LABEL_SIZE = { width: 4 * 72, height: 6 * 72 };
const M = 14; // margin
const INK = rgb(0, 0, 0);

// shortcut: the standard PDF fonts only cover Western European letters (WinAnsi), so names lose their accents
// ("Ceska posta"), as many carrier label systems do anyway. Embed a TTF via @pdf-lib/fontkit to print č, ř, ě.
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "") // accents split off by NFD
    .replace(/[^\x20-\x7e]/g, "?");

/** The largest size up to `max` at which the text fits the width; long text is cut with an ellipsis at `min`. */
export function fit(
  text: string,
  font: PDFFont,
  max: number,
  width: number,
  min = 8,
) {
  min = Math.min(min, max); // small print (FROM at 7pt) must not be cut just for being small
  for (let size = max; size >= min; size--)
    if (font.widthOfTextAtSize(text, size) <= width) return { text, size };
  let cut = text;
  while (cut.length > 1 && font.widthOfTextAtSize(`${cut}...`, min) > width)
    cut = cut.slice(0, -1);
  return { text: `${cut}...`, size: min };
}

/** The shipping label for an order with a shipment: carrier, sender, recipient and a Code 128 tracking barcode. */
export async function renderLabel(
  order: OrderDetail & { shipment: Shipment },
  from: string[],
): Promise<Uint8Array> {
  const { shipment, address } = order;
  const pdf = await PDFDocument.create();
  // Metadata names the parcel, so a saved file says what it is (and tests can read it back).
  pdf.setTitle(
    `Label ${order.id} ${plain(shipment.carrier)} ${shipment.tracking_no}`,
  );
  pdf.setSubject(shipment.tracking_no);
  const page = pdf.addPage([LABEL_SIZE.width, LABEL_SIZE.height]);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const mono = await pdf.embedFont(StandardFonts.CourierBold);
  const width = LABEL_SIZE.width - 2 * M;
  let y = LABEL_SIZE.height - M;

  const line = (text: string, font: PDFFont, max: number) => {
    const f = fit(plain(text), font, max, width);
    y -= f.size * 1.15;
    page.drawText(f.text, { x: M, y, size: f.size, font, color: INK });
  };
  const rule = (gap = 8) => {
    y -= gap;
    page.drawLine({
      start: { x: M, y },
      end: { x: M + width, y },
      thickness: 1.5,
      color: INK,
    });
    y -= gap;
  };

  // Carrier band: what the courier looks for first. Solid black prints well on thermal paper.
  page.drawRectangle({
    x: 0,
    y: y - 34,
    width: LABEL_SIZE.width,
    height: 34 + M,
    color: INK,
  });
  page.drawText(plain(shipment.carrier), {
    x: M,
    y: y - 24,
    size: 22,
    font: bold,
    color: rgb(1, 1, 1),
  });
  const ref = `Order ${order.id}`;
  page.drawText(ref, {
    x: M + width - regular.widthOfTextAtSize(ref, 11),
    y: y - 22,
    size: 11,
    font: regular,
    color: rgb(1, 1, 1),
  });
  y -= 34 + 10;

  line("FROM", bold, 7);
  for (const l of from) line(l, regular, 9);
  rule();

  line("TO", bold, 8);
  line(order.customer_name, bold, 18);
  line(address.street, regular, 14);
  line(`${address.postal_code} ${address.city}`, bold, 14);
  line(address.country, regular, 14);
  rule(10);

  // Code 128 of the tracking number, as carriers scan it. Drawn at its own aspect ratio, as wide as fits.
  const png = await pdf.embedPng(
    await code128({
      bcid: "code128",
      text: shipment.tracking_no,
      scale: 3,
      height: 26,
    }),
  );
  const barcode = png.scaleToFit(width, 120); // tall bars forgive a skewed hand scanner
  y -= barcode.height;
  page.drawImage(png, { x: M + (width - barcode.width) / 2, y, ...barcode });
  const tn = fit(shipment.tracking_no, mono, 16, width);
  y -= tn.size + 6;
  page.drawText(tn.text, {
    x: M + (width - mono.widthOfTextAtSize(tn.text, tn.size)) / 2,
    y,
    size: tn.size,
    font: mono,
    color: INK,
  });

  const count = order.items.length;
  page.drawText(`${count} ${count === 1 ? "item" : "items"}`, {
    x: M,
    y: M,
    size: 8,
    font: regular,
    color: INK,
  });
  return pdf.save();
}
