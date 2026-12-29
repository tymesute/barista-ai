// The only file that knows we use Gemini. To change LLM, replace this one.
// Server only: it uses the secret key.
import type { ChatMessage } from "@repo/schema";
import { z } from "zod";
import { parseJson } from "./socket";

const MODEL = "gemini-3.1-flash-lite";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:streamGenerateContent?alt=sse`;

/** One piece of a reply. Pieces can also arrive with no text. */
const GeminiChunk = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({ parts: z.array(z.object({ text: z.string().optional() })).optional() })
          .optional(),
      }),
    )
    .optional(),
});

/** A failure we can explain. `canRetry` is false when trying again won't help. */
export class LlmError extends Error {
  constructor(
    message: string,
    readonly canRetry: boolean,
  ) {
    super(message);
  }
}

interface ReplyOptions {
  instructions: string;
  messages: ChatMessage[];
  /** Aborting this cancels the request, even halfway through a reply. */
  signal: AbortSignal;
}

/** Asks the LLM for the next reply and hands over the words as they arrive. */
export async function* streamReply(request: ReplyOptions): AsyncGenerator<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new LlmError("No Gemini key yet. Add GEMINI_API_KEY to apps/web/.env.local.", false);
  }
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: request.instructions }] },
      contents: request.messages.map(({ from, text }) => ({
        role: from === "caller" ? "user" : "model",
        parts: [{ text }],
      })),
      generationConfig: { maxOutputTokens: 300 }, // far more than two spoken sentences
    }),
    cache: "no-store",
    signal: request.signal,
  });
  if (response.status === 429) {
    throw new LlmError("Gemini's free limit is used up for now. Wait a minute and try again.", false);
  }
  if (!response.ok || !response.body) {
    const message = `Gemini refused the request (status ${response.status}).`;
    throw new LlmError(message, response.status >= 500);
  }

  // Replies come as lines starting with "data:". A line can arrive in several parts.
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let unfinished = "";
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    const lines = (unfinished + part.value).split("\n");
    unfinished = lines.pop() ?? "";
    for (const line of lines) {
      const words = wordsIn(line);
      if (words) yield words;
    }
  }
  const words = wordsIn(unfinished);
  if (words) yield words;
}

function wordsIn(line: string): string {
  if (!line.startsWith("data:")) return "";
  const chunk = GeminiChunk.safeParse(parseJson(line.slice("data:".length)));
  const parts = chunk.data?.candidates?.[0]?.content?.parts ?? [];
  return parts.map((part) => part.text ?? "").join("");
}
