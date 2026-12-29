import { describe, expect, it } from "vitest";
import { decideBase } from "./base";

describe("decideBase (Agent A)", () => {
  it("replies when the engine says the caller is done", () => {
    const d = decideBase({ type: "ended", transcript: "A large latte." }, { agentSpeaking: false });
    expect(d).toMatchObject({ action: "reply", text: "A large latte." });
  });

  it("ignores a turn with no words", () => {
    const d = decideBase({ type: "ended", transcript: "  " }, { agentSpeaking: false });
    expect(d.action).toBe("wait");
  });

  it("stops speaking on any sound from the caller, even a backchannel", () => {
    expect(decideBase({ type: "started" }, { agentSpeaking: true }).action).toBe("stop_speaking");
  });

  it("waits when the caller starts and the agent is quiet", () => {
    expect(decideBase({ type: "started" }, { agentSpeaking: false }).action).toBe("wait");
  });
});
