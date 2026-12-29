"use client";

import { decideBase } from "@repo/protocol";
import type { ChatMessage, Decision, Scenario, SessionEvent, SttMessage, TurnEvent } from "@repo/schema";
import { useEffect, useRef, useState } from "react";
import { Conversation } from "@/lib/conversation";
import { Listener } from "@/lib/listener";
import { SessionRecorder } from "@/lib/session-recorder";
import { fetchToken } from "@/lib/socket";
import { Speaker } from "@/lib/speaker";

type Status = "off" | "starting" | "listening" | "speaking";
interface LogLine extends SessionEvent {
  id: number;
}

const STATUS_TEXT: Record<Status, string> = {
  off: "Not started",
  starting: "Connecting…",
  listening: "Listening",
  speaking: "Agent replying",
};

/**
 * The conductor: the test page, and what connects the ears, brain, memory and mouth.
 * The ears and brain only report what they find; this is what acts on it.
 */
export function VoiceCheck({ scenario }: { scenario: Scenario }) {
  const [status, setStatus] = useState<Status>("off");
  const [transcript, setTranscript] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<LogLine[]>([]);
  const [turnEndMs, setTurnEndMs] = useState<number | null>(null);
  const [firstAudioMs, setFirstAudioMs] = useState<number | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  const listener = useRef<Listener | null>(null);
  const speaker = useRef<Speaker | null>(null);
  const conversation = useRef<Conversation | null>(null);
  /** Goes up on every start and stop, so a slow start can tell it was cancelled. */
  const session = useRef(0);
  const recorder = useRef<SessionRecorder | null>(null);
  const nextId = useRef(0);
  const messageList = useRef<HTMLOListElement>(null);

  /** Adds an event to the saved log and the one on screen. */
  function record(event: Omit<SessionEvent, "atMs">) {
    const saved = recorder.current?.add(event);
    if (!saved) return;
    const line = { id: nextId.current++, ...saved };
    setLog((lines) => [line, ...lines].slice(0, 200));
  }

  function closeAll() {
    session.current++;
    listener.current?.stop();
    conversation.current?.interrupt();
    speaker.current?.close();
    listener.current = null;
    conversation.current = null;
    speaker.current = null;
  }

  function end(message: string | null = null) {
    closeAll(); // before the last entries, so the log has what the agent was saying
    if (message) record({ type: "error", text: message });
    record({ type: "session_end" });
    recorder.current = null;
    setStatus("off");
    setError(message);
  }

  useEffect(() => closeAll, []);

  /** Keep the newest line in view. */
  useEffect(() => {
    messageList.current?.scrollTo({ top: messageList.current.scrollHeight });
  }, [messages]);

  /** Start button: connect the mouth, then the ears, then say hello. */
  async function start() {
    closeAll();
    const mine = session.current;
    recorder.current = new SessionRecorder(() => setSaveFailed(true));
    setSaveFailed(false);
    setStatus("starting");
    setError(null);
    setTranscript("");
    setMessages([]);
    setLog([]);
    setTurnEndMs(null);
    setFirstAudioMs(null);
    try {
      const token = await fetchToken();
      if (session.current !== mine) return;
      const newSpeaker = new Speaker(fetchToken, {
        onFirstAudio: (ms) => {
          setFirstAudioMs(ms);
          record({ type: "first_audio", ms, measures: "reply requested to first audio" });
        },
        onSpoken: (text) => {
          newConversation.agentSaid(text);
          setMessages(newConversation.messages);
          record({ type: "agent_said", text });
        },
        onFinished: () => {
          setStatus("listening");
          record({ type: "agent_finished" });
        },
        onError: (message) => end(message),
      });
      const newConversation = new Conversation(scenario, newSpeaker);
      speaker.current = newSpeaker;
      conversation.current = newConversation;
      await newSpeaker.connect();
      if (session.current !== mine) return;
      const newListener = await Listener.start(token, {
        onMessage: handleHeard,
        onClosed: (reason) => end(reason),
      });
      if (session.current !== mine) return newListener.stop();
      listener.current = newListener;
      record({ type: "connected" });
      await speak(newConversation.greet());
    } catch (cause) {
      if (session.current === mine) end(describe(cause));
    }
  }

  /** The ears heard something. Log it, then let the brain decide. */
  function handleHeard(message: SttMessage) {
    if (message.type === "error") return end(message.message ?? "Cartesia listening error.");
    if (message.type === "connected") return;
    if ("transcript" in message) setTranscript(message.transcript);
    if (message.type === "turn.eager_end") record({ type: message.type, text: message.transcript });
    if (message.type === "turn.resume") record({ type: message.type });

    if (message.type === "turn.start") {
      setTranscript("");
      const soundStarted = listener.current?.loudSince;
      record({
        type: message.type,
        ...(soundStarted != null && {
          ms: performance.now() - soundStarted,
          measures: "sound began to turn.start (rough)",
        }),
      });
      decide({ type: "started" });
    } else if (message.type === "turn.end") {
      const quietSince = listener.current?.lastLoudAt;
      const quietMs = quietSince == null ? null : performance.now() - quietSince;
      setTurnEndMs(quietMs);
      record({
        type: message.type,
        text: message.transcript,
        ...(quietMs !== null && { ms: quietMs, measures: "caller went quiet to turn.end (rough)" }),
      });
      decide({ type: "ended", transcript: message.transcript });
    }
  }

  /** Asks the brain what to do, then does it. The only place that picks the brain. */
  function decide(event: TurnEvent) {
    act(decideBase(event, { agentSpeaking: isSpeaking() }));
  }

  /** Carry out the brain's decision: speak, go quiet, or do nothing. */
  function act(decision: Decision) {
    record({ type: "decision", text: `${decision.action} (${decision.reason})` });
    const current = conversation.current;
    if (decision.action === "reply" && current) {
      void speak(current.reply(decision.text));
      setMessages(current.messages);
    }
    if (decision.action === "stop_speaking") stopSpeaking();
  }

  function isSpeaking() {
    return speaker.current?.isSpeaking ?? false;
  }

  /** Follows one reply. If it fails, the session goes on, so the caller can try again. */
  async function speak(reply: Promise<void>) {
    const mine = session.current;
    setStatus("speaking");
    setError(null);
    try {
      await reply;
    } catch (cause) {
      if (session.current !== mine) return;
      const message = describe(cause);
      record({ type: "error", text: message });
      setError(`${message} Please say that again.`);
      setStatus("listening");
    }
  }

  function stopSpeaking() {
    conversation.current?.interrupt();
    setStatus("listening");
  }

  function press(button: string, action: () => void) {
    record({ type: "button", text: button });
    action();
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => (status === "off" ? void start() : press("End session", () => end()))} primary>
          {status === "off" ? "Start" : "End session"}
        </Button>
        <Button onClick={() => press("Stop speaking", stopSpeaking)} disabled={status !== "speaking"}>
          Stop speaking
        </Button>
        <span role="status" className="text-sm text-neutral-600">
          {STATUS_TEXT[status]}
        </span>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-red-50 px-4 py-3 text-red-800">
          {error}
        </p>
      )}

      <div>
        <h3 className="font-medium">What it hears</h3>
        <p className="mt-2 min-h-16 rounded-md border border-neutral-200 px-4 py-3">
          {transcript || <span className="text-neutral-500">Your words will appear here.</span>}
        </p>
      </div>

      <div>
        <h3 className="font-medium">The conversation so far</h3>
        <p className="text-sm text-neutral-600">
          What the agent remembers. If you interrupt, it keeps only the words you heard.
        </p>
        <ol
          ref={messageList}
          className="mt-2 max-h-80 space-y-2 overflow-y-auto rounded-md border border-neutral-200 px-4 py-3"
        >
          {messages.length === 0 && <li className="text-neutral-500">Nothing yet.</li>}
          {messages.map((message, i) => (
            <li key={i}>
              <span className="font-medium">{message.from === "agent" ? "Agent" : "You"}:</span>{" "}
              {message.text}
            </li>
          ))}
        </ol>
      </div>

      <dl className="grid gap-4 sm:grid-cols-2">
        <Timing label="You go quiet → it decides you're done" ms={turnEndMs} />
        <Timing label="Reply requested → first audio" ms={firstAudioMs} />
      </dl>

      <div>
        <h3 className="font-medium">Event log (newest first)</h3>
        <p className={`text-sm ${saveFailed ? "text-red-800" : "text-neutral-600"}`}>
          {saveFailed
            ? "This session couldn't be saved. Copy the log before you leave the page."
            : "Saved on this computer in apps/web/session-logs. Text only, no audio."}
        </p>
        <ol className="mt-2 max-h-80 overflow-y-auto rounded-md bg-neutral-50 px-4 py-3 font-mono text-sm">
          {log.length === 0 && <li className="text-neutral-500">Nothing yet.</li>}
          {log.map((line) => (
            <li key={line.id}>
              <span className="text-neutral-500">{(line.atMs / 1000).toFixed(2)}s</span>{" "}
              {line.type}
              {line.text && `: ${line.text}`}
              {line.ms !== undefined && (
                <span className="text-neutral-500">
                  {" "}
                  [{Math.round(line.ms)} ms, {line.measures}]
                </span>
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Button({
  primary = false,
  ...props
}: React.ComponentProps<"button"> & { primary?: boolean }) {
  const color = primary
    ? "bg-neutral-900 text-white hover:bg-neutral-700"
    : "border border-neutral-300 hover:bg-neutral-100";
  return (
    <button
      type="button"
      className={`rounded-md px-4 py-2 text-sm font-medium disabled:opacity-40 ${color}`}
      {...props}
    />
  );
}

function Timing({ label, ms }: { label: string; ms: number | null }) {
  return (
    <div>
      <dt className="text-sm text-neutral-600">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">
        {ms === null ? "–" : `${Math.round(ms)} ms`}
      </dd>
    </div>
  );
}

function describe(cause: unknown): string {
  if (cause instanceof DOMException && cause.name === "NotAllowedError") {
    return "Microphone access was blocked. Allow it in your browser and try again.";
  }
  return cause instanceof Error ? cause.message : "Something went wrong.";
}
