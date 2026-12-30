import { describe, expect, it } from "vitest";
import { cafe } from "./cafe";
import { buildPrompt } from "./prompt";

const prompt = buildPrompt(cafe);
const lineFor = (name: string) =>
  prompt.split("\n").find((line) => line.startsWith(`- ${name}`));

describe("buildPrompt", () => {
  it("lists every item, with prices in dollars", () => {
    for (const { name } of cafe.menu) expect(lineFor(name), name).toBeDefined();
    expect(lineFor("Latte")).toBe("- Latte (made with whole milk): small $4.00, medium $4.50, large $5.00");
    expect(lineFor("Butter croissant")).toBe("- Butter croissant: $3.50, one size");
  });

  it("marks only sold-out items as sold out", () => {
    const soldOut = prompt.split("\n").filter((line) => line.includes("SOLD OUT"));
    expect(soldOut).toEqual(["- Blueberry muffin: $3.50, one size (SOLD OUT today)"]);
  });

  it("includes the role, opening line and every rule", () => {
    for (const text of [cafe.role, cafe.openingLine, ...cafe.rules]) {
      expect(prompt).toContain(text);
    }
  });

  it("leaves out the page's menu note, which made the agent offer a choice of milk", () => {
    expect(prompt).not.toContain(cafe.menuNote);
  });

  it("leaves out the tester's task, so the agent can't expect the change of mind", () => {
    expect(prompt).not.toContain(cafe.taskCard);
  });
});
