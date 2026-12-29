import { z } from "zod";

/** What a listening engine tells us about the caller, whichever engine it is. */
export const TurnEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("started") }),
  z.object({ type: z.literal("ended"), transcript: z.string() }),
]);
export type TurnEvent = z.infer<typeof TurnEvent>;

export const Decision = z.discriminatedUnion("action", [
  /** `text` is what the caller said that needs an answer. */
  z.object({ action: z.literal("reply"), text: z.string(), reason: z.string() }),
  z.object({ action: z.literal("stop_speaking"), reason: z.string() }),
  z.object({ action: z.literal("wait"), reason: z.string() }),
]);
export type Decision = z.infer<typeof Decision>;
