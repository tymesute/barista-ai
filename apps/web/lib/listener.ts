import { SttMessage } from "@repo/schema";
import { MIC_SAMPLE_RATE, STT_MODEL } from "./cartesia-config";
import { openSocket, parseJson } from "./socket";

const FRAMES_PER_SEND = 4; // 4 x 20 ms = the 80 ms chunks Cartesia recommends
const LOUD = 0.015; // rough volume above which we assume someone is talking
const NEW_SOUND_AFTER_MS = 400; // this much quiet means the next sound is a new one

/** Functions the page gives us to call when something happens. */
interface ListenerHandlers {
  onMessage: (message: SttMessage) => void;
  onClosed: (reason: string) => void;
}

/**
 * The ears: streams the mic to Ink 2 (Cartesia's speech to text) and reports
 * what it hears. It never decides whether to reply; that's packages/protocol.
 */
export class Listener {
  /** When the mic was last loud. Used to estimate how long a reply takes. */
  lastLoudAt: number | null = null;
  /** When the latest stretch of sound began. */
  loudSince: number | null = null;
  private closed = false;
  private pending: Int16Array[] = [];

  private constructor(
    private readonly socket: WebSocket,
    private readonly stream: MediaStream,
    private readonly audio: AudioContext,
  ) {}

  /** Asks for the mic, connects to Cartesia, and starts sending sound. */
  static async start(token: string, handlers: ListenerHandlers): Promise<Listener> {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
    });
    const audio = new AudioContext({ sampleRate: MIC_SAMPLE_RATE });
    let listener: Listener | null = null;
    try {
      await audio.audioWorklet.addModule("/mic-worklet.js");
      const socket = await openSocket("/stt/turns/websocket", token, {
        model: STT_MODEL,
        encoding: "pcm_s16le",
        sample_rate: String(audio.sampleRate),
      });
      listener = new Listener(socket, stream, audio);
      listener.wire(handlers);
      await audio.resume();
      return listener;
    } catch (error) {
      // Something failed part-way, so don't leave the mic on.
      if (listener) {
        listener.stop(); // also closes the socket
      } else {
        stream.getTracks().forEach((track) => track.stop());
        void audio.close();
      }
      throw error;
    }
  }

  /** Turns the mic off and hangs up. Safe to call twice. */
  stop(): void {
    if (this.closed) return;
    this.closed = true;
    this.stream.getTracks().forEach((track) => track.stop());
    void this.audio.close();
    if (this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type: "close" }));
    }
    this.socket.close();
  }

  /** Connects the pieces: Cartesia's messages go out to the page, mic sound comes in. */
  private wire({ onMessage, onClosed }: ListenerHandlers): void {
    this.socket.onmessage = (event: MessageEvent<unknown>) => {
      if (this.closed) return;
      const parsed = SttMessage.safeParse(parseJson(event.data));
      if (parsed.success) onMessage(parsed.data);
      else console.warn("Unrecognized message from Ink 2");
    };
    this.socket.onclose = (event) => {
      if (this.closed) return;
      this.stop();
      onClosed(`Listening connection closed (code ${event.code}).`);
    };

    const mic = new AudioWorkletNode(this.audio, "mic-processor", { numberOfOutputs: 0 });
    mic.port.onmessage = (event: MessageEvent<unknown>) => {
      if (event.data instanceof Int16Array) this.handleFrame(event.data);
    };
    this.audio.createMediaStreamSource(this.stream).connect(mic);
  }

  /** Runs for every 20 ms of sound: notes if it was loud, and sends sound in groups of four. */
  private handleFrame(frame: Int16Array): void {
    if (volume(frame) > LOUD) {
      const now = performance.now();
      if (this.lastLoudAt === null || now - this.lastLoudAt > NEW_SOUND_AFTER_MS) {
        this.loudSince = now;
      }
      this.lastLoudAt = now;
    }

    this.pending.push(frame);
    if (this.pending.length < FRAMES_PER_SEND) return;
    const chunk = new Int16Array(this.pending.reduce((n, f) => n + f.length, 0));
    let offset = 0;
    for (const f of this.pending) {
      chunk.set(f, offset);
      offset += f.length;
    }
    this.pending = [];
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(chunk);
  }
}

/** Average loudness of one frame, from 0 (silent) to 1. */
function volume(frame: Int16Array): number {
  let sum = 0;
  for (const sample of frame) sum += (sample / 32768) ** 2;
  return Math.sqrt(sum / frame.length);
}
