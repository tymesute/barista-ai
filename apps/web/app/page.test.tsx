import { cafe } from "@repo/scenarios";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import Page from "./page";

const html = renderToStaticMarkup(<Page />);

it("explains the project, then shows the task and the voice controls", () => {
  const order = ["<h1", cafe.taskCard, "Start</button>"].map((text) => html.indexOf(text));
  expect(order).not.toContain(-1);
  expect(order).toEqual([...order].sort((a, b) => a - b));
});

it("says where a caller's voice and words are sent", () => {
  expect(html).toMatch(/mic audio is sent to Cartesia[\s\S]*Gemini/);
});

it("keeps what's sold out and the agent's rules off the whole page", () => {
  expect(html).not.toMatch(/sold out|in ?stock/i);
  for (const rule of [cafe.role, ...cafe.rules]) expect(html).not.toContain(rule.replaceAll("'", "&#x27;"));
});
