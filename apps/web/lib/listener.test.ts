import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSocket } from "./fakes";
import { Listener } from "./listener";
import { openSocket } from "./socket";

vi.mock("./socket", async (original) => ({
  ...(await original<typeof import("./socket")>()),
  openSocket: vi.fn(),
}));

let socket: FakeSocket;
let micPort: { onmessage: ((event: { data: unknown }) => void) | null };
let sourceFails: boolean;
const track = { stop: vi.fn() };
const handlers = { onMessage: vi.fn(), onClosed: vi.fn() };

beforeEach(() => {
  socket = new FakeSocket();
  micPort = { onmessage: null };
  sourceFails = false;
  vi.mocked(openSocket).mockResolvedValue(socket.asSocket());
  vi.stubGlobal("navigator", {
    mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track] }) },
  });
  vi.stubGlobal(
    "AudioContext",
    class {
      sampleRate = 16_000;
      audioWorklet = { addModule: async () => {} };
      resume = async () => {};
      close = async () => {};
      createMediaStreamSource() {
        if (sourceFails) throw new Error("sample rate not supported");
        return { connect() {} };
      }
    },
  );
  vi.stubGlobal(
    "AudioWorkletNode",
    class {
      port = micPort;
    },
  );
});

const frame = (level: number) => ({ data: new Int16Array(320).fill(level) });

describe("Listener", () => {
  it("sends mic audio in 80 ms pieces, in order", async () => {
    await Listener.start("token", handlers);
    for (const level of [1, 2, 3]) micPort.onmessage?.(frame(level));
    expect(socket.sent).toHaveLength(0);
    micPort.onmessage?.(frame(4));
    const chunk = socket.sent[0] as Int16Array;
    expect(chunk).toHaveLength(1280);
    expect([chunk[0], chunk[320], chunk[640], chunk[960]]).toEqual([1, 2, 3, 4]);
  });

  it("ignores messages it doesn't recognize and passes on the ones it does", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await Listener.start("token", handlers);
    socket.receive({ type: "surprise" });
    socket.onmessage?.({ data: "not json" });
    expect(handlers.onMessage).not.toHaveBeenCalled();
    socket.receive({ type: "turn.start" });
    expect(handlers.onMessage).toHaveBeenCalledWith({ type: "turn.start" });
  });

  it("turns the mic off and reports it when the connection drops", async () => {
    await Listener.start("token", handlers);
    socket.drop();
    expect(track.stop).toHaveBeenCalled();
    expect(handlers.onClosed).toHaveBeenCalledTimes(1);
  });

  it("stays silent after being stopped, even if a message arrives late", async () => {
    const listener = await Listener.start("token", handlers);
    listener.stop();
    listener.stop();
    socket.receive({ type: "turn.start" });
    socket.onclose?.({ code: 1000 });
    expect(handlers.onMessage).not.toHaveBeenCalled();
    expect(handlers.onClosed).not.toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it("turns the mic off if it can't connect", async () => {
    vi.mocked(openSocket).mockRejectedValueOnce(new Error("offline"));
    await expect(Listener.start("token", handlers)).rejects.toThrow("offline");
    expect(track.stop).toHaveBeenCalled();
  });

  it("closes the connection if the browser can't use the mic audio", async () => {
    sourceFails = true;
    await expect(Listener.start("token", handlers)).rejects.toThrow("sample rate");
    expect(track.stop).toHaveBeenCalled();
    expect(socket.readyState).toBe(WebSocket.CLOSED);
  });

  it("starts a new sound only after 400 ms of quiet", async () => {
    const clock = vi.spyOn(performance, "now");
    const listener = await Listener.start("token", handlers);
    const loudAt = (ms: number) => {
      clock.mockReturnValue(ms);
      micPort.onmessage?.(frame(5000));
    };
    loudAt(1000);
    loudAt(1400);
    expect(listener.loudSince).toBe(1000);
    loudAt(1801);
    expect(listener.loudSince).toBe(1801);
  });
});
