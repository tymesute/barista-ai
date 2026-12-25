import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchToken, openSocket, parseJson } from "./socket";

describe("fetchToken", () => {
  const reply = (body: string, status: number) =>
    vi.stubGlobal("fetch", async () => new Response(body, { status }));

  it("returns the token", async () => {
    reply('{"token":"abc"}', 200);
    await expect(fetchToken()).resolves.toBe("abc");
  });

  it("shows the server's own message when there is one", async () => {
    reply('{"error":"No Cartesia key yet."}', 503);
    await expect(fetchToken()).rejects.toThrow("No Cartesia key yet.");
  });

  it("gives a readable message when the server crashes with an HTML page", async () => {
    reply("<html>Internal Server Error</html>", 500);
    await expect(fetchToken()).rejects.toThrow("Couldn't get a Cartesia token.");
  });
});

describe("openSocket", () => {
  let created: { url: URL; close: ReturnType<typeof vi.fn>; onopen?: () => void; onerror?: () => void }[];

  beforeEach(() => {
    vi.useFakeTimers();
    created = [];
    vi.stubGlobal(
      "WebSocket",
      class {
        close = vi.fn();
        constructor(readonly url: URL) {
          created.push(this);
        }
      },
    );
  });
  afterEach(() => vi.useRealTimers());

  it("connects with the token and settings", async () => {
    const opening = openSocket("/stt", "secret-pass", { model: "ink-2" });
    created[0]!.onopen?.();
    await opening;
    expect(created[0]!.url.searchParams.get("access_token")).toBe("secret-pass");
    expect(created[0]!.url.searchParams.get("model")).toBe("ink-2");
  });

  it("gives up after 10 seconds, without showing the token", async () => {
    const result = openSocket("/stt", "secret-pass").catch((error: unknown) => String(error));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await result).toContain("Couldn't connect");
    expect(await result).not.toContain("secret-pass");
    expect(created[0]!.close).toHaveBeenCalled();
  });

  it("fails straight away when refused", async () => {
    const result = expect(openSocket("/stt", "t")).rejects.toThrow("Couldn't connect");
    created[0]!.onerror?.();
    await result;
  });
});

it("parseJson never throws", () => {
  expect([parseJson("{oops"), parseJson(new ArrayBuffer(2)), parseJson("")]).toEqual([null, null, null]);
});
