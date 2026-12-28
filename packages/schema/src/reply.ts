import { z } from "zod";

/** One line of the conversation. */
export const ChatMessage = z.object({
  from: z.enum(["caller", "agent"]),
  text: z
    .string()
    .trim()
    .min(1)
    .transform((text) => text.slice(0, 2_000)),
});
export type ChatMessage = z.infer<typeof ChatMessage>;

/**
 * What the browser sends to /api/llm. It names a template but never sends the
 * instructions, so nobody can rewrite them. Very long conversations are cut, not
 * rejected: the history is sent every turn, so a rejection would repeat forever.
 */
export const ReplyRequest = z.object({
  scenarioId: z.string(),
  messages: z
    .array(ChatMessage)
    .refine((messages) => messages.at(-1)?.from === "caller", "The caller must speak last.")
    .transform((messages) => messages.slice(-100)),
});
export type ReplyRequest = z.infer<typeof ReplyRequest>;
