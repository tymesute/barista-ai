import { z } from "zod";

/** Whole cents, so adding up an order never gives a rounding error. */
const Cents = z.number().int().positive();

/** One thing on the menu: either a price per size, or a single price. */
export const MenuItem = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** How it comes unless the customer asks for a change, such as "whole milk". */
  madeWith: z.string().min(1).optional(),
  price: z.union([Cents, z.object({ small: Cents, medium: Cents, large: Cents })]),
  inStock: z.boolean(),
});
export type MenuItem = z.infer<typeof MenuItem>;

/** A situation for someone testing the agent to talk about. */
export const Scenario = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** Who the agent is. For the LLM only, never shown on the page. */
  role: z.string().min(1),
  /** What the agent says first. */
  openingLine: z.string().min(1),
  /** What we ask the tester to do. */
  taskCard: z.string().min(1),
  menu: z.array(MenuItem).min(1),
  /** Shown under the menu on the page. The agent never sees it, so give it the same facts in `rules`. */
  menuNote: z.string(),
  /** How the agent should behave. For the LLM only, never shown on the page. */
  rules: z.array(z.string().min(1)).min(1),
});
export type Scenario = z.infer<typeof Scenario>;
