import type { SessionEvent, SessionLog } from "@repo/schema";
import { STT_MODEL } from "./cartesia-config";

/**
 * The notebook: keeps one session's events and saves them as they happen, by
 * sending them to our server (app/api/session-log). Text and timings, no audio.
 */
export class SessionRecorder {
  private readonly startedAt = performance.now();
  private readonly log: SessionLog = {
    id: crypto.randomUUID(),
    startedAt: new Date().toISOString(),
    agent: "A",
    engine: STT_MODEL,
    events: [],
  };
  private saving = false;
  private unsaved = false;

  constructor(private readonly onSaveFailed: () => void) {}

  /** Writes down one event, stamped with the time since the session started. */
  add(event: Omit<SessionEvent, "atMs">): SessionEvent {
    const full = { atMs: Math.round(performance.now() - this.startedAt), ...event };
    this.log.events.push(full);
    void this.save();
    return full;
  }

  /** One save at a time, so an older copy can never overwrite a newer one. */
  private async save(): Promise<void> {
    this.unsaved = true;
    if (this.saving) return;
    this.saving = true;
    try {
      while (this.unsaved) {
        this.unsaved = false;
        const response = await fetch("/api/session-log", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(this.log),
        });
        if (!response.ok) throw new Error(`Save failed (${response.status})`);
      }
    } catch {
      this.onSaveFailed();
    } finally {
      this.saving = false;
    }
  }
}
