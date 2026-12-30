import { describe, expect, it } from "vitest";
import { decideTurn } from "./decide-turn";

describe("decideTurn", () => {
  it("replies when speech recognition says the caller is done", () => {
    const d = decideTurn({ type: "ended", transcript: "A large latte." }, { agentSpeaking: false });
    expect(d).toMatchObject({ action: "reply", text: "A large latte." });
  });

  it("ignores a turn with no words", () => {
    const d = decideTurn({ type: "ended", transcript: "  " }, { agentSpeaking: false });
    expect(d.action).toBe("wait");
  });

  it("stops speaking on any sound from the caller, even \"mm-hmm\"", () => {
    expect(decideTurn({ type: "started" }, { agentSpeaking: true }).action).toBe("stop_speaking");
  });

  it("waits when the caller starts and the agent is quiet", () => {
    expect(decideTurn({ type: "started" }, { agentSpeaking: false }).action).toBe("wait");
  });
});
