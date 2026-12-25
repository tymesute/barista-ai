import { describe, expect, it } from "vitest";
import { SessionLog, SttMessage, TokenResponse, TtsMessage } from "./index";

const log = {
  id: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  startedAt: "2026-01-02T03:04:05.000Z",
  agent: "A",
  engine: "ink-2",
  events: [{ atMs: 0, type: "connected" }],
};

describe("messages from Cartesia", () => {
  it("rejects an unknown message type and a turn end with no transcript", () => {
    expect(SttMessage.safeParse({ type: "turn.surprise" }).success).toBe(false);
    expect(SttMessage.safeParse({ type: "turn.end" }).success).toBe(false);
    expect(SttMessage.safeParse(null).success).toBe(false);
  });

  it("accepts an empty transcript and ignores extra fields", () => {
    const parsed = SttMessage.parse({ type: "turn.end", transcript: "", new_field: 1 });
    expect(parsed).toEqual({ type: "turn.end", transcript: "" });
  });

  it("accepts a voice error that belongs to no reply", () => {
    expect(TtsMessage.safeParse({ type: "error", context_id: null }).success).toBe(true);
  });

  it("rejects an empty token", () => {
    expect(TokenResponse.safeParse({ token: "" }).success).toBe(false);
  });
});

describe("SessionLog", () => {
  it("accepts a valid log", () => expect(SessionLog.safeParse(log).success).toBe(true));

  it("cuts very long text instead of rejecting the whole session", () => {
    const events = [{ atMs: 0, type: "turn.end", text: "word ".repeat(2_000) }];
    expect(SessionLog.parse({ ...log, events }).events[0]!.text).toHaveLength(5_000);
  });

  it.each([
    ["an id that isn't a UUID", { id: "../../evil" }],
    ["a start time that isn't a date", { startedAt: "yesterday" }],
    ["a negative event time", { events: [{ atMs: -1, type: "connected" }] }],
    ["an unknown event", { events: [{ atMs: 0, type: "nope" }] }],
  ])("rejects %s", (_name, change) => {
    expect(SessionLog.safeParse({ ...log, ...change }).success).toBe(false);
  });
});
