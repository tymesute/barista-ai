import { buildPrompt, scenarios } from "@repo/scenarios";
import { ReplyRequest } from "@repo/schema";
import { LlmError, streamGemini } from "@/lib/gemini";

/**
 * How long each try has to produce its first words. Two entries means one retry.
 * Gemini usually starts within about 1.2 s but sometimes stalls, so the first wait is short.
 */
const FIRST_WORDS_MS = [1_500, 5_000];
/** Once words are flowing, how long a gap may last. */
const NEXT_WORDS_MS = 5_000;

/** Writes the agent's next reply, sent back a few words at a time as plain text. */
export async function POST(request: Request): Promise<Response> {
  // Anyone who can call this route can spend our credits, so it stays
  // local-only until usage limits exist.
  if (process.env.NODE_ENV === "production") {
    return fail(403, "Replies are disabled in production until usage limits are added.");
  }
  // Other websites can't send JSON here without the browser asking first.
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return fail(415, "Expected JSON.");
  }
  const parsed = ReplyRequest.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, "Invalid conversation.");
  const scenario = scenarios.find(({ id }) => id === parsed.data.scenarioId);
  if (!scenario) return fail(400, "Unknown template.");

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return fail(503, "No Gemini key yet. Add GEMINI_API_KEY to apps/web/.env.local.");

  const instructions = buildPrompt(scenario);
  let problem = "The LLM took too long to answer.";
  for (const limit of FIRST_WORDS_MS) {
    const attempt = new AbortController();
    const words = streamGemini({
      apiKey,
      instructions,
      messages: parsed.data.messages,
      signal: AbortSignal.any([request.signal, attempt.signal]),
    });
    try {
      const first = await nextWithin(limit, words, attempt);
      if (!first.done) {
        return new Response(toStream(first.value, words, attempt), {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-store, no-transform", // no-transform: don't hold words back to compress them
          },
        });
      }
      problem = "The LLM sent an empty reply.";
    } catch (error) {
      if (request.signal.aborted) break; // the caller interrupted, so nobody is waiting
      if (error instanceof LlmError) {
        problem = error.message;
        if (!error.canRetry) break;
      } else {
        problem = attempt.signal.aborted
          ? "The LLM took too long to answer."
          : "Couldn't reach the LLM.";
      }
    }
  }
  return fail(502, problem);
}

/** Waits for the next words, and cancels the attempt if they take too long. */
async function nextWithin(ms: number, words: AsyncGenerator<string>, attempt: AbortController) {
  const timer = setTimeout(() => attempt.abort(), ms);
  try {
    return await words.next();
  } finally {
    clearTimeout(timer);
  }
}

/** Passes words to the browser as they arrive. If the browser hangs up, so do we. */
function toStream(first: string, words: AsyncGenerator<string>, attempt: AbortController) {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(first));
    },
    async pull(controller) {
      const next = await nextWithin(NEXT_WORDS_MS, words, attempt);
      if (next.done) controller.close();
      else controller.enqueue(encoder.encode(next.value));
    },
    cancel() {
      attempt.abort();
    },
  });
}

function fail(status: number, error: string): Response {
  return Response.json({ error }, { status });
}
