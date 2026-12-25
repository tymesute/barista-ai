import { cafe } from "@repo/scenarios";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ScenarioCard } from "./scenario-card";

const html = renderToStaticMarkup(<ScenarioCard scenario={cafe} />);

it("shows the task, every item and its price", () => {
  expect(html).toContain(cafe.taskCard);
  for (const item of cafe.menu) expect(html).toContain(item.name);
  expect(html).toContain("One size</span> $3.50");
});

it("puts each price under the right size", () => {
  const latte = html.slice(html.indexOf("Latte"), html.indexOf("Cappuccino"));
  expect(latte.match(/\$[\d.]+/g)).toEqual(["$4.00", "$4.50", "$5.00"]);
});

it("doesn't give away what's sold out or the agent's rules", () => {
  expect(html.toLowerCase()).not.toMatch(/sold out|stock/);
  expect(html).not.toContain(cafe.rules[0]);
});
