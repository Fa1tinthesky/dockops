"use client";

import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { Kbd } from "@/components/kbd";
import { Mono, signText } from "@/components/mono";
import { SignBand } from "@/components/sign-band";
import {
  agentSign,
  type ChatPart,
  chatParts,
  ndjsonLines,
  proposalLabel,
} from "@/lib/agent-chat";
import type { AgentEvent } from "@/lib/agent/loop";
import type { Proposal } from "@/lib/api/schemas";
import { isTyping } from "@/lib/intake";
import { scanTime, statusLabel } from "@/lib/order-board";
import { useScreenKeys } from "@/lib/use-screen-keys";

type Notice = { orderId: number; title: string; detail: string };
type Decision = "approve" | "reject";
type Entry =
  | { kind: "text"; text: string }
  | { kind: "tool"; name: string; ok: boolean; summary: string }
  | { kind: "error"; message: string };
type Turn = { question: string; entries: Entry[] };
type History = Extract<AgentEvent, { type: "done" }>["history"];

const SUGGESTIONS = [
  "Which parcels are stuck?",
  "Which orders have waited longest?",
];
const sentence = (s: string) =>
  `${s[0].toUpperCase()}${s.slice(1)}${/[.!?]$/.test(s) ? "" : "."}`;
const secondary =
  "flex h-11 items-center gap-3 border-2 border-ink bg-white px-4 text-lg font-semibold hover:bg-well";

