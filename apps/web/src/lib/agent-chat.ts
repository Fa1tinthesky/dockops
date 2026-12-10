import type { Proposal } from "@/lib/api/schemas";
import type { SignPart } from "@/lib/intake";

/** A piece of an agent answer: plain text, **bold**, or a `code` (DESIGN.md: codes are mono). */
export type ChatPart = string | { bold: string } | { code: string };

/**
 * Gemini answers in light markdown. Bold and codes keep their meaning; other markers (single-star
 * italics, star bullets) are dropped to plain text rather than showing stray asterisks.
 */
export function chatParts(text: string): ChatPart[] {
  const plain = text
    .replace(/^(\s*)\* /gm, "$1- ")
    .replace(/(^|[^*])\*([^*\s][^*\n]*?)\*(?!\*)/g, "$1$2");
  const parts: ChatPart[] = [];
  let last = 0;
  for (const m of plain.matchAll(/\*\*(.+?)\*\*|`([^`\n]+)`/g)) {
    if (m.index > last) parts.push(plain.slice(last, m.index));
    parts.push(m[1] !== undefined ? { bold: m[1] } : { code: m[2] });
    last = m.index + m[0].length;
  }
  if (last < plain.length) parts.push(plain.slice(last));
  return parts;
}

/** Splits streamed NDJSON: the complete lines, parsed, and the unfinished tail to prepend to the next chunk. */
export function ndjsonLines(buffer: string): {
  events: unknown[];
  rest: string;
} {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  return {
    events: lines.filter((l) => l.trim()).map((l) => JSON.parse(l)),
    rest,
  };
}

/** What approving a proposal does, in words. */
export const proposalLabel = (p: Pick<Proposal, "action" | "to">) =>
  p.action === "exception" ? "Send to exception" : `Requeue to ${p.to}`;

/** The sign band when nothing is being confirmed or refused: the oldest open proposal, or what to ask. */
export function agentSign(
  current: Pick<Proposal, "order_id"> | undefined,
  open: number,
): { message: string; detail: SignPart[]; figureLabel: string } {
  const figureLabel = open === 1 ? "open proposal" : "open proposals";
  if (!current)
    return {
      message: "Ask the agent what is stuck",
      detail: ["Press ", { code: "/" }, " and type a question."],
      figureLabel,
    };
  return {
    message: `Decide on order ${current.order_id}`,
    detail: [
      "Press ",
      { code: "A" },
      " to approve the proposal, ",
      { code: "R" },
      " to reject it.",
    ],
    figureLabel,
  };
}
