import { beforeEach, describe, expect, it, vi } from "vitest";
import { writeReply } from "./reply-writer";

const server = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
beforeEach(() => vi.stubGlobal("fetch", server));

const request = { scenarioId: "cafe", messages: [{ from: "caller" as const, text: "A latte." }] };

/** Starts a reply that the test controls piece by piece. */
function openReply() {
  let body!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({ start: (controller) => void (body = controller) });
  server.mockImplementation(async () => new Response(stream));
  const caller = new AbortController();
  return { body, caller, words: writeReply(request, caller.signal) };
}
const bytes = (text: string) => new TextEncoder().encode(text);

describe("writeReply", () => {
  it("hands over each piece as it arrives, even when a letter is split in two", async () => {
    const { body, words } = openReply();
    body.enqueue(bytes("One "));
    expect((await words.next()).value).toBe("One "); // before the reply has finished
    const rest = bytes("café");
    body.enqueue(rest.slice(0, 4));
    body.enqueue(rest.slice(4));
    body.close();
    let text = "";
    for await (const piece of words) text += piece;
    expect(text).toBe("café");
    expect(JSON.parse(String(server.mock.calls[0]![1].body))).toEqual(request);
  });

  it("ends quietly when the caller interrupts", async () => {
    const { body, caller, words } = openReply();
    const next = words.next();
    caller.abort();
    body.error(new Error("aborted")); // what the browser does to a cancelled request
    expect(await next).toEqual({ done: true, value: undefined });
  });

  it("reports a reply that was cut off, instead of treating it as finished", async () => {
    const { body, words } = openReply();
    body.enqueue(bytes("Your total"));
    await words.next();
    body.error(new Error("connection lost"));
    await expect(words.next()).rejects.toThrow("The reply was cut off.");
  });

  it.each([
    ["the server's own message", async () => Response.json({ error: "Gemini is busy." }, { status: 502 }), "Gemini is busy."],
    ["a readable message for a crash page", async () => new Response("<html>", { status: 500 }), "Couldn't get a reply."],
    ["a readable message when offline", async () => Promise.reject(new TypeError("failed")), "Couldn't reach our server."],
  ])("shows %s", async (_name, behavior, message) => {
    server.mockImplementation(behavior);
    await expect(writeReply(request, new AbortController().signal).next()).rejects.toThrow(message);
  });
});
