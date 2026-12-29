import { ErrorResponse, type ReplyRequest } from "@repo/schema";

/**
 * Asks our server (app/api/llm) for the agent's next reply, and hands over the
 * words as they arrive. Aborting the signal means the caller interrupted: it
 * ends quietly instead of failing. Anything else that goes wrong throws.
 */
export async function* writeReply(
  request: ReplyRequest,
  signal: AbortSignal,
): AsyncGenerator<string> {
  let problem = "Couldn't reach our server.";
  try {
    const response = await fetch("/api/llm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal,
    });
    if (!response.ok || !response.body) {
      problem = "Couldn't get a reply.";
      const parsed = ErrorResponse.safeParse(await response.json()); // a crash sends HTML
      if (parsed.success) problem = parsed.data.error;
      throw new Error(problem);
    }

    problem = "The reply was cut off.";
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      yield part.value;
    }
  } catch (cause) {
    if (signal.aborted) return;
    throw new Error(problem, { cause });
  }
}
