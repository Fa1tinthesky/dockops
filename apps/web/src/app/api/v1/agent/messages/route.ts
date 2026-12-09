import type { Content } from "@google/genai";
import { ApiError, readJson, route } from "@/lib/api/http";
import { AgentMessage } from "@/lib/api/schemas";
import {
  geminiErrorMessage,
  geminiGenerate,
  runAgent,
  type AgentEvent,
} from "@/lib/agent/loop";

/**
 * Asks the ops agent one question. The answer streams back as JSON lines (one AgentEvent each): text as it
 * is written, each tool call, each proposal, and finally done with the history to send next time.
 */
export const POST = route(async (req) => {
  const { message, history } = await readJson(req, AgentMessage);
  const generate = geminiGenerate();
  if (!generate)
    throw new ApiError(503, "Agent not configured", {
      detail: "set GEMINI_API_KEY",
    });

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (e: AgentEvent) =>
        controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      try {
        await runAgent({
          history: history as Content[],
          message,
          generate,
          emit,
        });
      } catch (err) {
        console.error("agent failed", err); // shortcut: console until pino arrives in step 8
        emit({
          type: "error",
          message: geminiErrorMessage(err) ?? "The agent failed. Try again.",
        });
        emit({ type: "done", history: history as Content[] }); // keep the conversation as it was
      }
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
