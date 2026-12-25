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

  it("keeps one item sold out, with others still available", () => {
    expect(cafe.menu.filter((item) => !item.inStock).map((item) => item.id)).toEqual(["muffin"]);
  });
});

describe("Scenario", () => {
  const item = { id: "tea", name: "Tea", price: 300, inStock: true };
  it.each([
    ["dollars instead of cents", { ...item, price: 3.5 }],
    ["a free item", { ...item, price: 0 }],
    ["a missing size", { ...item, price: { small: 300, large: 400 } }],
    ["no stock setting", { ...item, inStock: undefined }],
  ])("rejects %s", (_name, bad) => {
    expect(Scenario.safeParse({ ...cafe, menu: [bad] }).success).toBe(false);
  });

  it("rejects an empty menu", () => {
    expect(Scenario.safeParse({ ...cafe, menu: [] }).success).toBe(false);
  });
});
