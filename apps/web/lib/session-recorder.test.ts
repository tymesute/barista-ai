import { SessionLog } from "@repo/schema";
import { describe, expect, it, vi } from "vitest";
import { SessionRecorder } from "./session-recorder";

const sentLogs = (fetch: ReturnType<typeof vi.fn>) =>
  fetch.mock.calls.map((call) => SessionLog.parse(JSON.parse((call[1] as { body: string }).body)));

describe("SessionRecorder", () => {
  it("saves one at a time, and the last save has every event", async () => {
    const finish: ((response: Response) => void)[] = [];
    const fetch = vi.fn(() => new Promise<Response>((resolve) => finish.push(resolve)));
    vi.stubGlobal("fetch", fetch);
    const recorder = new SessionRecorder(vi.fn());
    recorder.add({ type: "connected" });
    recorder.add({ type: "turn.start" });
    recorder.add({ type: "session_end" });
    expect(fetch).toHaveBeenCalledTimes(1);
    finish[0]!(new Response("{}"));
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(sentLogs(fetch)[1]!.events.map((event) => event.type)).toEqual([
      "connected",
      "turn.start",
      "session_end",
    ]);
  });

  it("reports a failed save and still includes that event next time", async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetch);
    const failed = vi.fn();
    const recorder = new SessionRecorder(failed);
    recorder.add({ type: "connected" });
    await vi.waitFor(() => expect(failed).toHaveBeenCalledTimes(1));
    recorder.add({ type: "session_end" });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(sentLogs(fetch)[1]!.events).toHaveLength(2);
  });
});
