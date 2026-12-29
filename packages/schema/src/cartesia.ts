import { z } from "zod";

/** Response from our own /api/cartesia-token route, and from Cartesia's. */
export const TokenResponse = z.object({ token: z.string().min(1) });

export const ErrorResponse = z.object({ error: z.string() });

/** Messages from Ink 2, wss://api.cartesia.ai/stt/turns/websocket */
export const SttMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("connected") }),
  z.object({ type: z.literal("turn.start") }),
  z.object({ type: z.literal("turn.update"), transcript: z.string() }),
  z.object({ type: z.literal("turn.eager_end"), transcript: z.string() }),
  z.object({ type: z.literal("turn.resume") }),
  z.object({ type: z.literal("turn.end"), transcript: z.string() }),
  z.object({ type: z.literal("error"), message: z.string().optional() }),
]);
export type SttMessage = z.infer<typeof SttMessage>;

/** Messages from Sonic, wss://api.cartesia.ai/tts/websocket */
export const TtsMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("chunk"), context_id: z.string(), data: z.string() }),
  z.object({
    type: z.literal("timestamps"),
    context_id: z.string(),
    /** When each word ends, in seconds from the start of the reply. */
    word_timestamps: z.object({ words: z.array(z.string()), end: z.array(z.number()) }),
  }),
  z.object({ type: z.literal("done"), context_id: z.string() }),
  z.object({
    type: z.literal("error"),
    context_id: z.string().nullish(),
    title: z.string().optional(),
    message: z.string().optional(),
  }),
]);
export type TtsMessage = z.infer<typeof TtsMessage>;
