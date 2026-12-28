import { describe, expect, it } from "vitest";
import { SessionLog, SttMessage, TtsMessage } from "./index";

const log = {
  id: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  startedAt: "2026-01-02T03:04:05.000Z",
  agent: "A",
  engine: "ink-2",
};

describe("messages from Cartesia", () => {
  it("accepts an empty transcript and ignores extra fields", () => {
    const parsed = SttMessage.parse({ type: "turn.end", transcript: "", new_field: 1 });
    expect(parsed).toEqual({ type: "turn.end", transcript: "" });
  });

  it("accepts a voice error that belongs to no reply", () => {
    expect(TtsMessage.safeParse({ type: "error", context_id: null }).success).toBe(true);
  });
});

describe("SessionLog", () => {
  it("cuts very long text instead of rejecting the whole session", () => {
    const events = [{ atMs: 0, type: "turn.end", text: "word ".repeat(2_000) }];
    expect(SessionLog.parse({ ...log, events }).events[0]!.text).toHaveLength(5_000);
  });
});
