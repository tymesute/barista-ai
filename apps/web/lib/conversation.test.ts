import { cafe } from "@repo/scenarios";
import { beforeEach, expect, it, vi } from "vitest";
import { Conversation } from "./conversation";
import { writeReply } from "./reply-writer";

vi.mock("./reply-writer", () => ({ writeReply: vi.fn() }));

/** A pretend speaker. The test says how much was heard before it was stopped. */
let heard = "";
const speaker = { speak: vi.fn<() => Promise<void>>(), stop: vi.fn() };
let talk: Conversation;

beforeEach(() => {
  heard = "";
  talk = new Conversation(cafe, speaker);
  speaker.speak.mockResolvedValue();
  speaker.stop.mockImplementation(() => {
    talk.agentSaid(heard);
    heard = "";
  });
});
const sent = (call: number) => vi.mocked(writeReply).mock.calls[call]![0].messages;
const signal = (call: number) => vi.mocked(writeReply).mock.calls[call]![1];

it("sends the whole conversation each turn, starting with the opening line", async () => {
  await talk.greet();
  talk.agentSaid(cafe.openingLine);
  await talk.reply("A latte.");
  talk.agentSaid("What size?");
  await talk.reply("Large.");
  expect(sent(1)).toEqual([
    { from: "agent", text: cafe.openingLine },
    { from: "caller", text: "A latte." },
    { from: "agent", text: "What size?" },
    { from: "caller", text: "Large." },
  ]);
  expect(sent(0)).toHaveLength(2); // an earlier request doesn't change afterwards
});

it("puts what the agent managed to say before the caller's interruption", async () => {
  await talk.reply("A latte.");
  heard = "Your total";
  await talk.reply("Wait, make it large.");
  expect(sent(1).map(({ text }) => text)).toEqual(["A latte.", "Your total", "Wait, make it large."]);
});

it("keeps no blank line when nothing was heard", async () => {
  await talk.reply("A latte.");
  await talk.reply("With oat milk.");
  expect(sent(1).map(({ from }) => from)).toEqual(["caller", "caller"]);
});

it("stops the LLM when interrupted, or when the voice fails", async () => {
  speaker.speak.mockReturnValueOnce(new Promise(() => {}));
  void talk.reply("A latte.");
  expect(signal(0).aborted).toBe(false);
  talk.interrupt();
  expect(signal(0).aborted).toBe(true);

  speaker.speak.mockRejectedValueOnce(new Error("no voice"));
  await expect(talk.reply("Hello?")).rejects.toThrow("no voice");
  expect(signal(1).aborted).toBe(true);
});
