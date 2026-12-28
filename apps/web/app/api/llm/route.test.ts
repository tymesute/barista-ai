import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const gemini = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const line = (text: string) =>
  `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })}\r\n\r\n`;

/** A pretend Gemini reply. Unless it ends, it stays open until it's cancelled. */
function reply(parts: string[], { ends = true } = {}) {
  return async (_url: string, init: RequestInit) => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const part of parts) controller.enqueue(new TextEncoder().encode(part));
        if (ends) controller.close();
        init.signal?.addEventListener("abort", () => controller.error(new Error("cancelled")));
      },
    });
    return new Response(body);
  };
}

const order = { scenarioId: "cafe", messages: [{ from: "caller", text: "A latte, please." }] };
const send = (body: unknown = order, type = "application/json") =>
  POST(
    new Request("http://localhost/", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "Content-Type": type },
    }),
  );

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", gemini);
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("GEMINI_API_KEY", "fake-key");
});
afterEach(() => vi.useRealTimers());

describe("POST /api/llm", () => {
  it("sends our instructions with the whole conversation, and streams the words back", async () => {
    const [start, end] = [line("What size?").slice(0, 20), line("What size?").slice(20)];
    gemini.mockImplementation(reply([line("Sure. "), start, end]));
    const messages = [
      { from: "caller", text: "Hi" },
      { from: "agent", text: "Hello" },
      { from: "agent", text: " " }, // interrupted before anything was heard
      { from: "caller", text: "A latte" },
    ];
    const response = await send({ ...order, messages });
    expect(await response.text()).toBe("Sure. What size?");

    const sent = JSON.parse(String(gemini.mock.calls[0]![1].body));
    expect(sent.systemInstruction.parts[0].text).toContain("SOLD OUT");
    expect(sent.contents.map((c: { role: string }) => c.role)).toEqual(["user", "model", "user"]);
  });

  it("cuts a very long conversation instead of refusing it", async () => {
    gemini.mockImplementation(reply([line("Hi")]));
    const messages = Array.from({ length: 101 }, () => ({ from: "caller", text: "word ".repeat(1_000) }));
    expect((await send({ ...order, messages })).status).toBe(200);
    const { contents } = JSON.parse(String(gemini.mock.calls[0]![1].body));
    expect(contents).toHaveLength(100);
    expect(contents[0].parts[0].text).toHaveLength(2_000);
  });

  it("tries once more when Gemini stalls", async () => {
    gemini.mockImplementationOnce(reply([], { ends: false })).mockImplementation(reply([line("Hi")]));
    const response = send();
    await vi.advanceTimersByTimeAsync(1_500);
    expect(await (await response).text()).toBe("Hi");
  });

  it.each([
    ["keeps stalling", reply([], { ends: false }), 2, "too long"],
    ["is broken", async () => new Response("fake-key", { status: 500 }), 2, "status 500"],
    ["sends no words", reply(["data: {}\n\n"]), 2, "empty reply"],
    ["is over its limit", async () => new Response("fake-key", { status: 429 }), 1, "limit"],
  ])("gives up with a safe message when Gemini %s", async (_name, behavior, tries, message) => {
    gemini.mockImplementation(behavior);
    const response = send();
    await vi.advanceTimersByTimeAsync(6_500);
    expect((await response).status).toBe(502);
    const text = await (await response).text();
    expect(text).toContain(message);
    expect(text).not.toContain("fake-key");
    expect(gemini).toHaveBeenCalledTimes(tries);
  });

  it("reports an error, not a finished reply, when Gemini stalls halfway", async () => {
    gemini.mockImplementation(reply([line("Your total is")], { ends: false }));
    const text = expect((await send()).text()).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(5_000);
    await text;
  });

  it("stops Gemini when the caller interrupts", async () => {
    gemini.mockImplementation(reply([line("Your total is")], { ends: false }));
    await (await send()).body!.cancel();
    expect(gemini.mock.calls[0]![1].signal!.aborted).toBe(true);
  });

  it.each([
    ["broken JSON", "{oops", "application/json", 400],
    ["an unknown template", { ...order, scenarioId: "bank" }, "application/json", 400],
    ["no caller message to answer", { ...order, messages: [{ from: "caller", text: " " }] }, "application/json", 400],
    ["a request from another website", order, "text/plain", 415],
  ])("never calls Gemini for %s", async (_name, body, type, status) => {
    expect((await send(body, type)).status).toBe(status);
    expect(gemini).not.toHaveBeenCalled();
  });

  it.each([
    ["in production", "NODE_ENV", "production", 403],
    ["without a key", "GEMINI_API_KEY", " ", 503],
  ])("is switched off %s", async (_name, setting, value, status) => {
    vi.stubEnv(setting, value);
    expect((await send()).status).toBe(status);
    expect(gemini).not.toHaveBeenCalled();
  });
});
