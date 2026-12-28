import type { MenuItem, Scenario } from "@repo/schema";
import { dollars } from "./price";

/** True for any voice conversation, whatever the template. */
const VOICE_RULES = [
  "Your reply is read aloud, so use plain sentences: no lists, symbols, emoji or stage directions.",
  "The customer's words come from speech recognition and may contain mistakes. If something doesn't make sense, ask.",
];

/**
 * Turns a template into the instructions the LLM gets with every request.
 * Agent A and Agent B use exactly the same text.
 */
export function buildPrompt(scenario: Scenario): string {
  return [
    scenario.role,
    `You have already greeted the customer by saying: "${scenario.openingLine}" Don't greet them again.`,
    `Rules:\n${bullets([...VOICE_RULES, ...scenario.rules])}`,
    `Menu:\n${bullets(scenario.menu.map(menuLine))}`,
    scenario.menuNote,
  ]
    .filter((part) => part !== "")
    .join("\n\n");
}

function menuLine({ name, price, inStock }: MenuItem): string {
  const prices =
    typeof price === "number"
      ? `${dollars(price)}, one size`
      : `small ${dollars(price.small)}, medium ${dollars(price.medium)}, large ${dollars(price.large)}`;
  return `${name}: ${prices}${inStock ? "" : " (SOLD OUT today)"}`;
}

function bullets(lines: string[]): string {
  return lines.map((line) => `- ${line}`).join("\n");
}
