import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSocket } from "./fakes";
import { openSocket } from "./socket";
import { Speaker } from "./speaker";

vi.mock("./socket", async (original) => ({
  ...(await original<typeof import("./socket")>()),
  openSocket: vi.fn(),
}));

class FakeSource {
  buffer: unknown = null;
  onended: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  connect() {}
}

let sources: FakeSource[];
let sockets: FakeSocket[];
const handlers = { onFirstAudio: vi.fn(), onFinished: vi.fn(), onError: vi.fn() };
const audio = Buffer.from(new Float32Array([0.1, 0.2]).buffer).toString("base64");

beforeEach(() => {
  sources = [];
  sockets = [];
  vi.stubGlobal(
    "AudioContext",
    class {
      currentTime = 0;
      destination = {};
      resume = async () => {};
      close = async () => {};
      createBuffer = () => ({ duration: 1, copyToChannel() {} });
      createBufferSource() {
        const source = new FakeSource();
        sources.push(source);
        return source;
      }
    },
  );
  vi.mocked(openSocket).mockImplementation(async () => {
    const socket = new FakeSocket();
    sockets.push(socket);
    return socket.asSocket();
  });
});

async function speaking() {
  const speaker = new Speaker(async () => "token", handlers);
  await speaker.speak("Hello");
  const socket = sockets[0]!;
  const { context_id: id } = socket.sent[0] as { context_id: string };
  return { speaker, socket, id };
}

describe("Speaker", () => {
  it("finishes only after all audio has arrived and played", async () => {
    const { speaker, socket, id } = await speaking();
    socket.receive({ type: "chunk", context_id: id, data: audio });
    socket.receive({ type: "chunk", context_id: id, data: audio });
    sources[0]!.onended?.();
    socket.receive({ type: "done", context_id: id });
    expect(handlers.onFinished).not.toHaveBeenCalled();
    sources[1]!.onended?.();
    expect(handlers.onFinished).toHaveBeenCalledTimes(1);
    expect(handlers.onFirstAudio).toHaveBeenCalledTimes(1);
    expect(speaker.isSpeaking).toBe(false);
  });

  it("goes quiet at once when interrupted and drops audio that arrives late", async () => {
    const { speaker, socket, id } = await speaking();
    socket.receive({ type: "chunk", context_id: id, data: audio });
    speaker.stop();
    expect(sources[0]!.stop).toHaveBeenCalled();
    expect(socket.sent).toContainEqual({ context_id: id, cancel: true });
    socket.receive({ type: "chunk", context_id: id, data: audio });
    socket.receive({ type: "done", context_id: id });
    expect(sources).toHaveLength(1);
    expect(handlers.onFinished).not.toHaveBeenCalled();
  });

  it("does not let an old reply's audio leak into the next reply", async () => {
    const { speaker, socket, id } = await speaking();
    await speaker.speak("Next");
    socket.receive({ type: "chunk", context_id: id, data: audio });
    expect(sources).toHaveLength(0);
    expect(speaker.isSpeaking).toBe(true);
  });

  it("says nothing if it is interrupted while still connecting", async () => {
    const speaker = new Speaker(async () => "token", handlers);
    const started = speaker.speak("Hello");
    speaker.stop();
    await started;
    expect(sockets[0]!.sent).toEqual([]);
  });

  it("reports a connection lost mid-reply, but not one lost while idle", async () => {
    const { speaker, socket } = await speaking();
    socket.drop();
    expect(handlers.onError).toHaveBeenCalledTimes(1);
    expect(speaker.isSpeaking).toBe(false);
    await speaker.speak("Again"); // reconnects
    speaker.stop();
    sockets[1]!.drop();
    expect(handlers.onError).toHaveBeenCalledTimes(1);
  });

  it("keeps playing if the connection drops after all the audio arrived", async () => {
    const { socket, id } = await speaking();
    socket.receive({ type: "chunk", context_id: id, data: audio });
    socket.receive({ type: "done", context_id: id });
    socket.drop();
    expect(handlers.onError).not.toHaveBeenCalled();
    sources[0]!.onended?.();
    expect(handlers.onFinished).toHaveBeenCalledTimes(1);
  });

  it("is not left 'speaking' when it can't connect", async () => {
    vi.mocked(openSocket).mockRejectedValueOnce(new Error("offline"));
    const speaker = new Speaker(async () => "token", handlers);
    await expect(speaker.speak("Hello")).rejects.toThrow("offline");
    expect(speaker.isSpeaking).toBe(false);
  });

  it("closes every connection it opened when two replies overlap while connecting", async () => {
    const speaker = new Speaker(async () => "token", handlers);
    await Promise.all([speaker.speak("One"), speaker.speak("Two")]);
    speaker.close();
    expect(sockets.every((socket) => socket.readyState === WebSocket.CLOSED)).toBe(true);
  });
});
