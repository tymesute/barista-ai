import { Scenario } from "@repo/schema";
import { describe, expect, it } from "vitest";
import { cafe } from "./cafe";

describe("cafe template", () => {
  it("gives every item its own id", () => {
    const ids = cafe.menu.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("never charges less for a bigger size", () => {
    for (const { name, price } of cafe.menu) {
      if (typeof price === "number") continue;
      expect(price.small, name).toBeLessThanOrEqual(price.medium);
      expect(price.medium, name).toBeLessThanOrEqual(price.large);
    }
  });

  it("rejects a price typed in dollars instead of cents", () => {
    const menu = [{ id: "tea", name: "Tea", price: 3.5, inStock: true }];
    expect(Scenario.safeParse({ ...cafe, menu }).success).toBe(false);
  });
});
