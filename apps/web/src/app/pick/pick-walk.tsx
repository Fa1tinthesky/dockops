"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Kbd } from "@/components/kbd";
import { Mono, signText } from "@/components/mono";
import { SignBand } from "@/components/sign-band";
import type { PickLine } from "@/lib/api/schemas";
import { gradeLabel } from "@/lib/intake";
import { nextUnticked, orderComplete, orderProgress } from "@/lib/pick";
import { useScreenKeys } from "@/lib/use-screen-keys";

type Notice = { id: number; done: boolean; title: string; detail: string };

// shortcut: ticks live in this page; a reload forgets a half-picked order. Store them per user once there are logins.
export function PickWalk({
  lines,
  printedAt,
}: {
  lines: PickLine[];
  printedAt: string;
}) {
  const router = useRouter();
  const [ticked, setTicked] = useState<ReadonlySet<number>>(new Set());
  // Orders picked here, hidden at once; the refreshed list from the server replaces them (as on Orders).
  const [gone, setGone] = useState<{ from: PickLine[]; ids: number[] }>({
    from: lines,
    ids: [],
  });
  const hidden = gone.from === lines ? gone.ids : [];
  const walk = lines.filter((l) => !hidden.includes(l.order_id));
  const [selected, setSelected] = useState<number | null>(null); // an item id
  const [notice, setNotice] = useState<Notice | null>(null);
  // The selected copy, or (none yet, or its order just left) the first copy still on a shelf.
  const found = walk.findIndex((l) => l.item_id === selected);
  const index = found === -1 ? nextUnticked(walk, ticked, 0) : found;
  const current = walk[index];
  const currentId = current?.item_id;
  const selectedRow = useRef<HTMLTableRowElement>(null);
  const left = walk.filter((l) => !ticked.has(l.item_id)).length;

  async function markPicked(orderId: number) {
    try {
      const res = await fetch(`/api/v1/orders/${orderId}/transitions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: "picked" }),
      });
      if (res.ok) {
        setGone((g) => ({
          from: lines,
          ids: g.from === lines ? [...g.ids, orderId] : [orderId],
        }));
        setNotice({
          id: orderId,
          done: true,
          title: `Order ${orderId} is picked`,
          detail: "All its copies are in the tote. Keep walking.",
        });
      } else {
        const p = await res.json().catch(() => null);
        setNotice({
          id: orderId,
          done: false,
          title: p?.title ?? `The server answered ${res.status}`,
          detail: `Order ${orderId} is still reserved. Its copies stay ticked; check it on the Orders screen.`,
        });
      }
      router.refresh();
    } catch {
      setNotice({
        id: orderId,
        done: false,
        title: "No answer from the server",
        detail: `Order ${orderId} may or may not be marked picked. Untick and tick a copy to try again.`,
      });
    }
  }

  function toggle(line: PickLine) {
    const next = new Set(ticked);
    setNotice(null);
    if (next.has(line.item_id)) {
      next.delete(line.item_id);
      setTicked(next);
      setSelected(line.item_id);
      return;
    }
    next.add(line.item_id);
    setTicked(next);
    // Walk on to the next copy still on a shelf.
    const i = walk.indexOf(line);
    setSelected(walk[nextUnticked(walk, next, i + 1)]?.item_id ?? line.item_id);
    if (orderComplete(walk, next, line.order_id))
      void markPicked(line.order_id);
  }

  // Focus follows the selection: Space then ticks the focused checkbox natively, and a screen reader hears the copy.
  useEffect(() => {
    selectedRow.current?.scrollIntoView({ block: "nearest" });
    selectedRow.current
      ?.querySelector<HTMLElement>("input")
      ?.focus({ preventScroll: true });
  }, [currentId]);

  useScreenKeys((e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const to =
        e.key === "ArrowDown"
          ? Math.min(index + 1, walk.length - 1)
          : Math.max(index - 1, 0);
      setSelected(walk[to]?.item_id ?? null);
      setNotice(null);
    } else if (e.key === " " && current) {
      // A focused checkbox or button handles Space itself.
      if (e.target instanceof Element && e.target.closest("input, button, a"))
        return;
      e.preventDefault();
      toggle(current);
    } else if (e.key === "Escape") setNotice(null);
  });

  return (
    <>
      <div className="print:hidden">
        {notice ? (
          <SignBand
            icon={notice.done ? "arrow" : "alert"}
            message={notice.title}
            detail={notice.detail}
            figure={String(notice.id)}
            figureLabel="order"
            figureMono
          />
        ) : current && left > 0 ? (
          <SignBand
            icon="arrow"
            message={
              <>
                Go to shelf <Mono>{current.shelf}</Mono>
              </>
            }
            detail={signText([
              `${current.title}, for order `,
              { code: String(current.order_id) },
              ". Press ",
              { code: "Space" },
              " when it is in the tote.",
            ])}
            figure={String(left)}
            figureLabel={left === 1 ? "copy to pick" : "copies to pick"}
          />
        ) : (
          <SignBand
            icon="arrow"
            message="Nothing to pick"
            detail="Reserve an order on the Orders screen and its copies appear here in shelf order."
            figure="0"
            figureLabel="copies to pick"
          />
        )}
      </div>

      <section
        aria-label="Pick list"
        className="px-6 pt-8 pb-10 md:px-10 print:p-0"
      >
        <h1 className="mb-4 hidden text-2xl font-bold print:block">
          Pick list, {printedAt}, {walk.length}{" "}
          {walk.length === 1 ? "copy" : "copies"}
        </h1>
        {walk.length === 0 ? (
          <p className="border-t-2 border-ink py-6 text-lg">
            No reserved orders are waiting to be picked.
          </p>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-ink text-sm tracking-wider uppercase">
                <th className="w-14 py-2 pl-3 font-semibold">
                  <span className="sr-only">In the tote</span>
                </th>
                <th className="py-2 pr-4 font-semibold">Shelf</th>
                <th className="py-2 pr-4 font-semibold">Title</th>
                <th className="hidden py-2 pr-4 font-semibold md:table-cell">
                  Author
                </th>
                <th className="hidden py-2 pr-4 font-semibold lg:table-cell">
                  Grade
                </th>
                <th className="py-2 font-semibold">Order</th>
              </tr>
            </thead>
            <tbody>
              {walk.map((l) => {
                const on = l === current;
                const inTote = ticked.has(l.item_id);
                const p = orderProgress(walk, ticked, l.order_id);
                return (
                  <tr
                    key={l.item_id}
                    ref={on ? selectedRow : undefined}
                    aria-current={on ? "true" : undefined}
                    data-surface={on ? "dark" : undefined} // yellow focus ring on the ink row
                    className={
                      on
                        ? "bg-ink text-white print:bg-transparent print:text-ink"
                        : "border-b border-well"
                    }
                  >
                    <td className="pl-3">
                      {/* The whole cell is the tick target, 44px or more, for a thumb on a phone. */}
                      <label className="flex size-11 cursor-pointer items-center">
                        <input
                          type="checkbox"
                          checked={inTote}
                          onChange={() => toggle(l)}
                          onFocus={() => setSelected(l.item_id)}
                          aria-label={`${l.title}, shelf ${l.shelf}, in the tote`}
                          className="size-6 cursor-pointer appearance-none border-2 border-current checked:bg-current"
                        />
                      </label>
                    </td>
                    <td className="py-3 pr-4 font-mono text-lg font-bold whitespace-nowrap">
                      {l.shelf}
                    </td>
                    <td className={`py-3 pr-4 ${inTote ? "line-through" : ""}`}>
                      {l.title}
                    </td>
                    <td className="hidden py-3 pr-4 md:table-cell">
                      {l.authors.join(", ") || "—"}
                    </td>
                    <td className="hidden py-3 pr-4 lg:table-cell">
                      {gradeLabel(l.condition)}
                    </td>
                    <td className="py-3 font-mono whitespace-nowrap tabular-nums">
                      {l.order_id}{" "}
                      <span className="hidden font-sans text-sm sm:inline">
                        <span className="sr-only">copies in the tote: </span>
                        <span className="font-mono">
                          {p.ticked}/{p.total}
                        </span>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {walk.length > 0 && (
          <p className="mt-4 hidden md:block print:hidden">
            <Kbd>Ctrl P</Kbd> prints this list as a paper pick sheet.
          </p>
        )}
      </section>
    </>
  );
}
