"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { Kbd } from "@/components/kbd";
import { Mono, signText } from "@/components/mono";
import { SignBand } from "@/components/sign-band";
import {
  type BoardSign,
  type Counts,
  scanTime,
  statusLabel,
} from "@/lib/order-board";
import { scanLabel } from "@/lib/tracking";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/order-state";
import type { BoardOrder } from "@/lib/orders";
import { useScreenKeys } from "@/lib/use-screen-keys";

type Row = Omit<BoardOrder, "updated_at"> & { waiting: string };
type Notice = { id: number; title: string; detail: string };

// Each step's button, and what it says while the request is in flight (DESIGN.md: a busy primary says what it is doing).
const STEP: Partial<Record<OrderStatus, [string, string]>> = {
  listed: ["List", "Listing…"],
  reserved: ["Reserve", "Reserving…"],
  picked: ["Mark picked", "Marking picked…"],
  packed: ["Mark packed", "Marking packed…"],
  shipped: ["Mark shipped", "Shipping…"],
  delivered: ["Mark delivered", "Marking delivered…"],
};

/** The legal step Enter takes: the forward step, or for an exception the requeue. */
const forward = (o: Row) => o.next_statuses.find((s) => s !== "exception");
const stepLabel = (o: Row, to: OrderStatus, busy = false) =>
  o.status === "exception"
    ? busy
      ? "Requeuing…"
      : `Requeue to ${to}`
    : STEP[to]?.[busy ? 1 : 0];
const sentence = (s: string) =>
  `${s[0].toUpperCase()}${s.slice(1)}${/[.!?]$/.test(s) ? "" : "."}`;

