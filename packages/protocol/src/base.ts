import type { Decision, TurnEvent } from "@repo/schema";

export interface TurnContext {
  /** True from the moment a reply is requested until its audio finishes. */
  agentSpeaking: boolean;
}

/**
 * Agent A: does exactly what the listening engine says, with no judgement.
 * Agent B's protocol will take the same inputs and return the same Decision.
 * Pure function: no I/O, no clock, no randomness.
 */
export function decideBase(event: TurnEvent, context: TurnContext): Decision {
  switch (event.type) {
    case "started":
      return context.agentSpeaking
        ? { action: "stop_speaking", reason: "caller made a sound while the agent was speaking" }
        : { action: "wait", reason: "caller started talking" };
    case "ended":
      return event.transcript.trim() === ""
        ? { action: "wait", reason: "turn ended with no words" }
        : { action: "reply", text: event.transcript, reason: "engine says the caller is done" };
  }
}
