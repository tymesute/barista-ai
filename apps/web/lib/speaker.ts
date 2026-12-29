import { TtsMessage } from "@repo/schema";
import { TTS_MODEL, VOICE_ID, VOICE_SAMPLE_RATE } from "./cartesia-config";
import { openSocket, parseJson } from "./socket";

/** Cartesia rejects a reply with no letters or numbers in it. */
const HAS_WORDS = /[\p{L}\p{N}]/u;

/** Functions the page gives us to call when something happens. */
interface SpeakerHandlers {
  /** Fires when the first audio of a reply is ready to play. */
  onFirstAudio: (msSinceRequest: number) => void;
  /** What was played out loud, whether the reply finished or was cut short. */
  onSpoken: (text: string) => void;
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
  /** Seconds of audio received for this reply, and when each word in it ends. */
  private receivedSeconds = 0;
  private words: { text: string; end: number }[] = [];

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

  /**
   * Stops anything playing, then says this text. It can be a whole sentence, or
   * pieces that are still being written: the voice starts before the last arrives.
   */
  async speak(text: string | AsyncIterable<string>): Promise<void> {
    this.stop();
    const contextId = crypto.randomUUID();
    this.contextId = contextId;
    this.requestedAt = performance.now();
    this.gotAudio = false;
    this.allReceived = false;
    this.receivedSeconds = 0;
    this.words = [];
    try {
      // Connect while the first words are being written; reconnects if it timed out.
      const connected = this.connect();
      connected.catch(() => {}); // reported by the awaits below
      let unsent = "";
      let started = false;
      for await (const piece of typeof text === "string" ? [text] : text) {
        await connected;
        if (this.contextId !== contextId) return; // interrupted, so drop the rest
        unsent += piece;
        if (!started && !HAS_WORDS.test(unsent)) continue; // nothing to say yet
        this.send(contextId, unsent, true);
        started = true;
        unsent = "";
      }
      await connected;
      if (this.contextId !== contextId) return;
      if (!started) throw new Error("The reply was empty.");
      this.send(contextId, "", false);
    } catch (error) {
      if (this.contextId !== contextId) return; // interrupted, so nobody is waiting for it
      this.stop();
      throw error;
    }
  }

  /** Pieces with the same id are joined exactly as written, then spoken as one reply. */
  private send(contextId: string, transcript: string, moreToCome: boolean): void {
    this.socket?.send(
      JSON.stringify({
        model_id: TTS_MODEL,
        voice: VOICE_ID,
        language: "en",
        transcript,
        context_id: contextId,
        continue: moreToCome,
        add_timestamps: true,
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
    const spoken = this.wordsPlayed();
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
    if (contextId && spoken) this.handlers.onSpoken(spoken);
  }

  /** The words that have fully played: everything received, minus what's still queued. */
  private wordsPlayed(): string {
    const queued = Math.max(0, this.nextStart - this.audio.currentTime);
    const played = this.receivedSeconds - queued;
    return this.words.filter(({ end }) => end <= played).map(({ text }) => text).join(" ");
  }

  /** Shuts down for good at the end of a session. */
  close(): void {
    if (this.closed) return;
    this.stop();
    this.closed = true;
    this.socket?.close();
    void this.audio.close();
  }

  /** Sorts what Sonic sends: audio, word timings, "that's all of it", or an error. */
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
    } else if (message.type === "timestamps") {
      const { words, end } = message.word_timestamps;
      words.forEach((text, i) => this.words.push({ text, end: end[i] ?? 0 }));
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
    this.receivedSeconds += buffer.duration;
    this.playing.add(source);
  }

  /** Done only when all the audio has arrived and all of it has played. */
  private finishIfDone(): void {
    if (!this.allReceived || this.playing.size > 0 || this.contextId === null) return;
    this.contextId = null;
    if (this.words.length) this.handlers.onSpoken(this.words.map(({ text }) => text).join(" "));
    this.handlers.onFinished();
  }
}