export function OrdersBoard({
  status,
  counts,
  sign,
  orders,
}: {
  status: OrderStatus;
  counts: Counts;
  sign: BoardSign & { figure: number };
  orders: Row[];
}) {
  // Orders this page moved, hidden at once so a quick second Enter acts on the next order, not on a stale row.
  // Tied to the orders array they were hidden from: the refreshed list from the server replaces them.
  const [gone, setGone] = useState<{ from: Row[]; ids: number[] }>({
    from: orders,
    ids: [],
  });
  const hidden = gone.from === orders ? gone.ids : [];
  const queue = orders.filter((o) => !hidden.includes(o.id));
  const router = useRouter();
  const [selected, setSelected] = useState(0);
  const [confirm, setConfirm] = useState<number | null>(null); // order waiting for a second X
  const [notice, setNotice] = useState<Notice | null>(null);
  const busy = useRef(false);
  const [pending, setPending] = useState<number | null>(null);
  const selectedRow = useRef<HTMLTableRowElement>(null);
  // After a step the order leaves this queue and the next oldest slides up under the same index.
  const current = queue[Math.min(selected, queue.length - 1)];
  const currentId = current?.id;
  const currentStop = useRef<HTMLAnchorElement>(null);

  async function move(id: number, to: OrderStatus) {
    if (busy.current) return; // a double Enter must not try the step twice
    busy.current = true;
    setPending(id);
    setConfirm(null);
    try {
      const res = await fetch(`/api/v1/orders/${id}/transitions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to }),
      });
      if (res.ok) {
        setNotice(null);
        setGone((g) => ({
          from: orders,
          ids: g.from === orders ? [...g.ids, id] : [id],
        }));
      } else {
        const p = await res.json().catch(() => null);
        setNotice({
          id,
          title: p?.title ?? `The server answered ${res.status}`,
          detail: sentence(p?.detail ?? "nothing changed; try again"),
        });
      }
      router.refresh(); // on a refusal too: someone else may have moved the order
    } catch {
      setNotice({
        id,
        title: "No answer from the server",
        detail:
          "The order may or may not have moved. The list shows what the server last said.",
      });
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  function askException(o: Row) {
    if (!o.next_statuses.includes("exception")) return;
    if (confirm === o.id) void move(o.id, "exception");
    else {
      setNotice(null);
      setConfirm(o.id);
    }
  }

  // Focus follows the selection, so a screen reader announces each order and Enter never lands on a stale button.
  useEffect(() => {
    selectedRow.current?.scrollIntoView({ block: "nearest" });
    selectedRow.current
      ?.querySelector<HTMLElement>("[data-row]")
      ?.focus({ preventScroll: true });
  }, [currentId]);

  // On a phone the strip scrolls sideways: bring the open stop into view.
  useEffect(() => {
    currentStop.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, []);

  useScreenKeys((e) => {
    // A pending "send to exception?" is answered only by X; any other key cancels it, and Enter does nothing else.
    if (confirm !== null && e.key !== "x" && e.key !== "X") {
      setConfirm(null);
      if (e.key === "Enter" || e.key === "Escape") {
        e.preventDefault();
        return;
      }
    }
    const stop = Number(e.key);
    if (Number.isInteger(stop) && stop >= 1 && stop <= ORDER_STATUSES.length) {
      e.preventDefault();
      router.push(`/orders?status=${ORDER_STATUSES[stop - 1]}`);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const last = Math.max(queue.length - 1, 0);
      const from = Math.min(selected, last);
      setSelected(
        e.key === "ArrowDown"
          ? Math.min(from + 1, last)
          : Math.max(from - 1, 0),
      );
      setConfirm(null);
      setNotice(null);
    } else if (e.key === "Enter" && current) {
      // Enter on a focused link or action button already means that control; the row's own button does not.
      if (
        e.target instanceof Element &&
        e.target.closest("a, button:not([data-row])")
      )
        return;
      const to = forward(current);
      if (!to) return;
      e.preventDefault();
      void move(current.id, to);
    } else if ((e.key === "x" || e.key === "X") && current) {
      e.preventDefault();
      askException(current);
    } else if (e.key === "Escape") {
      setConfirm(null);
      setNotice(null);
    }
  });

  return (
    <>
      {notice ? (
        <SignBand
          icon="alert"
          message={notice.title}
          detail={notice.detail}
          figure={String(notice.id)}
          figureLabel="order"
          figureMono
        />
      ) : confirm !== null ? (
        <SignBand
          icon="alert"
          message={`Send order ${confirm} to exception?`}
          detail={signText([
            "Press ",
            { code: "X" },
            " again to send it, ",
            { code: "Esc" },
            " to keep it moving.",
          ])}
          figure={String(confirm)}
          figureLabel="order"
          figureMono
        />
      ) : (
        <SignBand
          icon={sign.icon}
          message={sign.message}
          detail={signText(sign.detail)}
          figure={String(sign.figure)}
          figureLabel={sign.figureLabel}
        />
      )}

      <nav
        aria-label="Order status"
        className="overflow-x-auto px-6 [mask-image:linear-gradient(to_right,black_90%,transparent)] md:px-10 md:[mask-image:none]"
      >
        <ol className="flex min-w-[52rem] pt-6">
          {ORDER_STATUSES.map((s, i) => {
            const exception = s === "exception";
            const on = s === status;
            return (
              <li
                key={s}
                className={`relative ${exception ? "w-40 shrink-0" : "flex-1"}`}
              >
                {/* The line runs from this stop to the next; delivered ends it, exception sits off it. */}
                {!exception && s !== "delivered" && (
                  <span
                    aria-hidden="true"
                    className="absolute top-4 left-0 h-1 w-full bg-ink"
                  />
                )}
                <Link
                  href={`/orders?status=${s}`}
                  ref={on ? currentStop : undefined}
                  aria-current={on ? "page" : undefined}
                  aria-keyshortcuts={String(i + 1)}
                  className={`group relative block py-2 pr-2 hover:underline ${exception ? "text-alert" : ""}`}
                >
                  <span
                    aria-hidden="true"
                    className={`block size-5 border-4 ${exception ? "border-alert" : "border-ink"} ${on ? "bg-ink" : "bg-white"}`}
                  />
                  <span
                    className={`mt-2.5 inline-block px-2 font-mono text-[1.75rem] leading-tight font-bold tabular-nums ${on ? "bg-ink text-white" : ""}`}
                  >
                    {counts[s]}
                  </span>
                  <span className="flex items-center gap-2 pl-2 font-semibold">
                    {statusLabel(s)}
                    <Kbd>{i + 1}</Kbd>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>

      <section
        aria-label={`${statusLabel(status)} orders`}
        className="px-6 pt-6 pb-10 md:px-10"
      >
        {queue.length === 0 ? (
          <p className="border-t-2 border-ink py-6 text-lg">
            No orders are {status === "exception" ? "in exception" : status}{" "}
            right now.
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
                <th className="py-2 pr-4 font-semibold">Copies</th>
                <th className="hidden py-2 pr-4 font-semibold lg:table-cell">
                  First shelf
                </th>
                <th className="hidden py-2 pr-4 font-semibold md:table-cell">
                  Waiting
                </th>
                <th className="py-2 font-semibold">Next step</th>
              </tr>
            </thead>
            <tbody>
              {queue.map((o, i) => {
                const on = o === current;
                const to = forward(o);
                const needsLabel = to === "shipped" && !o.shipment;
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
                      <td className="py-3 pr-4 font-mono tabular-nums">
                        {o.items.length}
                      </td>
                      <td className="hidden py-3 pr-4 font-mono lg:table-cell">
                        {o.items[0]?.shelf ?? "—"}
                      </td>
                      <td className="hidden py-3 pr-4 font-mono tabular-nums md:table-cell">
                        {o.waiting}
                      </td>
                      <td className="py-3">
                        {o.status === "exception" && (
                          <span
                            className={`font-bold ${on ? "" : "text-alert"}`}
                          >
                            Was {o.previous_status}.{" "}
                          </span>
                        )}
                        {!to ? (
                          "—"
                        ) : needsLabel ? (
                          "Print label first"
                        ) : (
                          <span className="flex items-center gap-2">
                            {on && <Kbd>Enter</Kbd>}
                            {stepLabel(o, to)}
                          </span>
                        )}
                      </td>
                    </tr>
                    {on && (
                      <tr className="border-b-2 border-ink bg-well">
                        <td colSpan={7} className="px-4 pt-3 pb-4">
                          <OrderDetail
                            order={o}
                            to={to}
                            needsLabel={needsLabel}
                            pending={pending === o.id}
                            onMove={move}
                            onException={() => askException(o)}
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
        {counts[status] > orders.length && (
          <p className="mt-4">
            Showing the {orders.length} that have waited longest, of{" "}
            <Mono>{counts[status]}</Mono>.
          </p>
        )}
      </section>
    </>
  );
}

function OrderDetail({
  order: o,
  to,
  needsLabel,
  pending,
  onMove,
  onException,
}: {
  order: Row;
  to: OrderStatus | undefined;
  needsLabel: boolean;
  pending: boolean;
  onMove: (id: number, to: OrderStatus) => void;
  onException: () => void;
}) {
  return (
    <div className="grid gap-x-10 gap-y-3 md:grid-cols-[minmax(0,1fr)_auto]">
      <ul className="space-y-1">
        {o.items.map((it) => (
          <li key={it.id}>
            <span className="mr-3 inline-block w-16 font-mono font-semibold">
              {it.shelf ?? "—"}
            </span>
            {it.title}
            {it.authors.length > 0 && <>, {it.authors.join(", ")}</>}
          </li>
        ))}
      </ul>
      <div>
        <p>
          {o.address.street}, {o.address.postal_code} {o.address.city},{" "}
          {o.address.country}
          {o.shipment && (
            <span className="block">
              {o.shipment.carrier} <Mono>{o.shipment.tracking_no}</Mono>
            </span>
          )}
        </p>
        {o.shipment && o.shipment.events.length > 0 && (
          <ol aria-label="Carrier scans, newest first" className="mt-2">
            {o.shipment.events.map((e) => (
              <li
                key={`${e.code}-${e.occurred_at}`}
                className={
                  e.code === "address_unknown" ? "font-semibold text-alert" : ""
                }
              >
                <time
                  dateTime={e.occurred_at}
                  className="mr-4 inline-block w-[13ch] font-mono whitespace-nowrap tabular-nums"
                >
                  {scanTime(e.occurred_at)}
                </time>
                {scanLabel(e.code)}
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="flex flex-wrap gap-3 md:col-span-2">
        {/* Enter still asks the server, so a missing label is refused with its reason in the sign band. */}
        {needsLabel ? (
          <p className="flex h-12 items-center text-lg font-semibold">
            No label yet: print it on the{" "}
            <Link href="/labels" className="underline underline-offset-4">
              Labels screen
            </Link>
            .
          </p>
        ) : (
          to && (
            <button
              type="button"
              onClick={() => onMove(o.id, to)}
              aria-disabled={pending}
              className="flex h-12 items-center gap-3 bg-ink px-5 text-lg font-bold text-white hover:bg-frame aria-disabled:cursor-progress"
            >
              {stepLabel(o, to, pending)}
              <Kbd>Enter</Kbd>
            </button>
          )
        )}
        {o.next_statuses.includes("exception") && (
          <button
            type="button"
            onClick={onException}
            className="flex h-11 items-center gap-3 border-2 border-ink bg-white px-4 text-lg font-semibold hover:bg-well"
          >
            Exception
            <Kbd>X</Kbd>
          </button>
        )}
      </div>
    </div>
  );
}
