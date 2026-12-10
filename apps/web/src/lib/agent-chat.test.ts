import { describe, expect, it } from "vitest";
import { agentSign, chatParts, ndjsonLines, proposalLabel } from "./agent-chat";

describe("chatParts", () => {
  it("keeps bold and codes, and the text between them", () => {
    expect(chatParts("Order **10031** is on shelf `B-07-3`.")).toEqual([
      "Order ",
      { bold: "10031" },
      " is on shelf ",
      { code: "B-07-3" },
      ".",
    ]);
  });

  it("turns star bullets into dashes and drops single-star italics", () => {
    expect(chatParts("* one\n  * two *really*")).toEqual([
      "- one\n  - two really",
    ]);
  });

  it("keeps a code inside bold for the bold to split again", () => {
    const [bold] = chatParts("**Order `10013`**");
    expect(bold).toEqual({ bold: "Order `10013`" });
    expect(chatParts((bold as { bold: string }).bold)).toEqual([
      "Order ",
      { code: "10013" },
    ]);
  });

  it("leaves an unclosed marker as text", () => {
    expect(chatParts("2 ** 3 and `x")).toEqual(["2 ** 3 and `x"]);
  });
});

describe("ndjsonLines", () => {
  it("parses whole lines and keeps the unfinished tail", () => {
    const first = ndjsonLines('{"type":"text","text":"Hi"}\n{"type":"to');
    expect(first.events).toEqual([{ type: "text", text: "Hi" }]);
    const second = ndjsonLines(first.rest + 'ol"}\n');
    expect(second).toEqual({ events: [{ type: "tool" }], rest: "" });
  });
});

describe("proposalLabel and agentSign", () => {
  it("names what approving does", () => {
    expect(proposalLabel({ action: "exception", to: "exception" })).toBe(
      "Send to exception",
    );
    expect(proposalLabel({ action: "requeue", to: "shipped" })).toBe(
      "Requeue to shipped",
    );
  });

  it("signs the oldest proposal, or the question to ask when none is open", () => {
    expect(agentSign({ order_id: 10031 }, 1)).toMatchObject({
      message: "Decide on order 10031",
      figureLabel: "open proposal",
    });
    expect(agentSign(undefined, 0)).toMatchObject({
      message: "Ask the agent what is stuck",
      figureLabel: "open proposals",
    });
  });
});
