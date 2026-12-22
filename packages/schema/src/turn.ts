import { z } from "zod";

/** What a listening engine tells us about the caller, whichever engine it is. */
export const TurnEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("started") }),
  z.object({ type: z.literal("ended"), transcript: z.string() }),
]);
export type TurnEvent = z.infer<typeof TurnEvent>;

export const Decision = z.object({
  action: z.enum(["reply", "stop_speaking", "wait"]),
  reason: z.string(),
});
export type Decision = z.infer<typeof Decision>;
