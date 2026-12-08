// The Labels screen's sign: the one next step for the selected packed order.
import type { SignPart } from "@/lib/intake";
import type { Carrier } from "@/lib/shipping";

type LabelSign = { message: SignPart[]; detail: SignPart[] };

export function labelSign(
  order: { id: number; shipment: { carrier: string } | null } | undefined,
  courier: Carrier | undefined,
): LabelSign {
  if (!order)
    return {
      message: ["No parcels to label"],
      detail: ["Packed orders appear here, oldest first."],
    };
  const id = { code: String(order.id) };
  if (order.shipment)
    return {
      message: ["Ship order ", id, ` with ${order.shipment.carrier}`],
      detail: [
        "Stick the label on the parcel, then press ",
        { code: "S" },
        " when it leaves.",
      ],
    };
  if (courier)
    return {
      message: [`Print the ${courier} label for order `, id],
      detail: [
        "Press ",
        { code: "Enter" },
        ": the 4x6 label opens as a PDF, one ",
        { code: "Ctrl P" },
        " from the printer.",
      ],
    };
  return {
    message: ["Choose a courier for order ", id],
    detail: [
      "Press ",
      { code: "1" },
      " to ",
      { code: "5" },
      ", then ",
      { code: "Enter" },
      " to print the label.",
    ],
  };
}
