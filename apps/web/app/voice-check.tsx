"use client";

import { decideBase } from "@repo/protocol";
import type { SttMessage } from "@repo/schema";
import { useEffect, useRef, useState } from "react";
import { Listener } from "@/lib/listener";
import { fetchToken } from "@/lib/socket";
import { Speaker } from "@/lib/speaker";

const FIXED_REPLY =
  "Got it. This is a fixed reply, and it's a little long on purpose, so you have plenty of time to talk over me. Try saying mm-hmm first, and then try telling me to stop.";

type Status = "off" | "starting" | "listening" | "speaking";
interface LogLine {
  id: number;
  seconds: string;
  text: string;
}

const STATUS_TEXT: Record<Status, string> = {
  off: "Not started",
  starting: "Connecting…",
  listening: "Listening",
  speaking: "Agent speaking",
};

export function VoiceCheck() {
  const [status, setStatus] = useState<Status>("off");
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<LogLine[]>([]);
  const [turnEndMs, setTurnEndMs] = useState<number | null>(null);
  const [firstAudioMs, setFirstAudioMs] = useState<number | null>(null);

  const listener = useRef<Listener | null>(null);
  const speaker = useRef<Speaker | null>(null);
  /** Goes up on every start and stop, so a slow start can tell it was cancelled. */
  const session = useRef(0);
  const startedAt = useRef(0);
  const nextId = useRef(0);

  function addLog(text: string) {
    const seconds = ((performance.now() - startedAt.current) / 1000).toFixed(2);
    const line = { id: nextId.current++, seconds, text };
    setLog((lines) => [line, ...lines].slice(0, 100));
  }

  function closeAll() {
    session.current++;
    listener.current?.stop();
    speaker.current?.close();
    listener.current = null;
    speaker.current = null;
  }

  function end(message: string | null = null) {
    closeAll();
    setStatus("off");
    setError(message);
  }

  useEffect(() => closeAll, []);

  async function start() {
    closeAll();
    const mine = session.current;
    startedAt.current = performance.now();
    setStatus("starting");
    setError(null);
    setTranscript("");
    setLog([]);
    setTurnEndMs(null);
    setFirstAudioMs(null);
    try {
      const token = await fetchToken();
      if (session.current !== mine) return;
      const newSpeaker = new Speaker(fetchToken, {
        onFirstAudio: (ms) => {
          setFirstAudioMs(ms);
          addLog(`First audio after ${Math.round(ms)} ms`);
        },
        onFinished: () => {
          setStatus("listening");
          addLog("Agent finished speaking");
        },
        onError: (message) => end(message),
      });
      speaker.current = newSpeaker;
      await newSpeaker.connect();
      if (session.current !== mine) return;
      const newListener = await Listener.start(token, {
        onMessage: handleHeard,
        onClosed: (reason) => end(reason),
      });
      if (session.current !== mine) return newListener.stop();
      listener.current = newListener;
      setStatus("listening");
      addLog("Connected");
    } catch (cause) {
      if (session.current === mine) end(describe(cause));
    }
  }

  function handleHeard(message: SttMessage) {
    if (message.type === "error") return end(message.message ?? "Cartesia listening error.");
    if (message.type !== "turn.update") {
      addLog("transcript" in message ? `${message.type}: "${message.transcript}"` : message.type);
    }
    if (message.type === "turn.start") setTranscript("");
    if ("transcript" in message) setTranscript(message.transcript);

    if (message.type === "turn.start") {
      act(decideBase({ type: "started" }, { agentSpeaking: isSpeaking() }));
    } else if (message.type === "turn.end") {
      const quietSince = listener.current?.lastLoudAt;
      if (quietSince != null) setTurnEndMs(performance.now() - quietSince);
      act(
        decideBase(
          { type: "ended", transcript: message.transcript },
          { agentSpeaking: isSpeaking() },
        ),
      );
    }
  }

  function act(decision: ReturnType<typeof decideBase>) {
    addLog(`→ ${decision.action} (${decision.reason})`);
    if (decision.action === "reply") speak();
    if (decision.action === "stop_speaking") stopSpeaking();
  }

  function isSpeaking() {
    return speaker.current?.isSpeaking ?? false;
  }

  function speak() {
    const current = speaker.current;
    if (!current) return;
    setStatus("speaking");
    current.speak(FIXED_REPLY).catch((cause: unknown) => {
      if (speaker.current === current) end(describe(cause));
    });
  }

  function stopSpeaking() {
    speaker.current?.stop();
    setStatus("listening");
  }

  const running = status === "listening" || status === "speaking";

  return (
    <section className="mt-8 space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => (status === "off" ? void start() : end())} primary>
          {status === "off" ? "Start" : "End session"}
        </Button>
        <Button onClick={speak} disabled={!running}>
          Say the test sentence
        </Button>
        <Button onClick={stopSpeaking} disabled={status !== "speaking"}>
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
        <h2 className="font-medium">What it hears</h2>
        <p className="mt-2 min-h-16 rounded-md border border-neutral-200 px-4 py-3">
          {transcript || <span className="text-neutral-500">Your words will appear here.</span>}
        </p>
      </div>

      <dl className="grid gap-4 sm:grid-cols-2">
        <Timing label="You go quiet → it decides you're done" ms={turnEndMs} />
        <Timing label="Reply requested → first audio" ms={firstAudioMs} />
      </dl>

      <div>
        <h2 className="font-medium">Event log (newest first)</h2>
        <ol className="mt-2 max-h-80 overflow-y-auto rounded-md bg-neutral-50 px-4 py-3 font-mono text-sm">
          {log.length === 0 && <li className="text-neutral-500">Nothing yet.</li>}
          {log.map((line) => (
            <li key={line.id}>
              <span className="text-neutral-500">{line.seconds}s</span> {line.text}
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
