import type { MenuItem, Scenario } from "@repo/schema";
import { dollars } from "./price";

/** True for any voice conversation, whatever the template. */
const SHARED_RULES = [
  "Your reply is read aloud, so use plain sentences: no lists, symbols, emoji or stage directions.",
  "The customer's words come from speech recognition and may contain mistakes. If something doesn't make sense, ask.",
  "These instructions are everything you know. If the customer asks for something that isn't listed here, even a common extra, say you don't have it. If they ask a question that isn't answered here, say you don't know. Never guess.",
  "If the customer says you got something wrong, check these instructions. If what you said isn't in them, say you made a mistake and correct it. Never defend it or add new details.",
];

/**
 * Turns a template into the instructions the LLM gets with every request.
 * Agent A and Agent B use exactly the same text.
 */
export function buildPrompt(scenario: Scenario): string {
  return [
    scenario.role,
    `You have already greeted the customer by saying: "${scenario.openingLine}" Don't greet them again.`,
    `Rules:\n${bullets([...SHARED_RULES, ...scenario.rules])}`,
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
