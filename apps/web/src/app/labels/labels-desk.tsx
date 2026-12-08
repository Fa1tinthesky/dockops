"use client";

import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { Kbd } from "@/components/kbd";
import { Mono, signText } from "@/components/mono";
import { SignBand } from "@/components/sign-band";
import { labelSign } from "@/lib/labels";
import type { BoardOrder } from "@/lib/orders";
import { CARRIERS, type Carrier } from "@/lib/shipping";
import { useScreenKeys } from "@/lib/use-screen-keys";

type Row = Omit<BoardOrder, "updated_at"> & { waiting: string };
type Notice = {
  id: number;
  done: boolean;
  title: string;
  detail: React.ReactNode;
};

const pdfUrl = (id: number) => `/api/v1/orders/${id}/label.pdf`;
const sentence = (s: string) =>
  `${s[0].toUpperCase()}${s.slice(1)}${/[.!?]$/.test(s) ? "" : "."}`;

async function problem(res: Response) {
  const p = await res.json().catch(() => null);
  return {
    title: p?.title ?? `The server answered ${res.status}`,
    detail: sentence(p?.detail ?? "nothing changed; try again"),
  };
}

export function LabelsDesk({ orders }: { orders: Row[] }) {
  const router = useRouter();
  // Orders shipped here, hidden at once; the refreshed list from the server replaces them (as on Orders).
  const [gone, setGone] = useState<{ from: Row[]; ids: number[] }>({
    from: orders,
    ids: [],
  });
  const hidden = gone.from === orders ? gone.ids : [];
  const queue = orders.filter((o) => !hidden.includes(o.id));
  const [selected, setSelected] = useState(0);
  const [couriers, setCouriers] = useState<Record<number, Carrier>>({}); // chosen, not yet bought
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, setPending] = useState<number | null>(null);
  const busy = useRef(false);
  const selectedRow = useRef<HTMLTableRowElement>(null);
  const current = queue[Math.min(selected, queue.length - 1)];
  const currentId = current?.id;

  async function run(id: number, work: () => Promise<void>) {
    if (busy.current) return; // a double key press must not buy or ship twice
    busy.current = true;
    setPending(id);
    setNotice(null);
    try {
      await work();
    } catch {
      setNotice({
        id,
        done: false,
        title: "No answer from the server",
        detail:
          "Nothing is certain. The list shows what the server last said; try again.",
      });
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  function printLabel(o: Row) {
    if (o.shipment) {
      window.open(pdfUrl(o.id), "_blank"); // a reprint
      return;
    }
    const carrier = couriers[o.id];
    if (!carrier) {
      setNotice({
        id: o.id,
        done: false,
        title: "Choose a courier first",
        detail: signText([
          "Press ",
          { code: "1" },
          " to ",
          { code: "5" },
          " for the courier, then ",
          { code: "Enter" },
          ".",
        ]),
      });
      return;
    }
    // Open the tab now, while the key press still counts as a user action, or the browser blocks it after the await.
    const tab = window.open("about:blank", "_blank");
    void run(o.id, async () => {
      const res = await fetch(`/api/v1/orders/${o.id}/shipment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ carrier }),
      });
      if (!res.ok) {
        tab?.close();
        setNotice({ id: o.id, done: false, ...(await problem(res)) });
      } else if (tab) tab.location.href = pdfUrl(o.id);
      else
        setNotice({
          id: o.id,
          done: false,
          title: "The browser blocked the label tab",
          detail: signText([
            "The label is bought. Press ",
            { code: "Enter" },
            " again to open it.",
          ]),
        });
      router.refresh();
    });
  }

  function ship(o: Row) {
    if (!o.shipment) {
      setNotice({
        id: o.id,
        done: false,
        title: "Print the label first",
        detail: "An order cannot ship without one.",
      });
      return;
    }
    const carrier = o.shipment.carrier;
    void run(o.id, async () => {
      const res = await fetch(`/api/v1/orders/${o.id}/transitions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: "shipped" }),
      });
      if (res.ok) {
        setGone((g) => ({
          from: orders,
          ids: g.from === orders ? [...g.ids, o.id] : [o.id],
        }));
        setNotice({
          id: o.id,
          done: true,
          title: `Order ${o.id} is shipped`,
          detail: `Hand the parcel to ${carrier}.`,
        });
      } else setNotice({ id: o.id, done: false, ...(await problem(res)) });
      router.refresh();
    });
  }

  const choose = (o: Row, c: Carrier) => {
    if (o.shipment) return; // the label is bought; its courier is fixed
    setNotice(null);
    setCouriers((all) => ({ ...all, [o.id]: c }));
  };

  // Focus follows the selection, as on Orders.
  useEffect(() => {
    selectedRow.current?.scrollIntoView({ block: "nearest" });
    selectedRow.current
      ?.querySelector<HTMLElement>("[data-row]")
      ?.focus({ preventScroll: true });
  }, [currentId]);

  useScreenKeys((e) => {
    const n = Number(e.key);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const last = Math.max(queue.length - 1, 0);
      const from = Math.min(selected, last);
      setSelected(
        e.key === "ArrowDown"
          ? Math.min(from + 1, last)
          : Math.max(from - 1, 0),
      );
      setNotice(null);
    } else if (!current) return;
    else if (Number.isInteger(n) && n >= 1 && n <= CARRIERS.length) {
      e.preventDefault();
      choose(current, CARRIERS[n - 1]);
    } else if (e.key === "Enter") {
      if (
        e.target instanceof Element &&
        e.target.closest("a, button:not([data-row])")
      )
        return;
      e.preventDefault();
      printLabel(current);
    } else if (e.key === "s" || e.key === "S") {
      e.preventDefault();
      ship(current);
    } else if (e.key === "Escape") setNotice(null);
  });

  const sign = labelSign(current, current ? couriers[current.id] : undefined);

  return (
    <>
      {notice ? (
        <SignBand
          icon={notice.done ? "arrow" : "alert"}
          message={notice.title}
          detail={notice.detail}
          figure={String(notice.id)}
          figureLabel="order"
          figureMono
        />
      ) : (
        <SignBand
          icon="arrow"
          message={signText(sign.message)}
          detail={signText(sign.detail)}
          figure={String(queue.length)}
          figureLabel={
            queue.length === 1 ? "parcel to ship" : "parcels to ship"
          }
        />
      )}

      <section aria-label="Packed orders" className="px-6 pt-8 pb-10 md:px-10">
        {queue.length === 0 ? (
          <p className="border-t-2 border-ink py-6 text-lg">
            No packed orders are waiting for a label.
          </p>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-ink text-sm tracking-wider uppercase">
                <th className="py-2 pr-4 pl-3 font-semibold">Order</th>
                <th className="py-2 pr-4 font-semibold">Customer</th>
                <th className="hidden py-2 pr-4 font-semibold md:table-cell">
                  City
                </th>
                <th className="hidden py-2 pr-4 font-semibold sm:table-cell">
                  Copies
                </th>
                <th className="hidden py-2 pr-4 font-semibold md:table-cell">
                  Waiting
                </th>
                <th className="py-2 font-semibold">Label</th>
              </tr>
            </thead>
            <tbody>
              {queue.map((o, i) => {
                const on = o === current;
                const chosen = couriers[o.id];
                return (
                  <Fragment key={o.id}>
                    <tr
                      ref={on ? selectedRow : undefined}
                      aria-current={on ? "true" : undefined}
                      data-surface={on ? "dark" : undefined} // yellow focus ring on the ink row
                      className={
                        on ? "bg-ink text-white" : "border-b border-well"
                      }
                    >
                      <td className="py-3 pr-4 pl-3">
                        <button
                          type="button"
                          data-row
                          onClick={() => setSelected(i)}
                          className="font-mono font-semibold tabular-nums hover:underline"
                          aria-label={`Order ${o.id}, ${o.customer_name}`}
                        >
                          {o.id}
                        </button>
                      </td>
                      <td className="py-3 pr-4">{o.customer_name}</td>
                      <td className="hidden py-3 pr-4 md:table-cell">
                        {o.address.city}
                      </td>
                      <td className="hidden py-3 pr-4 font-mono tabular-nums sm:table-cell">
                        {o.items.length}
                      </td>
                      <td className="hidden py-3 pr-4 font-mono tabular-nums md:table-cell">
                        {o.waiting}
                      </td>
                      <td className="py-3">
                        {o.shipment ? (
                          <>
                            {o.shipment.carrier}{" "}
                            <Mono>{o.shipment.tracking_no}</Mono>
                          </>
                        ) : chosen ? (
                          `${chosen}, not printed`
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                    {on && (
                      <tr className="border-b-2 border-ink bg-well">
                        <td colSpan={6} className="px-4 pt-3 pb-4">
                          <LabelDetail
                            order={o}
                            chosen={chosen}
                            pending={pending === o.id}
                            onChoose={(c) => choose(o, c)}
                            onPrint={() => printLabel(o)}
                            onShip={() => ship(o)}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

function LabelDetail({
  order: o,
  chosen,
  pending,
  onChoose,
  onPrint,
  onShip,
}: {
  order: Row;
  chosen: Carrier | undefined;
  pending: boolean;
  onChoose: (c: Carrier) => void;
  onPrint: () => void;
  onShip: () => void;
}) {
  const primary =
    "flex h-12 items-center gap-3 bg-ink px-5 text-lg font-bold text-white hover:bg-frame aria-disabled:cursor-progress";
  const secondary =
    "flex h-11 items-center gap-3 border-2 border-ink bg-white px-4 text-lg font-semibold hover:bg-well";
  return (
    <div className="grid gap-x-10 gap-y-4 md:grid-cols-[minmax(0,1fr)_auto]">
      {o.shipment ? (
        <p className="text-lg">
          {o.shipment.carrier} label <Mono>{o.shipment.tracking_no}</Mono> is
          bought.
        </p>
      ) : (
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">Courier</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {CARRIERS.map((c, i) => (
              <label
                key={c}
                className="flex cursor-pointer flex-col border-2 border-ink bg-white px-3 py-1.5 hover:bg-well has-checked:bg-ink has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
              >
                <input
                  type="radio"
                  name={`courier-${o.id}`}
                  value={c}
                  checked={chosen === c}
                  onChange={() => onChoose(c)}
                  aria-keyshortcuts={String(i + 1)}
                  className="sr-only"
                />
                <span className="font-mono text-xl leading-tight font-bold">
                  {i + 1}
                </span>
                <span className="text-sm font-semibold whitespace-nowrap">
                  {c}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <p>
        {o.customer_name}
        <br />
        {o.address.street}, {o.address.postal_code} {o.address.city},{" "}
        {o.address.country}
        <br />
        {o.items.length} {o.items.length === 1 ? "copy" : "copies"}
      </p>
      <div className="flex flex-wrap gap-3 md:col-span-2">
        {o.shipment ? (
          <>
            <button
              type="button"
              onClick={onShip}
              aria-disabled={pending}
              className={primary}
            >
              {pending ? "Shipping…" : "Mark shipped"}
              <Kbd>S</Kbd>
            </button>
            <button type="button" onClick={onPrint} className={secondary}>
              Reprint label
              <Kbd>Enter</Kbd>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onPrint}
            aria-disabled={pending || !chosen}
            className={`${primary} aria-disabled:bg-frame`}
          >
            {pending
              ? "Buying the label…"
              : chosen
                ? `Print ${chosen} label`
                : "Print label"}
            <Kbd>Enter</Kbd>
          </button>
        )}
      </div>
    </div>
  );
}