export function AgentDesk({ proposals }: { proposals: Proposal[] }) {
  const router = useRouter();
  // Proposals this page decided, hidden at once so a quick second A acts on the next one, not a stale row.
  const [gone, setGone] = useState<{ from: Proposal[]; ids: number[] }>({
    from: proposals,
    ids: [],
  });
  const hidden = gone.from === proposals ? gone.ids : [];
  const queue = proposals.filter((p) => !hidden.includes(p.id));
  const [selected, setSelected] = useState(0);
  const current = queue[Math.min(selected, queue.length - 1)];
  const [confirm, setConfirm] = useState<Proposal | null>(null); // waiting for a second R
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, setPending] = useState<{ id: number; d: Decision } | null>(
    null,
  );
  const busy = useRef(false);
  const selectedRow = useRef<HTMLTableRowElement>(null);

  async function decide(p: Proposal, d: Decision) {
    if (busy.current) return; // a double A must not decide twice
    busy.current = true;
    setPending({ id: p.id, d });
    setConfirm(null);
    try {
      const res = await fetch(`/api/v1/proposals/${p.id}/${d}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (res.ok) {
        setNotice(null);
        setGone((g) => ({
          from: proposals,
          ids: g.from === proposals ? [...g.ids, p.id] : [p.id],
        }));
      } else {
        const problem = await res.json().catch(() => null);
        setNotice({
          orderId: p.order_id,
          title: problem?.title ?? `The server answered ${res.status}`,
          detail: sentence(problem?.detail ?? "nothing changed; try again"),
        });
      }
      router.refresh(); // on a refusal too: the order may have moved meanwhile
    } catch {
      setNotice({
        orderId: p.order_id,
        title: "No answer from the server",
        detail:
          "The proposal may or may not be decided. The queue shows what the server last said.",
      });
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  function askReject(p: Proposal) {
    if (confirm?.id === p.id) void decide(p, "reject");
    else {
      setNotice(null);
      setConfirm(p);
    }
  }

  // Focus follows the selection, so a screen reader announces each proposal.
  useEffect(() => {
    if (isTyping(document.activeElement)) return; // a proposal arriving mid-answer must not steal the question field
    selectedRow.current?.scrollIntoView({ block: "nearest" });
    selectedRow.current
      ?.querySelector<HTMLElement>("[data-row]")
      ?.focus({ preventScroll: true });
  }, [current?.id]);

  const question = useRef<HTMLInputElement>(null);

  useScreenKeys((e) => {
    // A held key auto-repeats: A and R act once per press, so holding one never decides proposal after proposal.
    // A pending reject is answered only by R; any other key keeps the proposal.
    if (confirm && e.key !== "r" && e.key !== "R") {
      setConfirm(null);
      if (e.key === "Escape" || e.key === "Enter") {
        e.preventDefault();
        return;
      }
    }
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
    } else if ((e.key === "a" || e.key === "A") && current && !e.repeat) {
      e.preventDefault();
      void decide(current, "approve");
    } else if ((e.key === "r" || e.key === "R") && current && !e.repeat) {
      e.preventDefault();
      askReject(current);
    } else if (e.key === "/") {
      e.preventDefault();
      question.current?.focus();
    } else if (e.key === "Escape") {
      setNotice(null);
    }
  });

  const sign = agentSign(current, queue.length);

  return (
    <>
      {notice ? (
        <SignBand
          icon="alert"
          message={notice.title}
          detail={notice.detail}
          figure={String(notice.orderId)}
          figureLabel="order"
          figureMono
        />
      ) : confirm ? (
        <SignBand
          icon="alert"
          message={`Reject the proposal for order ${confirm.order_id}?`}
          detail={signText([
            "Press ",
            { code: "R" },
            " again to reject it, ",
            { code: "Esc" },
            " to keep it.",
          ])}
          figure={String(confirm.order_id)}
          figureLabel="order"
          figureMono
        />
      ) : (
        <SignBand
          icon="arrow"
          message={sign.message}
          detail={signText(sign.detail)}
          figure={String(queue.length)}
          figureLabel={sign.figureLabel}
        />
      )}

      <div className="grid gap-x-10 gap-y-10 px-6 pt-6 pb-10 md:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <section aria-labelledby="queue-heading">
          <h2 id="queue-heading" className="pb-2 text-2xl font-bold">
            Open proposals
          </h2>
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-ink text-sm tracking-wider uppercase">
                <th className="py-2 pr-4 pl-3 font-semibold">Order</th>
                <th className="py-2 pr-4 font-semibold">Proposal</th>
                <th className="hidden py-2 pr-4 font-semibold md:table-cell">
                  Customer
                </th>
                <th className="hidden py-2 pr-4 font-semibold xl:table-cell">
                  Order now
                </th>
                <th className="hidden py-2 font-semibold md:table-cell">
                  Proposed
                </th>
              </tr>
            </thead>
            <tbody>
              {queue.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 pl-3 text-lg">
                    No proposals are waiting. The agent proposes only when you
                    ask it about an order or parcel.
                  </td>
                </tr>
              )}
              {queue.map((p, i) => {
                const on = p === current;
                return (
                  <Fragment key={p.id}>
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
                          aria-label={`Order ${p.order_id}, ${proposalLabel(p)}`}
                        >
                          {p.order_id}
                        </button>
                      </td>
                      <td className="py-3 pr-4">{proposalLabel(p)}</td>
                      <td className="hidden py-3 pr-4 md:table-cell">
                        {p.customer_name}
                      </td>
                      <td className="hidden py-3 pr-4 xl:table-cell">
                        {statusLabel(p.order_status)}
                      </td>
                      <td className="hidden py-3 font-mono whitespace-nowrap tabular-nums md:table-cell">
                        <time dateTime={p.created_at}>
                          {scanTime(p.created_at)}
                        </time>
                      </td>
                    </tr>
                    {on && (
                      <tr className="border-b-2 border-ink bg-well">
                        <td colSpan={5} className="px-4 pt-3 pb-4">
                          <p className="max-w-[70ch]">
                            <span className="font-semibold">
                              The agent&rsquo;s reason:
                            </span>{" "}
                            {renderParts(chatParts(p.reason))}
                          </p>
                          <p className="mt-1 md:hidden">
                            {p.customer_name}, now {p.order_status}.
                          </p>
                          <div className="mt-3 flex flex-wrap gap-3">
                            <button
                              type="button"
                              onClick={() => void decide(p, "approve")}
                              aria-disabled={pending?.id === p.id}
                              aria-keyshortcuts="A"
                              className="flex h-12 items-center gap-3 bg-ink px-5 text-lg font-bold text-white hover:bg-frame aria-disabled:cursor-progress"
                            >
                              {pending?.id === p.id && pending.d === "approve"
                                ? "Approving…"
                                : "Approve"}
                              <Kbd>A</Kbd>
                            </button>
                            <button
                              type="button"
                              onClick={() => askReject(p)}
                              aria-disabled={pending?.id === p.id}
                              aria-keyshortcuts="R"
                              className={`${secondary} aria-disabled:cursor-progress`}
                            >
                              {pending?.id === p.id && pending.d === "reject"
                                ? "Rejecting…"
                                : "Reject"}
                              <Kbd>R</Kbd>
                            </button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </section>

        <Conversation inputRef={question} onProposal={() => router.refresh()} />
      </div>
    </>
  );
}

function Conversation({
  inputRef,
  onProposal,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  onProposal: () => void;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [history, setHistory] = useState<History>([]);
  const [draft, setDraft] = useState("");
  const [asking, setAsking] = useState(false);
  const [announce, setAnnounce] = useState("");
  const log = useRef<HTMLOListElement>(null);

  // Keep the newest words in view while the answer streams in.
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [turns]);

  const add = (entry: Entry) =>
    setTurns((ts) => {
      const last = ts[ts.length - 1];
      const prev = last.entries[last.entries.length - 1];
      const entries =
        entry.kind === "text" && prev?.kind === "text"
          ? [
              ...last.entries.slice(0, -1),
              { kind: "text" as const, text: prev.text + entry.text },
            ]
          : [...last.entries, entry];
      return [...ts.slice(0, -1), { ...last, entries }];
    });

  async function ask(text: string) {
    const message = text.trim();
    if (!message || asking) return;
    setAsking(true);
    setDraft("");
    setAnnounce("");
    setTurns((ts) => [...ts, { question: message, entries: [] }]);
    try {
      const res = await fetch("/api/v1/agent/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history }),
      });
      if (!res.ok || !res.body) {
        const problem = await res.json().catch(() => null);
        add({
          kind: "error",
          message: [
            problem?.title ?? `The server answered ${res.status}`,
            problem?.detail,
          ]
            .filter(Boolean)
            .join(": "),
        });
        return;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const parsed = ndjsonLines(rest + value);
        rest = parsed.rest;
        for (const e of parsed.events as AgentEvent[]) {
          if (e.type === "text") add({ kind: "text", text: e.text });
          else if (e.type === "tool")
            add({ kind: "tool", name: e.name, ok: e.ok, summary: e.summary });
          else if (e.type === "proposal") onProposal();
          else if (e.type === "error")
            add({ kind: "error", message: e.message });
          else if (e.type === "done") setHistory(e.history);
        }
      }
    } catch {
      add({
        kind: "error",
        message: "No answer from the server. Ask again in a moment.",
      });
    } finally {
      setAsking(false);
      setAnnounce("The agent has answered.");
    }
  }

  return (
    <section aria-labelledby="ask-heading" className="flex min-w-0 flex-col">
      <h2 id="ask-heading" className="pb-2 text-2xl font-bold">
        Ask the agent
      </h2>
      {/* An empty row as tall as the queue's column heads, so both columns' 2px rules share one line on desktop. */}
      <div
        aria-hidden="true"
        className="border-b-2 border-ink lg:py-2 lg:text-sm"
      >
        <span className="hidden lg:inline">&nbsp;</span>
      </div>
      {turns.length === 0 ? (
        <div className="py-4">
          <p className="max-w-[60ch]">
            It reads orders, parcels and carrier scans, and can only propose a
            change. Every proposal waits in the queue for you.
          </p>
          <ul className="mt-4 flex flex-wrap gap-3">
            {SUGGESTIONS.map((s) => (
              <li key={s}>
                <button
                  type="button"
                  className={secondary}
                  onClick={() => void ask(s)}
                >
                  {s}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <ol
          ref={log}
          aria-label="Conversation"
          aria-busy={asking}
          className="overflow-y-auto lg:max-h-[calc(100dvh-39rem)] lg:min-h-48"
        >
          {turns.map((t, i) => (
            <li
              key={i}
              className={`py-4 ${i > 0 ? "border-t-2 border-ink" : ""}`}
            >
              <p className="font-semibold">{t.question}</p>
              {t.entries.map((e, j) =>
                e.kind === "text" ? (
                  <p key={j} className="mt-2 whitespace-pre-wrap">
                    {renderParts(chatParts(e.text))}
                  </p>
                ) : e.kind === "tool" ? (
                  <p
                    key={j}
                    className={`mt-1 text-sm ${e.ok ? "" : "font-semibold text-alert"}`}
                  >
                    <span className="inline-block w-[19ch] font-mono font-semibold">
                      {e.name}
                    </span>
                    {renderParts(chatParts(e.summary))}
                  </p>
                ) : (
                  <p key={j} className="mt-2 font-bold text-alert">
                    {e.message}
                  </p>
                ),
              )}
              {asking && i === turns.length - 1 && t.entries.length === 0 && (
                <p className="mt-2">Looking it up…</p>
              )}
            </li>
          ))}
        </ol>
      )}
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>
      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(draft);
        }}
      >
        <label htmlFor="agent-question" className="block font-semibold">
          Question <Kbd>/</Kbd>
        </label>
        <input
          id="agent-question"
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") e.currentTarget.blur(); // back to the queue keys
          }}
          maxLength={2000}
          autoComplete="off"
          className="mt-1 h-11 w-full border-2 border-ink bg-white px-3 text-lg"
        />
        <button
          type="submit"
          aria-disabled={asking}
          className="mt-3 flex h-12 w-full items-center justify-center gap-3 bg-ink text-lg font-bold text-white hover:bg-frame aria-disabled:cursor-progress aria-disabled:bg-frame"
        >
          {asking ? "Asking…" : "Ask"}
          <Kbd>Enter</Kbd>
        </button>
      </form>
    </section>
  );
}

function renderParts(parts: ChatPart[]) {
  return parts.map((p, i) =>
    typeof p === "string" ? (
      p
    ) : "bold" in p ? (
      <strong key={i} className="font-bold">
        {renderParts(chatParts(p.bold))}
      </strong>
    ) : (
      <Mono key={i}>{p.code}</Mono>
    ),
  );
}
