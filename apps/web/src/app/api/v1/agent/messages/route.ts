import type { Content } from "@google/genai";
import { ApiError, readJson, route } from "@/lib/api/http";
import { AgentMessage } from "@/lib/api/schemas";
import {
  geminiErrorKind,
  geminiErrorMessage,
  geminiGenerate,
  type Generate,
  runAgent,
  type AgentEvent,
} from "@/lib/agent/loop";
import { log } from "@/lib/log";
import { agentQuestions, agentToolCalls, geminiRequests } from "@/lib/metrics";
import { TOOLS } from "@/lib/agent/tools";

/**
 * Asks the ops agent one question. The answer streams back as JSON lines (one AgentEvent each): text as it
 * is written, each tool call, each proposal, and finally done with the history to send next time.
 */
export const POST = route(async (req) => {
  const { message, history } = await readJson(req, AgentMessage);
  const gemini = geminiGenerate();
  if (!gemini)
    throw new ApiError(503, "Agent not configured", {
      detail: "set GEMINI_API_KEY",
    });
  // Each call is one request against Gemini's quota; failures are counted where they are caught, below.
  const generate: Generate = async (contents) => {
    const stream = await gemini(contents);
    geminiRequests.inc({ result: "ok" });
    return stream;
  };

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let failed = false;
      const emit = (e: AgentEvent) => {
        if (e.type === "tool")
          agentToolCalls.inc({
            tool: Object.hasOwn(TOOLS, e.name) ? e.name : "unknown", // the name comes from the model
            ok: String(e.ok),
          });
        if (e.type === "error") failed = true;
        controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      };
      try {
        await runAgent({
          history: history as Content[],
          message,
          generate,
          emit,
        });
      } catch (err) {
        log.error({ err }, "agent failed");
        const kind = geminiErrorKind(err);
        if (kind) geminiRequests.inc({ result: kind });
        emit({
          type: "error",
          message: geminiErrorMessage(err) ?? "The agent failed. Try again.",
        });
        emit({ type: "done", history: history as Content[] }); // keep the conversation as it was
      }
      agentQuestions.inc({ result: failed ? "error" : "answered" });
      controller.close();
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-store",
    },
  });
});
