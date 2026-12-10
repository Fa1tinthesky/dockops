import {
  ApiError as GeminiError,
  type Content,
  type GenerateContentResponse,
  type Part,
} from "@google/genai";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/http";
import {
  geminiErrorKind,
  geminiErrorMessage,
  MAX_ROUNDS,
  runAgent,
  type AgentEvent,
  type Generate,
} from "./loop";
import type { ToolResult } from "./tools";

// The fake plays back one streamed reply per call: each reply is a list of chunks, each chunk a list of parts.
const reply = (...chunks: Part[][]) =>
  chunks.map(
    (parts, i) =>
      ({
        candidates: [
          {
            content: { role: "model", parts },
            finishReason: i === chunks.length - 1 ? "STOP" : undefined,
          },
        ],
      }) as GenerateContentResponse,
  );

function fake(...replies: GenerateContentResponse[][]) {
  const seen: Content[][] = [];
  const generate: Generate = async (contents) => {
    seen.push(structuredClone(contents));
    const next = replies.shift() ?? reply([{ text: "out of script" }]);
    return (async function* () {
      yield* next;
    })();
  };
  return { generate, seen };
}

async function ask(
  generate: Generate,
  run: (name: string, args: unknown) => Promise<ToolResult> = async () => ({
    output: "ok",
    summary: "ok",
  }),
) {
  const events: AgentEvent[] = [];
  await runAgent({
    history: [],
    message: "which parcels are stuck?",
    generate,
    run,
    emit: (e) => events.push(e),
  });
  const done = events.at(-1);
  if (done?.type !== "done") throw new Error("the last event must be done");
  return { events, history: done.history };
}

const call = (name: string, args: unknown, id = "call_1"): Part => ({
  functionCall: { id, name, args: args as Record<string, unknown> },
  thoughtSignature: "sig-" + id,
});

describe("runAgent", () => {
  it("streams the answer and returns the conversation to send next time", async () => {
    const { generate } = fake(
      reply([{ text: "Nothing " }], [{ text: "is stuck." }]),
    );
    const { events, history } = await ask(generate);
    expect(events.filter((e) => e.type === "text").map((e) => e.text)).toEqual([
      "Nothing ",
      "is stuck.",
    ]);
    expect(history.map((c) => c.role)).toEqual(["user", "model"]);
  });

  it("runs a requested tool and sends the result back, keeping Gemini's parts unchanged", async () => {
    const { generate, seen } = fake(
      reply([call("stuck_parcels", { hours: 48 })]),
      reply([{ text: "Order 10013 is stuck." }]),
    );
    const run = vi.fn(async () => ({
      output: [{ order_id: 10013 }],
      summary: "1 parcels",
    }));
    const { events } = await ask(generate, run);

    expect(run).toHaveBeenCalledWith("stuck_parcels", { hours: 48 });
    expect(events).toContainEqual({
      type: "tool",
      name: "stuck_parcels",
      args: { hours: 48 },
      ok: true,
      summary: "1 parcels",
    });
    const second = seen[1];
    expect(second[1]).toEqual({
      role: "model",
      parts: [call("stuck_parcels", { hours: 48 })],
    }); // signature kept
    expect(second[2]).toEqual({
      role: "user",
      parts: [
        {
          functionResponse: {
            id: "call_1",
            name: "stuck_parcels",
            response: { output: [{ order_id: 10013 }] },
          },
        },
      ],
    });
  });

  it("never runs a tool whose arguments fail the schema, and tells Gemini why", async () => {
    const { generate, seen } = fake(
      reply([call("propose_exception", { order_id: 10013, reason: "short" })]),
      reply([{ text: "Sorry." }]),
    );
    const run = vi.fn();
    const { events } = await ask(generate, run);
    expect(run).not.toHaveBeenCalled();
    expect(events.find((e) => e.type === "tool")).toMatchObject({ ok: false });
    const response = seen[1][2].parts![0].functionResponse!.response!;
    expect(String(response.error)).toMatch(/invalid arguments/);
  });

  it("answers an unknown tool and the app's own refusals as errors the agent can explain", async () => {
    const { generate, seen } = fake(
      reply([
        call("delete_everything", {}, "a"),
        call(
          "propose_requeue",
          { order_id: 10013, reason: "customer confirmed address" },
          "b",
        ),
      ]),
      reply([{ text: "I could not." }]),
    );
    const run = async () => {
      throw new ApiError(409, "Not possible now", {
        detail:
          "order 10013 is shipped; only an order in exception can be requeued",
      });
    };
    await ask(generate, run);
    const [unknown, refused] = seen[1][2].parts!.map(
      (p) => p.functionResponse!.response,
    );
    expect(unknown).toEqual({
      error: "there is no tool called delete_everything",
    });
    expect(String(refused!.error)).toMatch(
      /^Not possible now: order 10013 is shipped/,
    );
  });

  it("stops after MAX_ROUNDS of tool calls", async () => {
    const replies = Array.from({ length: MAX_ROUNDS + 2 }, () =>
      reply([call("stuck_parcels", {})]),
    );
    const { generate, seen } = fake(...replies);
    const { events } = await ask(generate);
    expect(seen).toHaveLength(MAX_ROUNDS);
    expect(events.at(-2)).toMatchObject({ type: "error" });
  });

  it("keeps the old history when Gemini returns nothing, so the question can be asked again", async () => {
    const { generate } = fake([
      { candidates: [{ finishReason: "SAFETY" }] } as GenerateContentResponse,
    ]);
    const { events, history } = await ask(generate);
    expect(events[0]).toMatchObject({ type: "error" });
    expect(String((events[0] as { message: string }).message)).toMatch(
      /SAFETY/,
    );
    expect(history).toEqual([]);
  });
});

describe("geminiErrorMessage", () => {
  const gemini = (status: number, message: string) =>
    new GeminiError({ status, message });

  it("tells the per-minute limit from the daily quota, with when it resets", () => {
    expect(
      geminiErrorMessage(gemini(429, "Too many requests per minute")),
    ).toMatch(/Wait a minute/);
    const daily = (wait: string) =>
      geminiErrorMessage(
        gemini(
          429,
          `Generate content requests per day limit exceeded on Free Tier.\nPlease retry in ${wait}.`,
        ),
      );
    expect(daily("7h20m19.18s")).toMatch(
      /daily quota is used up\. It resets in about 7 h/,
    );
    expect(daily("42m3.5s")).toMatch(/resets in about 42 min/);
  });

  it("leaves errors that are not Gemini's to the caller", () => {
    expect(geminiErrorMessage(new Error("boom"))).toBeNull();
    expect(geminiErrorKind(new Error("boom"))).toBeNull();
  });

  it("labels each kind of Gemini failure for the metrics", () => {
    expect(geminiErrorKind(gemini(429, "requests per minute"))).toBe(
      "rate_limited",
    );
    expect(
      geminiErrorKind(gemini(429, "requests per day limit exceeded")),
    ).toBe("quota_exhausted");
    expect(geminiErrorKind(gemini(503, "overloaded"))).toBe("overloaded");
    expect(geminiErrorKind(gemini(400, "bad request"))).toBe("error");
  });
});
