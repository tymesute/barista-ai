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
const handlers = { onFirstAudio: vi.fn(), onSpoken: vi.fn(), onFinished: vi.fn(), onError: vi.fn() };
let now = 0; // the speakers' clock, in seconds
const audio = Buffer.from(new Float32Array([0.1, 0.2]).buffer).toString("base64");

beforeEach(() => {
  sources = [];
  sockets = [];
  now = 0;
  vi.stubGlobal(
    "AudioContext",
    class {
      get currentTime() {
        return now;
      }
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

/** A reply that the test writes piece by piece. */
function writing() {
  let controller!: ReadableStreamDefaultController<string>;
  const stream = new ReadableStream<string>({ start: (c) => void (controller = c) });
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  return {
    pieces: (async function* () {
      const reader = stream.getReader();
      for (let p = await reader.read(); !p.done; p = await reader.read()) yield p.value;
    })(),
    write: async (piece: string) => {
      controller.enqueue(piece);
      await settle();
    },
    finish: () => controller.close(),
    fail: (error: Error) => controller.error(error),
  };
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

  describe("reporting what was heard", () => {
    // Three seconds of audio. The second word ends partway through the second one.
    async function threeSeconds() {
      const session = await speaking();
      const { socket, id } = session;
      now = 10;
      for (let i = 0; i < 3; i++) socket.receive({ type: "chunk", context_id: id, data: audio });
      const words = { words: ["Your", "total", "is", "$8."], end: [0.5, 1.5, 2, 2.9] };
      socket.receive({ type: "timestamps", context_id: id, word_timestamps: words });
      return session;
    }

    it("reports only the words that had played when it was interrupted", async () => {
      const { speaker } = await threeSeconds();
      now = 11.6;
      speaker.stop();
      speaker.stop(); // stopping twice must not report twice
      expect(handlers.onSpoken.mock.calls).toEqual([["Your total"]]);
    });

    it("reports nothing when it was interrupted before the first word", async () => {
      const { speaker } = await threeSeconds();
      now = 10.1;
      speaker.stop();
      expect(handlers.onSpoken).not.toHaveBeenCalled();
    });

    it("doesn't count a silent gap between pieces as talking time", async () => {
      const { speaker, socket, id } = await threeSeconds();
      now = 20; // everything played long ago, and the LLM paused
      socket.receive({ type: "chunk", context_id: id, data: audio });
      const words = { words: ["Is", "that", "right?"], end: [3.2, 3.5, 3.9] };
      socket.receive({ type: "timestamps", context_id: id, word_timestamps: words });
      now = 20.6;
      speaker.stop();
      expect(handlers.onSpoken.mock.calls).toEqual([["Your total is $8. Is that"]]);
    });

    it("starts counting again for the next reply", async () => {
      const { speaker, socket } = await threeSeconds();
      now = 20;
      await speaker.speak("Next");
      expect(handlers.onSpoken.mock.calls).toEqual([["Your total is $8."]]);
      const { context_id: id } = socket.sent.at(-1) as { context_id: string };
      socket.receive({ type: "chunk", context_id: id, data: audio });
      socket.receive({ type: "timestamps", context_id: id, word_timestamps: { words: ["Next"], end: [0.9] } });
      now = 20.2;
      speaker.stop();
      expect(handlers.onSpoken).toHaveBeenCalledTimes(1);
    });

    it("reports the whole reply when it finishes", async () => {
      const { socket, id } = await threeSeconds();
      socket.receive({ type: "done", context_id: id });
      for (const source of sources) source.onended?.();
      expect(handlers.onSpoken.mock.calls).toEqual([["Your total is $8."]]);
    });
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

  it("sends each piece of a reply as it's written, then says that's all", async () => {
    const speaker = new Speaker(async () => "token", handlers);
    const reply = writing();
    const speaking = speaker.speak(reply.pieces);
    await reply.write("Your total ");
    await reply.write("is $8.");
    const sent = () =>
      sockets[0]!.sent as { transcript: string; continue: boolean; context_id: string }[];
    expect(sent().map((m) => [m.transcript, m.continue])).toEqual([["Your total ", true], ["is $8.", true]]);
    reply.finish();
    await speaking;
    expect(sent()).toHaveLength(3);
    expect(sent()[2]).toMatchObject({ transcript: "", continue: false });
    expect(new Set(sent().map((m) => m.context_id)).size).toBe(1);
  });

  it.each([
    ["words", (reply: ReturnType<typeof writing>) => void reply.write("is $8.")],
    ["a failure", (reply: ReturnType<typeof writing>) => reply.fail(new Error("too late to matter"))],
  ])("ignores %s that come after an interruption", async (_name, arriveLate) => {
    const speaker = new Speaker(async () => "token", handlers);
    const reply = writing();
    const speaking = speaker.speak(reply.pieces);
    await reply.write("Your total ");
    speaker.stop();
    const before = sockets[0]!.sent.length;
    arriveLate(reply);
    await speaking;
    expect(sockets[0]!.sent).toHaveLength(before);
  });

  it("goes quiet and passes on the error when the reply fails halfway", async () => {
    const speaker = new Speaker(async () => "token", handlers);
    const reply = writing();
    const speaking = expect(speaker.speak(reply.pieces)).rejects.toThrow("cut off");
    await reply.write("Your total ");
    const { context_id: id } = sockets[0]!.sent[0] as { context_id: string };
    sockets[0]!.receive({ type: "chunk", context_id: id, data: audio });
    reply.fail(new Error("cut off"));
    await speaking;
    expect(sources[0]!.stop).toHaveBeenCalled();
    expect(speaker.isSpeaking).toBe(false);
  });

  it("holds back a blank start, and never sends a reply with no words", async () => {
    const speaker = new Speaker(async () => "token", handlers);
    async function* pieces(...all: string[]) {
      yield* all;
    }
    await expect(speaker.speak(pieces("\n", "..."))).rejects.toThrow("The reply was empty.");
    expect(speaker.isSpeaking).toBe(false);
    await speaker.speak(pieces("\n", "Sure", "."));
    const said = (sockets[0]!.sent as { transcript?: string }[]).flatMap((m) => m.transcript ?? []);
    expect(said).toEqual(["\nSure", ".", ""]);
  });

  it("closes every connection it opened when two replies overlap while connecting", async () => {
    const speaker = new Speaker(async () => "token", handlers);
    await Promise.all([speaker.speak("One"), speaker.speak("Two")]);
    speaker.close();
    expect(sockets.every((socket) => socket.readyState === WebSocket.CLOSED)).toBe(true);
  });
});
