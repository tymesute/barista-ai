import { TtsMessage } from "@repo/schema";
import { TTS_MODEL, VOICE_ID, VOICE_SAMPLE_RATE } from "./cartesia-config";
import { openSocket, parseJson } from "./socket";

/** Functions the page gives us to call when something happens. */
interface SpeakerHandlers {
  /** Fires when the first audio of a reply is ready to play. */
  onFirstAudio: (msSinceRequest: number) => void;
  onFinished: () => void;
  onError: (message: string) => void;
}

/**
 * The mouth: sends text to Sonic (Cartesia's text to speech) and plays the
 * audio as it arrives. It says what it's told and goes quiet when told.
 */
export class Speaker {
  private readonly audio = new AudioContext({ sampleRate: VOICE_SAMPLE_RATE });
  private readonly playing = new Set<AudioBufferSourceNode>();
  private socket: WebSocket | null = null;
  private connecting: Promise<void> | null = null;
  private closed = false;
  /** The reply being spoken. Audio for any other reply is thrown away. */
  private contextId: string | null = null;
  private requestedAt = 0;
  private nextStart = 0;
  private gotAudio = false;
  private allReceived = false;

  constructor(
    private readonly getToken: () => Promise<string>,
    private readonly handlers: SpeakerHandlers,
  ) {}

  /** True from the moment a reply is requested until it has finished playing. */
  get isSpeaking(): boolean {
    return this.contextId !== null;
  }

  /** Makes sure there is an open connection, reusing the current one if it's fine. */
  async connect(): Promise<void> {
    await this.audio.resume();
    if (this.socket?.readyState === WebSocket.OPEN) return;
    // Overlapping replies share one connection attempt.
    this.connecting ??= this.openConnection().finally(() => {
      this.connecting = null;
    });
    await this.connecting;
  }

  private async openConnection(): Promise<void> {
    const socket = await openSocket("/tts/websocket", await this.getToken());
    if (this.closed) return socket.close();
    socket.onmessage = (event: MessageEvent<unknown>) => this.handleMessage(event.data);
    socket.onclose = () => {
      if (this.closed || this.socket !== socket) return;
      this.socket = null;
      if (this.isSpeaking && !this.allReceived) {
        this.stop();
        this.handlers.onError("Voice connection closed mid-sentence.");
      }
    };
    this.socket = socket;
  }

  /** Stops anything playing, then asks Sonic to say this text. */
  async speak(text: string): Promise<void> {
    this.stop();
    const contextId = crypto.randomUUID();
    this.contextId = contextId;
    this.requestedAt = performance.now();
    this.gotAudio = false;
    this.allReceived = false;
    try {
      await this.connect(); // reconnects if the socket timed out while idle
    } catch (error) {
      if (this.contextId === contextId) this.contextId = null;
      throw error;
    }
    if (this.contextId !== contextId) return; // interrupted while connecting
    this.socket?.send(
      JSON.stringify({
        model_id: TTS_MODEL,
        voice: VOICE_ID,
        language: "en",
        transcript: text,
        context_id: contextId,
        continue: false,
        output_format: {
          container: "raw",
          encoding: "pcm_f32le",
          sample_rate: VOICE_SAMPLE_RATE,
        },
      }),
    );
  }

  /** Goes quiet immediately. Cartesia may keep sending audio, so we drop it here. */
  stop(): void {
    const contextId = this.contextId;
    this.contextId = null;
    for (const source of this.playing) {
      source.onended = null;
      source.stop();
    }
    this.playing.clear();
    this.nextStart = 0;
    if (contextId && !this.allReceived && this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ context_id: contextId, cancel: true }));
    }
  }

  /** Shuts down for good at the end of a session. */
  close(): void {
    if (this.closed) return;
    this.stop();
    this.closed = true;
    this.socket?.close();
    void this.audio.close();
  }

  /** Sorts what Sonic sends: a piece of audio, "that's all of it", or an error. */
  private handleMessage(data: unknown): void {
    const parsed = TtsMessage.safeParse(parseJson(data));
    if (!parsed.success) return;
    const message = parsed.data;
    if (message.type === "error") {
      if (message.context_id && message.context_id !== this.contextId) return;
      this.stop();
      this.handlers.onError(message.message ?? message.title ?? "Cartesia voice error.");
      return;
    }
    if (message.context_id !== this.contextId) return;
    if (message.type === "chunk") {
      this.play(message.data);
    } else {
      this.allReceived = true;
      this.finishIfDone();
    }
  }

  /** Unpacks one piece of audio and lines it up to play after the last one. */
  private play(base64: string): void {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const samples = new Float32Array(bytes.buffer, 0, Math.floor(bytes.byteLength / 4));
    if (samples.length === 0) return;

    if (!this.gotAudio) {
      this.gotAudio = true;
      this.handlers.onFirstAudio(performance.now() - this.requestedAt);
    }

    const buffer = this.audio.createBuffer(1, samples.length, VOICE_SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
    const source = this.audio.createBufferSource();
    source.buffer = buffer;
    source.connect(this.audio.destination);
    source.onended = () => {
      this.playing.delete(source);
      this.finishIfDone();
    };
    // Queue each piece right after the previous one so there are no gaps.
    const startAt = Math.max(this.nextStart, this.audio.currentTime);
    source.start(startAt);
    this.nextStart = startAt + buffer.duration;
    this.playing.add(source);
  }

  /** Done only when all the audio has arrived and all of it has played. */
  private finishIfDone(): void {
    if (!this.allReceived || this.playing.size > 0 || this.contextId === null) return;
    this.contextId = null;
    this.handlers.onFinished();
  }
}
