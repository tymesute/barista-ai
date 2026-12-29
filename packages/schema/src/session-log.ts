import { z } from "zod";

export const SessionEvent = z.object({
  /** Milliseconds since the session started. */
  atMs: z.number().nonnegative(),
  type: z.enum([
    "connected",
    "turn.start",
    "turn.eager_end",
    "turn.resume",
    "turn.end",
    "decision",
    "first_audio",
    "agent_said",
    "agent_finished",
    "button",
    "error",
    "session_end",
  ]),
  /** Very long text is cut, so one long turn can't stop a session being saved. */
  text: z.string().transform((text) => text.slice(0, 5_000)).optional(),
  /** The duration this event measured, if any. `measures` says what it is. */
  ms: z.number().nonnegative().optional(),
  measures: z.string().max(200).optional(),
});
export type SessionEvent = z.infer<typeof SessionEvent>;

export const SessionLog = z.object({
  id: z.uuid(),
  startedAt: z.iso.datetime(),
  agent: z.enum(["A", "B"]),
  engine: z.string().max(50),
  events: z.array(SessionEvent).max(5_000),
});
export type SessionLog = z.infer<typeof SessionLog>;
