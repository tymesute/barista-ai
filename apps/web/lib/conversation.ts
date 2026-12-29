import type { ChatMessage, Scenario } from "@repo/schema";
import { writeReply } from "./reply-writer";
import type { Speaker } from "./speaker";

/**
 * The memory, and the replies made from it. The LLM forgets everything between
 * turns, so the whole conversation is sent each time. It holds only the agent's
 * words that were played out loud, so after an interruption the agent knows what
 * the caller missed.
 */
export class Conversation {
  /** Replaced, never changed in place, so the page notices each new line. */
  messages: ChatMessage[] = [];
  private writing = new AbortController();

  constructor(
    private readonly scenario: Scenario,
    private readonly speaker: Pick<Speaker, "speak" | "stop">,
  ) {}

  /** The agent speaks first. */
  greet(): Promise<void> {
    return this.speaker.speak(this.scenario.openingLine);
  }

  /** Remembers what the caller said, then writes and speaks the next reply. */
  async reply(callerSaid: string): Promise<void> {
    this.interrupt(); // first, so what the agent managed to say comes before the caller's words
    this.add("caller", callerSaid);
    const writing = new AbortController();
    this.writing = writing;
    const request = { scenarioId: this.scenario.id, messages: this.messages };
    try {
      await this.speaker.speak(writeReply(request, writing.signal));
    } finally {
      writing.abort(); // if the voice failed, stop the LLM too
    }
  }

  /** Stops the voice, and the LLM if it's still writing. */
  interrupt(): void {
    this.writing.abort();
    this.speaker.stop();
  }

  /** The speaker reports what it played, whether it finished or was cut short. */
  agentSaid(text: string): void {
    this.add("agent", text);
  }

  private add(from: ChatMessage["from"], text: string): void {
    if (text.trim()) this.messages = [...this.messages, { from, text }];
  }
}
